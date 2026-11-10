"use client";

import { useState, useTransition } from "react";
import { cancelRefill, createConnectorLink, revokeConnectorLink } from "@/app/actions";
import type { ConnectorToken } from "@/lib/types";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "Never");

export function ConnectorLinks({ tokens }: { tokens: ConnectorToken[] }) {
  const [pending, start] = useTransition();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function create() {
    start(async () => {
      const r = await createConnectorLink();
      if (r.ok && r.url) { setUrl(r.url); setCopied(false); setError(null); } else setError(r.message);
    });
  }

  async function copy() {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* the link is visible to select manually */ }
  }

  const active = tokens.filter((t) => !t.revoked_at);

  return (
    <div className="panel stack" style={{ maxWidth: 980 }}>
      <div>
        <h2 style={{ fontSize: "1.3rem" }}>Connect Claude</h2>
        <p className="muted small" style={{ marginTop: 4 }}>
          When a distributor posts a video, it leaves the catalog and a refill is queued for its style. Claude reads the queue,
          makes a fresh video in that style and uploads it here.
        </p>
      </div>

      <ol className="muted small" style={{ paddingLeft: 18, display: "grid", gap: 4 }}>
        <li>Press <strong>Create connector link</strong> and copy it. It is shown only once.</li>
        <li>In Claude, open <strong>Settings → Connectors → Add custom connector</strong>, name it QuantZara and paste the link.</li>
        <li>In any chat, ask Claude: &ldquo;Check the QuantZara refill queue and make the videos.&rdquo;</li>
      </ol>

      <div className="actions" style={{ alignItems: "center" }}>
        <button className="btn btn-cta" disabled={pending} onClick={create}>{pending ? "Creating…" : "Create connector link"}</button>
        {error && <span className="small" style={{ color: "var(--red, #f87171)" }}>{error}</span>}
      </div>

      {url && (
        <div className="copybox stack" style={{ gap: 8 }}>
          <span className="small"><strong>Your connector link</strong> <span className="muted">(keep it private: anyone with it can upload videos)</span></span>
          <code style={{ wordBreak: "break-all", fontSize: ".85rem" }}>{url}</code>
          <div className="actions"><button className="btn btn-ghost btn-sm" onClick={copy}>{copied ? "✓ Copied" : "Copy link"}</button></div>
        </div>
      )}

      {active.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Link created</th><th>Last used by Claude</th><th></th></tr></thead>
            <tbody>
              {active.map((t) => (
                <tr key={t.id}>
                  <td>{when(t.created_at)}</td>
                  <td>{when(t.last_used_at)}</td>
                  <td><button className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => { await revokeConnectorLink(t.id); })}>Turn off</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function CancelRefillButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => { await cancelRefill(id); })}>
      Cancel
    </button>
  );
}
