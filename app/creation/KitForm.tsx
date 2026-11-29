"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createKit, deleteKit } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import { cutVoiceSample, frameThumb, safeName, stamp } from "@/lib/media-client";
import type { Category } from "@/lib/types";
import { uploadMedia } from "@/lib/upload-client";

const PROCESS_TEMPLATE = `1. Reference: which video's style this copies, and what to copy (pace, title cards, music).
2. Research: where the facts, photos and records came from.
3. Script: structure (hook -> origin -> struggle -> breakthrough -> lessons).
4. Narration: ElevenLabs voice and settings, made in sections.
5. Edit: b-roll per line (emotion clips from Portal Creation), title cards, real photos.
6. Music and mix: track, ducking, loudness.
7. Export: resolution, frame rate, format.`;

// New kit: files go to Cloudflare R2, details to the database. The voice sample can be cut from the narration here.
export default function KitForm() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [sample, setSample] = useState<Blob | null>(null);

  async function makeSample() {
    const f = ref.current ? new FormData(ref.current) : null;
    const src = (f?.get("narration") as File | null) ?? null;
    const start = Number(f?.get("sample_start") || 0);
    if (!src || !src.size) return setMsg({ ok: false, text: "Choose the narration (or the finished video) to cut the sample from." });
    setBusy("Cutting 15 seconds…");
    try {
      const blob = await cutVoiceSample(src, start);
      setSample(blob);
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      setMsg(null);
    } catch {
      setMsg({ ok: false, text: "Couldn't read audio from that file. Try the narration MP3." });
    }
    setBusy(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const file = (k: string) => { const x = f.get(k) as File | null; return x && x.size ? x : null; };
    const zip = file("zip"), video = file("video"), sampleFile = file("sample");
    setMsg(null);
    if (!get("title")) return setMsg({ ok: false, text: "Give the kit a title." });

    const base = `kits/${stamp()}-${safeName(get("title"))}`;
    let zipPath: string | null = null, videoPath: string | null = null, samplePath: string | null = null, thumbPath: string | null = null;
    let seconds: number | null = null;
    const put = async (label: string, bucket: "videos" | "thumbnails", path: string, blob: Blob, type: string) => {
      setBusy(`Uploading ${label}…`);
      const err = await uploadMedia(bucket, path, blob, type);
      if (err) throw new Error(`${label}: ${err}`);
      return path;
    };

    try {
      if (zip) zipPath = await put("kit zip", "videos", `${base}/${safeName(zip.name)}`, zip, zip.type || "application/zip");
      if (video) {
        const t = await frameThumb(video, 10);
        seconds = t.seconds;
        videoPath = await put("finished video", "videos", `${base}/${safeName(video.name)}`, video, video.type || "video/mp4");
        if (t.blob) thumbPath = await put("thumbnail", "thumbnails", `${base.replace("kits/", "kits-")}.jpg`, t.blob, "image/jpeg");
      }
      const voice = sampleFile ?? sample;
      if (voice) {
        const ext = sampleFile ? (sampleFile.name.split(".").pop() || "mp3").toLowerCase() : "wav";
        samplePath = await put("voice sample", "videos", `${base}/voice-sample-15s.${ext}`, voice, voice.type || (ext === "wav" ? "audio/wav" : "audio/mpeg"));
      }
      setBusy("Saving…");
      const r = await createKit({
        title: get("title"), category: get("category") as Category, summary: get("summary"), process: get("process"),
        voice_name: get("voice_name"), voice_settings: get("voice_settings"),
        zip_path: zipPath, voice_sample_path: samplePath, video_path: videoPath, thumbnail_path: thumbPath, duration_seconds: seconds,
      });
      setBusy(null);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok && r.id) router.push(`/creation/${r.id}`);
    } catch (err) {
      setBusy(null);
      setMsg({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <form ref={ref} className="panel stack" onSubmit={onSubmit} style={{ maxWidth: 860 }}>
      <div>
        <h2 style={{ fontSize: "1.3rem" }}>New creation kit</h2>
        <p className="muted small" style={{ marginTop: 4 }}>Add a finished video with everything needed to make another like it.</p>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="k-title">Title</label><input className="input" id="k-title" name="title" required placeholder="Steven Dux: The Penny Stock Assassin" /></div>
        <div className="field">
          <label htmlFor="k-cat">Style</label>
          <select className="select" id="k-cat" name="category" defaultValue="traders">
            {LANES.map((l) => <option key={l.id} value={l.id}>{l.num} · {l.title} ({l.kicker})</option>)}
          </select>
        </div>
      </div>
      <div className="field"><label htmlFor="k-sum">One-line summary</label><input className="input" id="k-sum" name="summary" placeholder="10-minute cinematic biography in the Billionaire Bears style" /></div>
      <div className="grid-2">
        <div className="field"><label htmlFor="k-voice">ElevenLabs voice</label><input className="input" id="k-voice" name="voice_name" placeholder="bill" /></div>
        <div className="field"><label htmlFor="k-vset">Voice settings</label><input className="input" id="k-vset" name="voice_settings" placeholder="Instant clone · stability 27 · similarity 75 · v4" /></div>
      </div>
      <div className="field">
        <label htmlFor="k-proc">How it was made (steps)</label>
        <textarea className="textarea" id="k-proc" name="process" rows={9} defaultValue={PROCESS_TEMPLATE} />
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="k-zip">Kit files (.zip)</label><input className="input" id="k-zip" name="zip" type="file" accept=".zip,application/zip" /></div>
        <div className="field"><label htmlFor="k-video">Finished video</label><input className="input" id="k-video" name="video" type="file" accept="video/*" /></div>
      </div>

      <fieldset className="panel stack" style={{ margin: 0 }}>
        <legend className="small" style={{ padding: "0 6px" }}>Voice sample for cloning (15 seconds)</legend>
        <div className="field"><label htmlFor="k-sample">Upload a sample…</label><input className="input" id="k-sample" name="sample" type="file" accept="audio/*" /></div>
        <p className="muted small" style={{ margin: 0 }}>…or cut one from the narration. Pick a stretch with continuous speech and no music.</p>
        <div className="grid-2">
          <div className="field"><label htmlFor="k-narr">Narration or video</label><input className="input" id="k-narr" name="narration" type="file" accept="audio/*,video/*" /></div>
          <div className="field"><label htmlFor="k-start">Start at (seconds)</label><input className="input" id="k-start" name="sample_start" type="number" min={0} step={0.5} defaultValue={60} /></div>
        </div>
        <div className="actions" style={{ alignItems: "center" }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={makeSample}>Cut 15 seconds</button>
          {preview && <audio src={preview} controls style={{ height: 34 }} />}
        </div>
      </fieldset>

      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" type="submit" disabled={!!busy}>{busy ?? "Save kit"}</button>
    </form>
  );
}

export function DeleteKitButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="btn-link danger"
      style={{ justifySelf: "start" }}
      disabled={pending}
      onClick={() => {
        if (!confirm("Delete this kit and its files? This can't be undone.")) return;
        start(async () => { const r = await deleteKit(id); if (r.ok) router.push("/creation"); });
      }}
    >
      {pending ? "Deleting…" : "Delete kit"}
    </button>
  );
}
