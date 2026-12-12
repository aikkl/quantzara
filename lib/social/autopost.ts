import "server-only";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { defaultHashtags, randomHashtags } from "@/lib/hashtags";
import type { Category } from "@/lib/types";
import { type AccountRow, freshToken, type FreshToken } from "./accounts";
import { encrypt } from "./crypto";
import { beginPost, coverUrlFor, finishPost, type PostKind } from "./publish";
import { deletePostedFilesQuietly } from "@/lib/posted-files";

// The auto poster's runner. Postgres (pg_cron) calls /api/auto-post/run every few minutes when
// something is due, with a secret only the database knows. Every write here goes through the
// auto_post_* functions, which check that secret, because the site only has the anon key.

export type CaptionStyle = "full" | "caption" | "tags" | "random";
type DueRun = {
  user_id: string; claim_id: string; caption_style: CaptionStyle;
  video: { id: string; title: string; caption: string; hashtags: string | string[] | null; category: Category; video_path: string };
  jobs: { job_id: string; kind: PostKind; share_to_feed: boolean; account: AccountRow }[] | null;
};
type ProcessingJob = { job_id: string; external_ref: string; caption: string; kind: PostKind; account: AccountRow };
type Pending = { jobId: string; ref: string; caption: string; kind: PostKind; acct: FreshToken };

const anon = () => createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export class BadSecret extends Error {}

/** full: caption + the video's hashtags · caption: caption only · tags: hashtags only · random: caption + 5 random style hashtags. */
const captionFor = (v: DueRun["video"], style: CaptionStyle) => {
  // videos.hashtags is stored as text ("#a #b, #c"); older rows may be arrays.
  const list = (Array.isArray(v.hashtags) ? v.hashtags : String(v.hashtags ?? "").split(/[\s,]+/))
    .map((t) => t.trim()).filter(Boolean).map((t) => (t.startsWith("#") ? t : `#${t}`));
  const own = list.length ? list.slice(0, 5) : defaultHashtags(v.category);
  const tags = style === "caption" ? [] : style === "random" ? randomHashtags(v.category, own) : own;
  const text = style === "tags" ? "" : v.caption?.trim();
  return [text, tags.join(" ")].filter(Boolean).join("\n\n").slice(0, 2200);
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
      const url = await finishPost(p.acct, p.ref, p.caption, p.kind, () => updateJob(p.jobId, { status: "publishing" }));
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
      pending.push({ jobId: j.job_id, ref: j.external_ref, caption: j.caption, kind: j.kind, acct: await tokenFor(j.account) });
    } catch (e) {
      await updateJob(j.job_id, { status: "error", error: message(e) }); failed++;
    }
  }

  // 2. New posts for everyone whose gap is up, then scheduled posts whose time has come.
  const runs = [
    ...await rpc<DueRun[]>("auto_post_claim_due", { p_limit: 3 }),
    ...await rpc<DueRun[]>("auto_post_queue_due", { p_limit: 5 }),
  ];
  // Catalog thumbnails become the Instagram Reel covers. A missing thumbnail (or a database without
  // 0019_auto_post_covers.sql yet) only means the post goes up without a chosen cover.
  const covers = new Map<string, string>();
  if (runs.length) {
    try {
      const rows = await rpc<{ video_id: string; thumbnail_path: string }[]>("auto_post_thumbnails", {
        p_video_ids: [...new Set(runs.map((r) => r.video.id))],
      });
      for (const r of rows ?? []) {
        const url = coverUrlFor(r.thumbnail_path);
        if (url) covers.set(r.video_id, url);
      }
    } catch (e) {
      if (e instanceof BadSecret) throw e;
      console.error("auto post: couldn't read thumbnails for covers", e);
    }
  }

  for (const run of runs) {
    let caption: string;
    try { caption = captionFor(run.video, run.caption_style ?? "full"); }
    catch (e) {
      // Never leave a run's jobs stuck at "uploading".
      for (const job of run.jobs ?? []) { await updateJob(job.job_id, { status: "error", error: message(e) }).catch(() => {}); failed++; }
      continue;
    }
    for (const job of run.jobs ?? []) {
      try {
        const acct = await tokenFor(job.account);
        await updateJob(job.job_id, { caption });
        const out = await beginPost(db as SupabaseClient, acct, run.video.video_path, caption, {
          kind: job.kind, shareToFeed: job.share_to_feed, coverUrl: covers.get(run.video.id),
        });
        if (out.url) { await updateJob(job.job_id, { status: "done", ref: out.ref, url: out.url }); posted++; }
        else { await updateJob(job.job_id, { status: "processing", ref: out.ref }); pending.push({ jobId: job.job_id, ref: out.ref, caption, kind: job.kind, acct }); }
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

  // 4. Posted videos lose their file (the row, claim and post links stay).
  const filesDeleted = await deletePostedFilesQuietly(db as SupabaseClient, secret);

  return { runs: runs.length, posted, failed, processing: pending.length, filesDeleted };
}
