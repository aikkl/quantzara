import Header from "@/components/Header";
import Link from "next/link";
import { LANES, laneById } from "@/lib/lanes";
import { forCatalog, listLinked } from "@/lib/social/accounts";
import { requireStyle } from "@/lib/supabase/server";
import type { Category } from "@/lib/types";
import { AutoPostForm } from "./AutoPostForm";
import "../accounts/accounts.css";
import "./autopost.css";

type Schedule = {
  category: Category; enabled: boolean; gap_hours: number; account_ids: string[]; next_run_at: string | null; last_run_at: string | null; last_result: string;
  ig_kinds: ("reel" | "story")[]; share_to_feed: boolean; caption_style: "full" | "caption" | "tags" | "random";
  hours_start: number | null; hours_end: number | null; timezone: string; jitter_minutes: number;
};
type Job = { id: string; platform: string; kind: string; status: string; result_url: string | null; error: string | null; created_at: string; videos: { title: string } | null };

const when = (iso: string | null, tz = "UTC") => {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz, timeZoneName: "short" }); }
  catch { return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"; }
};
const KIND: Record<string, string> = { reel: "Instagram Reel", story: "Instagram Story", post: "X" };

// Auto post: every N hours, a random unclaimed video in a catalog is claimed and posted to the accounts picked for it.
// Distributors run one for their style; admins run one per catalog, each with its own accounts and timing.
export default async function AutoPostPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { supabase, user, profile } = await requireStyle();
  const { c } = await searchParams;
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
  const accounts = forCatalog(linked, category);
  const schedule = schedules?.find((x) => x.category === category) ?? null;
  const on = !!schedule?.enabled;
  const tz = schedule?.timezone || "UTC";

  return (
    <>
      <Header active="autopost" />
      <main className="container" style={{ paddingTop: 36, paddingBottom: 48, maxWidth: 900 }}>
        <p className="eyebrow">Auto post</p>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Posts itself, every few hours</h1>
        <p className="section-blurb">
          Pick the gap and the accounts. Every gap, QuantZara picks a random video nobody has claimed in {isAdmin ? "this catalog" : "your style"}
          ({lane.title}), claims it for you and posts it to those accounts. Claimed videos are never posted.
          Only accounts assigned to {lane.title} (or to all catalogs) can be picked.
        </p>

        {isAdmin && (
          <nav className="ap-tabs" aria-label="Catalog">
            {LANES.map((l) => {
              const live = schedules?.some((x) => x.category === l.id && x.enabled);
              return (
                <Link key={l.id} href={`/autopost?c=${l.id}`} className={`ap-tab ${l.id === category ? "on" : ""}`} aria-current={l.id === category ? "page" : undefined}>
                  {l.title}{live && <span className="badge green">On</span>}
                </Link>
              );
            })}
          </nav>
        )}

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
      </main>
    </>
  );
}
