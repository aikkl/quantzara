"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { chooseStyle } from "@/app/actions";
import PostedCheck from "@/components/PostedCheck";
import type { Category } from "@/lib/types";

export type StyleOption = {
  id: Category; num: string; title: string; kicker: string; blurb: string; art: string;
  taken: boolean; hashtags: string[];
  previews: { id: string; title: string; thumb: string | null; src: string | null }[];
};

function PreviewTile({ p }: { p: StyleOption["previews"][number] }) {
  const ref = useRef<HTMLVideoElement>(null);
  return (
    <div
      className="pv"
      onMouseEnter={() => ref.current?.play().catch(() => {})}
      onMouseLeave={() => { if (ref.current) { ref.current.pause(); ref.current.currentTime = 0; } }}
      onClick={() => { const v = ref.current; if (v) { if (v.paused) v.play().catch(() => {}); else v.pause(); } }}
    >
      {p.src ? (
        <video ref={ref} src={p.src} poster={p.thumb ?? undefined} muted loop playsInline preload="metadata" />
      ) : p.thumb ? <img src={p.thumb} alt="" /> : null}
      <span className="pv-play" aria-hidden="true">▶</span>
      <span className="pv-title">{p.title}</span>
    </div>
  );
}

export default function StylePicker({ options }: { options: StyleOption[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<StyleOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!confirm) return;
    dialogRef.current?.querySelector<HTMLButtonElement>("button.btn-cta")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !pending && !done) setConfirm(null); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [confirm, pending, done]);

  function lockIn() {
    if (!confirm) return;
    setError(null);
    start(async () => {
      const r = await chooseStyle(confirm.id);
      if (!r.ok) { setError(r.message); router.refresh(); return; }
      setDone(true);
      setTimeout(() => router.push("/catalog"), 1400);
    });
  }

  return (
    <>
      <div className="styles">
        {options.map((o) => (
          <article key={o.id} className={`style-card ${o.taken ? "is-taken" : ""} ${o.previews.length ? "" : "is-empty"}`} aria-labelledby={`st-${o.id}`}>
            <div className="style-info">
              <div className="style-top">
                <p className="eyebrow" style={{ margin: 0 }}><span className="num">{o.num}</span> {o.kicker}</p>
                <span className="actions" style={{ gap: 6 }}>
                  {o.previews.length > 0 && <span className="badge">{o.previews.length === 3 ? "3+ videos" : `${o.previews.length} video${o.previews.length === 1 ? "" : "s"}`}</span>}
                  <span className={`badge ${o.taken ? "red" : "green"}`}>{o.taken ? "Taken" : "Available"}</span>
                </span>
              </div>
              <h2 id={`st-${o.id}`}>{o.title}</h2>
              <p className="muted small">{o.blurb}</p>
              <div className="tag-row">
                {o.hashtags.map((h) => <span key={h} className="tag-chip">{h}</span>)}
              </div>
              <button
                className={`btn ${o.taken ? "btn-ghost" : "btn-cta"}`}
                disabled={o.taken}
                onClick={() => { setError(null); setConfirm(o); }}
              >
                {o.taken ? "Taken by another distributor" : `Choose ${o.title}`}
              </button>
            </div>
            {o.previews.length ? (
              <div className="style-previews" aria-label={`${o.title} previews`}>
                {o.previews.map((p) => <PreviewTile key={p.id} p={p} />)}
              </div>
            ) : (
              <div className="style-soon">
                <img className={o.id === "anime" ? "" : "blend"} src={o.art} alt="" />
                <div>
                  <strong>First videos are on the way</strong>
                  <p className="muted small">Lock it in now and its videos land in your catalog as soon as they&apos;re made.</p>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>

      {confirm && (
        <div className="sheet-backdrop" onClick={() => !pending && !done && setConfirm(null)}>
          <div
            ref={dialogRef}
            className="sheet panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lock-title"
            onClick={(e) => e.stopPropagation()}
          >
            {done ? (
              <div className="stack" style={{ justifyItems: "center", textAlign: "center", padding: "12px 0" }}>
                <PostedCheck label={`${confirm.title} is yours`} />
                <p className="muted small">Taking you to your catalog…</p>
              </div>
            ) : (
              <>
                <p className="eyebrow">Step 2 of 2</p>
                <h2 id="lock-title" style={{ fontSize: "1.5rem" }}>Lock in {confirm.title}?</h2>
                <ul className="lock-list">
                  <li>You&apos;ll be the <strong>only distributor</strong> posting {confirm.kicker.toLowerCase()} videos.</li>
                  <li>Your catalog shows only this style.</li>
                  <li>You can opt out any time. That frees it for someone else.</li>
                </ul>
                {error && <p className="form-msg error" role="status">{error}</p>}
                <div className="actions">
                  <button className="btn btn-cta" disabled={pending} onClick={lockIn}>{pending ? "Locking in…" : "Yes, lock it in"}</button>
                  <button className="btn btn-ghost" disabled={pending} onClick={() => setConfirm(null)}>Go back</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
