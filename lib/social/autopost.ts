import "server-only";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { defaultHashtags } from "@/lib/hashtags";
import type { Category } from "@/lib/types";
import { type AccountRow, freshToken, type FreshToken } from "./accounts";
import { encrypt } from "./crypto";
import { beginPost, finishPost } from "./publish";

// The auto poster's runner. Postgres (pg_cron) calls /api/auto-post/run every few minutes when
// something is due, with a secret only the database knows. Every write here goes through the
// auto_post_* functions, which check that secret, because the site only has the anon key.

type DueRun = {
  user_id: string; claim_id: string;
  video: { id: string; title: string; caption: string; hashtags: string[] | null; category: Category; video_path: string };
  jobs: { job_id: string; account: AccountRow }[] | null;
};
type ProcessingJob = { job_id: string; external_ref: string; caption: string; account: AccountRow };
type Pending = { jobId: string; ref: string; caption: string; acct: FreshToken };

const anon = () => createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export class BadSecret extends Error {}

const captionFor = (v: DueRun["video"]) => {
  const tags = v.hashtags?.length ? v.hashtags.slice(0, 5) : defaultHashtags(v.category);
  return [v.caption?.trim(), tags.join(" ")].filter(Boolean).join("\n\n").slice(0, 2200);
};

const message = (e: unknown) => (e as Error)?.message?.slice(0, 300) || "Something went wrong.";

export async function runAutoPoster(secret: string, budgetMs = 50_000) {
  const started = Date.now();
  const db = anon();

  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, { p_secret: secret, ...args });
    if (error) {
      if (error.code === "28000") throw new BadSecret("not allowed");
      throw new Error(error.message);
    }
    return data as T;
  };
  const updateJob = (jobId: string, patch: { status?: string; ref?: string; url?: string; error?: string; caption?: string }) =>
    rpc("auto_post_update_job", {
      p_job_id: jobId, p_status: patch.status ?? null, p_external_ref: patch.ref ?? null,
      p_result_url: patch.url ?? null, p_error: patch.error ?? null, p_caption: patch.caption ?? null,
    });

  /** Decrypts (and refreshes, saving the new token) a stored account. */
  const tokenFor = async (row: AccountRow) => {
    const t = await freshToken(row);
    if (t.refreshed) {
      await rpc("auto_post_save_token", {
        p_account_id: row.id, p_token_enc: encrypt(t.refreshed.accessToken),
        p_refresh_enc: t.refreshed.refreshToken ? encrypt(t.refreshed.refreshToken) : row.refresh_enc,
        p_expires_at: t.refreshed.expiresAt ? t.refreshed.expiresAt.toISOString() : null,
      });
    }
    return t;
  };

  /** One check of a post the platform is processing; null while it's still processing. */
  const advance = async (p: Pending): Promise<"done" | "error" | null> => {
    try {
      const url = await finishPost(p.acct, p.ref, p.caption, () => updateJob(p.jobId, { status: "publishing" }));
      if (!url) return null;
      await updateJob(p.jobId, { status: "done", url });
      return "done";
    } catch (e) {
      await updateJob(p.jobId, { status: "error", error: message(e) });
      return "error";
    }
  };

  let pending: Pending[] = [];
  let posted = 0, failed = 0;

  // 1. Posts still processing from earlier rounds.
  for (const j of await rpc<ProcessingJob[]>("auto_post_processing", {})) {
    try {
      pending.push({ jobId: j.job_id, ref: j.external_ref, caption: j.caption, acct: await tokenFor(j.account) });
    } catch (e) {
      await updateJob(j.job_id, { status: "error", error: message(e) }); failed++;
    }
  }

  // 2. New posts for everyone whose gap is up.
  const runs = await rpc<DueRun[]>("auto_post_claim_due", { p_limit: 3 });
  for (const run of runs) {
    const caption = captionFor(run.video);
    for (const job of run.jobs ?? []) {
      try {
        const acct = await tokenFor(job.account);
        await updateJob(job.job_id, { caption });
        const out = await beginPost(db as SupabaseClient, acct, run.video.video_path, caption);
        if (out.url) { await updateJob(job.job_id, { status: "done", ref: out.ref, url: out.url }); posted++; }
        else { await updateJob(job.job_id, { status: "processing", ref: out.ref }); pending.push({ jobId: job.job_id, ref: out.ref, caption, acct }); }
      } catch (e) {
        await updateJob(job.job_id, { status: "error", error: message(e) }); failed++;
      }
    }
  }

  // 3. Wait for processing posts while there's time; anything left is picked up next round.
  while (pending.length && Date.now() - started < budgetMs - 8_000) {
    const still: Pending[] = [];
    for (const p of pending) {
      const r = await advance(p);
      if (r === "done") posted++; else if (r === "error") failed++; else still.push(p);
    }
    pending = still;
    if (pending.length) await new Promise((r) => setTimeout(r, 5_000));
  }

  return { runs: runs.length, posted, failed, processing: pending.length };
}
