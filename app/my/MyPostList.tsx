import Link from "next/link";
import AddPostForm from "@/components/AddPostForm";
import { laneById, platformLabel, thumbnailUrl } from "@/lib/lanes";
import type { Post, Video } from "@/lib/types";
import { PostRowActions, UnclaimButton } from "./MyActions";

export type ClaimRow = {
  id: string; video_id: string; downloaded_at: string | null; posted_at: string | null; created_at: string;
  videos: Pick<Video, "id" | "title" | "category" | "language" | "thumbnail_path"> | null;
};

const statusClass = (s: Post["status"]) => (s === "verified" ? "green" : s === "rejected" ? "red" : "amber");
const statusLabel = (s: Post["status"]) => (s === "submitted" ? "in review" : s);

// One row per claimed video, with its post links underneath.
export default function MyPostList({ rows, posts }: { rows: ClaimRow[]; posts: Post[] }) {
  return (
    <ul className="mlist">
      {rows.map((c) => {
        const its = posts.filter((p) => p.claim_id === c.id);
        const thumb = thumbnailUrl(c.videos?.thumbnail_path ?? null);
        const lane = c.videos ? laneById(c.videos.category) : null;
        return (
          <li className="mrow" key={c.id}>
            <Link className="mthumb" href={`/catalog/${c.video_id}`} aria-hidden="true" tabIndex={-1}>
              {thumb ? <img src={thumb} alt="" loading="lazy" /> : lane ? <img className="fallback" src={lane.art} alt="" /> : null}
            </Link>

            <div className="mmain">
              <div className="mtop">
                <div style={{ minWidth: 0 }}>
                  <span className="muted small">{lane?.title}{c.videos ? ` · ${c.videos.language}` : ""}</span>
                  <h2><Link href={`/catalog/${c.video_id}`}>{c.videos?.title ?? "Removed video"}</Link></h2>
                </div>
                {c.posted_at ? (
                  <span className="badge green">✓ Posted {new Date(c.posted_at).toLocaleDateString()}</span>
                ) : (
                  <Link className="btn btn-cta btn-sm" href={`/catalog/${c.video_id}`}>Post it →</Link>
                )}
              </div>

              {its.length > 0 && (
                <ul className="pchips">
                  {its.map((p) => (
                    <li key={p.id} className="pchip">
                      <a href={p.url} target="_blank" rel="noopener noreferrer">{platformLabel(p.platform)} ↗</a>
                      <span>{p.views.toLocaleString()} views</span>
                      <span className={`badge ${statusClass(p.status)}`}>{statusLabel(p.status)}</span>
                      {p.admin_note && <span className="muted small">“{p.admin_note}”</span>}
                      <details className="pchip-edit">
                        <summary>Edit</summary>
                        <PostRowActions postId={p.id} views={p.views} />
                      </details>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mfoot">
                {c.posted_at && (
                  <details>
                    <summary className="muted small">{its.length ? "Add another link" : "Add your post link"}</summary>
                    <div style={{ marginTop: 10 }}><AddPostForm claimId={c.id} videoId={c.video_id} /></div>
                  </details>
                )}
                {!c.posted_at && <span className="muted small">{c.downloaded_at ? "Downloaded, not posted yet" : "Claimed"}</span>}
                {its.length === 0 && !c.posted_at && <UnclaimButton claimId={c.id} />}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
