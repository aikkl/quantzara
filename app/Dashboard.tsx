import Link from "next/link";
import Header from "@/components/Header";
import VideoCard from "@/components/VideoCard";
import { fmt, laneById } from "@/lib/lanes";
import type { createClient } from "@/lib/supabase/server";
import type { Post, Profile, Video } from "@/lib/types";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type ClaimRow = { id: string; video_id: string; downloaded_at: string | null; posted_at: string | null; videos: Pick<Video, "id" | "title"> | null };

// Home for signed-in, approved people: what to post next and how it's going.
export default async function Dashboard({ supabase, userId, profile }: { supabase: Supabase; userId: string; profile: Profile }) {
  const isAdmin = profile.role === "admin";
  const style = isAdmin ? null : profile.content_style;   // admins work every catalog

  let nextQuery = supabase.from("videos").select("*").eq("is_published", true).order("created_at", { ascending: false }).limit(16);
  if (style) nextQuery = nextQuery.eq("category", style);

  const [{ data: c }, { data: p }, { data: v }, { count: refilling }] = await Promise.all([
    supabase.from("claims").select("id, video_id, downloaded_at, posted_at, videos(id, title)").eq("distributor_id", userId).order("created_at", { ascending: false }),
    supabase.from("posts").select("views, status").eq("distributor_id", userId),
    style || isAdmin ? nextQuery : Promise.resolve({ data: [] as Video[] }),
    style
      ? supabase.from("refill_requests").select("id", { count: "exact", head: true }).eq("category", style).in("status", ["waiting", "working"])
      : Promise.resolve({ count: 0 }),
  ]);

  const claims = (c ?? []) as unknown as ClaimRow[];
  const posts = (p ?? []) as Pick<Post, "views" | "status">[];
  const claimed = new Set(claims.map((x) => x.video_id));
  const upNext = ((v ?? []) as Video[]).filter((x) => !claimed.has(x.id)).slice(0, 8);
  const toPost = claims.filter((x) => !x.posted_at);
  const lane = style ? laneById(style) : null;
  const firstName = (profile.full_name || profile.email || "").split(/[\s@]/)[0];

  return (
    <>
      <Header />
      <main className="container">
        <section className="dash-hero">
          <div>
            <p className="eyebrow">Welcome back</p>
            <h1>Hi {firstName || "there"}</h1>
            <p className="section-blurb">
              {!style && !isAdmin
                ? "Pick your video style to get your own catalog."
                : toPost.length
                  ? `You have ${toPost.length} claimed video${toPost.length === 1 ? "" : "s"} waiting to be posted.`
                  : "You're all caught up. Pick your next video below."}
            </p>
            <div className="actions" style={{ marginTop: 16 }}>
              {!style && !isAdmin ? (
                <Link className="btn btn-cta" href="/choose">Pick my style</Link>
              ) : toPost.length ? (
                <Link className="btn btn-cta" href={`/catalog/${toPost[0].video_id}`}>Continue posting</Link>
              ) : (
                <Link className="btn btn-cta" href="/catalog">Open the catalog</Link>
              )}
              <Link className="btn btn-ghost" href="/my">My posts</Link>
              {isAdmin && <Link className="btn btn-ghost" href="/admin">Admin</Link>}
            </div>
          </div>

          {lane ? (
            <Link className="dash-style" href="/catalog">
              <img className={lane.id === "anime" ? "" : "blend"} src={lane.art} alt="" />
              <span className="dash-style-meta">
                <span className="muted small">Your style</span>
                <strong>{lane.title}</strong>
                <span className="muted small">{lane.kicker}</span>
                {refilling ? <span className="badge violet" style={{ marginTop: 6 }}>✦ {refilling} fresh video{refilling === 1 ? "" : "s"} on the way</span> : null}
              </span>
            </Link>
          ) : isAdmin ? (
            <div className="dash-style dash-style-plain"><span className="dash-style-meta"><span className="muted small">Admin view</span><strong>All styles</strong></span></div>
          ) : null}
        </section>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Waiting to post</span><b>{toPost.length}</b></div>
          <div className="panel stat"><span className="muted small">Videos posted</span><b>{claims.length - toPost.length}</b></div>
          <div className="panel stat"><span className="muted small">Total views</span><b>{fmt(posts.reduce((s, x) => s + x.views, 0))}</b></div>
          <div className="panel stat"><span className="muted small">Verified views</span><b className="grad-text">{fmt(posts.filter((x) => x.status === "verified").reduce((s, x) => s + x.views, 0))}</b></div>
        </div>

        {toPost.length > 0 && (
          <section className="row" aria-labelledby="h-todo">
            <div className="row-head"><h2 id="h-todo">Finish posting</h2></div>
            <ul className="todo-list">
              {toPost.slice(0, 5).map((x) => (
                <li key={x.id}>
                  <span className={`badge ${x.downloaded_at ? "green" : "amber"}`}>{x.downloaded_at ? "Downloaded" : "Claimed"}</span>
                  <span className="todo-title">{x.videos?.title ?? "Removed video"}</span>
                  <Link className="btn btn-ghost btn-sm" href={`/catalog/${x.video_id}`}>Post it →</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(style || isAdmin) && (
          <section className="row" aria-labelledby="h-next">
            <div className="row-head">
              <h2 id="h-next">{lane ? `New in ${lane.title}` : "Newest videos"}</h2>
              <Link className="muted small" href="/catalog">See all →</Link>
            </div>
            {upNext.length ? (
              <div className="track">{upNext.map((x) => <VideoCard key={x.id} video={x} />)}</div>
            ) : (
              <p className="empty">You&apos;ve claimed everything here. {refilling ? "Fresh videos are being made for you." : "New videos land here as soon as they're added."}</p>
            )}
          </section>
        )}

        <p className="muted small" style={{ textAlign: "center", margin: "40px 0 0" }}>
          <Link href="/?tour=1">How QuantZara works</Link>
        </p>
      </main>
    </>
  );
}
