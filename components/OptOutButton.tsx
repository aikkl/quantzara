"use client";

import { useState, useTransition } from "react";
import { optOutOfStyle } from "@/app/actions";

export default function OptOutButton() {
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  if (!armed) return <button className="btn btn-ghost btn-sm" onClick={() => setArmed(true)}>Opt out of this style</button>;
  return (
    <div className="actions" style={{ alignItems: "center" }}>
      <span className="muted small">Your claimed videos stay in My posts.</span>
      <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => { await optOutOfStyle(); })}>
        {pending ? "Opting out…" : "Yes, opt out"}
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>Cancel</button>
    </div>
  );
}
