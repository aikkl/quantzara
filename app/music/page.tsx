import Header from "@/components/Header";
import { MOODS, moodLabel } from "@/lib/music";
import { r2DownloadUrl } from "@/lib/storage";
import { requireAdmin } from "@/lib/supabase/server";
import type { MusicTrack } from "@/lib/types";
import { AddTracksForm, CopyCredit, DeleteTrackButton } from "./MusicForms";
import "../portal/portal.css";
import "./music.css";

const runtime = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

// Background Music: free-license tracks filed by mood, to drop under TradeZara videos.
export default async function MusicPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("music_tracks").select("*").order("title");
  const tracks = (data ?? []) as MusicTrack[];
  const links = await Promise.all(tracks.map(async (t) => {
    const ext = t.audio_path.split(".").pop() || "mp3";
    const [play, save] = await Promise.all([
      r2DownloadUrl("videos", t.audio_path),
      r2DownloadUrl("videos", t.audio_path, 3600, `${t.title} - ${t.artist || t.source}.${ext}`),
    ]);
    return [t.id, { play, save }] as const;
  }));
  const url = Object.fromEntries(links);
  const moods = [...MOODS.map((m) => m.id as string), ...new Set(tracks.map((t) => t.mood).filter((m) => !MOODS.some((x) => x.id === m)))];

  return (
    <>
      <Header active="music" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Background Music</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Music for every mood</h1>
          <p className="section-blurb">
            Free-license tracks filed by mood. Pick one that fits the video, play it here, and download it. When a track
            needs a credit, paste the credit line into the caption. Claude can pick tracks from here too.
          </p>
        </div>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Tracks</span><b>{tracks.length}</b></div>
          <div className="panel stat"><span className="muted small">Moods</span><b>{new Set(tracks.map((t) => t.mood)).size}</b></div>
          <div className="panel stat"><span className="muted small">No credit needed</span><b>{tracks.filter((t) => !t.credit).length}</b></div>
        </div>

        <nav className="mood-jump" aria-label="Moods">
          {moods.map((m) => {
            const n = tracks.filter((t) => t.mood === m).length;
            return n ? <a key={m} href={`#mood-${m}`} className="badge">{moodLabel(m)} {n}</a> : null;
          })}
        </nav>

        {tracks.length === 0 && <p className="empty" style={{ marginTop: 22 }}>No tracks yet. Upload some below, or ask Claude to add them.</p>}

        {moods.map((m) => {
          const items = tracks.filter((t) => t.mood === m);
          if (!items.length) return null;
          const info = MOODS.find((x) => x.id === m);
          return (
            <section className="row" key={m} id={`mood-${m}`} aria-labelledby={`h-${m}`}>
              <div className="row-head">
                <div>
                  <h2 id={`h-${m}`}>{moodLabel(m)}</h2>
                  {info && <p className="muted small" style={{ margin: "2px 0 0" }}>{info.use}</p>}
                </div>
                <span className="muted small">{items.length} track{items.length === 1 ? "" : "s"}</span>
              </div>
              <ul className="track-list">
                {items.map((t) => (
                  <li className="track" key={t.id}>
                    <div className="track-meta">
                      <h3>{t.title}</h3>
                      <span className="muted small">
                        {[t.artist, t.genre, runtime(t.duration_seconds)].filter(Boolean).join(" · ")}
                      </span>
                      <span className="small track-license">
                        {t.source_url ? <a href={t.source_url} target="_blank" rel="noreferrer">{t.source}</a> : t.source}
                        {t.license && <> · {t.license_url ? <a href={t.license_url} target="_blank" rel="noreferrer">{t.license}</a> : t.license}</>}
                        {t.credit ? <> · <span className="badge amber">Credit needed</span></> : <> · <span className="badge green">No credit needed</span></>}
                      </span>
                    </div>
                    <audio className="track-player" controls preload="none" src={url[t.id].play} />
                    <div className="track-actions">
                      <a className="btn btn-ghost btn-sm" href={url[t.id].save}>Download</a>
                      {t.credit && <CopyCredit text={t.credit} />}
                      <DeleteTrackButton id={t.id} title={t.title} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <section className="row" aria-label="Add tracks">
          <AddTracksForm />
        </section>
      </main>
    </>
  );
}
