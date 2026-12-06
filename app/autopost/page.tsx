import Header from "@/components/Header";
import Link from "next/link";
import { LANES, laneById, thumbnailUrl } from "@/lib/lanes";
import { forCatalog, listLinked } from "@/lib/social/accounts";
import { requireStyle } from "@/lib/supabase/server";
import type { Category } from "@/lib/types";
import { AutoPostForm } from "./AutoPostForm";
import { type PickVideo, type QueueItem, Scheduler } from "./Scheduler";
import "../accounts/accounts.css";
import "./autopost.css";

type Schedule = {
  category: Category; enabled: boolean; gap_hours: number; account_ids: string[]; next_run_at: string | null; last_run_at: string | null; last_result: string;
  ig_kinds: ("reel" | "story")[]; share_to_feed: boolean; caption_style: "full" | "caption" | "tags" | "random";
  hours_start: number | null; hours_end: number | null; timezone: string; jitter_minutes: number;
};
type QueueRow = {
  id: string; video_id: string; claim_id: string | null; account_ids: string[]; ig_kinds: string[]; scheduled_at: string;
  status: QueueItem["status"]; result: string; videos: { title: string; thumbnail_path: string | null } | null;
};
type Job = { id: string; platform: string; kind: string; status: string; result_url: string | null; error: string | null; created_at: string; videos: { title: string } | null };

const when = (iso: string | null, tz = "UTC") => {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz, timeZoneName: "short" }); }
  catch { return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"; }
};
const KIND: Record<string, string> = { reel: "Instagram Reel", story: "Instagram Story", post: "X" };

// Auto post. Schedule: pick an account and videos, press Randomize, and each video gets its own time.
// Every few hours: every N hours, a random unclaimed video in a catalog is claimed and posted to the accounts picked for it.
// Distributors run one for their style; admins run one per catalog, each with its own accounts and timing.
export default async function AutoPostPage({ searchParams }: { searchParams: Promise<{ c?: string; mode?: string }> }) {
  const { supabase, user, profile } = await requireStyle();
  const { c, mode } = await searchParams;
  const gapMode = mode === "gap";
  const isAdmin = profile.role === "admin";
  const asked = LANES.find((l) => l.id === c)?.id;
  const category: Category = isAdmin ? (asked ?? profile.content_style ?? LANES[0].id) : profile.content_style!;
  const lane = laneById(category);

  const [linked, { data: schedules }, { data: jobs }, { count: left }] = await Promise.all([
    listLinked(supabase, user.id),
    supabase.from("auto_posters").select("*").eq("user_id", user.id).returns<Schedule[]>(),
    supabase.from("publish_jobs").select("id, platform, kind, status, result_url, error, created_at, videos!inner(title, category)")
      .eq("user_id", user.id).eq("auto", true).eq("videos.category", category).order("created_at", { ascending: false }).limit(15),
    supabase.rpc("auto_post_unclaimed_count", { p_category: category }).then((r) => ({ count: (r.data as number | null) ?? null })),
  ]);
  // TikTok has every post confirmed by hand (visibility, comments, consent), so its accounts never auto post.
  const accounts = forCatalog(linked, category).filter((a) => a.platform !== "tiktok");

  // Schedule mode: the unclaimed videos and this catalog's scheduled posts (waiting ones, then the last 30 sent).
  let videos: PickVideo[] = [], queue: QueueItem[] = [];
  if (!gapMode) {
    const [{ data: vids }, { data: waiting }, { data: done }] = await Promise.all([
      supabase.rpc("auto_post_unclaimed", { p_category: category }),
      supabase.from("auto_post_queue").select("id, video_id, claim_id, account_ids, ig_kinds, scheduled_at, status, result, videos(title, thumbnail_path)")
        .eq("user_id", user.id).eq("category", category).eq("status", "scheduled").order("scheduled_at").limit(500).returns<QueueRow[]>(),
      supabase.from("auto_post_queue").select("id, video_id, claim_id, account_ids, ig_kinds, scheduled_at, status, result, videos(title, thumbnail_path)")
        .eq("user_id", user.id).eq("category", category).in("status", ["sent", "skipped"]).order("scheduled_at", { ascending: false }).limit(30).returns<QueueRow[]>(),
    ]);
    videos = ((vids ?? []) as { id: string; title: string; thumbnail_path: string | null; duration_seconds: number | null }[])
      .map((v) => ({ id: v.id, title: v.title, thumb: thumbnailUrl(v.thumbnail_path), duration: v.duration_seconds }));
    const rows = [...(waiting ?? []), ...(done ?? [])];
    const claimIds = rows.map((r) => r.claim_id).filter((x): x is string => !!x && (done ?? []).some((d) => d.claim_id === x));
    const { data: qjobs } = claimIds.length
      ? await supabase.from("publish_jobs").select("claim_id, status, result_url, error").in("claim_id", claimIds)
      : { data: [] as { claim_id: string; status: string; result_url: string | null; error: string | null }[] };
    const name = new Map(linked.map((a) => [a.id, a.username]));
    queue = rows.map((r) => {
      const js = (qjobs ?? []).filter((j) => j.claim_id === r.claim_id);
      const url = js.find((j) => j.status === "done" && j.result_url)?.result_url ?? null;
      const err = js.find((j) => j.status === "error");
      const posted = !js.length ? null : js.every((j) => j.status === "done") ? "done" : err && js.every((j) => j.status === "done" || j.status === "error") ? (url ? "done" : "error") : "posting";
      return {
        id: r.id, title: r.videos?.title ?? "Video", thumb: thumbnailUrl(r.videos?.thumbnail_path ?? null), at: r.scheduled_at, status: r.status,
        result: err?.error ?? r.result, accounts: r.account_ids.map((id) => name.get(id) ?? "unlinked"),
        kinds: r.ig_kinds.map((k) => (k === "story" ? "Story" : "Reel")), posted, url,
      };
    });
  }
  const schedule = schedules?.find((x) => x.category === category) ?? null;
  const on = !!schedule?.enabled;
  const tz = schedule?.timezone || "UTC";

  return (
    <>
      <Header active="autopost" />
      <main className="container" style={{ paddingTop: 36, paddingBottom: 48, maxWidth: 900 }}>
        <p className="eyebrow">Auto post</p>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>{gapMode ? "Posts itself, every few hours" : "Pick videos, randomize, schedule"}</h1>
        {!gapMode && (
          <p className="section-blurb">
            Pick an account, pick videos nobody has claimed in {isAdmin ? "this catalog" : "your style"} ({lane.title}), and press Randomize:
            every video gets its own posting time, with human-looking gaps down to the second. Scheduled videos are claimed for you right away.
          </p>
        )}
        {gapMode && <p className="section-blurb">
          Pick the gap and the accounts. Every gap, QuantZara picks a random video nobody has claimed in {isAdmin ? "this catalog" : "your style"}
          ({lane.title}), claims it for you and posts it to those accounts. Claimed videos are never posted.
          Only accounts assigned to {lane.title} (or to all catalogs) can be picked.
        </p>}

        <nav className="ap-tabs sc-modes" aria-label="Mode">
          <Link href={`/autopost?c=${category}`} className={`ap-tab ${!gapMode ? "on" : ""}`} aria-current={!gapMode ? "page" : undefined}>Schedule videos</Link>
          <Link href={`/autopost?c=${category}&mode=gap`} className={`ap-tab ${gapMode ? "on" : ""}`} aria-current={gapMode ? "page" : undefined}>
            Every few hours{on && <span className="badge green">On</span>}
          </Link>
        </nav>

        {isAdmin && (
          <nav className="ap-tabs" aria-label="Catalog">
            {LANES.map((l) => {
              const live = schedules?.some((x) => x.category === l.id && x.enabled);
              return (
                <Link key={l.id} href={`/autopost?c=${l.id}${gapMode ? "&mode=gap" : ""}`} className={`ap-tab ${l.id === category ? "on" : ""}`} aria-current={l.id === category ? "page" : undefined}>
                  {l.title}{live && <span className="badge green">On</span>}
                </Link>
              );
            })}
          </nav>
        )}

        {!gapMode ? (
          <Scheduler key={category} category={category} catalogTitle={lane.title} accounts={accounts} videos={videos} queue={queue} />
        ) : (<>
        <div className="stats">
          <div className="panel stat"><span className="muted small">Status</span><b>{on ? "On" : "Off"}</b></div>
          <div className="panel stat"><span className="muted small">Next post</span><b style={{ fontSize: "1rem" }}>{on ? when(schedule?.next_run_at ?? null, tz) : "—"}</b></div>
          <div className="panel stat"><span className="muted small">Unclaimed videos left</span><b>{left ?? "—"}</b></div>
        </div>

        {schedule?.last_result && (
          <div className="panel ap-status">
            <span className="muted small">Latest</span>
            <span>{schedule.last_result}</span>
            {schedule.last_run_at && <span className="muted small">Last picked a video {when(schedule.last_run_at, tz)}</span>}
          </div>
        )}

        <AutoPostForm key={category} accounts={accounts} enabled={on} initial={{
          category,
          gapHours: schedule?.gap_hours ?? 5,
          accountIds: schedule?.account_ids?.length ? schedule.account_ids : accounts.map((a) => a.id),
          igKinds: schedule?.ig_kinds?.length ? schedule.ig_kinds : ["reel"],
          shareToFeed: schedule?.share_to_feed ?? true,
          captionStyle: schedule?.caption_style ?? "full",
          hoursStart: schedule?.hours_start ?? null, hoursEnd: schedule?.hours_end ?? null,
          timezone: tz, jitterMinutes: schedule?.jitter_minutes ?? 0,
        }} />

        <section className="row" aria-labelledby="ap-recent">
          <div className="row-head"><h2 id="ap-recent">Recent auto posts</h2></div>
          {!jobs?.length ? <p className="empty">Nothing posted yet. Turn it on and the first post goes out within a few minutes.</p> : (
            <ul className="ap-jobs">
              {(jobs as unknown as Job[]).map((j) => (
                <li key={j.id}>
                  <span className="ap-title">{j.videos?.title ?? "Video"}</span>
                  <span className="muted small">{KIND[j.kind] ?? j.platform} · {when(j.created_at, tz)}</span>
                  {j.status === "done" && j.result_url ? <a className="badge green" href={j.result_url} target="_blank" rel="noreferrer">Posted</a>
                    : j.status === "error" ? <span className="badge red" title={j.error ?? ""}>Failed</span>
                    : <span className="badge amber">Posting…</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        </>)}
      </main>
    </>
  );
}
