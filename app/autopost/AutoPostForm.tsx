"use client";

import { useEffect, useState, useTransition } from "react";
import type { LinkedAccount } from "@/lib/social/accounts";
import { type AutoPostSettings, type AutoPostState, saveAutoPoster } from "./actions";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? "AM" : "PM"}`;
const CAPTIONS: { id: AutoPostSettings["captionStyle"]; label: string }[] = [
  { id: "full", label: "Caption + the video's hashtags" },
  { id: "random", label: "Caption + 5 random hashtags from my style" },
  { id: "caption", label: "Caption only" },
  { id: "tags", label: "Hashtags only" },
];
const SHIFTS = [0, 15, 30, 60, 120];

export function AutoPostForm({ accounts, enabled, initial }: { accounts: LinkedAccount[]; enabled: boolean; initial: AutoPostSettings }) {
  const [s, setS] = useState<AutoPostSettings>(initial);
  const [msg, setMsg] = useState<AutoPostState>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof AutoPostSettings>(k: K, v: AutoPostSettings[K]) => setS((x) => ({ ...x, [k]: v }));

  // Posting hours are in the distributor's own time zone.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && (!initial.timezone || initial.timezone === "UTC")) setS((x) => ({ ...x, timezone: tz }));
  }, [initial.timezone]);

  const toggleAccount = (id: string) => set("accountIds", s.accountIds.includes(id) ? s.accountIds.filter((a) => a !== id) : [...s.accountIds, id]);
  const toggleKind = (k: "reel" | "story") => {
    const next = s.igKinds.includes(k) ? s.igKinds.filter((x) => x !== k) : [...s.igKinds, k];
    if (next.length) set("igKinds", next);
  };
  const save = (on: boolean) => start(async () => setMsg(await saveAutoPoster(on, s)));
  const anyTime = s.hoursStart === null || s.hoursEnd === null;
  const hasIg = accounts.some((a) => a.platform === "instagram" && s.accountIds.includes(a.id));
  const perDay = Math.floor(24 / s.gapHours);

  return (
    <div className="panel ap-form">
      <div className="field">
        <label htmlFor="ap-gap">Gap hours</label>
        <div className="ap-inline">
          <input id="ap-gap" className="input ap-num" type="number" min={1} max={72} step={1} value={s.gapHours}
            onChange={(e) => set("gapHours", Math.min(72, Math.max(1, Number(e.target.value) || 1)))} />
          <span className="muted small">One video every {s.gapHours} hour{s.gapHours === 1 ? "" : "s"}{perDay >= 1 ? ` (up to ${perDay} a day)` : ""}</span>
        </div>
      </div>

      <fieldset className="field ap-group">
        <legend>Post to</legend>
        {accounts.length === 0 && <p className="muted small">No accounts for this catalog yet. <a href="/accounts">Link one, or assign one to this catalog.</a></p>}
        {accounts.map((a) => (
          <label key={a.id} className={`ap-acct ${s.accountIds.includes(a.id) ? "on" : ""}`}>
            <input type="checkbox" checked={s.accountIds.includes(a.id)} onChange={() => toggleAccount(a.id)} />
            <span className="acct-pic" aria-hidden="true">
              {a.picture_url ? <img src={a.picture_url} alt="" referrerPolicy="no-referrer" /> : a.username.charAt(0).toUpperCase()}
            </span>
            <span className="acct-name">@{a.username} <small className="muted">{a.platform === "x" ? "X" : "Instagram"}</small></span>
          </label>
        ))}
      </fieldset>

      {hasIg && (
        <fieldset className="field ap-group">
          <legend>Post on Instagram as</legend>
          <div className="ap-chips">
            <label className={`ap-chip ${s.igKinds.includes("reel") ? "on" : ""}`}>
              <input type="checkbox" checked={s.igKinds.includes("reel")} onChange={() => toggleKind("reel")} /> Reel
            </label>
            <label className={`ap-chip ${s.igKinds.includes("story") ? "on" : ""}`}>
              <input type="checkbox" checked={s.igKinds.includes("story")} onChange={() => toggleKind("story")} /> Story
            </label>
          </div>
          {s.igKinds.includes("reel") && (
            <label className="ap-check">
              <input type="checkbox" checked={s.shareToFeed} onChange={(e) => set("shareToFeed", e.target.checked)} />
              Show Reels in the main feed too <span className="muted small">(off: Reels tab only)</span>
            </label>
          )}
          {s.igKinds.includes("story") && <span className="muted small">Stories have no caption, take videos of up to 60 seconds and 100 MB, and disappear after 24 hours. X always gets a normal post.</span>}
        </fieldset>
      )}

      <div className="field">
        <label htmlFor="ap-cap">Caption</label>
        <select id="ap-cap" className="select" value={s.captionStyle} onChange={(e) => set("captionStyle", e.target.value as AutoPostSettings["captionStyle"])}>
          {CAPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor="ap-hours">Posting hours</label>
        <div className="ap-inline">
          <select id="ap-hours" className="select ap-auto" value={anyTime ? "any" : "set"}
            onChange={(e) => { if (e.target.value === "any") setS((x) => ({ ...x, hoursStart: null, hoursEnd: null })); else setS((x) => ({ ...x, hoursStart: 9, hoursEnd: 23 })); }}>
            <option value="any">Any time</option>
            <option value="set">Only between…</option>
          </select>
          {!anyTime && (
            <>
              <select aria-label="From" className="select ap-auto" value={s.hoursStart!} onChange={(e) => set("hoursStart", Number(e.target.value))}>
                {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span className="muted small">and</span>
              <select aria-label="Until" className="select ap-auto" value={s.hoursEnd!} onChange={(e) => set("hoursEnd", Number(e.target.value))}>
                {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </>
          )}
        </div>
        <span className="muted small">Your time zone: {s.timezone}</span>
      </div>

      <div className="field">
        <label htmlFor="ap-shift">Random shift</label>
        <select id="ap-shift" className="select ap-auto" value={s.jitterMinutes} onChange={(e) => set("jitterMinutes", Number(e.target.value))}>
          {SHIFTS.map((m) => <option key={m} value={m}>{m ? `Up to ${m} minutes earlier or later` : "Off: exactly every gap"}</option>)}
        </select>
        <span className="muted small">Moves each post a little so the timing doesn&apos;t look automated.</span>
      </div>

      <div className="ap-buttons">
        <button className="btn btn-cta" disabled={pending || !s.accountIds.length} onClick={() => save(true)}>
          {pending ? "Saving…" : enabled ? "Save changes" : "Start auto post"}
        </button>
        {enabled && <button className="btn btn-ghost" disabled={pending} onClick={() => save(false)}>Stop</button>}
      </div>
      {msg.error && <p className="form-msg error" role="status">{msg.error}</p>}
      {msg.ok && <p className="form-msg ok" role="status">{msg.ok}</p>}
    </div>
  );
}
