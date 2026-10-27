"use client";

import { useState } from "react";
import { HASHTAGS, randomHashtags } from "@/lib/hashtags";
import type { Category } from "@/lib/types";

// Caption + 5 hashtags. "Randomize" swaps in 5 fresh hashtags from the style's 60-tag pool.
export default function CaptionBox({ caption, initialTags, style }: { caption: string; initialTags: string[]; style: Category }) {
  const [tags, setTags] = useState(initialTags);
  const [spin, setSpin] = useState(0);
  const [copied, setCopied] = useState<"all" | "tags" | null>(null);

  async function copy(what: "all" | "tags") {
    const text = what === "tags" ? tags.join(" ") : [caption, tags.join(" ")].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked: the text is visible to select manually */
    }
  }

  return (
    <div className="copybox caption-box">
      {caption && (
        <>
          <span className="muted small">Suggested caption</span>
          <pre>{caption}</pre>
        </>
      )}
      <div className="tags-head">
        <span className="muted small">Hashtags <span className="muted">· {HASHTAGS[style].length} in this style&apos;s pool</span></span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => { setTags((t) => randomHashtags(style, t)); setSpin((n) => n + 1); }}
        >
          <span className="dice" key={spin} aria-hidden="true">🎲</span> Randomize
        </button>
      </div>
      <div className="tag-row" key={spin} aria-live="polite">
        {tags.map((h, i) => <span key={h} className="tag-chip pop" style={{ animationDelay: `${i * 50}ms` }}>{h}</span>)}
      </div>
      <div className="actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy("all")}>{copied === "all" ? "✓ Copied" : "Copy caption + hashtags"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy("tags")}>{copied === "tags" ? "✓ Copied" : "Copy hashtags only"}</button>
      </div>
    </div>
  );
}
