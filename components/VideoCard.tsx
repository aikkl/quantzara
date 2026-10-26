import Link from "next/link";
import { laneById, thumbnailUrl } from "@/lib/lanes";
import type { Video } from "@/lib/types";

export default function VideoCard({ video, claimed }: { video: Video; claimed?: boolean }) {
  const thumb = thumbnailUrl(video.thumbnail_path);
  const lane = laneById(video.category);
  return (
    <Link className="vcard" href={`/catalog/${video.id}`}>
      <div className="vthumb">
        {thumb ? (
          <img src={thumb} alt="" loading="lazy" />
        ) : (
          <img className={`fallback ${video.category === "anime" ? "" : "blend"}`} src={lane.art} alt="" loading="lazy" />
        )}
        <div className="badges">
          <span className="badge">{video.language}</span>
          {claimed && <span className="badge green">Claimed</span>}
        </div>
      </div>
      <div className="vmeta">
        <span className="muted small">{lane.title}</span>
        <h3>{video.title}</h3>
      </div>
    </Link>
  );
}
