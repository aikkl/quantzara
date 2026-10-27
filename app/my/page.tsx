import Link from "next/link";
import Header from "@/components/Header";
import AddPostForm from "@/components/AddPostForm";
import PostedCheck from "@/components/PostedCheck";
import { fmt, laneById, platformLabel } from "@/lib/lanes";
import { requireApproved } from "@/lib/supabase/server";
import type { Post, Video } from "@/lib/types";
import { PostRowActions, UnclaimButton } from "./MyActions";

type ClaimRow = { id: string; video_id: string; downloaded_at: string | null; posted_at: string | null; created_at: string; videos: Pick<Video, "id" | "title" | "category" | "language"> | null };

export default async function MyPostsPage() {
  const { supabase, user } = await requireApproved();
  const [{ data: claims }, { data: posts }] = await Promise.all([
    supabase.from("claims").select("id, video_id, downloaded_at, posted_at, created_at, videos(id, title, category, language)")
      .eq("distributor_id", user.id).order("created_at", { ascending: false }),
    supabase.from("posts").select("*").eq("distributor_id", user.id).order("created_at", { ascending: false }),
  ]);

  const allPosts = (posts ?? []) as Post[];
  const totalViews = allPosts.reduce((s, p) => s + p.views, 0);
  const verifiedViews = allPosts.filter((p) => p.status === "verified").reduce((s, p) => s + p.views, 0);
  const rows = (claims ?? []) as unknown as ClaimRow[];

  return (
    <>
      <Header active="my" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Tracking</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>My posts</h1>
          <p className="section-blurb">Every video you claimed, where you posted it, and how it's doing. Update views any time; changes go back to review.</p>
        </div>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Downloaded</span><b>{rows.filter((r) => r.downloaded_at).length}</b></div>
          <div className="panel stat"><span className="muted small">Videos posted</span><b>{rows.filter((r) => r.posted_at).length}<span className="muted small"> / {rows.length} claimed</span></b></div>
          <div className="panel stat"><span className="muted small">Posts submitted</span><b>{allPosts.length}</b></div>
          <div className="panel stat"><span className="muted small">Total views</span><b>{fmt(totalViews)}</b></div>
          <div className="panel stat"><span className="muted small">Verified views</span><b className="grad-text">{fmt(verifiedViews)}</b></div>
        </div>

        {rows.length === 0 && (
          <p className="empty">You haven't claimed any videos yet. <Link href="/catalog" style={{ color: "var(--accent-soft)" }}>Browse the catalog</Link>.</p>
        )}

        <div className="stack">
          {rows.map((c) => {
            const its = allPosts.filter((p) => p.claim_id === c.id);
            return (
              <section className="panel stack" key={c.id}>
                <div className="row-head" style={{ margin: 0 }}>
                  <div>
                    <p className="muted small">{c.videos ? laneById(c.videos.category).title : ""} · {c.videos?.language}</p>
                    <h2 style={{ fontSize: "1.15rem" }}>
                      <Link href={`/catalog/${c.video_id}`}>{c.videos?.title ?? "Removed video"}</Link>
                    </h2>
                  </div>
                  <div className="actions" style={{ alignItems: "center" }}>
                    {c.posted_at
                      ? <PostedCheck animate={false} label={`Posted ${new Date(c.posted_at).toLocaleDateString()}`} />
                      : c.downloaded_at
                        ? <span className="badge green">✓ Downloaded</span>
                        : <span className="badge amber">Claimed</span>}
                    {its.length === 0 && !c.posted_at && <UnclaimButton claimId={c.id} />}
                  </div>
                </div>

                {its.length > 0 && (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Platform</th><th>Link</th><th>Views</th><th>Status</th><th>Update</th></tr></thead>
                      <tbody>
                        {its.map((p) => (
                          <tr key={p.id}>
                            <td>{platformLabel(p.platform)}</td>
                            <td><a href={p.url} target="_blank" rel="noopener noreferrer">{p.url}</a></td>
                            <td>{p.views.toLocaleString()}</td>
                            <td>
                              <span className={`badge ${p.status === "verified" ? "green" : p.status === "rejected" ? "red" : "amber"}`}>{p.status}</span>
                              {p.admin_note && <div className="muted small" style={{ marginTop: 4 }}>{p.admin_note}</div>}
                            </td>
                            <td><PostRowActions postId={p.id} views={p.views} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <details>
                  <summary className="muted small" style={{ cursor: "pointer" }}>Add another post of this video</summary>
                  <div style={{ marginTop: 12 }}><AddPostForm claimId={c.id} videoId={c.video_id} /></div>
                </details>
              </section>
            );
          })}
        </div>
      </main>
    </>
  );
}
