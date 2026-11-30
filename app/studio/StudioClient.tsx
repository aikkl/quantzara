"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortalChat, createStudioJob, sendStudioMessage, setupStudio, stopStudioJob } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import { safeName } from "@/lib/media-client";
import { STUDIO_EFFORTS, STUDIO_MODELS } from "@/lib/studio/config";
import type { StudioInput, StudioJob, StudioMessage } from "@/lib/studio/jobs";
import type { Category } from "@/lib/types";
import { uploadMedia } from "@/lib/upload-client";

type Kit = { id: string; title: string; category: string };

const money = (cents: number | null) => (cents == null ? "$0.00" : `$${(cents / 100).toFixed(2)}`);
const kindOf = (f: File): StudioInput["kind"] =>
  f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : f.type.startsWith("image/") ? "image"
    : /\.(txt|md|srt|docx?)$/i.test(f.name) ? "script" : "other";

const SUGGESTIONS = [
  "Make a 10-minute biography of a famous trader in the Steven Dux style. Narration and footage attached.",
  "Turn this narration into a 30-second vertical short with captions and bold title cards.",
  "Make a 45-second TradeZara ad from these clips, with music under the voice.",
];

async function uploadAll(jobId: string, files: File[], onProgress: (t: string) => void): Promise<StudioInput[]> {
  const out: StudioInput[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(`Uploading ${i + 1}/${files.length}…`);
    const path = `studio/${jobId}/inputs/${Date.now().toString(36)}-${safeName(file.name)}`;
    const err = await uploadMedia("videos", path, file, file.type || "application/octet-stream");
    if (err) throw new Error(`${file.name}: ${err}`);
    out.push({ name: safeName(file.name), path, kind: kindOf(file) });
  }
  return out;
}

/** Message box with attachments, used for the first message and every follow-up. */
function Composer({ onSend, busy, placeholder, initialText, children }: {
  onSend: (text: string, files: File[]) => Promise<boolean>; busy: string | null; placeholder: string; initialText?: string; children?: React.ReactNode;
}) {
  const [text, setText] = useState(initialText ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  async function send() {
    if (busy || (!text.trim() && !files.length)) return;
    if (await onSend(text, files)) { setText(""); setFiles([]); }
  }

  return (
    <div
      className="composer"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); setFiles((f) => [...f, ...e.dataTransfer.files]); }}
    >
      {files.length > 0 && (
        <div className="composer-files">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="file-chip">
              {f.name} <small>{(f.size / 1048576).toFixed(1)} MB</small>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      )}
      <textarea
        ref={area}
        rows={2}
        value={text}
        placeholder={placeholder}
        aria-label="Message"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
      />
      <div className="composer-bar">
        <button type="button" className="icon-btn" aria-label="Attach files" title="Attach footage, narration, music, photos" onClick={() => input.current?.click()}>＋</button>
        <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) setFiles((f) => [...f, ...e.target.files!]); e.target.value = ""; }} />
        <div className="composer-opts">{children}</div>
        <button type="button" className="send-btn" disabled={!!busy || (!text.trim() && !files.length)} onClick={send} aria-label="Send">
          {busy ? <span className="small">{busy}</span> : "↑"}
        </button>
      </div>
    </div>
  );
}

export function SetupButton({ keySet }: { keySet: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!keySet) return <p className="studio-note">Add ANTHROPIC_API_KEY in Vercel to turn the Studio on.</p>;
  return (
    <p className="studio-note">
      <button className="btn btn-cta btn-sm" disabled={pending} onClick={() => start(async () => { const r = await setupStudio(); setMsg(r.message); if (r.ok) router.refresh(); })}>
        {pending ? "Setting up…" : "Set up Claude studio"}
      </button>{" "}
      {msg}
    </p>
  );
}

export type ChatMode = "video" | "portal";

const PORTAL_SUGGESTIONS = [
  "Cut this video into clips and file each one by character and emotion.",
  "Which characters do we have, and which emotions are missing clips?",
  "Find 5 clips of someone stressed or crying for a hard-times scene.",
];

const COPY: Record<ChatMode, { heading: string; blurb: string; placeholder: string; home: string }> = {
  video: {
    heading: "What video should we make?",
    blurb: "Attach footage, narration, music or a script with ＋, describe the video, and Claude makes it and puts it in your catalog.",
    placeholder: "Describe the video you want…",
    home: "/studio",
  },
  portal: {
    heading: "Ask Claude about your clip library",
    blurb: "Attach a video with ＋ and Claude cuts it into clips, sorts them by character and emotion, and files them here. Or ask what's in the library.",
    placeholder: "Attach a video to cut, or ask about the clips…",
    home: "/portal",
  },
};

/** Empty chat: pick options, type what you want, attach files, send. */
export function NewChat({ kits = [], disabled, mode = "video" }: { kits?: Kit[]; disabled: boolean; mode?: ChatMode }) {
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("traders");
  const [kit, setKit] = useState<string>(kits.find((k) => k.category === "traders")?.id ?? "");
  const [model, setModel] = useState<string>("claude-opus-5-5");
  const [effort, setEffort] = useState<string>(mode === "portal" ? "high" : "xhigh");
  const [budget, setBudget] = useState(mode === "portal" ? 10 : 20);
  const [publish, setPublish] = useState(true);
  const [draft, setDraft] = useState<string | null>(null);
  const copy = COPY[mode];

  async function send(text: string, files: File[]) {
    if (disabled) { setErr("This needs an Anthropic API key first."); return false; }
    setErr(null);
    try {
      const inputs = await uploadAll(id, files, setBusy);
      setBusy("Starting…");
      const firstLine = text.trim().split("\n")[0] || files[0]?.name || "New video";
      const r = mode === "portal"
        ? await createPortalChat({ id, model, effort, instructions: text.trim(), inputs, budget_dollars: budget })
        : await createStudioJob({
          id, title: firstLine.slice(0, 80), category, kit_id: kit || null, model, effort,
          instructions: text.trim(), inputs, budget_dollars: budget, publish,
        });
      setBusy(null);
      if (r.id) router.push(mode === "portal" ? `/portal?chat=${r.id}` : `/studio?job=${r.id}`, { scroll: false });
      if (!r.ok) { setErr(r.message); return false; }
      return true;
    } catch (e) {
      setBusy(null);
      setErr((e as Error).message);
      return false;
    }
  }

  return (
    <div className="chat-pane">
      <div className="chat-scroll chat-empty">
        <h1>{copy.heading}</h1>
        <p className="muted">{copy.blurb}</p>
        <div className="suggestions">
          {(mode === "portal" ? PORTAL_SUGGESTIONS : SUGGESTIONS).map((s) => <button key={s} type="button" className="suggestion" onClick={() => setDraft(s)}>{s}</button>)}
        </div>
        {draft && <p className="small muted">Copied into the message box below. Edit it, attach your files, and send.</p>}
      </div>
      {err && <p className="form-msg error chat-err" role="status">{err}</p>}
      <ComposerWithDraft draft={draft} onSend={send} busy={busy} placeholder={copy.placeholder}>
        {mode === "video" && (
          <>
            <select className="pill" value={category} aria-label="Style" onChange={(e) => {
              const c = e.target.value as Category; setCategory(c); setKit(kits.find((k) => k.category === c)?.id ?? "");
            }}>
              {LANES.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
            <select className="pill" value={kit} aria-label="Creation kit" onChange={(e) => setKit(e.target.value)}>
              <option value="">No kit</option>
              {kits.map((k) => <option key={k.id} value={k.id}>Kit: {k.title}</option>)}
            </select>
          </>
        )}
        <select className="pill" value={model} aria-label="Model" onChange={(e) => setModel(e.target.value)}>
          {STUDIO_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <select className="pill" value={effort} aria-label="Effort" onChange={(e) => setEffort(e.target.value)}>
          {STUDIO_EFFORTS.map((x) => <option key={x.id} value={x.id}>{x.label} effort</option>)}
        </select>
        <label className="pill">Cap $<input type="number" min={1} max={200} value={budget} onChange={(e) => setBudget(Number(e.target.value) || 20)} aria-label="Spending cap in dollars" /></label>
        {mode === "video" && <label className="pill"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> To catalog</label>}
      </ComposerWithDraft>
    </div>
  );
}

// Lets a suggestion fill the composer without making Composer itself controlled from outside.
function ComposerWithDraft({ draft, ...props }: { draft: string | null } & Omit<Parameters<typeof Composer>[0], "initialText">) {
  return <Composer key={draft ?? ""} {...props} initialText={draft ?? ""} />;
}

const STATUS_LABEL: Record<StudioJob["status"], string> = {
  starting: "Starting", running: "Working", waiting: "Waiting for you", finishing: "Saving",
  done: "Done", error: "Error", stopped: "Stopped",
};

export function StudioChat({ initialJob, mode = "video" }: { initialJob: StudioJob; mode?: ChatMode }) {
  const router = useRouter();
  const [job, setJob] = useState(initialJob);
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [pending, start] = useTransition();
  const [tick, setTick] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastStatus = useRef(initialJob.status);
  const final = job.status === "done" || job.status === "error" || job.status === "stopped";
  const copy = COPY[mode];

  useEffect(() => {
    let alive = true;
    let timer: number;
    const load = async () => {
      const r = await fetch(`/api/studio/${initialJob.id}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (!alive || !r) return;
      if (r.job) setJob(r.job);
      if (r.messages) setMessages(r.messages);
      if (r.video_url) setVideoUrl(r.video_url);
      setErr(r.error ?? null);
      const status: StudioJob["status"] | undefined = r.job?.status;
      // Claude's turn is over when it's waiting or finished: stop polling until the next message,
      // and refresh the page around the chat (new clips, catalog entries).
      const idle = status === "waiting" || status === "done" || status === "error" || status === "stopped";
      if (status && status !== lastStatus.current && idle) router.refresh();
      if (status) lastStatus.current = status;
      if (!idle) timer = window.setTimeout(load, 5000);
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [initialJob.id, router, tick]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, videoUrl, showSteps]);

  async function send(text: string, files: File[]) {
    setErr(null);
    try {
      const inputs = await uploadAll(job.id, files, setBusy);
      setBusy("Sending…");
      const r = await sendStudioMessage(job.id, text, inputs);
      setBusy(null);
      if (!r.ok) { setErr(r.message); return false; }
      setJob((j) => ({ ...j, status: "running" }));
      setTick((t) => t + 1);
      return true;
    } catch (e) {
      setBusy(null);
      setErr((e as Error).message);
      return false;
    }
  }

  const steps = messages.filter((m) => m.role === "step");
  const visible = messages.filter((m) => m.role !== "step" || showSteps);
  const working = !final && job.status !== "waiting";
  const modelLabel = STUDIO_MODELS.find((m) => m.id === job.model)?.label ?? job.model;
  const effortLabel = STUDIO_EFFORTS.find((e) => e.id === job.effort)?.label ?? job.effort;

  return (
    <div className="chat-pane">
      <header className="chat-head">
        <div style={{ minWidth: 0 }}>
          <h2>{job.title}</h2>
          <span className="muted small">{modelLabel} · {effortLabel} · {money(job.cost_cents)} of {money(job.budget_cents)}</span>
        </div>
        <div className="actions" style={{ alignItems: "center" }}>
          <span className={`badge ${job.status === "done" ? "green" : job.status === "error" ? "red" : job.status === "waiting" ? "amber" : "violet"}`}>{mode === "portal" && job.status === "waiting" ? "Ready" : STATUS_LABEL[job.status]}</span>
          {!final && <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => { if (confirm(mode === "portal" ? "Stop this chat?" : "Stop this video?")) start(async () => { await stopStudioJob(job.id); setJob((j) => ({ ...j, status: "stopped" })); }); }}>Stop</button>}
        </div>
      </header>

      <div className="chat-scroll" aria-live="polite" ref={scroller}>
        {visible.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            {m.role === "step" ? <code>{m.text}</code> : <p>{m.text}</p>}
            {m.files && m.files.length > 0 && (
              <div className="bubble-files">{m.files.map((f) => <span key={f} className="file-chip">{f}</span>)}</div>
            )}
          </div>
        ))}
        {steps.length > 0 && (
          <button type="button" className="steps-toggle" onClick={() => setShowSteps((s) => !s)}>
            {showSteps ? "Hide" : "Show"} {steps.length} step{steps.length === 1 ? "" : "s"} Claude ran
          </button>
        )}
        {working && (
          <div className="bubble claude typing" aria-label="Claude is working"><span /><span /><span /></div>
        )}
        {job.status === "done" && (
          <div className="bubble claude video-card">
            {videoUrl && <video src={videoUrl} controls playsInline preload="metadata" />}
            <div className="actions" style={{ alignItems: "center" }}>
              <strong className="small">✓ Saved{job.publish ? " to the catalog" : " (hidden from distributors)"}</strong>
              {job.video_id && <Link className="btn btn-cta btn-sm" href={`/catalog/${job.video_id}`}>Open in catalog</Link>}
            </div>
          </div>
        )}
        {job.error && <p className="form-msg error">{job.error}</p>}
        {err && <p className="form-msg error">{err}</p>}
      </div>

      {job.status !== "stopped" && job.status !== "error" ? (
        <Composer
          onSend={send}
          busy={busy}
          placeholder={
            mode === "portal" ? "Ask Claude, or ＋ attach another video to cut…"
              : job.status === "done" ? "Ask for changes. The new cut replaces this video in the catalog…"
                : "Answer Claude or add notes… (＋ to add files)"
          }
        />
      ) : (
        <p className="studio-note">This chat has ended. <Link href={copy.home}>Start a new one</Link>.</p>
      )}
    </div>
  );
}
