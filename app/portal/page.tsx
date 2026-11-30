import Link from "next/link";
import Header from "@/components/Header";
import { emotionLabel } from "@/lib/emotions";
import { thumbnailUrl } from "@/lib/lanes";
import { requireAdmin } from "@/lib/supabase/server";
import type { Character } from "@/lib/types";
import { ClaudeChat } from "../studio/StudioClient";
import { AddCharacterForm } from "./PortalForms";
import "../studio/studio.css";
import "./portal.css";



// Portal Creation: a library of short clips per character and emotion that Claude builds videos from.
export default async function PortalPage() {
  const { supabase } = await requireAdmin();
  const [{ data: chars }, { data: clips }] = await Promise.all([
    supabase.from("characters").select("*").order("name"),
    supabase.from("clips").select("character_id, emotion"),
  ]);
  const characters = (chars ?? []) as Character[];
  const counts = new Map<string, Map<string, number>>();
  for (const c of clips ?? []) {
    const m = counts.get(c.character_id) ?? new Map<string, number>();
    m.set(c.emotion, (m.get(c.emotion) ?? 0) + 1);
    counts.set(c.character_id, m);
  }

  return (
    <>
      <Header active="portal" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Portal Creation</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Characters and emotion clips</h1>
          <p className="section-blurb">
            Short clips cut from videos, filed by character and emotion. When Claude makes a long video it pulls the clips it needs
            (crying, celebrating, thinking…) from here.
          </p>
        </div>

        <section className="studio-app embedded solo" aria-label="Chat with Claude about the clip library">
          <ClaudeChat mode="portal" />
        </section>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Characters</span><b>{characters.length}</b></div>
          <div className="panel stat"><span className="muted small">Clips</span><b>{clips?.length ?? 0}</b></div>
          <div className="panel stat"><span className="muted small">Emotions used</span><b>{new Set((clips ?? []).map((c) => c.emotion)).size}</b></div>
        </div>

        <section className="row" aria-labelledby="h-chars">
          <div className="row-head"><h2 id="h-chars">Characters</h2></div>
          {characters.length ? (
            <div className="char-grid">
              {characters.map((c) => {
                const m = counts.get(c.id) ?? new Map();
                const total = [...m.values()].reduce((s, n) => s + n, 0);
                const avatar = thumbnailUrl(c.avatar_path);
                return (
                  <Link className="char-card" href={`/portal/${c.id}`} key={c.id}>
                    <div className="char-avatar">{avatar ? <img src={avatar} alt="" loading="lazy" /> : null}</div>
                    <div className="char-meta">
                      <h3>{c.name}</h3>
                      <span className="muted small">{total} clip{total === 1 ? "" : "s"} · {m.size} emotion{m.size === 1 ? "" : "s"}</span>
                      <div className="char-chips">
                        {[...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, n]) => <span key={e} className="badge">{emotionLabel(e)} {n}</span>)}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="empty">No characters yet. Add one below, or have Claude cut a video for you.</p>
          )}
        </section>

        <section className="row grid-2" style={{ alignItems: "start" }}>
          <AddCharacterForm />
        </section>
      </main>
    </>
  );
}
