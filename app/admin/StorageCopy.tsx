"use client";

import { useState } from "react";
import { type CopyItem, storageCopyPlan } from "@/app/actions";

type Row = CopyItem & { state?: "copying" | "copied" | "failed"; note?: string };

const typeFor = (it: CopyItem) => (it.bucket === "thumbnails" ? "image/jpeg" : it.path.endsWith(".mov") ? "video/quicktime" : "video/mp4");

// Copies every catalog file from Supabase Storage to Cloudflare R2 through this browser, keeping the same paths.
export default function StorageCopy({ backend, configured }: { backend: "r2" | "supabase"; configured: boolean }) {
  const [items, setItems] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setMsg(null);
    const plan = await storageCopyPlan();
    if (!plan.ok || !plan.items) { setRunning(false); return setMsg(plan.message); }
    const list: Row[] = plan.items.map((it) => ({ ...it, state: it.done ? "copied" : undefined }));
    setItems(list);
    const patch = (i: number, p: Partial<Row>) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, ...p } : x)));

    for (let i = 0; i < list.length; i++) {
      if (list[i].done) continue;
      patch(i, { state: "copying" });
      try {
        const src = await fetch(list[i].from);
        if (!src.ok) throw new Error(`Supabase answered ${src.status}`);
        const blob = await src.blob();
        const put = await fetch(list[i].to, { method: "PUT", body: blob, headers: { "Content-Type": typeFor(list[i]) } });
        if (!put.ok) throw new Error(`Cloudflare answered ${put.status}`);
        patch(i, { state: "copied" });
      } catch (e) {
        patch(i, { state: "failed", note: (e as Error).message });
      }
    }
    setRunning(false);
  }

  const copied = items.filter((x) => x.state === "copied").length;
  const failed = items.filter((x) => x.state === "failed").length;

  return (
    <div className="panel stack" style={{ maxWidth: 980 }}>
      <div>
        <h2 style={{ fontSize: "1.3rem" }}>File storage</h2>
        <p className="muted small" style={{ marginTop: 4 }}>
          Videos and thumbnails are served from <strong>{backend === "r2" ? "Cloudflare R2" : "Supabase Storage"}</strong>.
          {configured ? " Cloudflare R2 keys are set." : " Cloudflare R2 keys are not set yet."}
        </p>
      </div>
      <p className="muted small">
        Copy every catalog file to Cloudflare R2. Files already there are skipped, so it&apos;s safe to run again. Keep this tab open until it finishes.
      </p>
      <div className="actions" style={{ alignItems: "center" }}>
        <button className="btn btn-cta" disabled={running || !configured} onClick={run}>{running ? `Copying… ${copied}/${items.length}` : "Copy files to Cloudflare"}</button>
        {items.length > 0 && !running && <span className="small">{copied} of {items.length} in Cloudflare{failed ? `, ${failed} failed` : ""}.</span>}
        {msg && <span className="small" style={{ color: "var(--red)" }}>{msg}</span>}
      </div>
      {items.some((x) => x.state === "failed") && (
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--red)" }}>
          {items.filter((x) => x.state === "failed").map((x) => <li key={x.bucket + x.path}>{x.bucket}/{x.path}: {x.note}</li>)}
        </ul>
      )}
    </div>
  );
}
