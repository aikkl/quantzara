"use client";

import { useState, useTransition } from "react";
import { chooseStyle } from "@/app/actions";
import { LANES } from "@/lib/lanes";
import type { Category } from "@/lib/types";

export default function StylePicker() {
  const [selected, setSelected] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const lane = LANES.find((l) => l.id === selected);

  return (
    <>
      <div className="lanes" role="radiogroup" aria-label="Content styles">
        {LANES.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={selected === l.id}
            className={`lane lane-pick ${selected === l.id ? "picked" : ""}`}
            onClick={() => setSelected(l.id)}
          >
            <img className={l.id === "anime" ? "" : "blend"} src={l.art} alt="" />
            <span className="pick-dot" aria-hidden="true">✓</span>
            <div className="lane-meta">
              <p className="eyebrow" style={{ margin: 0 }}><span className="num">{l.num}</span> {l.kicker}</p>
              <h3>{l.title}</h3>
              <p className="muted small">{l.blurb}</p>
            </div>
          </button>
        ))}
      </div>

      <div className="panel stack" style={{ marginTop: 20, maxWidth: 560 }}>
        <p className="muted small">
          {lane
            ? <>You&apos;re locking in to <strong style={{ color: "var(--text)" }}>{lane.title}</strong> ({lane.kicker}). You can opt out later from your catalog.</>
            : "Select a style above."}
        </p>
        {error && <p className="form-msg error" role="status">{error}</p>}
        <button
          className="btn btn-cta"
          disabled={!selected || pending}
          onClick={() => start(async () => {
            const r = await chooseStyle(selected!);
            if (r && !r.ok) setError(r.message);
          })}
        >
          {pending ? "Locking in…" : "Lock in this style"}
        </button>
      </div>
    </>
  );
}
