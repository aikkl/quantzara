"use client";

import { useRef, useState } from "react";
import { createVideo } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import { createClient } from "@/lib/supabase/client";
import type { Category } from "@/lib/types";

// Supabase free plan rejects single files over 50 MB; raise this if you're on Pro.
const MAX_MB = 50;

function videoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement("video");
    el.preload = "metadata";
    el.onloadedmetadata = () => { URL.revokeObjectURL(el.src); resolve(Math.round(el.duration) || null); };
    el.onerror = () => resolve(null);
    el.src = URL.createObjectURL(file);
  });
}

const safeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9.\-]+/g, "-").slice(-80);

export default function UploadVideoForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const video = f.get("video") as File | null;
    const thumb = f.get("thumbnail") as File | null;
    setMsg(null);

    if (!video || video.size === 0) return setMsg({ ok: false, text: "Choose a video file." });
    if (video.size > MAX_MB * 1024 * 1024) return setMsg({ ok: false, text: `That file is over ${MAX_MB} MB. Compress it or raise the Supabase upload limit.` });

    const supabase = createClient();
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const videoPath = `${get("category")}/${stamp}-${safeName(video.name)}`;

    setBusy("Uploading video…");
    const up = await supabase.storage.from("videos").upload(videoPath, video, { contentType: video.type || "video/mp4" });
    if (up.error) { setBusy(null); return setMsg({ ok: false, text: up.error.message }); }

    let thumbPath: string | null = null;
    if (thumb && thumb.size > 0) {
      setBusy("Uploading thumbnail…");
      thumbPath = `${stamp}-${safeName(thumb.name)}`;
      const t = await supabase.storage.from("thumbnails").upload(thumbPath, thumb, { contentType: thumb.type });
      if (t.error) thumbPath = null;
    }

    setBusy("Saving…");
    const r = await createVideo({
      title: get("title"),
      description: get("description"),
      caption: get("caption"),
      hashtags: get("hashtags"),
      category: get("category") as Category,
      language: get("language") || "English",
      video_path: videoPath,
      thumbnail_path: thumbPath,
      duration_seconds: await videoDuration(video),
    });
    setBusy(null);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) ref.current?.reset();
    else await supabase.storage.from("videos").remove([videoPath]);
  }

  return (
    <form ref={ref} className="panel stack" onSubmit={onSubmit} style={{ maxWidth: 760 }}>
      <div>
        <h2 style={{ fontSize: "1.3rem" }}>Add a video to the catalog</h2>
        <p className="muted small" style={{ marginTop: 4 }}>Approved distributors see it right away. Max {MAX_MB} MB per file.</p>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="title">Title</label><input className="input" id="title" name="title" required /></div>
        <div className="field">
          <label htmlFor="category">Content side</label>
          <select className="select" id="category" name="category" defaultValue="pro">
            {LANES.map((l) => <option key={l.id} value={l.id}>{l.num} · {l.title} ({l.kicker})</option>)}
          </select>
        </div>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="language">Language</label><input className="input" id="language" name="language" defaultValue="English" /></div>
        <div className="field"><label htmlFor="hashtags">Hashtags</label><input className="input" id="hashtags" name="hashtags" placeholder="#trading #futures #tradezara" /></div>
      </div>
      <div className="field"><label htmlFor="caption">Suggested caption</label><textarea className="textarea" id="caption" name="caption" /></div>
      <div className="field"><label htmlFor="description">Notes for distributors</label><textarea className="textarea" id="description" name="description" placeholder="Best platforms, posting tips, anything they should know" /></div>
      <div className="grid-2">
        <div className="field"><label htmlFor="video">Video file</label><input className="input" id="video" name="video" type="file" accept="video/*" required /></div>
        <div className="field"><label htmlFor="thumbnail">Thumbnail (optional)</label><input className="input" id="thumbnail" name="thumbnail" type="file" accept="image/*" /></div>
      </div>
      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" type="submit" disabled={!!busy}>{busy ?? "Add to catalog"}</button>
    </form>
  );
}
