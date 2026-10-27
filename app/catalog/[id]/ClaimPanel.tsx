"use client";

import { useState, useTransition } from "react";
import { claimVideo, markDownloaded, markPosted } from "@/app/actions";
import AddPostForm from "@/components/AddPostForm";
import PostedCheck from "@/components/PostedCheck";

// Claim -> Download -> green check ("tap when posted") -> Posted, then add the post link.
export default function ClaimPanel({ videoId, claimId, downloadedAt, postedAt, downloadUrl }: {
  videoId: string; claimId: string | null; downloadedAt: string | null; postedAt: string | null; downloadUrl: string | null;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(!!downloadedAt);
  const [justPosted, setJustPosted] = useState(false);
  const posted = !!postedAt || justPosted;

  function onDownload() {
    setDownloaded(true);
    if (claimId) markDownloaded(claimId).catch(() => {});
  }

  function onPosted() {
    if (!claimId) return;
    start(async () => {
      const r = await markPosted(claimId, videoId);
      if (r.ok) setJustPosted(true);
      else setMsg(r.message);
    });
  }

  return (
    <div className="panel stack">
      <ol className="track-steps" aria-label="Your progress">
        <li className={claimId ? "done" : "on"}>Claim</li>
        <li className={downloaded ? "done" : claimId ? "on" : ""}>Download</li>
        <li className={posted ? "done" : downloaded ? "on" : ""}>Posted</li>
      </ol>

      {!claimId && (
        <>
          <button className="btn btn-cta" disabled={pending} onClick={() => start(async () => {
            const r = await claimVideo(videoId);
            if (!r.ok) setMsg(r.message);
          })}>
            {pending ? "Claiming…" : "Claim this video"}
          </button>
          <p className="muted small">Claim it to unlock the download and start tracking.</p>
        </>
      )}

      {claimId && !downloaded && downloadUrl && (
        <a className="btn btn-cta" href={downloadUrl} onClick={onDownload}>Download video</a>
      )}

      {claimId && downloaded && !posted && (
        <div className="stack" style={{ gap: 8 }}>
          <button className="check-btn" disabled={pending} onClick={onPosted} aria-label="Mark as posted">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            <span>{pending ? "Saving…" : "Downloaded · tap when you've posted it"}</span>
          </button>
          {downloadUrl && <a className="muted small" href={downloadUrl}>Download again</a>}
        </div>
      )}

      {claimId && posted && (
        <div className="stack">
          <PostedCheck animate={justPosted} label="Posted" />
          <h2 style={{ fontSize: "1.05rem" }}>Add your post link to track views</h2>
          <AddPostForm claimId={claimId} videoId={videoId} />
          {downloadUrl && <a className="muted small" href={downloadUrl}>Download again</a>}
        </div>
      )}

      {msg && <p className="form-msg error" role="status">{msg}</p>}
    </div>
  );
}
