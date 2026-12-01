"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createTrack, deleteTrack } from "@/app/actions";
import { safeName, stamp } from "@/lib/media-client";
import { MOODS } from "@/lib/music";
import { uploadMedia } from "@/lib/upload-client";

/** Length of an audio file in whole seconds, or null if the browser can't read it. */
function audioSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => { URL.revokeObjectURL(url); resolve(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? Math.round(a.duration) : null);
    a.onerror = () => done(null);
    a.src = url;
  });
}

type Detail = {
  title: string; artist: string; mood: string; genre: string; duration_seconds: number | null;
  source: string; source_url: string; license: string; license_url: string; credit: string;
};

/** "Epic_Games-Ahjay.mp3" -> "Epic Games Ahjay" */
const titleFromFile = (name: string) =>
  name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b(\w)/g, (m) => m.toUpperCase()) || name;

// Upload several tracks at once into one mood.
export function AddTracksForm() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const files = (f.getAll("tracks") as File[]).filter((x) => x.size && !x.name.endsWith(".json"));
    const formMood = String(f.get("mood_custom") || f.get("mood") || "").trim().toLowerCase();
    const text = (k: string) => String(f.get(k) ?? "").trim();
    if (!files.length) return setMsg({ ok: false, text: "Choose one or more audio files." });
    if (!formMood) return setMsg({ ok: false, text: "Pick a mood." });

    // Optional manifest.json: a list of { file, title, artist, mood, genre, ... }, matched to the audio by file name.
    const manifestFile = f.get("manifest") as File | null;
    const details = new Map<string, Partial<Detail>>();
    if (manifestFile?.size) {
      try {
        for (const d of JSON.parse(await manifestFile.text()) as (Partial<Detail> & { file?: string })[]) {
          if (d.file) details.set(d.file.split("/").pop()!, d);
        }
      } catch {
        return setMsg({ ok: false, text: "The manifest isn't valid JSON." });
      }
    }

    setMsg(null);
    let added = 0;
    for (const [i, file] of files.entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const d = details.get(file.name) ?? {};
      const mood = (d.mood || formMood).toLowerCase();
      const ext = (file.name.split(".").pop() || "mp3").toLowerCase();
      const path = `music/${safeName(mood)}/${stamp()}-${safeName(file.name.replace(/\.[^.]+$/, ""))}.${ext}`;
      const err = await uploadMedia("videos", path, file, file.type || "audio/mpeg");
      if (err) { setMsg({ ok: false, text: `${file.name}: ${err}` }); continue; }
      const title = d.title || titleFromFile(file.name);
      const credit = d.credit ?? text("credit").replaceAll("{title}", title);
      const r = await createTrack({
        title, artist: d.artist ?? text("artist"), mood, genre: d.genre ?? "",
        duration_seconds: d.duration_seconds ?? (await audioSeconds(file)), audio_path: path,
        source: d.source ?? text("source"), source_url: d.source_url ?? "", license: d.license ?? text("license"),
        license_url: d.license_url ?? "", credit,
      });
      if (r.ok) added++;
      else setMsg({ ok: false, text: r.message });
    }
    setBusy(null);
    if (added) { setMsg({ ok: true, text: `Added ${added} track${added === 1 ? "" : "s"}.` }); ref.current?.reset(); router.refresh(); }
  }

  return (
    <form ref={ref} className="panel stack" onSubmit={onSubmit} style={{ maxWidth: 760 }}>
      <h2 style={{ fontSize: "1.2rem" }}>Add tracks</h2>
      <p className="muted small" style={{ margin: 0 }}>Only add music you're allowed to use in videos (free license, or one you bought). Titles come from the file names.</p>
      <div className="field"><label htmlFor="m-files">Audio files</label><input className="input" id="m-files" name="tracks" type="file" accept="audio/*" multiple /></div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="m-mood">Mood</label>
          <select className="select" id="m-mood" name="mood" defaultValue="hype">
            {MOODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="m-custom">…or another mood</label><input className="input" id="m-custom" name="mood_custom" placeholder="e.g. anime" /></div>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="m-artist">Artist</label><input className="input" id="m-artist" name="artist" /></div>
        <div className="field"><label htmlFor="m-src">Source</label><input className="input" id="m-src" name="source" placeholder="e.g. Mixkit, Pixabay" /></div>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="m-lic">License</label><input className="input" id="m-lic" name="license" placeholder="e.g. CC BY 4.0" /></div>
        <div className="field"><label htmlFor="m-credit">Credit line (if the license needs one)</label><input className="input" id="m-credit" name="credit" placeholder={'"{title}" by Artist, CC BY 4.0'} /></div>
      </div>
      <div className="field">
        <label htmlFor="m-manifest">Track details (optional manifest.json)</label>
        <input className="input" id="m-manifest" name="manifest" type="file" accept="application/json,.json" />
        <span className="muted small">A list of tracks with file, title, artist, mood, license and credit. Each file gets its own details, and those override the fields above.</span>
      </div>
      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" disabled={!!busy}>{busy ?? "Upload tracks"}</button>
    </form>
  );
}

export function CopyCredit({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn-link"
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
    >
      {copied ? "Copied" : "Copy credit"}
    </button>
  );
}

export function DeleteTrackButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="btn-link danger"
      type="button"
      disabled={pending}
      aria-label={`Delete ${title}`}
      onClick={() => { if (confirm(`Delete "${title}"?`)) start(async () => { await deleteTrack(id); router.refresh(); }); }}
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
