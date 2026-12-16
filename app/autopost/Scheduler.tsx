"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { LinkedAccount } from "@/lib/social/accounts";
import type { Category } from "@/lib/types";
import { type AutoPostState, type PostOptions, postNow, retimeQueue, scheduleVideos, unscheduleQueue } from "./actions";

export type PickVideo = { id: string; title: string; thumb: string | null; duration: number | null };
export type QueueItem = {
  id: string; title: string; thumb: string | null; at: string; status: "scheduled" | "sent" | "skipped" | "canceled";
  result: string; accounts: string[]; kinds: string[]; posted: "done" | "error" | "posting" | null; url: string | null;
};
type Plan = { video: PickVideo; at: Date }[];
type Gaps = { min: number; typ: number; max: number; daily?: boolean; from?: number; to?: number }; // minutes; from/to: daily window, minutes after midnight

const CAPTIONS: { id: PostOptions["captionStyle"]; label: string }[] = [
  { id: "full", label: "Caption + the video's hashtags" },
  { id: "random", label: "Caption + 5 random hashtags" },
  { id: "caption", label: "Caption only" },
  { id: "tags", label: "Hashtags only" },
];
const PRESETS: { label: string; g: Gaps }[] = [
  { label: "About every 4 h", g: { min: 120, typ: 240, max: 420 } },
  { label: "About every 2 h", g: { min: 60, typ: 120, max: 210 } },
  { label: "About every 8 h", g: { min: 300, typ: 480, max: 720 } },
  { label: "About once a day", g: { min: 960, typ: 1440, max: 1920 } },
  { label: "One a day, random time", g: { min: 0, typ: 0, max: 0, daily: true } },
  { label: "One a day, morning", g: { min: 0, typ: 0, max: 0, daily: true, from: 7 * 60, to: 11 * 60 } },
];
// "One a day": every post on its own day, at a random second between these local times ("morning" narrows them).
const DAY_FROM = 9 * 60, DAY_TO = 21 * 60 + 30; // minutes after midnight

const two = (n: number) => String(n).padStart(2, "0");
const span = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return `${h ? `${h}h ` : ""}${m}m ${two(s)}s`;
};
const stamp = (d: Date) => d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
const toLocalInput = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
const hm = (min: number) => ({ h: Math.floor(min / 60), m: min % 60 });
const clock = (min: number) => `${Math.floor(min / 60)}:${two(min % 60)}`;

/** A human-looking gap in seconds: mostly near the typical gap, sometimes much shorter or longer, never outside min..max. */
function humanGap(g: Gaps) {
  const lo = g.min * 60, hi = Math.max(g.max, g.min) * 60, mid = Math.min(Math.max(g.typ * 60, lo), hi);
  const r = Math.random();
  let s: number;
  if (r < 0.6) {
    const sd = Math.max(60, (hi - lo) / 9);
    const z = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    s = mid + z * sd;
  } else if (r < 0.82) s = mid + Math.random() * (hi - mid);   // longer
  else s = lo + Math.random() * (mid - lo);                     // shorter
  return Math.round(Math.min(hi, Math.max(lo, s)));
}
function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
/** One post per day from start's day (or the next day when it is too late), each at a random time of day. */
function dailyTimes(n: number, start: Date, from = DAY_FROM, to = DAY_TO) {
  const out: Date[] = [];
  const day = new Date(start); day.setHours(0, 0, 0, 0);
  const earliest = start.getHours() * 60 + start.getMinutes() + 15;
  if (earliest > to - 30) day.setDate(day.getDate() + 1);
  for (let i = 0; i < n; i++) {
    const sameDay = day.toDateString() === start.toDateString();
    const lo = sameDay ? Math.max(from, earliest) : from;
    const t = new Date(day.getTime() + Math.round((lo + Math.random() * (to - lo)) * 60) * 1000);
    t.setSeconds(Math.floor(Math.random() * 60));
    out.push(t);
    day.setDate(day.getDate() + 1);
  }
  return out;
}
/** Times for n posts: the first a few random minutes after start, then human gaps. */
function times(n: number, start: Date, g: Gaps) {
  if (g.daily) return dailyTimes(n, start, g.from, g.to);
  const out: Date[] = [];
  let t = start.getTime() + (2 * 60 + Math.floor(Math.random() * 13 * 60)) * 1000;
  for (let i = 0; i < n; i++) { if (i) t += humanGap(g) * 1000; out.push(new Date(t)); }
  return out;
}

function GapInput({ label, value, onChange }: { label: string; value: number; onChange: (m: number) => void }) {
  const { h, m } = hm(value);
  return (
    <label className="sc-gap">
      <span>{label}</span>
      <span className="ap-inline">
        <input className="input ap-num sc-small" type="number" min={0} max={72} value={h} aria-label={`${label} hours`}
          onChange={(e) => onChange(Math.min(72, Math.max(0, Number(e.target.value) || 0)) * 60 + m)} /> h
        <input className="input ap-num sc-small" type="number" min={0} max={59} value={m} aria-label={`${label} minutes`}
          onChange={(e) => onChange(h * 60 + Math.min(59, Math.max(0, Number(e.target.value) || 0)))} /> m
      </span>
    </label>
  );
}

export function Scheduler({ category, catalogTitle, accounts, videos, queue }: {
  category: Category; catalogTitle: string; accounts: LinkedAccount[]; videos: PickVideo[]; queue: QueueItem[];
}) {
  const [acct, setAcct] = useState<string[]>(accounts.length === 1 ? [accounts[0].id] : []);
  const [opts, setOpts] = useState<PostOptions>({ igKinds: ["reel"], shareToFeed: true, captionStyle: "full" });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [gaps, setGaps] = useState<Gaps>(PRESETS[0].g);
  const [start, setStart] = useState<string>("");
  const [plan, setPlan] = useState<Plan>([]);
  const [msg, setMsg] = useState<AutoPostState>({});
  const [mounted, setMounted] = useState(false);
  const [pending, run] = useTransition();

  // Per-account post options are remembered on this device.
  const key = acct.length ? `qz-ap-opts:${[...acct].sort().join(",")}` : "";
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!key) return;
    try { const saved = JSON.parse(localStorage.getItem(key) || "null"); if (saved?.igKinds?.length) setOpts(saved); } catch {}
  }, [key]);
  const setOpt = <K extends keyof PostOptions>(k: K, v: PostOptions[K]) =>
    setOpts((o) => { const n = { ...o, [k]: v }; if (key) localStorage.setItem(key, JSON.stringify(n)); return n; });

  const hasIg = accounts.some((a) => a.platform === "instagram" && acct.includes(a.id));
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? videos.filter((v) => v.title.toLowerCase().includes(s)) : videos;
  }, [q, videos]);
  const waiting = queue.filter((x) => x.status === "scheduled");
  const asKind = opts.igKinds.length === 2 ? "both" : opts.igKinds[0];

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const startAt = () => {
    const s = start ? new Date(start) : new Date();
    const lastWaiting = waiting.length ? new Date(waiting[waiting.length - 1].at) : null;
    // New posts follow the ones already waiting, so they never bunch up.
    if (!start && lastWaiting && lastWaiting > s) {
      if (gaps.daily) { const next = new Date(lastWaiting); next.setHours(0, 0, 0, 0); next.setDate(next.getDate() + 1); return next; }
      return new Date(lastWaiting.getTime() + humanGap(gaps) * 1000 - 5 * 60 * 1000);
    }
    return s;
  };
  const randomize = () => {
    const vids = shuffle(videos.filter((v) => picked.has(v.id)));
    const ts = times(vids.length, startAt(), gaps);
    setPlan(vids.map((v, i) => ({ video: v, at: ts[i] })));
    setMsg({});
  };
  const schedule = () => run(async () => {
    const r = await scheduleVideos(category, plan.map((p) => ({ videoId: p.video.id, at: p.at.toISOString() })), acct, opts);
    setMsg(r);
    if (r.ok) { setPlan([]); setPicked(new Set()); }
  });
  const reshuffleQueue = () => run(async () => {
    const ts = times(waiting.length, start ? new Date(start) : new Date(), gaps);
    setMsg(await retimeQueue(shuffle(waiting).map((w, i) => ({ id: w.id, at: ts[i].toISOString() }))));
  });
  const cancel = (ids: string[]) => {
    if (ids.length > 1 && !confirm(`Cancel ${ids.length} scheduled posts? Their videos go back to unclaimed.`)) return;
    run(async () => setMsg(await unscheduleQueue(ids)));
  };
  const override = (x: QueueItem) => {
    if (!confirm(`Post "${x.title}" now instead of ${stamp(new Date(x.at))}? The other posts keep their times.`)) return;
    run(async () => setMsg(await postNow(x.id)));
  };

  const planGaps = plan.map((p, i) => (i ? (p.at.getTime() - plan[i - 1].at.getTime()) / 1000 : 0));
  const avg = planGaps.length > 1 ? planGaps.slice(1).reduce((a, b) => a + b, 0) / (planGaps.length - 1) : 0;
  const ready = acct.length > 0 && plan.length > 0;

  return (
    <div className="sc">
      {/* 1. Account and how it posts */}
      <section className="panel sc-step">
        <h2 className="sc-h"><span className="sc-n">1</span> Account</h2>
        {accounts.length === 0 ? (
          <p className="muted small">No accounts for {catalogTitle} yet. <a href="/accounts">Link one, or assign one to this catalog.</a></p>
        ) : (
          <div className="ap-chips">
            {accounts.map((a) => (
              <label key={a.id} className={`ap-acct sc-acct ${acct.includes(a.id) ? "on" : ""}`}>
                <input type="checkbox" checked={acct.includes(a.id)} onChange={() => setAcct((x) => x.includes(a.id) ? x.filter((i) => i !== a.id) : [...x, a.id])} />
                <span className="acct-pic" aria-hidden="true">
                  {a.picture_url ? <img src={a.picture_url} alt="" referrerPolicy="no-referrer" /> : a.username.charAt(0).toUpperCase()}
                </span>
                <span className="acct-name">@{a.username} <small className="muted">{a.platform === "x" ? "X" : "Instagram"}</small></span>
              </label>
            ))}
          </div>
        )}

        {acct.length > 0 && (
          <div className="sc-opts">
            {hasIg && (
              <div className="field">
                <label>Post on Instagram as</label>
                <div className="sc-seg" role="radiogroup">
                  {([["reel", "Reel"], ["story", "Story"], ["both", "Reel + Story"]] as const).map(([k, l]) => (
                    <button key={k} type="button" role="radio" aria-checked={asKind === k} className={asKind === k ? "on" : ""}
                      onClick={() => setOpt("igKinds", k === "both" ? ["reel", "story"] : [k])}>{l}</button>
                  ))}
                </div>
                {opts.igKinds.includes("reel") && (
                  <label className="ap-check">
                    <input type="checkbox" checked={opts.shareToFeed} onChange={(e) => setOpt("shareToFeed", e.target.checked)} />
                    Reels in the main feed too <span className="muted small">(off: Reels tab only)</span>
                  </label>
                )}
                {opts.igKinds.includes("story") && <span className="muted small">Stories take videos of up to 60 seconds and 100 MB.</span>}
              </div>
            )}
            <div className="field">
              <label htmlFor="sc-cap">Caption</label>
              <select id="sc-cap" className="select ap-auto" value={opts.captionStyle} onChange={(e) => setOpt("captionStyle", e.target.value as PostOptions["captionStyle"])}>
                {CAPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <p className="muted small" style={{ margin: 0 }}>These options are remembered for {acct.length === 1 ? "this account" : "these accounts"}.</p>
          </div>
        )}
      </section>

      {/* 2. Videos */}
      <section className="panel sc-step">
        <div className="sc-head">
          <h2 className="sc-h"><span className="sc-n">2</span> Videos <span className="muted small">{picked.size} of {videos.length} unclaimed in {catalogTitle}</span></h2>
          <div className="ap-inline">
            <input className="input sc-search" placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set(videos.map((v) => v.id)))} disabled={!videos.length}>Select all {videos.length}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())} disabled={!picked.size}>Clear</button>
          </div>
        </div>
        {videos.length === 0 ? <p className="empty">No unclaimed videos left in {catalogTitle}.</p> : (
          <ul className="sc-grid">
            {shown.map((v) => (
              <li key={v.id}>
                <label className={`sc-vid ${picked.has(v.id) ? "on" : ""}`} title={v.title}>
                  <input type="checkbox" checked={picked.has(v.id)} onChange={() => toggle(v.id)} />
                  <span className="sc-thumb">{v.thumb ? <img src={v.thumb} alt="" loading="lazy" /> : null}</span>
                  <span className="sc-title">{v.title}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Timing */}
      <section className="panel sc-step">
        <h2 className="sc-h"><span className="sc-n">3</span> Timing</h2>
        <div className="ap-chips">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className={`ap-chip ${!!gaps.daily === !!p.g.daily && gaps.min === p.g.min && gaps.typ === p.g.typ && gaps.max === p.g.max && gaps.from === p.g.from && gaps.to === p.g.to ? "on" : ""}`} onClick={() => setGaps(p.g)}>{p.label}</button>
          ))}
        </div>
        <div className="sc-gaps">
          {!gaps.daily && <>
            <GapInput label="Shortest gap" value={gaps.min} onChange={(min) => setGaps((g) => ({ ...g, min }))} />
            <GapInput label="Usual gap" value={gaps.typ} onChange={(typ) => setGaps((g) => ({ ...g, typ }))} />
            <GapInput label="Longest gap" value={gaps.max} onChange={(max) => setGaps((g) => ({ ...g, max }))} />
          </>}
          <label className="sc-gap">
            <span>First post</span>
            <span className="ap-inline">
              <input className="input ap-auto" type="datetime-local" value={start} min={mounted ? toLocalInput(new Date()) : undefined} onChange={(e) => setStart(e.target.value)} />
              {start && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStart("")}>Soon</button>}
            </span>
          </label>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {gaps.daily
            ? `Each video gets its own day, starting with the first post's day, at a random time between ${clock(gaps.from ?? DAY_FROM)} and ${clock(gaps.to ?? DAY_TO)} (your time), to the second.`
            : "Most gaps land near the usual gap; some are much shorter or longer, anywhere between the shortest and longest, to the second."}
          {" "}The order of the videos is shuffled too.{!start && waiting.length ? " New posts start after the ones already scheduled." : ""}
        </p>
        <div className="ap-buttons">
          <button type="button" className="btn btn-cta" onClick={randomize} disabled={!picked.size || (!gaps.daily && (gaps.max < gaps.min || gaps.max === 0))}>
            {plan.length ? "Randomize again" : "Randomize"}
          </button>
        </div>
      </section>

      {/* 4. Preview and schedule */}
      {plan.length > 0 && (
        <section className="panel sc-step">
          <div className="sc-head">
            <h2 className="sc-h"><span className="sc-n">4</span> Preview <span className="muted small">{plan.length} posts · average gap {span(avg)} · last one {stamp(plan[plan.length - 1].at)}</span></h2>
          </div>
          <ol className="sc-plan">
            {plan.map((p, i) => (
              <li key={p.video.id}>
                <span className="sc-when">{stamp(p.at)}</span>
                <span className="sc-gapv muted small">{i ? `+${span(planGaps[i])}` : "first"}</span>
                <span className="sc-ptitle">{p.video.title}</span>
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${p.video.title}`} onClick={() => setPlan((x) => x.filter((_, j) => j !== i))}>Remove</button>
              </li>
            ))}
          </ol>
          <div className="ap-buttons">
            <button type="button" className="btn btn-cta" onClick={schedule} disabled={pending || !ready}>
              {pending ? "Scheduling…" : !acct.length ? "Pick an account first" : `Schedule ${plan.length} post${plan.length === 1 ? "" : "s"}`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={randomize} disabled={pending}>Randomize again</button>
          </div>
        </section>
      )}

      {msg.error && <p className="form-msg error" role="status">{msg.error}</p>}
      {msg.ok && <p className="form-msg ok" role="status">{msg.ok}</p>}

      {/* Scheduled */}
      <section className="row" aria-labelledby="sc-queue">
        <div className="row-head sc-head">
          <h2 id="sc-queue">Scheduled <span className="muted small">{waiting.length} waiting</span></h2>
          {waiting.length > 0 && (
            <div className="ap-inline">
              <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={reshuffleQueue} title="New random times for every waiting post, using the timing above">Randomize times</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => cancel(waiting.map((w) => w.id))}>Cancel all</button>
            </div>
          )}
        </div>
        {!queue.length ? <p className="empty">Nothing scheduled yet.</p> : (
          <ul className="ap-jobs">
            {queue.map((x) => (
              <li key={x.id}>
                <span className="sc-when">{mounted ? stamp(new Date(x.at)) : ""}</span>
                <span className="ap-title" title={x.title}>{x.title}</span>
                <span className="muted small">{x.accounts.map((a) => `@${a}`).join(", ")} · {x.kinds.join(" + ")}</span>
                {x.status === "scheduled" ? (
                  <>
                    {mounted && new Date(x.at).getTime() <= Date.now() + 60_000
                      ? <span className="badge amber">Posting soon</span>
                      : <span className="badge violet">Scheduled</span>}
                    <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => override(x)} title="Post this one now instead of at its scheduled time">Post now</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => cancel([x.id])}>Cancel</button>
                  </>
                ) : x.status === "skipped" ? <span className="badge red" title={x.result}>Skipped</span>
                  : x.posted === "done" && x.url ? <a className="badge green" href={x.url} target="_blank" rel="noreferrer">Posted</a>
                  : x.posted === "error" ? <span className="badge red" title={x.result}>Failed</span>
                  : <span className="badge amber">Posting…</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
