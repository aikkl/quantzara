"use client";

import { useRef, useState } from "react";
import { prepareClaudeChat } from "@/app/actions";
import CopyButton from "@/components/CopyButton";
import { LANES } from "@/lib/lanes";
import { safeName } from "@/lib/media-client";
import type { Category } from "@/lib/types";
import { uploadMedia } from "@/lib/upload-client";

// Website chats that run on your Claude plan: files go to R2, then a claude.ai chat opens with
// the request and download links filled in. Claude saves results back through the QuantZara connector.

type Kit = { id: string; title: string; category: string };
type ChatFile = { name: string; path: string; kind: string };
export type ChatMode = "video" | "portal";

const kindOf = (f: File) =>
  f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : f.type.startsWith("image/") ? "image"
    : /\.(txt|md|srt|docx?)$/i.test(f.name) ? "script" : "other";

const COPY: Record<ChatMode, { heading: string; blurb: string; placeholder: string; done: string; suggestions: string[] }> = {
  video: {
    heading: "What video should we make?",
    blurb: "Attach footage, narration, music or a script with ＋ and describe the video. Claude opens with everything filled in, makes it, and puts it in your catalog.",
    placeholder: "Describe the video you want…",
    done: "It lands in your catalog when Claude finishes.",
    suggestions: [
      "Make a 10-minute biography of a famous trader in the Steven Dux style. Narration and footage attached.",
      "Turn this narration into a 30-second vertical short with captions and bold title cards.",
      "Make a 45-second TradeZara ad from these clips, with music under the voice.",
    ],
  },
  portal: {
    heading: "Ask Claude about your clip library",
    blurb: "Attach a video with ＋ and Claude cuts it into clips, sorts them by character and emotion, and files them here. Or ask what's in the library.",
    placeholder: "Attach a video to cut, or ask about the clips…",
    done: "New clips show up on this page when Claude finishes.",
    suggestions: [
      "Cut this video into clips and file each one by character and emotion.",
      "Which characters do we have, and which emotions are missing clips?",
      "Find 5 clips of someone stressed or crying for a hard-times scene.",
    ],
  },
};

const MAX_PREFILL = 12000; // longer links get cut off, so fall back to copy and paste

async function uploadAll(chatId: string, files: File[], onProgress: (t: string) => void): Promise<ChatFile[]> {
  const out: ChatFile[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(`Uploading ${i + 1}/${files.length}…`);
    const path = `chat/${chatId}/${Date.now().toString(36)}-${safeName(file.name)}`;
    const err = await uploadMedia("videos", path, file, file.type || "application/octet-stream");
    if (err) throw new Error(`${file.name}: ${err}`);
    out.push({ name: safeName(file.name), path, kind: kindOf(file) });
  }
  return out;
}

/** Message box with attachments. */
function Composer({ onSend, busy, placeholder, initialText, children }: {
  onSend: (text: string, files: File[]) => Promise<boolean>; busy: string | null; placeholder: string; initialText?: string; children?: React.ReactNode;
}) {
  const [text, setText] = useState(initialText ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);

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
        <button type="button" className="send-btn" disabled={!!busy || (!text.trim() && !files.length)} onClick={send} aria-label="Send to Claude">
          {busy ? <span className="small">{busy}</span> : "↑"}
        </button>
      </div>
    </div>
  );
}

type Sent = { id: string; text: string; files: string[]; prompt: string; url: string; prefilled: boolean };

export function ClaudeChat({ mode, kits = [] }: { mode: ChatMode; kits?: Kit[] }) {
  const copy = COPY[mode];
  const [id, setId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("traders");
  const [kit, setKit] = useState<string>(kits.find((k) => k.category === "traders")?.id ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent[]>([]);

  async function send(text: string, files: File[]) {
    setErr(null);
    // Open the tab now, while the click still counts, so the browser doesn't block it.
    const tab = window.open("", "_blank");
    try {
      tab?.document.write("<title>Opening Claude…</title><p style='font:16px system-ui;padding:24px'>Uploading your files, then opening Claude…</p>");
    } catch { /* fine */ }
    try {
      const uploaded = await uploadAll(id, files, setBusy);
      setBusy("Opening Claude…");
      const r = await prepareClaudeChat(id, { mode, text, files: uploaded, category, kit_id: mode === "video" ? kit || null : null });
      setBusy(null);
      if (!r.ok || !r.prompt) { tab?.close(); setErr(r.message); return false; }
      const q = encodeURIComponent(r.prompt);
      const prefilled = q.length <= MAX_PREFILL;
      const url = prefilled ? `https://claude.ai/new?q=${q}` : "https://claude.ai/new";
      if (tab) tab.location.href = url;
      setSent((s) => [...s, { id, text: text.trim(), files: uploaded.map((f) => f.name), prompt: r.prompt!, url, prefilled }]);
      setId(crypto.randomUUID());
      setDraft(null);
      return true;
    } catch (e) {
      tab?.close();
      setBusy(null);
      setErr((e as Error).message);
      return false;
    }
  }

  return (
    <div className="chat-pane">
      <div className={`chat-scroll ${sent.length ? "" : "chat-empty"}`} aria-live="polite">
        {!sent.length ? (
          <>
            <span className="plan-pill">Runs on your Claude plan · no API cost</span>
            <h1>{copy.heading}</h1>
            <p className="muted">{copy.blurb}</p>
            <div className="suggestions">
              {copy.suggestions.map((s) => <button key={s} type="button" className="suggestion" onClick={() => setDraft(s)}>{s}</button>)}
            </div>
            {draft && <p className="small muted">Copied into the message box below. Edit it, attach your files, and send.</p>}
          </>
        ) : (
          sent.map((m) => (
            <div key={m.id} className="sent-pair">
              <div className="bubble you">
                {m.text && <p>{m.text}</p>}
                {m.files.length > 0 && <div className="bubble-files">{m.files.map((f) => <span key={f} className="file-chip">{f}</span>)}</div>}
              </div>
              <div className="bubble claude">
                <p>
                  {m.prefilled
                    ? "Opened in Claude with your request and files filled in. Press Enter there to start. "
                    : "Your request is too long to fill in automatically. Copy it and paste it into the Claude chat that opened. "}
                  {copy.done}
                </p>
                <div className="actions" style={{ marginTop: 8 }}>
                  <a className="btn btn-cta btn-sm" href={m.url} target="_blank" rel="noopener noreferrer">Open in Claude ↗</a>
                  <CopyButton text={m.prompt} label="Copy request" />
                </div>
              </div>
            </div>
          ))
        )}
        {err && <p className="form-msg error">{err}</p>}
      </div>
      <Composer key={draft ?? ""} initialText={draft ?? ""} onSend={send} busy={busy} placeholder={copy.placeholder}>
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
      </Composer>
    </div>
  );
}
