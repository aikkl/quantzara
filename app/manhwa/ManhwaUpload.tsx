"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { manhwaPagePath } from "@/lib/manhwa";
import { uploadMedia } from "@/lib/upload-client";

/** The last number in a file name: "p07.jpg" -> 7, "kling_..._12.png" -> 12. */
const numberIn = (name: string) => {
  const all = name.replace(/\.[a-z0-9]+$/i, "").match(/\d+/g);
  return all ? Number(all[all.length - 1]) : null;
};

// Admin: upload one chapter's pages. Files are numbered by the number in their name
// (p01, p02 …), or by name order if they have none. A page with the same number is replaced.
export default function ManhwaUpload({ nextChapter }: { nextChapter: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const chapter = Number((form.elements.namedItem("chapter") as HTMLInputElement).value);
    const files = [...((form.elements.namedItem("pages") as HTMLInputElement).files ?? [])]
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!chapter || chapter < 1) return setStatus("Enter a chapter number.");
    if (!files.length) return setStatus("Choose the page images.");

    const useNames = files.every((f) => numberIn(f.name) !== null) && new Set(files.map((f) => numberIn(f.name))).size === files.length;
    setBusy(true);
    let done = 0;
    for (const [i, f] of files.entries()) {
      const page = useNames ? numberIn(f.name)! : i + 1;
      setStatus(`Uploading page ${page} (${done + 1} of ${files.length})…`);
      const err = await uploadMedia("videos", manhwaPagePath(chapter, page), f, f.type || "image/jpeg");
      if (err) { setBusy(false); return setStatus(`Page ${page} failed: ${err}`); }
      done++;
    }
    setBusy(false);
    setStatus(`Uploaded ${done} page${done === 1 ? "" : "s"} to chapter ${chapter}.`);
    form.reset();
    router.refresh();
  }

  return (
    <form className="panel stack" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="mh-chapter">Chapter</label>
        <input className="input" id="mh-chapter" name="chapter" type="number" min={1} defaultValue={nextChapter} style={{ maxWidth: 120 }} />
      </div>
      <div className="field">
        <label htmlFor="mh-pages">Page images (JPG or PNG)</label>
        <input className="input" id="mh-pages" name="pages" type="file" accept="image/jpeg,image/png,image/webp" multiple />
      </div>
      <div>
        <button className="btn btn-cta" type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload pages"}</button>
      </div>
      {status && <p className="muted small" role="status">{status}</p>}
    </form>
  );
}
