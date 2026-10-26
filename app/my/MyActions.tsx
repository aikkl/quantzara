"use client";

import { useActionState, useTransition } from "react";
import { deletePost, unclaimVideo, updatePostViews } from "@/app/actions";

export function PostRowActions({ postId, views }: { postId: string; views: number }) {
  const [state, action, pending] = useActionState(updatePostViews, null);
  const [removing, start] = useTransition();
  return (
    <div className="stack" style={{ gap: 6 }}>
      <form action={action} className="actions">
        <input type="hidden" name="post_id" value={postId} />
        <label className="sr-only" htmlFor={`v-${postId}`}>Views</label>
        <input className="input" id={`v-${postId}`} name="views" type="number" min={0} defaultValue={views} style={{ width: 110, padding: "6px 8px" }} />
        <button className="btn btn-ghost btn-sm" type="submit" disabled={pending}>Save</button>
        <button className="btn btn-danger btn-sm" type="button" disabled={removing}
          onClick={() => start(async () => { await deletePost(postId); })}>Remove</button>
      </form>
      {state && !state.ok && <span className="small" style={{ color: "var(--red)" }}>{state.message}</span>}
    </div>
  );
}

export function UnclaimButton({ claimId }: { claimId: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => { await unclaimVideo(claimId); })}>
      {pending ? "Removing…" : "Unclaim"}
    </button>
  );
}
