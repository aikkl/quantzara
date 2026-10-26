"use client";

import { useActionState, useEffect, useRef } from "react";
import { addPost } from "@/app/actions";
import { PLATFORMS } from "@/lib/lanes";

export default function AddPostForm({ claimId, videoId }: { claimId: string; videoId: string }) {
  const [state, action, pending] = useActionState(addPost, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);

  return (
    <form ref={ref} action={action} className="stack">
      <input type="hidden" name="claim_id" value={claimId} />
      <input type="hidden" name="video_id" value={videoId} />
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`platform-${claimId}`}>Platform</label>
          <select className="select" id={`platform-${claimId}`} name="platform" defaultValue="tiktok">
            {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`views-${claimId}`}>Views so far</label>
          <input className="input" id={`views-${claimId}`} name="views" type="number" min={0} defaultValue={0} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`url-${claimId}`}>Post link</label>
        <input className="input" id={`url-${claimId}`} name="url" type="url" required placeholder="https://www.tiktok.com/@you/video/…" />
      </div>
      {state && <p className={`form-msg ${state.ok ? "ok" : "error"}`} role="status">{state.message}</p>}
      <button className="btn btn-ghost" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit post"}</button>
    </form>
  );
}
