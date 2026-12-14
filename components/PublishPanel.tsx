"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import PostedCheck from "./PostedCheck";
import ReelCoverPicker, { discard as discardCover, type ReelCover } from "./ReelCoverPicker";
import TikTokPostOptions, { type TikTokChoice } from "./TikTokPostOptions";

type Platform = "instagram" | "x" | "tiktok";
type Account = { id: string; platform: Platform; username: string };
type Kind = "reel" | "story" | "post";
type Job = { id: string; platform: Platform; account_id: string | null; kind?: Kind; status: "uploading" | "processing" | "publishing" | "done" | "error"; result_url: string | null; error: string | null;
  /** Instagram: the cover the published post shows (its thumbnail_url). */
  cover_thumbnail_url?: string | null;
};

const NAMES: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok" };
const KIND_NAMES: Record<Kind, string> = { reel: "Reel", story: "Story", post: "Post" };
const STATUS: Record<Job["status"], string> = {
  uploading: "Uploading…", processing: "Processing video…", publishing: "Publishing…", done: "Posted", error: "Failed",
};

export default function PublishPanel({ claimId, videoId, linked, defaultCaption, durationSec, embedded = false, onCover }: {
  claimId: string; videoId: string; linked: Account[]; defaultCaption: string;
  /** Gets the cover Instagram shows for a Reel just posted, so it can stay on screen after this panel closes. */
  onCover?: (thumbnailUrl: string) => void;
  /** The video's length in seconds, checked against what a TikTok account may post. */
  durationSec?: number | null;
  /** Inside another panel: no box or heading of its own. */
  embedded?: boolean;
}) {
  const router = useRouter();
  // Start with one account per platform; with many accounts, tap the others to add them.
  // TikTok is never picked for you: its creator chooses it, and its settings, for each post.
  const [selected, setSelected] = useState<string[]>(() =>
    (["instagram", "x"] as Platform[]).map((p) => linked.find((l) => l.platform === p)?.id).filter((id): id is string => !!id));
  const [caption, setCaption] = useState(defaultCaption);
  const [igKinds, setIgKinds] = useState<("reel" | "story")[]>(["reel"]);
  const [shareToFeed, setShareToFeed] = useState(true);
  const [cover, setCover] = useState<ReelCover | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [tiktok, setTiktok] = useState<Record<string, TikTokChoice>>({});
  const onTikTok = useCallback((id: string, choice: TikTokChoice) => setTiktok((all) => ({ ...all, [id]: choice })), []);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  // Poll unfinished jobs until each is posted or fails.
  useEffect(() => {
    const open = jobs.filter((j) => j.status === "processing" || j.status === "publishing" || j.status === "uploading");
    if (!open.length) { if (jobs.some((j) => j.status === "done")) router.refresh(); return; }
    timer.current = window.setTimeout(async () => {
      const updated = await Promise.all(open.map(async (j) => {
        const r = await fetch(`/api/publish/${j.id}`, { method: "POST" }).then((x) => x.json()).catch(() => null);
        return (r?.job as Job) ?? j;
      }));
      setJobs((all) => all.map((j) => updated.find((u) => u.id === j.id) ?? j));
    }, 8000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [jobs, router]);

  useEffect(() => {
    const shown = jobs.find((j) => j.cover_thumbnail_url)?.cover_thumbnail_url;
    if (shown) onCover?.(shown);
  }, [jobs, onCover]);

  // Once every post is up, Instagram has its own copy of the cover, so the uploaded file can go.
  const coverPath = cover?.path;
  const everyPostDone = jobs.length > 0 && jobs.every((j) => j.status === "done");
  useEffect(() => {
    if (everyPostDone && coverPath) discardCover(coverPath);
  }, [everyPostDone, coverPath]);

  if (!linked.length) {
    return (
      <div className="publish-empty">
        <span>Post this video in one tap.</span>
        <Link className="btn btn-ghost btn-sm" href="/accounts">Link Instagram, X or TikTok →</Link>
      </div>
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/publish", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claimId, videoId, accountIds: selected, caption, igKinds, shareToFeed,
        coverPath: usesCover ? cover?.path : null,
        tiktok: Object.fromEntries(ttPicked.map((l) => [l.id, tiktok[l.id]?.settings])),
      }),
    }).then((x) => x.json()).catch(() => ({ error: "Network error. Try again." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setJobs(r.jobs);
  }

  function label(accountId: string) {
    const a = linked.find((l) => l.id === accountId);
    return a ? `${NAMES[a.platform]} @${a.username}` : "account";
  }

  const igPicked = linked.some((l) => l.platform === "instagram" && selected.includes(l.id));
  const toggleKind = (k: "reel" | "story") => setIgKinds((ks) => {
    const next = ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k];
    return next.length ? next : ks;
  });
  // TikTok: each chosen account needs its own settings picked before anything is sent.
  const ttPicked = linked.filter((l) => l.platform === "tiktok" && selected.includes(l.id));
  const ttWaiting = ttPicked.find((l) => !tiktok[l.id]?.settings);
  const ttBlocked = ttWaiting ? tiktok[ttWaiting.id]?.blocked ?? "Checking your TikTok account…" : null;
  // A custom cover goes on Instagram Reels only.
  const usesCover = !!cover && igPicked && igKinds.includes("reel");
  const needsCaption = selected.some((id) => linked.find((l) => l.id === id)?.platform === "x") || (igPicked && igKinds.includes("reel"));
  const postCount = selected.reduce((n, id) => n + (linked.find((l) => l.id === id)?.platform === "instagram" ? igKinds.length : 1), 0);
  const running = jobs.length > 0 && jobs.some((j) => j.status !== "done" && j.status !== "error");
  const allDone = jobs.length > 0 && jobs.every((j) => j.status === "done");

  return (
    <div className={embedded ? "stack" : "publish stack"}>
      <div className="publish-head">
        {embedded ? <span className="muted small">Post to</span> : <h2 style={{ fontSize: "1.05rem" }}>Post to my accounts</h2>}
        <Link className="muted small" href="/accounts">Manage accounts</Link>
      </div>

      {!jobs.length && (
        <>
          {linked.length > 3 && (
            <div className="actions" style={{ gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(linked.map((l) => l.id))}>Select all {linked.length}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected([])}>Clear</button>
            </div>
          )}
          <div className="publish-targets">
            {linked.map((l) => {
              const on = selected.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`target ${l.platform} ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => setSelected((s) => (on ? s.filter((id) => id !== l.id) : [...s, l.id]))}
                >
                  <span className="target-check" aria-hidden="true">{on ? "✓" : ""}</span>
                  <span><strong>{NAMES[l.platform]}</strong><br /><span className="muted small">@{l.username}</span></span>
                </button>
              );
            })}
          </div>
          {igPicked && (
            <div className="field">
              <span className="muted small">Post on Instagram as</span>
              <div className="publish-kinds">
                {(["reel", "story"] as const).map((k) => (
                  <button key={k} type="button" className={`kind-chip ${igKinds.includes(k) ? "on" : ""}`} aria-pressed={igKinds.includes(k)} onClick={() => toggleKind(k)}>
                    {igKinds.includes(k) ? "✓ " : ""}{KIND_NAMES[k]}
                  </button>
                ))}
              </div>
              {igKinds.includes("reel") && (
                <label className="publish-check">
                  <input type="checkbox" checked={shareToFeed} onChange={(e) => setShareToFeed(e.target.checked)} />
                  Show the Reel in the main feed too
                </label>
              )}
              {igKinds.includes("story") && <span className="muted small">Stories have no caption, take videos of up to 60 seconds and 100 MB, and disappear after 24 hours.</span>}
              {igKinds.includes("reel")
                ? <ReelCoverPicker cover={cover} onChange={setCover} onBusy={setCoverBusy} storyToo={igKinds.includes("story")} />
                : cover && <span className="muted small">Your custom cover is only for Reels. Pick Reel to use it.</span>}
            </div>
          )}
          <div className="field">
            <label htmlFor={`cap-${videoId}`}>Caption</label>
            <textarea className="textarea" id={`cap-${videoId}`} value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} />
            {linked.some((l) => l.platform === "x" && selected.includes(l.id)) && caption.length > 280 && (
              <span className="muted small">X allows 280 characters, so it'll be shortened there.</span>
            )}
          </div>
          {ttPicked.map((l) => <TikTokPostOptions key={l.id} accountId={l.id} name={l.username} durationSec={durationSec} onChange={onTikTok} />)}
          {error && <p className="form-msg error" role="status">{error}</p>}
          <button className="btn btn-cta" disabled={busy || coverBusy || !selected.length || (needsCaption && !caption.trim()) || !!ttBlocked} title={ttBlocked ?? (coverBusy ? "Waiting for the cover to upload" : undefined)} onClick={submit}>
            {busy ? "Starting…" : coverBusy ? "Uploading cover…" : selected.length
              ? postCount > selected.length ? `Post now (${postCount} posts)` : `Post now to ${selected.length === 1 ? label(selected[0]) : `${selected.length} accounts`}`
              : "Pick where to post"}
          </button>
        </>
      )}

      {jobs.length > 0 && (
        <ul className="job-list" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.id} className={`job ${j.status}`}>
              <span className="job-dot" aria-hidden="true" />
              <span className="job-name">{j.account_id ? label(j.account_id) : NAMES[j.platform]}{j.platform === "instagram" && j.kind ? ` · ${KIND_NAMES[j.kind]}` : ""}</span>
              <span className="job-status">{STATUS[j.status]}</span>
              {j.result_url && <a href={j.result_url} target="_blank" rel="noopener noreferrer">View post ↗</a>}
              {j.error && <span className="job-error">{j.error}</span>}
              {j.platform === "instagram" && j.kind === "reel" && j.status !== "error" && usesCover && j.status !== "done" && (
                <span className="job-note">With your custom cover</span>
              )}
              {j.cover_thumbnail_url && (
                <span className="job-cover">
                  <img src={j.cover_thumbnail_url} alt="Cover shown on Instagram" />
                  <span className="muted small">Cover on Instagram</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {running && <p className="muted small">Platforms take up to a few minutes to process video. You can leave this page open.</p>}
      {jobs.some((j) => j.platform === "tiktok" && j.status !== "error") && (
        <p className="muted small">On TikTok it may take a few minutes for the video to process and be visible on your profile.</p>
      )}
      {allDone && <PostedCheck label="Posted! Your links were added to My posts." />}
      {jobs.length > 0 && !running && !allDone && (
        <button className="btn btn-ghost btn-sm" onClick={() => setJobs([])}>Try again</button>
      )}
    </div>
  );
}
