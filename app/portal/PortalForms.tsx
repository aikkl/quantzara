"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createCharacter, createClip, deleteCharacter, deleteClip } from "@/app/actions";
import { EMOTIONS, emotionLabel } from "@/lib/emotions";
import { frameThumb, safeName, stamp } from "@/lib/media-client";
import type { Clip } from "@/lib/types";
import { uploadMedia } from "@/lib/upload-client";

export function AddCharacterForm() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const img = f.get("avatar") as File | null;
    if (!name) return setMsg({ ok: false, text: "Give the character a name." });
    setBusy(true);
    setMsg(null);
    let avatarPath: string | null = null;
    if (img && img.size) {
      avatarPath = `avatars/${stamp()}-${safeName(name)}.${(img.name.split(".").pop() || "jpg").toLowerCase()}`;
      const err = await uploadMedia("thumbnails", avatarPath, img, img.type || "image/jpeg");
      if (err) { setBusy(false); return setMsg({ ok: false, text: err }); }
    }
    const r = await createCharacter({ name, description: String(f.get("description") ?? "").trim(), avatar_path: avatarPath });
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) { ref.current?.reset(); router.refresh(); }
  }

  return (
    <form ref={ref} className="panel stack" onSubmit={onSubmit}>
      <h2 style={{ fontSize: "1.2rem" }}>Add a character</h2>
      <div className="field"><label htmlFor="c-name">Name</label><input className="input" id="c-name" name="name" required placeholder="Character 1 (young trader, black hoodie)" /></div>
      <div className="field"><label htmlFor="c-desc">Description</label><input className="input" id="c-desc" name="description" placeholder="Who they are and what they look like" /></div>
      <div className="field"><label htmlFor="c-img">Screenshot of the character</label><input className="input" id="c-img" name="avatar" type="file" accept="image/*" /></div>
      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" disabled={busy}>{busy ? "Adding…" : "Add character"}</button>
    </form>
  );
}

// Upload several clips at once for one character and emotion.
export function AddClipsForm({ characterId }: { characterId: string }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const files = (f.getAll("clips") as File[]).filter((x) => x.size);
    const emotion = String(f.get("emotion_custom") || f.get("emotion") || "").trim().toLowerCase();
    if (!files.length) return setMsg({ ok: false, text: "Choose one or more clips." });
    if (!emotion) return setMsg({ ok: false, text: "Pick an emotion." });
    setMsg(null);
    let added = 0;
    for (const [i, file] of files.entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const base = `clips/${characterId}/${stamp()}-${safeName(file.name.replace(/\.[^.]+$/, ""))}`;
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
      const err = await uploadMedia("videos", `${base}.${ext}`, file, file.type || "video/mp4");
      if (err) { setMsg({ ok: false, text: `${file.name}: ${err}` }); continue; }
      const t = await frameThumb(file, 0.5);
      let thumb: string | null = null;
      if (t.blob && !(await uploadMedia("thumbnails", `${base}.jpg`, t.blob, "image/jpeg"))) thumb = `${base}.jpg`;
      const r = await createClip({
        character_id: characterId, emotion, tags: String(f.get("tags") ?? "").trim(), description: "",
        video_path: `${base}.${ext}`, thumbnail_path: thumb, duration_seconds: t.seconds, source: String(f.get("source") ?? "").trim() || file.name,
      });
      if (r.ok) added++;
      else setMsg({ ok: false, text: r.message });
    }
    setBusy(null);
    if (added) { setMsg({ ok: true, text: `Added ${added} clip${added === 1 ? "" : "s"}.` }); ref.current?.reset(); router.refresh(); }
  }

  return (
    <form ref={ref} className="panel stack" onSubmit={onSubmit} style={{ maxWidth: 760 }}>
      <h2 style={{ fontSize: "1.2rem" }}>Add clips</h2>
      <div className="field"><label htmlFor="cl-files">Clips</label><input className="input" id="cl-files" name="clips" type="file" accept="video/*" multiple /></div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="cl-emo">Emotion</label>
          <select className="select" id="cl-emo" name="emotion" defaultValue="happy">
            {EMOTIONS.map((e) => <option key={e} value={e}>{emotionLabel(e)}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="cl-custom">…or another emotion</label><input className="input" id="cl-custom" name="emotion_custom" placeholder="e.g. betrayed" /></div>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="cl-tags">Tags</label><input className="input" id="cl-tags" name="tags" placeholder="night, city, close-up" /></div>
        <div className="field"><label htmlFor="cl-src">Source</label><input className="input" id="cl-src" name="source" placeholder="Where these were cut from" /></div>
      </div>
      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" disabled={!!busy}>{busy ?? "Upload clips"}</button>
    </form>
  );
}

export function ClipTile({ clip, src, poster }: { clip: Clip; src: string; poster: string | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="clip-tile" onMouseEnter={() => ref.current?.play().catch(() => {})} onMouseLeave={() => { if (ref.current) { ref.current.pause(); ref.current.currentTime = 0; } }}>
      <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload="none" />
      <div className="clip-meta">
        <span title={clip.tags}>{clip.tags || clip.source || "clip"}</span>
        <span>{clip.duration_seconds ? `${Number(clip.duration_seconds).toFixed(1)}s` : ""}</span>
      </div>
      <button
        className="btn btn-danger btn-sm clip-del"
        disabled={pending}
        aria-label="Delete clip"
        onClick={() => { if (confirm("Delete this clip?")) start(async () => { await deleteClip(clip.id); router.refresh(); }); }}
      >
        ×
      </button>
    </div>
  );
}

export function DeleteCharacterButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <p style={{ margin: "24px 0 40px" }}>
      <button
        className="btn-link danger"
        disabled={pending}
        onClick={() => {
          if (!confirm("Delete this character and all their clips? This can't be undone.")) return;
          start(async () => { const r = await deleteCharacter(id); if (r.ok) router.push("/portal"); });
        }}
      >
        {pending ? "Deleting…" : "Delete character"}
      </button>
    </p>
  );
}
