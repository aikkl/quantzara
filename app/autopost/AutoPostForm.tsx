"use client";

import { useState, useTransition } from "react";
import type { LinkedAccount } from "@/lib/social/accounts";
import { type AutoPostState, saveAutoPoster } from "./actions";

export function AutoPostForm({ accounts, enabled, gapHours, accountIds }: {
  accounts: LinkedAccount[]; enabled: boolean; gapHours: number; accountIds: string[];
}) {
  const [gap, setGap] = useState(gapHours);
  const [picked, setPicked] = useState<Set<string>>(new Set(accountIds));
  const [msg, setMsg] = useState<AutoPostState>({});
  const [pending, start] = useTransition();

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const save = (on: boolean) => start(async () => setMsg(await saveAutoPoster(on, gap, [...picked])));

  return (
    <div className="panel ap-form">
      <div className="field">
        <label htmlFor="ap-gap">Gap hours</label>
        <div className="ap-gap">
          <input id="ap-gap" className="input" type="number" min={1} max={72} step={1} value={gap}
            onChange={(e) => setGap(Math.min(72, Math.max(1, Number(e.target.value) || 1)))} />
          <span className="muted small">One video every {gap} hour{gap === 1 ? "" : "s"} ({Math.floor(24 / gap) || "less than 1"} a day)</span>
        </div>
      </div>

      <fieldset className="field ap-accounts">
        <legend>Post to</legend>
        {accounts.length === 0 && <p className="muted small">No linked accounts yet. <a href="/accounts">Link one first.</a></p>}
        {accounts.map((a) => (
          <label key={a.id} className={`ap-acct ${picked.has(a.id) ? "on" : ""}`}>
            <input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} />
            <span className="acct-pic" aria-hidden="true">
              {a.picture_url ? <img src={a.picture_url} alt="" referrerPolicy="no-referrer" /> : a.username.charAt(0).toUpperCase()}
            </span>
            <span className="acct-name">@{a.username} <small className="muted">{a.platform === "x" ? "X" : "Instagram"}</small></span>
          </label>
        ))}
      </fieldset>

      <div className="ap-buttons">
        <button className="btn btn-cta" disabled={pending || !picked.size} onClick={() => save(true)}>
          {pending ? "Saving…" : enabled ? "Save changes" : "Start auto post"}
        </button>
        {enabled && <button className="btn btn-ghost" disabled={pending} onClick={() => save(false)}>Stop</button>}
      </div>
      {msg.error && <p className="form-msg error" role="status">{msg.error}</p>}
      {msg.ok && <p className="form-msg ok" role="status">{msg.ok}</p>}
    </div>
  );
}
