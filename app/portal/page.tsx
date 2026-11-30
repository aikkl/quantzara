import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import Header from "@/components/Header";
import { emotionLabel } from "@/lib/emotions";
import { thumbnailUrl } from "@/lib/lanes";
import { studioConfigured } from "@/lib/studio/agent";
import type { StudioJob } from "@/lib/studio/jobs";
import { requireAdmin } from "@/lib/supabase/server";
import type { Character } from "@/lib/types";
import { NewChat, StudioChat } from "../studio/StudioClient";
import { AddCharacterForm } from "./PortalForms";
import "../studio/studio.css";
import "./portal.css";

const DOT: Record<StudioJob["status"], string> = {
  starting: "violet", running: "violet", waiting: "green", finishing: "violet", done: "green", error: "red", stopped: "",
};

const DISSECT_PROMPT = `Use the QuantZara connector. I'm attaching a video. Cut it into scenes and file every usable scene in Portal Creation:
1. Find the cuts (e.g. ffmpeg scene detection) and split the video into one clip per scene. Skip title cards, black frames and clips under 1 second.
2. For each clip, decide who is on screen and what emotion they show (call list_characters first and reuse existing characters; the emotion list is in find_clips).
3. For a new person, call add_character with a short description and upload one clear screenshot of their face as the avatar.
4. Upload each clip with start_clip_upload, then finish_clip_upload with the character, emotion, a few tags (setting, action) and the source video name.
5. When done, tell me how many clips you added per character and emotion.`;

// Portal Creation: a library of short clips per character and emotion that Claude builds videos from.
export default async function PortalPage({ searchParams }: { searchParams: Promise<{ chat?: string }> }) {
  const { supabase } = await requireAdmin();
  const selected = (await searchParams).chat;
  const [{ data: chars }, { data: clips }, { data: jobs }] = await Promise.all([
    supabase.from("characters").select("*").order("name"),
    supabase.from("clips").select("character_id, emotion"),
    supabase.from("studio_jobs").select("*").like("output_path", "portal/%").order("created_at", { ascending: false }).limit(30),
  ]);
  const chats = (jobs ?? []) as StudioJob[];
  const chat = chats.find((j) => j.id === selected);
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

        <section className="studio-app embedded" aria-label="Chat with Claude about the clip library">
          <aside className="chat-list" aria-label="Library chats">
            <Link className="new-chat" href="/portal" scroll={false}>＋ New chat</Link>
            {chats.map((j) => (
              <Link key={j.id} className={`chat-item ${chat?.id === j.id ? "on" : ""}`} href={`/portal?chat=${j.id}`} scroll={false}>
                <span className={`dot ${DOT[j.status]}`} aria-hidden="true" />
                <span className="chat-item-title">{j.title}</span>
              </Link>
            ))}
          </aside>
          {chat ? <StudioChat key={chat.id} initialJob={chat} mode="portal" /> : <NewChat mode="portal" disabled={!studioConfigured()} />}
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
          <div className="panel stack">
            <div className="row-head" style={{ margin: 0 }}>
              <h2 style={{ fontSize: "1.2rem" }}>Or use your claude.ai chat</h2>
              <CopyButton text={DISSECT_PROMPT} label="Copy prompt" />
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              No API cost on your plan: in a Claude chat with the QuantZara connector on, attach the video and paste this. Claude cuts it into scenes, sorts them by
              character and emotion, adds new characters with a screenshot, and uploads the clips here.
            </p>
            <pre className="process">{DISSECT_PROMPT}</pre>
          </div>
        </section>
      </main>
    </>
  );
}
