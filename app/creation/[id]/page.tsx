import Link from "next/link";
import { notFound } from "next/navigation";
import CopyButton from "@/components/CopyButton";
import Header from "@/components/Header";
import { laneById } from "@/lib/lanes";
import { r2DownloadUrl } from "@/lib/storage";
import { requireAdmin } from "@/lib/supabase/server";
import type { CreationKit } from "@/lib/types";
import { DeleteKitButton } from "../KitForm";
import "../../portal/portal.css";

const fileName = (title: string, suffix: string) => `${title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") || "kit"}${suffix}`;

export default async function KitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: kit } = await supabase.from("creation_kits").select("*").eq("id", id).maybeSingle<CreationKit>();
  if (!kit) notFound();
  const lane = laneById(kit.category);

  const sampleExt = kit.voice_sample_path?.split(".").pop() ?? "mp3";
  const [videoUrl, zipUrl, sampleUrl, sampleDownload] = await Promise.all([
    kit.video_path ? r2DownloadUrl("videos", kit.video_path) : null,
    kit.zip_path ? r2DownloadUrl("videos", kit.zip_path, 3600, fileName(kit.title, "_Creation_Kit.zip")) : null,
    kit.voice_sample_path ? r2DownloadUrl("videos", kit.voice_sample_path) : null,
    kit.voice_sample_path ? r2DownloadUrl("videos", kit.voice_sample_path, 3600, `voice_sample_${kit.voice_name || "voice"}_15s.${sampleExt}`) : null,
  ]);

  const claudePrompt = [
    `Use the QuantZara connector. Open the creation kit "${kit.title}" (list_creation_kits), download its zip and follow its process to make a new video in the same style.`,
    "New subject: <who the video is about>.",
    kit.voice_name ? `Narration: ElevenLabs voice "${kit.voice_name}"${kit.voice_settings ? ` (${kit.voice_settings})` : ""}.` : "",
    "For b-roll, pull clips by character and emotion from Portal Creation (find_clips) to match each line of the script.",
  ].filter(Boolean).join("\n");

  return (
    <>
      <Header active="creation" />
      <main className="container">
        <p style={{ paddingTop: 24 }}><Link className="muted small" href="/creation">← Zara Creation</Link></p>
        <div className="detail kit-detail">
          {videoUrl ? <video className="kit-player" src={videoUrl} controls playsInline preload="metadata" /> : <div className="empty">No finished video attached.</div>}

          <div className="stack">
            <div>
              <p className="eyebrow" style={{ margin: 0 }}><span className="num">{lane.num}</span> {lane.title}</p>
              <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>{kit.title}</h1>
              {kit.summary && <p className="muted" style={{ marginTop: 6 }}>{kit.summary}</p>}
            </div>

            <div className="panel stack">
              <h2 style={{ fontSize: "1.05rem" }}>Files</h2>
              <div className="actions">
                {zipUrl ? <a className="btn btn-cta" href={zipUrl}>Download kit (.zip)</a> : <span className="muted small">No zip attached.</span>}
                {videoUrl && <a className="btn btn-ghost" href={videoUrl} target="_blank" rel="noopener noreferrer">Open video</a>}
              </div>
            </div>

            <div className="panel stack">
              <h2 style={{ fontSize: "1.05rem" }}>Voice (ElevenLabs)</h2>
              <p className="small" style={{ margin: 0 }}>
                <strong>{kit.voice_name || "Not set"}</strong>{kit.voice_settings && <span className="muted"> · {kit.voice_settings}</span>}
              </p>
              {sampleUrl ? (
                <>
                  <audio src={sampleUrl} controls preload="none" style={{ width: "100%" }} />
                  <div className="actions" style={{ alignItems: "center" }}>
                    <a className="btn btn-ghost btn-sm" href={sampleDownload ?? sampleUrl}>Download 15-second sample</a>
                    <span className="muted small">To clone it: ElevenLabs → Voices → Add voice → Instant Voice Clone, then upload this file.</span>
                  </div>
                </>
              ) : <span className="muted small">No voice sample attached.</span>}
            </div>

            <div className="panel stack">
              <div className="row-head" style={{ margin: 0 }}>
                <h2 style={{ fontSize: "1.05rem" }}>How it was made</h2>
                <CopyButton text={kit.process} label="Copy steps" />
              </div>
              <pre className="process">{kit.process || "No steps written yet."}</pre>
            </div>

            <div className="panel stack">
              <div className="row-head" style={{ margin: 0 }}>
                <h2 style={{ fontSize: "1.05rem" }}>Make another one with Claude</h2>
                <CopyButton text={claudePrompt} label="Copy prompt" />
              </div>
              <pre className="process">{claudePrompt}</pre>
            </div>

            <DeleteKitButton id={kit.id} />
          </div>
        </div>
      </main>
    </>
  );
}
