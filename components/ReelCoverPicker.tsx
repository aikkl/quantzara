"use client";

import { useRef, useState } from "react";

/** A custom Instagram Reel cover, uploaded and ready to post. */
export type ReelCover = { path: string; url: string; preview: string; width: number; height: number };

// Meta takes a Reel cover only as a JPEG (max 8 MB; 9:16, 1080 × 1920, recommended). The site's upload limit is lower.
const MAX_UPLOAD = 4 * 1024 * 1024;
const REC_W = 1080;
const REC_H = 1920;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image couldn't be opened. Choose another JPG or PNG.")); };
    img.src = url;
  });
}

/**
 * Turns a JPG or PNG into the JPEG Instagram takes. Images bigger than they need to be are scaled down,
 * keeping at least 1080 × 1920 px of the middle 9:16 part that Instagram shows.
 */
async function toJpeg(file: File) {
  const img = await loadImage(file);
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error("That image couldn't be opened. Choose another JPG or PNG.");
  const scale = Math.min(1, Math.max(REC_W / w0, REC_H / h0));
  const width = Math.round(w0 * scale);
  const height = Math.round(h0 * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't prepare the image.");
  ctx.fillStyle = "#ffffff"; // a PNG's see-through parts would turn black in a JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  for (const quality of [0.92, 0.85, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob) throw new Error("Your browser couldn't prepare the image.");
    if (blob.size <= MAX_UPLOAD) return { blob, width, height };
  }
  throw new Error("That image is too large. Use one under 4 MB.");
}

/** Uploads with progress (fetch can't report upload progress). */
function upload(blob: Blob, onProgress: (pct: number) => void): Promise<{ path: string; url: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", blob, "cover.jpg");
    xhr.open("POST", "/api/publish/cover");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      const body = xhr.response as { path?: string; url?: string; error?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.path && body.url) resolve({ path: body.path, url: body.url });
      else reject(new Error(body?.error || (xhr.status === 413 ? "That image is too large. Use one under 4 MB." : "Couldn't upload the cover. Try again.")));
    };
    xhr.onerror = () => reject(new Error("Network error while uploading the cover. Try again."));
    xhr.send(form);
  });
}

/** Deletes an uploaded cover from storage (best effort). */
export const discard = (path: string) => fetch(`/api/publish/cover?path=${encodeURIComponent(path)}`, { method: "DELETE" }).catch(() => {});

export default function ReelCoverPicker({ cover, onChange, onBusy, storyToo }: {
  cover: ReelCover | null;
  onChange: (cover: ReelCover | null) => void;
  /** True while a cover is being prepared or uploaded, so the post waits for it. */
  onBusy: (busy: boolean) => void;
  /** A Story is being posted too: it can't take a cover. */
  storyToo: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The panel keeps the cover while this picker is hidden (e.g. "Try again"), so a preview is only freed when replaced or removed.
  const forget = (c: ReelCover) => { discard(c.path); URL.revokeObjectURL(c.preview); };

  async function pick(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    setError(null);
    if (!/^image\/(jpeg|png)$/.test(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) {
      setError("Choose a JPG or PNG image.");
      return;
    }
    onBusy(true);
    setProgress(0);
    try {
      const jpeg = await toJpeg(file);
      const saved = await upload(jpeg.blob, setProgress);
      if (cover) forget(cover);
      onChange({ ...saved, preview: URL.createObjectURL(jpeg.blob), width: jpeg.width, height: jpeg.height });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  }

  function remove() {
    if (!cover) return;
    forget(cover);
    onChange(null);
    setError(null);
  }

  const uploading = progress !== null;
  const ratio = cover ? cover.width / cover.height : 0;
  const notTall = cover && Math.abs(ratio - 9 / 16) > 0.01;
  const small = cover && (cover.width < REC_W || cover.height < REC_H);

  return (
    <div className="cover-pick">
      <span className="muted small">Reel cover</span>
      <div className="cover-row">
        <div className={`cover-frame ${cover ? "has" : ""}`}>
          {cover ? <img src={cover.preview} alt="Custom Reel cover preview" /> : <span>Catalog thumbnail</span>}
        </div>
        <div className="cover-side">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            hidden
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <div className="actions" style={{ gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => input.current?.click()}>
              {cover ? "Replace thumbnail" : "Upload Custom Thumbnail"}
            </button>
            {cover && <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={remove}>Remove</button>}
          </div>
          {progress !== null && (
            <div className="cover-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Uploading cover">
              <span style={{ width: `${progress}%` }} />
              <em>{progress < 100 ? `Uploading… ${progress}%` : "Saving…"}</em>
            </div>
          )}
          {!uploading && !cover && <span className="muted small">JPG or PNG. 1080 × 1920 px (9:16) recommended. Without one, the catalog thumbnail is used.</span>}
          {!uploading && cover && (
            <span className="muted small">
              {cover.width} × {cover.height} px.{" "}
              {notTall ? "Not 9:16, so Instagram shows the middle part (as in the preview)." : small ? "1080 × 1920 px is recommended for a sharp cover." : "Ready."}
            </span>
          )}
          {cover && storyToo && <span className="muted small">Stories can&apos;t have a cover, so it&apos;s used on the Reel only.</span>}
          {error && <span className="form-msg error" role="status">{error}</span>}
        </div>
      </div>
    </div>
  );
}
