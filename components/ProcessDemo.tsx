"use client";

import { useEffect, useRef, useState } from "react";

// A looping, scripted walkthrough: a fake cursor picks a video, downloads it,
// copies the caption and hashtags, posts it and submits the link.
// Positions are percentages of the stage so the cursor lines up at any size.

type Pt = { x: number; y: number };

const TARGET = {
  rest: { x: 88, y: 88 },
  card: { x: 50, y: 52 },
  download: { x: 53, y: 38.5 },
  copy: { x: 76, y: 38.5 },
  link: { x: 60, y: 76.5 },
  submit: { x: 86, y: 76.5 },
} satisfies Record<string, Pt>;

// Each phase: when it starts (ms), where the cursor is, and whether it clicks.
const PHASES: { at: number; cursor: Pt; click?: boolean }[] = [
  { at: 0, cursor: TARGET.rest },            // 0 catalog
  { at: 500, cursor: TARGET.card },          // 1 move to a video
  { at: 1500, cursor: TARGET.card, click: true }, // 2 open it
  { at: 2100, cursor: TARGET.download },     // 3 move to download
  { at: 3000, cursor: TARGET.download, click: true }, // 4 downloaded
  { at: 4000, cursor: TARGET.copy },         // 5 move to copy
  { at: 4800, cursor: TARGET.copy, click: true }, // 6 copied
  { at: 5800, cursor: TARGET.rest },         // 7 posting on socials
  { at: 7600, cursor: TARGET.link, click: true }, // 8 paste link
  { at: 9300, cursor: TARGET.submit },       // 9 move to submit
  { at: 9900, cursor: TARGET.submit, click: true }, // 10 submitted
];
const LOOP_MS = 12500;

const STEPS = [
  { label: "Pick a video", from: 0, to: 2 },
  { label: "Download it", from: 3, to: 4 },
  { label: "Copy caption and hashtags", from: 5, to: 6 },
  { label: "Post on your channels", from: 7, to: 7 },
  { label: "Submit your post link", from: 8, to: 10 },
];

const LINK = "tiktok.com/@you/video/7431";

export default function ProcessDemo() {
  const [phase, setPhase] = useState(0);
  const [typed, setTyped] = useState(0);
  const [reduced, setReduced] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    if (mq.matches) { setPhase(10); setTyped(LINK.length); return; }

    let timers: number[] = [];
    let visible = false;
    const run = () => {
      timers.forEach(clearTimeout);
      timers = [];
      setPhase(0);
      setTyped(0);
      PHASES.forEach((p, i) => timers.push(window.setTimeout(() => setPhase(i), p.at)));
      for (let c = 1; c <= LINK.length; c++) {
        timers.push(window.setTimeout(() => setTyped(c), PHASES[8].at + 150 + c * 40));
      }
      timers.push(window.setTimeout(() => { if (visible) run(); }, LOOP_MS));
    };

    // Only animate while the demo is on screen.
    const io = new IntersectionObserver(([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      if (visible && !was) run();
      if (!visible) { timers.forEach(clearTimeout); timers = []; }
    }, { threshold: 0.25 });
    if (stageRef.current) io.observe(stageRef.current);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, []);

  const p = PHASES[phase];
  const detail = phase >= 2;
  const downloaded = phase >= 4;
  const copied = phase >= 6;
  const posting = phase === 7;
  const linkActive = phase >= 8;
  const submitted = phase >= 10;
  const activeStep = STEPS.findIndex((s) => phase >= s.from && phase <= s.to);

  return (
    <div className="demo">
      <ol className="demo-steps">
        {STEPS.map((s, i) => (
          <li key={s.label} className={i === activeStep ? "on" : i < activeStep ? "done" : ""}>
            <span className="demo-n">{i < activeStep ? "✓" : i + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>

      <div className="demo-window" aria-hidden="true">
        <div className="demo-bar"><i /><i /><i /><span>quantzara.com/catalog</span></div>
        <div className="demo-stage" ref={stageRef}>
          {/* Catalog screen */}
          <div className={`demo-screen ${detail ? "out" : ""}`}>
            <div className="demo-heading">Futures Four <small>Anime</small></div>
            {[6, 37, 68].map((left, i) => (
              <div key={left} className={`demo-card ${i === 1 && phase === 1 ? "hover" : ""}`} style={{ left: `${left}%` }}>
                <img src={["/assets/anime/hina-peace.webp", "/assets/anime/akane-wave.webp", "/assets/anime/toki-point.webp"][i]} alt="" />
                <span>Ep. {i + 1}</span>
              </div>
            ))}
          </div>

          {/* Video screen */}
          <div className={`demo-screen ${detail ? "" : "out"}`}>
            <div className="demo-video"><img src="/assets/anime/akane-wave.webp" alt="" /><b>▶</b></div>
            <div className="demo-title">Akane explains fair value gaps</div>
            <div className={`demo-btn cta ${downloaded ? "ok" : ""}`} style={{ left: "42%", top: "34%", width: "22%" }}>
              {downloaded ? "✓ Downloaded" : "Download video"}
            </div>
            <div className={`demo-btn ${copied ? "ok" : ""}`} style={{ left: "66%", top: "34%", width: "20%" }}>
              {copied ? "✓ Copied" : "Copy caption"}
            </div>
            <div className={`demo-caption ${copied ? "flash" : ""}`}>
              Akane breaks down fair value gaps in 30 seconds.
              <em>#trading #futures #tradezara #fvg</em>
            </div>
            <div className={`demo-input ${linkActive ? "focus" : ""}`}>
              {typed ? `https://${LINK.slice(0, typed)}` : <span>Paste your post link…</span>}
            </div>
            <div className={`demo-btn cta ${submitted ? "ok" : ""}`} style={{ left: "80%", top: "72%", width: "12%" }}>
              {submitted ? "✓" : "Submit"}
            </div>
            {submitted && <div className="demo-toast">Submitted for review · tracking views</div>}
          </div>

          {/* Posting overlay */}
          <div className={`demo-phone ${posting ? "in" : ""}`}>
            <img src="/assets/anime/akane-wave.webp" alt="" />
            <div>Posting to TikTok, Reels and Shorts…</div>
            <b>✓ Live</b>
          </div>

          {!reduced && (
            <div className={`demo-cursor ${p.click ? "click" : ""}`} style={{ left: `${p.cursor.x}%`, top: `${p.cursor.y}%` }}>
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 2l16 9-7 2-3 7z" fill="#fff" stroke="#04060e" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
