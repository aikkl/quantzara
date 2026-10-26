"use client";

import { useEffect, useRef } from "react";

// Site-wide live background: drifting color orbs, a moving perspective grid,
// rising candlesticks, a self-drawing price line and a spotlight that follows the cursor.
// Everything is transform/opacity-only and pauses for prefers-reduced-motion.

// Fixed pseudo-random layout so server and client render the same markup.
const CANDLES = Array.from({ length: 22 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return {
    left: `${(r(1) * 100).toFixed(2)}%`,
    height: Math.round(18 + r(2) * 46),
    wick: Math.round(10 + r(3) * 22),
    dur: (16 + r(4) * 18).toFixed(1),
    delay: (-r(5) * 30).toFixed(1),
    up: r(6) > 0.42,
    scale: (0.6 + r(7) * 0.9).toFixed(2),
  };
});

const PRICE_PATH =
  "M0 260 L60 240 L110 252 L160 210 L210 222 L260 180 L300 196 L350 150 L400 168 L450 120 L500 140 " +
  "L540 100 L600 130 L650 90 L700 112 L760 70 L810 96 L860 60 L920 84 L970 40 L1040 66 L1100 30 L1160 52 L1200 20";

export default function BackgroundFX() {
  const spot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, x = innerWidth / 2, y = innerHeight / 3, tx = x, ty = y;
    const move = (e: PointerEvent) => { tx = e.clientX; ty = e.clientY; };
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      spot.current?.style.setProperty("transform", `translate(${x}px, ${y}px)`);
      raf = requestAnimationFrame(tick);
    };
    addEventListener("pointermove", move, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="fx" aria-hidden="true">
      <div className="fx-orb o1" />
      <div className="fx-orb o2" />
      <div className="fx-orb o3" />
      <div className="fx-orb o4" />

      <svg className="fx-line" viewBox="0 0 1200 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fx-line-g" x1="0" x2="1">
            <stop offset="0" stopColor="#f43f5e" stopOpacity="0" />
            <stop offset=".3" stopColor="#ec4899" />
            <stop offset=".7" stopColor="#a855f7" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <path d={PRICE_PATH} />
      </svg>

      <div className="fx-candles">
        {CANDLES.map((c, i) => (
          <span
            key={i}
            className={`fx-candle ${c.up ? "up" : "down"}`}
            style={{
              left: c.left,
              height: c.height,
              animationDuration: `${c.dur}s`,
              animationDelay: `${c.delay}s`,
              ["--wick" as string]: `${c.wick}px`,
              ["--s" as string]: c.scale,
            }}
          />
        ))}
      </div>

      <div className="fx-grid" />
      <div className="fx-spot" ref={spot} />
      <div className="fx-vignette" />
    </div>
  );
}
