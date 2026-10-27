"use client";

import { useRef, useState } from "react";
import { createVideo } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import { createClient } from "@/lib/supabase/client";
import type { Category } from "@/lib/types";

const MAX_MB = 50;

type Item = {
  key: string; file: File; title: string; category: Category;
  status: "ready" | "uploading" | "done" | "skipped" | "error"; note?: string;
};

/** "TradeZara_Look-ahead_Bias.mp4" -> "Look Ahead Bias" */
export function titleFromFile(name: string) {
  let t = name.replace(/\.[a-z0-9]+$/i, "");
  t = t.replace(/^(TradeZara_|FVG_Academy_L?\d+_|FVG_Lesson\d+_|FVG_Types_(EP|Ep)?\d+_|FVG_L\d+_|Akane_L\d+_|Hina_L\d+_|Tokiko_L\d+_|Shion_L\d+_)/i, "");
  t = t.replace(/_(9x16|16x9|1080x1920|1920x1080|60fps|30fps|IG|HQ|VO|upload|Short|NewVoice|Documentary_Short|final|v\d+)(?=_|$)/gi, "");
  t = t.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/\b(\w)/g, (m) => m.toUpperCase()).replace(/\bVs\b/g, "vs").replace(/\b(Fvg|Atr|Vwap|Macd|Iv|Bpr|Bos|Ict|Mss|Ptj|Ftmo)\b/gi, (m) => m.toUpperCase());
  return t || name;
}

export function guessCategory(name: string): Category {
  if (/David_Tepper|Ray_?Dalio|Ken_Griffin|Jim_?Simons|Bill_Ackman|PTJ|Paul_Tudor/i.test(name)) return "traders";
  if (/FVG|Akane|Hina|Tokiko|Shion|ICT_|Breakaway/i.test(name)) return "anime";
  if (/Idea_To_Live|FTMO|Roast|Revenge_Trading|Future_of_Trading/i.test(name)) return "tradezara";
  return "pro";
}

/** Grabs a frame ~1s in as a JPEG thumbnail. */
function frameThumb(file: File): Promise<{ blob: Blob | null; seconds: number | null }> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "metadata"; v.playsInline = true;
    const url = URL.createObjectURL(file);
    const done = (blob: Blob | null) => { URL.revokeObjectURL(url); resolve({ blob, seconds: Math.round(v.duration) || null }); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      const scale = Math.min(1, 720 / (v.videoWidth || 720));
      c.width = Math.round((v.videoWidth || 720) * scale); c.height = Math.round((v.videoHeight || 1280) * scale);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/jpeg", 0.82);
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

const safe = (s: string) => s.toLowerCase().replace(/[^a-z0-9.\-]+/g, "-").slice(-80);

export default function BulkUploadForm({ existingTitles }: { existingTitles: string[] }) {
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const existing = new Set(existingTitles.map((t) => t.toLowerCase()));

  function add(files: FileList | File[]) {
    const list = [...files].filter((f) => f.type.startsWith("video/") || /\.(mp4|mov)$/i.test(f.name));
    setItems((cur) => {
      const have = new Set(cur.map((i) => i.key));
      const next = list
        .map((file) => ({ key: `${file.name}-${file.size}`, file }))
        .filter((x) => !have.has(x.key))
        .map(({ key, file }): Item => {
          const title = titleFromFile(file.name);
          const tooBig = file.size > MAX_MB * 1024 * 1024;
          const dupe = existing.has(title.toLowerCase());
          return {
            key, file, title, category: guessCategory(file.name),
            status: tooBig || dupe ? "skipped" : "ready",
            note: tooBig ? `Over ${MAX_MB} MB` : dupe ? "Already in catalog" : undefined,
          };
        });
      return [...cur, ...next];
    });
  }

  const patch = (key: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)));

  async function uploadAll() {
    setRunning(true);
    const supabase = createClient();
    for (const it of items) {
      if (it.status !== "ready" && it.status !== "error") continue;
      patch(it.key, { status: "uploading", note: "Uploading…" });
      try {
        const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const videoPath = `${it.category}/${stamp}-${safe(it.file.name)}`;
        const up = await supabase.storage.from("videos").upload(videoPath, it.file, { contentType: it.file.type || "video/mp4" });
        if (up.error) throw new Error(up.error.message);

        const { blob, seconds } = await frameThumb(it.file);
        let thumbPath: string | null = null;
        if (blob) {
          thumbPath = `${stamp}-${safe(it.file.name.replace(/\.[a-z0-9]+$/i, ""))}.jpg`;
          const t = await supabase.storage.from("thumbnails").upload(thumbPath, blob, { contentType: "image/jpeg" });
          if (t.error) thumbPath = null;
        }

        const r = await createVideo({
          title: it.title, description: "", caption: `${it.title}, explained in under a minute. Save this for later.`,
          hashtags: "", category: it.category, language: "English",
          video_path: videoPath, thumbnail_path: thumbPath, duration_seconds: seconds,
        });
        if (!r.ok) { await supabase.storage.from("videos").remove([videoPath]); throw new Error(r.message); }
        patch(it.key, { status: "done", note: "Added" });
      } catch (e) {
        patch(it.key, { status: "error", note: (e as Error).message });
      }
    }
    setRunning(false);
  }

  const counts = {
    ready: items.filter((i) => i.status === "ready" || i.status === "error").length,
    done: items.filter((i) => i.status === "done").length,
  };

  return (
    <div className="panel stack" style={{ maxWidth: 980 }}>
      <div>
        <h2 style={{ fontSize: "1.3rem" }}>Bulk upload</h2>
        <p className="muted small" style={{ marginTop: 4 }}>
          Drop many videos at once. Titles and content style are filled in from the file names (you can change them), and a thumbnail is taken from each video. Max {MAX_MB} MB per file.
        </p>
      </div>

      <div
        className={`dropzone ${drag ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
      >
        <strong>Drop videos here</strong>
        <span className="muted small">or click to choose files</span>
        <input ref={inputRef} type="file" accept="video/*" multiple hidden aria-label="Choose videos" onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
      </div>

      {items.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>File</th><th>Title</th><th>Style</th><th>Size</th><th>Status</th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.key}>
                    <td className="muted small" style={{ maxWidth: 220, wordBreak: "break-all" }}>{it.file.name}</td>
                    <td><input className="input" value={it.title} disabled={running || it.status === "done"} onChange={(e) => patch(it.key, { title: e.target.value })} style={{ minWidth: 200, padding: "6px 8px" }} aria-label={`Title for ${it.file.name}`} /></td>
                    <td>
                      <select className="select" value={it.category} disabled={running || it.status === "done"} onChange={(e) => patch(it.key, { category: e.target.value as Category })} style={{ padding: "6px 8px" }} aria-label={`Style for ${it.file.name}`}>
                        {LANES.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                      </select>
                    </td>
                    <td className="small">{(it.file.size / 1048576).toFixed(1)} MB</td>
                    <td>
                      <span className={`badge ${it.status === "done" ? "green" : it.status === "error" ? "red" : it.status === "skipped" ? "amber" : it.status === "uploading" ? "violet" : ""}`}>{it.status}</span>
                      {it.note && <div className="muted small" style={{ marginTop: 4, maxWidth: 220 }}>{it.note}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions" style={{ alignItems: "center" }}>
            <button className="btn btn-cta" disabled={running || counts.ready === 0} onClick={uploadAll}>
              {running ? `Uploading… ${counts.done}/${counts.done + counts.ready}` : `Upload ${counts.ready} video${counts.ready === 1 ? "" : "s"}`}
            </button>
            {!running && <button className="btn btn-ghost btn-sm" onClick={() => setItems((cur) => cur.filter((i) => i.status !== "done"))}>Clear finished</button>}
            <span className="muted small">{counts.done} added</span>
          </div>
        </>
      )}
    </div>
  );
}
