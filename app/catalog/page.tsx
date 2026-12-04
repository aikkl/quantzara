import Header from "@/components/Header";
import OptOutButton from "@/components/OptOutButton";
import VideoCard from "@/components/VideoCard";
import { LANES, laneById } from "@/lib/lanes";
import { requireStyle } from "@/lib/supabase/server";
import type { Video } from "@/lib/types";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { supabase, user, profile } = await requireStyle();
  const { lang } = await searchParams;
  const isAdmin = profile.role === "admin";
  // Admins work every catalog, even if they once picked a style.
  const myStyle = isAdmin ? null : profile.content_style;

  let query = supabase.from("videos").select("*").eq("is_published", true).order("created_at", { ascending: false });
  if (myStyle) query = query.eq("category", myStyle);

  const [{ data: videos }, { data: claims }, { count: refilling }] = await Promise.all([
    query,
    supabase.from("claims").select("video_id").eq("distributor_id", user.id),
    myStyle
      ? supabase.from("refill_requests").select("id", { count: "exact", head: true }).eq("category", myStyle).in("status", ["waiting", "working"])
      : Promise.resolve({ count: 0 }),
  ]);

  const all = (videos ?? []) as Video[];
  const languages = [...new Set(all.map((v) => v.language))].sort();
  const shown = lang ? all.filter((v) => v.language === lang) : all;
  const claimed = new Set((claims ?? []).map((c) => c.video_id as string));
  const lanes = myStyle ? [laneById(myStyle)] : LANES;

  return (
    <>
      <Header active="catalog" />
      <main className="container">
        <div className="row-head" style={{ paddingTop: 32 }}>
          <div>
            <p className="eyebrow">Catalog</p>
            <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Pick your next post</h1>
            <p className="section-blurb">Open a video, claim it, download it, copy the caption, post it, then tap Posted.</p>
          </div>
          {languages.length > 1 && (
            <form>
              <label className="muted small" htmlFor="lang" style={{ display: "block", marginBottom: 4 }}>Language</label>
              <select className="select" id="lang" name="lang" defaultValue={lang ?? ""} style={{ minWidth: 160 }}>
                <option value="">All languages</option>
                {languages.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <button className="btn btn-ghost btn-sm" type="submit" style={{ marginTop: 6 }}>Filter</button>
            </form>
          )}
        </div>

        {myStyle ? (
          <div className="style-bar">
            <span className="small">
              Your style: <strong>{laneById(myStyle).title}</strong> <span className="muted">({laneById(myStyle).kicker})</span>
            </span>
            <OptOutButton />
          </div>
        ) : isAdmin ? (
          <div className="style-bar"><span className="small muted">Admin view: you see every style.</span></div>
        ) : null}

        {myStyle && refilling ? (
          <p className="small muted" style={{ margin: "-6px 0 18px" }}>
            ✦ {refilling} fresh video{refilling === 1 ? " is" : "s are"} being made for your style. Posted videos are replaced automatically.
          </p>
        ) : null}

        {lanes.map((lane) => {
          const items = shown.filter((v) => v.category === lane.id);
          return (
            <section className="row" key={lane.id} aria-labelledby={`h-${lane.id}`}>
              <div className="row-head">
                <div>
                  <p className="eyebrow" style={{ margin: 0 }}><span className="num">{lane.num}</span> {lane.kicker}</p>
                  <h2 id={`h-${lane.id}`}>{lane.title}</h2>
                </div>
                <span className="muted small">{items.length} video{items.length === 1 ? "" : "s"}</span>
              </div>
              {items.length ? (
                <div className="track">
                  {items.map((v) => <VideoCard key={v.id} video={v} claimed={claimed.has(v.id)} />)}
                </div>
              ) : (
                <p className="empty">No videos here yet. New drops land in this row.</p>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}
