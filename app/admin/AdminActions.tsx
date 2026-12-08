"use client";

import { useState, useTransition } from "react";
import { deletePostedFilesNow, deleteVideo, reviewPost, setProfileStatus, setVideoPublished } from "@/app/actions";
import type { PostStatus, ProfileStatus } from "@/lib/types";

export function StatusButtons({ profileId, status }: { profileId: string; status: ProfileStatus }) {
  const [pending, start] = useTransition();
  const set = (s: ProfileStatus) => start(async () => { await setProfileStatus(profileId, s); });
  return (
    <div className="actions">
      {status !== "approved" && <button className="btn btn-cta btn-sm" disabled={pending} onClick={() => set("approved")}>Approve</button>}
      {status !== "rejected" && <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => set("rejected")}>{status === "approved" ? "Revoke" : "Reject"}</button>}
    </div>
  );
}

export function ReviewButtons({ postId, status, note }: { postId: string; status: PostStatus; note: string }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState(note);
  const set = (s: PostStatus) => start(async () => { await reviewPost(postId, s, text); });
  return (
    <div className="stack" style={{ gap: 6, minWidth: 190 }}>
      <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Note (optional)" aria-label="Review note" style={{ padding: "6px 8px" }} />
      <div className="actions">
        {status !== "verified" && <button className="btn btn-cta btn-sm" disabled={pending} onClick={() => set("verified")}>Verify</button>}
        {status !== "rejected" && <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => set("rejected")}>Reject</button>}
      </div>
    </div>
  );
}

export function PublishToggle({ videoId, published }: { videoId: string; published: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => { await setVideoPublished(videoId, !published); })}>
      {published ? "Visible" : "Hidden"}
    </button>
  );
}

export function DeleteVideoButton({ videoId }: { videoId: string }) {
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  if (!armed) return <button className="btn btn-danger btn-sm" onClick={() => setArmed(true)}>Delete</button>;
  return (
    <div className="actions">
      <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => { await deleteVideo(videoId); })}>
        {pending ? "Deleting…" : "Confirm delete"}
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>Cancel</button>
    </div>
  );
}

/** Deletes the files of all posted videos. New posts are cleaned up automatically. */
export function DeletePostedFilesButton({ left }: { left: number }) {
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="panel actions" style={{ padding: 12, margin: "16px 0", alignItems: "center", flexWrap: "wrap" }}>
      <span className="small">
        Posted videos lose their file automatically. <b>{left}</b> posted video{left === 1 ? "" : "s"} still {left === 1 ? "has a file" : "have files"}.
      </span>
      {left > 0 && !armed && <button className="btn btn-danger btn-sm" onClick={() => setArmed(true)}>Delete posted files</button>}
      {armed && (
        <>
          <button className="btn btn-danger btn-sm" disabled={pending}
            onClick={() => start(async () => { const r = await deletePostedFilesNow(); setMsg(r.message); setArmed(false); })}>
            {pending ? "Deleting…" : `Confirm: delete ${left} file${left === 1 ? "" : "s"} (can't be undone)`}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => setArmed(false)}>Cancel</button>
        </>
      )}
      {msg && <span className="muted small">{msg}</span>}
    </div>
  );
}
