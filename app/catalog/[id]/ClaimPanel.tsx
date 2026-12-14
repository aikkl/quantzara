"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { claimVideo, markDownloaded, markPosted } from "@/app/actions";
import AddPostForm from "@/components/AddPostForm";
import PostedCheck from "@/components/PostedCheck";
import PublishPanel from "@/components/PublishPanel";

type Linked = { id: string; platform: "instagram" | "x" | "tiktok"; username: string };

// One place to post a video: claim it, then either let us post it ("Post for me") or
// download and post it yourself, then the link is tracked.
export default function ClaimPanel({ videoId, claimId, downloadedAt, postedAt, downloadUrl, linked, defaultCaption, postCount, durationSec }: {
  videoId: string; claimId: string | null; downloadedAt: string | null; postedAt: string | null; downloadUrl: string | null;
  linked: Linked[]; defaultCaption: string; postCount: number; durationSec?: number | null;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(!!downloadedAt);
  const [justPosted, setJustPosted] = useState(false);
  // The cover Instagram shows for a Reel just posted from here (its thumbnail_url).
  const [igCover, setIgCover] = useState<string | null>(null);
  const [mode, setMode] = useState<"auto" | "manual">(linked.length ? "auto" : "manual");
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
        <li className={posted ? "done" : claimId ? "on" : ""}>Post</li>
        <li className={postCount > 0 ? "done" : posted ? "on" : ""}>Link tracked</li>
      </ol>

      {!claimId && (
        <>
          <button className="btn btn-cta" disabled={pending} onClick={() => start(async () => {
            const r = await claimVideo(videoId);
            if (!r.ok) setMsg(r.message);
          })}>
            {pending ? "Claiming…" : "Claim this video"}
          </button>
          <p className="muted small">Claiming saves it to My posts and unlocks posting.</p>
        </>
      )}

      {claimId && !posted && (
        <>
          {linked.length > 0 && (
            <div className="seg" role="tablist" aria-label="How do you want to post?">
              <button role="tab" aria-selected={mode === "auto"} className={mode === "auto" ? "on" : ""} onClick={() => setMode("auto")}>
                <strong>Post for me</strong><span>One tap to your linked accounts</span>
              </button>
              <button role="tab" aria-selected={mode === "manual"} className={mode === "manual" ? "on" : ""} onClick={() => setMode("manual")}>
                <strong>Post it myself</strong><span>Download, post, tap Posted</span>
              </button>
            </div>
          )}

          {mode === "auto" && linked.length > 0 ? (
            <PublishPanel embedded claimId={claimId} videoId={videoId} defaultCaption={defaultCaption} linked={linked} durationSec={durationSec} onCover={setIgCover} />
          ) : (
            <ol className="how-list">
              <li className={downloaded ? "done" : ""}>
                <span>Download the video</span>
                {downloadUrl && (
                  <a className={`btn btn-sm ${downloaded ? "btn-ghost" : "btn-cta"}`} href={downloadUrl} onClick={onDownload}>
                    {downloaded ? "Download again" : "Download"}
                  </a>
                )}
              </li>
              <li><span>Copy the caption and hashtags above, then post it on your channel</span></li>
              <li>
                <button className="check-btn" disabled={pending || !downloaded} onClick={onPosted} aria-label="Mark as posted">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  <span>{pending ? "Saving…" : downloaded ? "Tap when you've posted it" : "Download first, then tap here once it's posted"}</span>
                </button>
              </li>
            </ol>
          )}

          {linked.length === 0 && (
            <p className="muted small">Want it in one tap? <Link href="/accounts" style={{ color: "var(--accent-soft)" }}>Link Instagram, X or TikTok</Link> and we&apos;ll post it for you.</p>
          )}
        </>
      )}

      {claimId && posted && (
        <div className="stack">
          <PostedCheck animate={justPosted} label="Posted" />
          {igCover && (
            <span className="job-cover">
              <img src={igCover} alt="Cover shown on Instagram" />
              <span className="muted small">Cover on Instagram</span>
            </span>
          )}
          {postCount === 0 ? (
            <>
              <h2 style={{ fontSize: "1.05rem" }}>Paste your post link so your views count</h2>
              <AddPostForm claimId={claimId} videoId={videoId} />
            </>
          ) : (
            <details>
              <summary className="muted small" style={{ cursor: "pointer" }}>Posted it somewhere else too? Add that link</summary>
              <div style={{ marginTop: 12 }}><AddPostForm claimId={claimId} videoId={videoId} /></div>
            </details>
          )}
          {downloadUrl && <a className="muted small" href={downloadUrl}>Download again</a>}
        </div>
      )}

      {msg && <p className="form-msg error" role="status">{msg}</p>}
    </div>
  );
}
