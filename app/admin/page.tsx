import Link from "next/link";
import Header from "@/components/Header";
import { fmt, laneById, platformLabel } from "@/lib/lanes";
import { requireAdmin } from "@/lib/supabase/server";
import type { Claim, ConnectorToken, Post, Profile, RefillRequest, Video } from "@/lib/types";
import { DeletePostedFilesButton, DeleteVideoButton, PublishToggle, ReviewButtons, StatusButtons } from "./AdminActions";
import BulkUploadForm from "./BulkUploadForm";
import { CancelRefillButton, ConnectorLinks } from "./ClaudeConnector";
import StorageCopy from "./StorageCopy";
import UploadVideoForm from "./UploadVideoForm";
import { r2Configured, usesR2 } from "@/lib/storage";

const TABS = [
  { id: "review", label: "Post review" },
  { id: "people", label: "Distributors" },
  { id: "videos", label: "Videos" },
  { id: "upload", label: "Upload" },
  { id: "claude", label: "Claude refills" },
  { id: "storage", label: "Storage" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { supabase } = await requireAdmin();
  const requested = (await searchParams).tab;
  const tab = (TABS.find((t) => t.id === requested)?.id ?? "review") as Tab;

  const [{ data: p }, { data: v }, { data: c }, { data: po }, { data: rf }, { data: tk }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    supabase.from("videos").select("*").order("created_at", { ascending: false }),
    supabase.from("claims").select("*"),
    supabase.from("posts").select("*").order("created_at", { ascending: false }),
    supabase.from("refill_requests").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("mcp_tokens").select("id, created_at, last_used_at, revoked_at").order("created_at", { ascending: false }),
  ]);
  const profiles = (p ?? []) as Profile[];
  const videos = (v ?? []) as Video[];
  const claims = (c ?? []) as Claim[];
  const posts = (po ?? []) as Post[];
  const refills = (rf ?? []) as RefillRequest[];
  const tokens = (tk ?? []) as ConnectorToken[];
  const openRefills = refills.filter((x) => x.status === "waiting" || x.status === "working");

  const nameOf = (id: string) => { const x = profiles.find((y) => y.id === id); return x?.full_name || x?.email || "Unknown"; };
  const videoOf = (id: string) => videos.find((y) => y.id === id);
  const verified = posts.filter((x) => x.status === "verified");
  const queue = posts.filter((x) => x.status === "submitted");
  const pending = profiles.filter((x) => x.status === "pending");

  return (
    <>
      <Header active="admin" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Admin</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Control room</h1>
        </div>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Applications waiting</span><b>{pending.length}</b></div>
          <div className="panel stat"><span className="muted small">Posts to review</span><b>{queue.length}</b></div>
          <div className="panel stat"><span className="muted small">Videos in catalog</span><b>{videos.length}</b></div>
          <div className="panel stat"><span className="muted small">Verified views</span><b className="grad-text">{fmt(verified.reduce((s, x) => s + x.views, 0))}</b></div>
        </div>

        <nav className="tabs" aria-label="Admin sections">
          {TABS.map((t) => (
            <Link key={t.id} href={`/admin?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined}>
              {t.label}{t.id === "review" && queue.length ? ` (${queue.length})` : ""}{t.id === "people" && pending.length ? ` (${pending.length})` : ""}{t.id === "claude" && openRefills.length ? ` (${openRefills.length})` : ""}
            </Link>
          ))}
        </nav>

        {tab === "review" && (
          posts.length === 0 ? <p className="empty">No posts submitted yet.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Distributor</th><th>Video</th><th>Platform</th><th>Link</th><th>Views</th><th>Status</th><th>Review</th></tr></thead>
                <tbody>
                  {[...queue, ...posts.filter((x) => x.status !== "submitted")].map((x) => (
                    <tr key={x.id}>
                      <td>{nameOf(x.distributor_id)}</td>
                      <td>{videoOf(x.video_id)?.title ?? "Removed"}</td>
                      <td>{platformLabel(x.platform)}</td>
                      <td><a href={x.url} target="_blank" rel="noopener noreferrer">{x.url}</a></td>
                      <td>{x.views.toLocaleString()}</td>
                      <td><span className={`badge ${x.status === "verified" ? "green" : x.status === "rejected" ? "red" : "amber"}`}>{x.status}</span></td>
                      <td><ReviewButtons postId={x.id} status={x.status} note={x.admin_note} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "people" && (
          profiles.length === 0 ? <p className="empty">No one has signed up yet.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Channels</th><th>Languages</th><th>Style</th><th>Why join</th><th>Posted</th><th>Verified views</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {[...pending, ...profiles.filter((x) => x.status !== "pending")].map((x) => (
                    <tr key={x.id}>
                      <td><strong>{x.full_name || "—"}</strong><div className="muted small">{x.email}</div>{x.role === "admin" && <span className="badge violet">admin</span>}</td>
                      <td style={{ whiteSpace: "pre-wrap", maxWidth: 220 }}>{x.handles}</td>
                      <td>{x.languages}</td>
                      <td>{x.content_style ? laneById(x.content_style).title : <span className="muted">—</span>}</td>
                      <td style={{ whiteSpace: "pre-wrap", maxWidth: 260 }} className="muted">{x.pitch}</td>
                      <td>{claims.filter((y) => y.distributor_id === x.id && y.posted_at).length} / {claims.filter((y) => y.distributor_id === x.id).length}</td>
                      <td>{fmt(verified.filter((y) => y.distributor_id === x.id).reduce((s, y) => s + y.views, 0))}</td>
                      <td><span className={`badge ${x.status === "approved" ? "green" : x.status === "rejected" ? "red" : "amber"}`}>{x.status}</span></td>
                      <td>{x.role !== "admin" && <StatusButtons profileId={x.id} status={x.status} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "videos" && videos.length > 0 && (
          <DeletePostedFilesButton left={videos.filter((x) => !x.file_deleted_at
            && (claims.some((y) => y.video_id === x.id && y.posted_at) || posts.some((y) => y.video_id === x.id))).length} />
        )}

        {tab === "videos" && (
          videos.length === 0 ? <p className="empty">No videos yet. <Link href="/admin?tab=upload" style={{ color: "var(--accent-soft)" }}>Upload the first one</Link>.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Title</th><th>Side</th><th>Language</th><th>Claimed</th><th>Downloaded</th><th>Posted</th><th>Links</th><th>Verified views</th><th>Visible</th><th></th></tr></thead>
                <tbody>
                  {videos.map((x) => (
                    <tr key={x.id}>
                      <td><Link href={`/catalog/${x.id}`}>{x.title}</Link></td>
                      <td>{laneById(x.category).title}</td>
                      <td>{x.language}</td>
                      <td>{claims.filter((y) => y.video_id === x.id).length}</td>
                      <td>{claims.filter((y) => y.video_id === x.id && y.downloaded_at).length}</td>
                      <td>{claims.filter((y) => y.video_id === x.id && y.posted_at).length}</td>
                      <td>{posts.filter((y) => y.video_id === x.id).length}</td>
                      <td>{fmt(verified.filter((y) => y.video_id === x.id).reduce((s, y) => s + y.views, 0))}</td>
                      <td>{x.file_deleted_at ? <span className="muted small">File deleted</span> : <PublishToggle videoId={x.id} published={x.is_published} />}</td>
                      <td><DeleteVideoButton videoId={x.id} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "upload" && (
          <div className="stack" style={{ gap: 24 }}>
            <BulkUploadForm existingTitles={videos.map((x) => x.title)} />
            <UploadVideoForm />
          </div>
        )}

        {tab === "storage" && <StorageCopy backend={usesR2() ? "r2" : "supabase"} configured={r2Configured()} />}

        {tab === "claude" && (
          <div className="stack" style={{ gap: 24 }}>
            <ConnectorLinks tokens={tokens} />
            <div className="stack" style={{ gap: 10 }}>
              <h2 style={{ fontSize: "1.3rem" }}>Refill queue</h2>
              {refills.length === 0 ? <p className="empty">Nothing yet. A refill is queued each time a distributor posts a video.</p> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Requested</th><th>Style</th><th>Posted video</th><th>Status</th><th>Fresh video</th><th></th></tr></thead>
                    <tbody>
                      {refills.map((x) => {
                        const fresh = x.new_video_id ? videoOf(x.new_video_id) : undefined;
                        return (
                          <tr key={x.id}>
                            <td>{new Date(x.created_at).toLocaleString()}</td>
                            <td>{laneById(x.category).title}</td>
                            <td>{x.source_video_id ? videoOf(x.source_video_id)?.title ?? "Removed" : "Removed"}</td>
                            <td><span className={`badge ${x.status === "done" ? "green" : x.status === "working" ? "violet" : x.status === "cancelled" ? "" : "amber"}`}>{x.status === "working" ? "Claude is on it" : x.status}</span></td>
                            <td>{fresh ? <Link href={`/catalog/${fresh.id}`}>{fresh.title}</Link> : <span className="muted">—</span>}</td>
                            <td>{(x.status === "waiting" || x.status === "working") && <CancelRefillButton id={x.id} />}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
