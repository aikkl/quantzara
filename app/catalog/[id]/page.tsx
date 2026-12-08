import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import { laneById, platformLabel } from "@/lib/lanes";
import { requireApproved } from "@/lib/supabase/server";
import type { Claim, Post, Video } from "@/lib/types";
import CaptionBox from "@/components/CaptionBox";
import { defaultHashtags } from "@/lib/hashtags";
import { forCatalog, listLinked } from "@/lib/social/accounts";
import { videoUrl } from "@/lib/storage";
import ClaimPanel from "./ClaimPanel";

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireApproved();

  const { data: video } = await supabase.from("videos").select("*").eq("id", id).maybeSingle<Video>();
  if (!video) notFound();

  const [{ data: claim }, previewUrl, downloadUrl] = await Promise.all([
    supabase.from("claims").select("*").eq("video_id", id).eq("distributor_id", user.id).maybeSingle<Claim>(),
    video.file_deleted_at ? null : videoUrl(supabase, video.video_path),
    video.file_deleted_at ? null : videoUrl(supabase, video.video_path, 60 * 60, `${video.title.replace(/[^\w\- ]+/g, "").trim() || "video"}.mp4`),
  ]);

  // Accounts assigned to another catalog never show here.
  const linked = claim ? forCatalog(await listLinked(supabase, user.id), video.category) : [];
  const { data: posts } = claim
    ? await supabase.from("posts").select("*").eq("claim_id", claim.id).order("created_at", { ascending: false })
    : { data: [] as Post[] };

  const lane = laneById(video.category);
  const ownTags = video.hashtags.split(/\s+/).filter((t) => t.startsWith("#") && t.length > 1).slice(0, 5);
  const initialTags = ownTags.length ? ownTags : defaultHashtags(video.category);
  const defaultCaption = [video.caption, initialTags.join(" ")].filter(Boolean).join("\n\n");

  return (
    <>
      <Header active="catalog" />
      <main className="container">
        <p style={{ paddingTop: 24 }}><Link className="muted small" href="/catalog">← Back to catalog</Link></p>
        <div className="detail">
          {previewUrl ? (
            <video className="player" src={previewUrl} controls playsInline preload="metadata" />
          ) : (
            <div className="empty">{video.file_deleted_at ? "Posted. The video file was deleted after posting." : "The video file couldn't be loaded."}</div>
          )}

          <div className="stack">
            <div>
              <p className="eyebrow" style={{ margin: 0 }}><span className="num">{lane.num}</span> {lane.title}</p>
              <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>{video.title}</h1>
              <div className="actions" style={{ marginTop: 8 }}>
                <span className="badge">{video.language}</span>
                {video.duration_seconds ? <span className="badge">{video.duration_seconds}s</span> : null}
              </div>
            </div>
            {video.description && <p className="muted">{video.description}</p>}

            <CaptionBox caption={video.caption} initialTags={initialTags} style={video.category} />

            <ClaimPanel
              videoId={video.id}
              claimId={claim?.id ?? null}
              downloadedAt={claim?.downloaded_at ?? null}
              postedAt={claim?.posted_at ?? null}
              downloadUrl={downloadUrl}
              linked={linked.map((l) => ({ id: l.id, platform: l.platform, username: l.username }))}
              defaultCaption={defaultCaption}
              postCount={posts?.length ?? 0}
              durationSec={video.duration_seconds}
            />

            {posts && posts.length > 0 && (
              <div className="stack">
                <h2 style={{ fontSize: "1.1rem" }}>Your posts of this video</h2>
                <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {(posts as Post[]).map((p) => (
                    <li key={p.id} className="panel" style={{ padding: 12 }}>
                      <strong>{platformLabel(p.platform)}</strong> · {p.views.toLocaleString()} views ·{" "}
                      <span className={`badge ${p.status === "verified" ? "green" : p.status === "rejected" ? "red" : "amber"}`}>{p.status}</span>
                      <div className="small"><a href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-soft)", wordBreak: "break-all" }}>{p.url}</a></div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
