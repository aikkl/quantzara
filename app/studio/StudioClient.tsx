"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createStudioJob, sendStudioMessage, setupStudio, stopStudioJob } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import { safeName } from "@/lib/media-client";
import { STUDIO_EFFORTS, STUDIO_MODELS } from "@/lib/studio/config";
import type { StudioInput, StudioJob, StudioMessage } from "@/lib/studio/jobs";
import type { Category } from "@/lib/types";
import { uploadMedia } from "@/lib/upload-client";

const money = (cents: number | null) => (cents == null ? "-" : `$${(cents / 100).toFixed(2)}`);
const kindOf = (f: File): StudioInput["kind"] =>
  f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : f.type.startsWith("image/") ? "image"
    : /\.(txt|md|srt|docx?)$/i.test(f.name) ? "script" : "other";

export function SetupButton({ keySet }: { keySet: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!keySet) return <span className="badge amber">Add ANTHROPIC_API_KEY in Vercel to turn the Studio on</span>;
  return (
    <div className="stack" style={{ gap: 4, justifyItems: "end" }}>
      <button className="btn btn-cta" disabled={pending} onClick={() => start(async () => { const r = await setupStudio(); setMsg(r.message); if (r.ok) router.refresh(); })}>
        {pending ? "Setting up…" : "Set up Claude studio"}
      </button>
      {msg && <span className="small muted">{msg}</span>}
    </div>
  );
}

export function NewJobForm({ kits, disabled }: { kits: { id: string; title: string; category: string }[]; disabled: boolean }) {
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("traders");
  const [model, setModel] = useState<string>("claude-opus-5-5");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const files = [...(f.getAll("footage") as File[]), ...(f.getAll("narration") as File[]), ...(f.getAll("extras") as File[])].filter((x) => x.size);
    setMsg(null);
    if (!get("title")) return setMsg("Give the video a title.");
    const inputs: StudioInput[] = [];
    try {
      for (const [i, file] of files.entries()) {
        setBusy(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
        const path = `studio/${id}/inputs/${safeName(file.name)}`;
        const err = await uploadMedia("videos", path, file, file.type || "application/octet-stream");
        if (err) throw new Error(`${file.name}: ${err}`);
        inputs.push({ name: safeName(file.name), path, kind: kindOf(file) });
      }
      const script = get("script");
      if (script) {
        const path = `studio/${id}/inputs/script.txt`;
        const err = await uploadMedia("videos", path, new Blob([script], { type: "text/plain" }), "text/plain");
        if (err) throw new Error(`script: ${err}`);
        inputs.push({ name: "script.txt", path, kind: "script" });
      }
      setBusy("Starting Claude…");
      const r = await createStudioJob({
        id, title: get("title"), category, kit_id: get("kit_id") || null, model, effort: get("effort"),
        instructions: get("instructions"), inputs, budget_dollars: Number(get("budget")) || 20, publish: f.get("publish") === "on",
      });
      setBusy(null);
      if (r.id) router.push(`/studio?job=${r.id}`);
      if (!r.ok) setMsg(r.message);
    } catch (err) {
      setBusy(null);
      setMsg((err as Error).message);
    }
  }

  const modelNote = STUDIO_MODELS.find((m) => m.id === model)?.note;
  const styleKits = kits.filter((k) => k.category === category);

  return (
    <form className="panel stack" onSubmit={onSubmit}>
      <h2 style={{ fontSize: "1.3rem" }}>New video</h2>
      <div className="grid-2">
        <div className="field"><label htmlFor="s-title">Title</label><input className="input" id="s-title" name="title" required placeholder="Ross Cameron: From $583 to $10 Million" /></div>
        <div className="field">
          <label htmlFor="s-cat">Style</label>
          <select className="select" id="s-cat" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {LANES.map((l) => <option key={l.id} value={l.id}>{l.title} ({l.kicker})</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="s-kit">Creation kit to follow</label>
        <select className="select" id="s-kit" name="kit_id" defaultValue={styleKits[0]?.id ?? ""}>
          <option value="">None</option>
          {styleKits.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
          {kits.filter((k) => k.category !== category).map((k) => <option key={k.id} value={k.id}>{k.title} (other style)</option>)}
        </select>
      </div>
      <div className="grid-2">
        <div className="field"><label htmlFor="s-foot">Footage (videos, clips)</label><input className="input" id="s-foot" name="footage" type="file" accept="video/*" multiple /></div>
        <div className="field"><label htmlFor="s-narr">Narration audio</label><input className="input" id="s-narr" name="narration" type="file" accept="audio/*" /></div>
      </div>
      <div className="field"><label htmlFor="s-extra">Other files (photos, music, script file, zip)</label><input className="input" id="s-extra" name="extras" type="file" multiple /></div>
      <div className="field"><label htmlFor="s-script">Script (paste, optional)</label><textarea className="textarea" id="s-script" name="script" rows={4} placeholder="Paste the script if there's no narration yet, or so Claude can time the edit to it." /></div>
      <div className="field"><label htmlFor="s-ins">What you want</label><textarea className="textarea" id="s-ins" name="instructions" rows={4} placeholder="10-minute biography in the Billionaire Bears style, 16:9, music under the voice, title cards for years and money…" /></div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="s-model">Model</label>
          <select className="select" id="s-model" value={model} onChange={(e) => setModel(e.target.value)}>
            {STUDIO_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          {modelNote && <span className="muted small">{modelNote}</span>}
        </div>
        <div className="field">
          <label htmlFor="s-effort">Effort</label>
          <select className="select" id="s-effort" name="effort" defaultValue="xhigh">
            {STUDIO_EFFORTS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
          <span className="muted small">Higher effort thinks longer and costs more.</span>
        </div>
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="s-budget">Spending cap for this video (USD)</label>
          <input className="input" id="s-budget" name="budget" type="number" min={1} max={200} step={1} defaultValue={20} />
          <span className="muted small">Claude stops if it reaches this, so a job can never run up a surprise bill.</span>
        </div>
        <label className="small" style={{ display: "flex", gap: 8, alignItems: "center", alignSelf: "center" }}>
          <input type="checkbox" name="publish" defaultChecked /> Put the finished video straight into the catalog
        </label>
      </div>
      {msg && <p className="form-msg error" role="status">{msg}</p>}
      <button className="btn btn-cta" disabled={disabled || !!busy}>{busy ?? "Make the video"}</button>
      {disabled && <p className="muted small" style={{ margin: 0 }}>The Studio needs an Anthropic API key first.</p>}
    </form>
  );
}

const STATUS_LABEL: Record<StudioJob["status"], string> = {
  starting: "Starting", running: "Claude is working", waiting: "Waiting for you", finishing: "Saving",
  done: "Done", error: "Error", stopped: "Stopped",
};

export function StudioChat({ initialJob }: { initialJob: StudioJob }) {
  const router = useRouter();
  const [job, setJob] = useState(initialJob);
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const final = job.status === "done" || job.status === "error" || job.status === "stopped";

  useEffect(() => {
    let alive = true;
    let timer: number;
    const load = async () => {
      const r = await fetch(`/api/studio/${initialJob.id}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (!alive || !r) return;
      if (r.job) setJob(r.job);
      if (r.messages) setMessages(r.messages);
      setErr(r.error ?? null);
      const done = r.job && ["done", "error", "stopped"].includes(r.job.status);
      if (!done) timer = window.setTimeout(load, r.job?.status === "waiting" ? 15000 : 6000);
      else router.refresh();
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [initialJob.id, router]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  const steps = messages.filter((m) => m.role === "step");
  const shown = messages.filter((m) => m.role !== "step" || showSteps);
  const modelLabel = STUDIO_MODELS.find((m) => m.id === job.model)?.label ?? job.model;
  const effortLabel = STUDIO_EFFORTS.find((e) => e.id === job.effort)?.label ?? job.effort;

  return (
    <div className="panel stack studio-chat">
      <div className="studio-chat-head">
        <div>
          <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{job.title}</h2>
          <span className="muted small">{modelLabel} · {effortLabel} effort · cost {money(job.cost_cents)} of {money(job.budget_cents)} cap</span>
        </div>
        <span className={`badge ${job.status === "done" ? "green" : job.status === "error" ? "red" : job.status === "waiting" ? "amber" : "violet"}`}>
          {!final && job.status !== "waiting" && <span className="studio-dot" aria-hidden="true" />} {STATUS_LABEL[job.status]}
        </span>
      </div>

      {job.status === "done" && job.video_id && (
        <div className="studio-done">
          <strong>✓ Video saved{job.publish ? " to the catalog" : " (hidden from distributors)"}</strong>
          <Link className="btn btn-cta btn-sm" href={`/catalog/${job.video_id}`}>Open it</Link>
        </div>
      )}
      {job.error && <p className="form-msg error" role="status">{job.error}</p>}
      {err && <p className="form-msg error" role="status">{err}</p>}

      {steps.length > 0 && (
        <button type="button" className="btn-link" onClick={() => setShowSteps((s) => !s)}>
          {showSteps ? "Hide" : "Show"} Claude&apos;s {steps.length} step{steps.length === 1 ? "" : "s"}
        </button>
      )}
      <div className="studio-log" aria-live="polite">
        {shown.length === 0 && <p className="muted small">Claude is getting the sandbox ready and downloading your files…</p>}
        {shown.map((m) => (
          <div key={m.id} className={`studio-msg ${m.role}`}>
            {m.role === "step" ? <code>{m.text}</code> : <p>{m.text}</p>}
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {!final && (
        <form
          className="studio-input"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text;
            if (!t.trim()) return;
            start(async () => {
              const r = await sendStudioMessage(job.id, t);
              if (r.ok) { setText(""); setJob((j) => ({ ...j, status: "running" })); } else setErr(r.message);
            });
          }}
        >
          <textarea className="textarea" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tell Claude what to change, or answer its question…" aria-label="Message to Claude" />
          <div className="actions">
            <button className="btn btn-cta btn-sm" disabled={pending || !text.trim()}>{pending ? "Sending…" : "Send"}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => { if (confirm("Stop this job?")) start(async () => { await stopStudioJob(job.id); setJob((j) => ({ ...j, status: "stopped" })); }); }}>Stop</button>
          </div>
        </form>
      )}
      {job.session_id && (
        <a className="muted small" href={`https://platform.claude.com/workspaces/default/sessions/${job.session_id}`} target="_blank" rel="noopener noreferrer">
          Watch every step in the Anthropic Console ↗
        </a>
      )}
    </div>
  );
}
