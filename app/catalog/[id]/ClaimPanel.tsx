"use client";

import { useState, useTransition } from "react";
import { claimVideo, markPosted } from "@/app/actions";
import AddPostForm from "@/components/AddPostForm";
import PostedCheck from "@/components/PostedCheck";

export default function ClaimPanel({ videoId, claimId, postedAt, downloadUrl, caption }: {
  videoId: string; claimId: string | null; postedAt: string | null; downloadUrl: string | null; caption: string;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [justPosted, setJustPosted] = useState(false);
  const posted = !!postedAt || justPosted;

  async function copy() {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setMsg({ ok: false, text: "Couldn't copy. Select the caption text and copy it manually." });
    }
  }

  return (
    <div className="panel stack">
      {!claimId ? (
        <>
          <div className="actions">
            <button className="btn btn-cta" disabled={pending} onClick={() => start(async () => {
              const r = await claimVideo(videoId);
              setMsg({ ok: r.ok, text: r.message });
            })}>
              {pending ? "Claiming…" : "Claim this video"}
            </button>
            {caption && <button className="btn btn-ghost" type="button" onClick={copy}>{copied ? "Copied" : "Copy caption"}</button>}
          </div>
          <p className="muted small">Claim it to unlock the download and track your posts.</p>
        </>
      ) : (
        <div className="actions">
          {downloadUrl && (
            <a className={`btn ${downloaded || posted ? "btn-ghost" : "btn-cta"}`} href={downloadUrl} onClick={() => setDownloaded(true)}>
              {downloaded ? "✓ Downloaded" : "Download video"}
            </a>
          )}
          {caption && <button className="btn btn-ghost" type="button" onClick={copy}>{copied ? "✓ Copied" : "Copy caption + hashtags"}</button>}
          {!posted && (
            <button
              className={`btn ${downloaded ? "btn-cta" : "btn-ghost"}`}
              disabled={pending}
              onClick={() => start(async () => {
                const r = await markPosted(claimId, videoId);
                if (r.ok) setJustPosted(true);
                else setMsg({ ok: false, text: r.message });
              })}
            >
              {pending ? "Saving…" : "I posted it"}
            </button>
          )}
        </div>
      )}

      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}

      {claimId && posted && (
        <div className="stack">
          <PostedCheck animate={justPosted} />
          <h2 style={{ fontSize: "1.05rem" }}>Add your post link to track views</h2>
          <AddPostForm claimId={claimId} videoId={videoId} />
        </div>
      )}
    </div>
  );
}
