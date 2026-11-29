import Link from "next/link";
import Header from "@/components/Header";
import { LANES, thumbnailUrl } from "@/lib/lanes";
import { requireAdmin } from "@/lib/supabase/server";
import type { CreationKit } from "@/lib/types";
import KitForm from "./KitForm";
import "../portal/portal.css";

const runtime = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

// Zara Creation: one kit per video recipe, so the next video can be made the same way.
export default async function CreationPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("creation_kits").select("*").order("created_at", { ascending: false });
  const kits = (data ?? []) as CreationKit[];

  return (
    <>
      <Header active="creation" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Zara Creation</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>How each video is made</h1>
          <p className="section-blurb">
            Every kit has the files, the step-by-step process and the ElevenLabs voice (with a 15-second sample to clone it),
            so you or Claude can make the next video the same way.
          </p>
        </div>

        {LANES.map((lane) => {
          const items = kits.filter((k) => k.category === lane.id);
          return (
            <section className="row" key={lane.id} aria-labelledby={`k-${lane.id}`}>
              <div className="row-head">
                <div>
                  <p className="eyebrow" style={{ margin: 0 }}><span className="num">{lane.num}</span> {lane.kicker}</p>
                  <h2 id={`k-${lane.id}`}>{lane.title}</h2>
                </div>
                <span className="muted small">{items.length} kit{items.length === 1 ? "" : "s"}</span>
              </div>
              {items.length ? (
                <div className="kit-grid">
                  {items.map((k) => {
                    const thumb = thumbnailUrl(k.thumbnail_path);
                    return (
                      <Link className="kit-card" href={`/creation/${k.id}`} key={k.id}>
                        <div className="kit-thumb">{thumb ? <img src={thumb} alt="" loading="lazy" /> : <img className="fallback" src={lane.art} alt="" />}</div>
                        <div className="kit-meta">
                          <h3>{k.title}</h3>
                          <span className="muted small">
                            {k.voice_name ? `Voice: ${k.voice_name}` : "No voice set"}{k.duration_seconds ? ` · ${runtime(k.duration_seconds)}` : ""}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="empty">No kits for this style yet.</p>
              )}
            </section>
          );
        })}

        <section className="row" aria-label="New kit">
          <KitForm />
        </section>
      </main>
    </>
  );
}
