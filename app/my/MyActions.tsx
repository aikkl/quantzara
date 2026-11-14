"use client";

import { useActionState, useTransition } from "react";
import { deletePost, unclaimVideo, updatePostViews } from "@/app/actions";

export function PostRowActions({ postId, views }: { postId: string; views: number }) {
  const [state, action, pending] = useActionState(updatePostViews, null);
  const [removing, start] = useTransition();
  return (
    <div className="stack" style={{ gap: 6, marginTop: 8 }}>
      <form action={action} className="actions" style={{ alignItems: "center" }}>
        <input type="hidden" name="post_id" value={postId} />
        <label className="small muted" htmlFor={`v-${postId}`}>Views now</label>
        <input className="input" id={`v-${postId}`} name="views" type="number" min={0} defaultValue={views} style={{ width: 110, padding: "6px 8px" }} />
        <button className="btn btn-ghost btn-sm" type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button className="btn-link danger" type="button" disabled={removing}
          onClick={() => { if (confirm("Remove this link from your posts?")) start(async () => { await deletePost(postId); }); }}>
          {removing ? "Removing…" : "Remove link"}
        </button>
      </form>
      {state?.ok && <span className="small" style={{ color: "var(--green)" }}>Saved. It goes back to review.</span>}
      {state && !state.ok && <span className="small" style={{ color: "var(--red)" }}>{state.message}</span>}
    </div>
  );
}

export function UnclaimButton({ claimId }: { claimId: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn-link" disabled={pending} onClick={() => start(async () => { await unclaimVideo(claimId); })}>
      {pending ? "Removing…" : "Unclaim"}
    </button>
  );
}
