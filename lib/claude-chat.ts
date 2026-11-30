import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EMOTIONS } from "@/lib/emotions";
import { LANES } from "@/lib/lanes";
import { r2DownloadUrl } from "@/lib/storage";
import type { Category } from "@/lib/types";

// The website chats hand work to a claude.ai chat (your Claude plan, no API credits).
// Files are uploaded to R2 first and passed as download links; Claude saves results
// back through the QuantZara connector.

export type ChatFile = { name: string; path: string; kind: string };
export type ChatRequest = { mode: "video" | "portal"; text: string; files: ChatFile[]; category?: Category; kit_id?: string | null };

const LINK_TTL = 24 * 3600;

async function fileLines(files: ChatFile[]): Promise<string[]> {
  if (!files.length) return [];
  const lines = ["", "My files (download each in your sandbox with curl -L -o <name> '<link>'):"];
  for (const f of files) lines.push(`- ${f.name} [${f.kind}]: ${await r2DownloadUrl("videos", f.path, LINK_TTL)}`);
  return lines;
}

export async function buildClaudePrompt(supabase: SupabaseClient, req: ChatRequest): Promise<string> {
  const text = req.text.trim();
  const files = await fileLines(req.files);

  if (req.mode === "portal") {
    if (!req.files.length) {
      return ["Use the QuantZara connector (list_characters, find_clips) for my Portal Creation clip library.", "", text].join("\n");
    }
    return [
      "Use the QuantZara connector. Cut my video into scenes and file every usable scene in Portal Creation.",
      ...(text ? ["", text] : []),
      ...files,
      "",
      "Steps:",
      "1. Download the video. Find the cuts (e.g. ffmpeg scene detection) and split one clip per scene. Skip title cards, black frames and clips under 1 second.",
      `2. For each clip, decide who is on screen and what emotion they show. Call list_characters first and reuse existing characters. Emotions, one word, prefer: ${EMOTIONS.join(", ")}.`,
      "3. For a new person, call add_character with a short description and upload one clear screenshot of their face as the avatar.",
      "4. Upload each clip with start_clip_upload, then finish_clip_upload with the character, emotion, a few tags (setting, action) and the source video name.",
      "5. When done, tell me how many clips you added per character and emotion.",
    ].join("\n");
  }

  const lane = LANES.find((l) => l.id === req.category) ?? LANES.find((l) => l.id === "traders")!;
  let kitLine: string[] = [];
  if (req.kit_id) {
    const { data: kit } = await supabase.from("creation_kits").select("title").eq("id", req.kit_id).maybeSingle();
    if (kit) kitLine = ["", `Follow the creation kit "${kit.title}": call list_creation_kits (style "${lane.id}") for its process, ElevenLabs voice settings, files and finished example, and match its look and pace.`];
  }
  return [
    `Use the QuantZara connector. Make a finished, publish-ready video for my "${lane.title}" channel (${lane.kicker}: ${lane.blurb}).`,
    "",
    "What I want:",
    text || "(see the files and the kit)",
    ...kitLine,
    ...files,
    "",
    "For b-roll, use list_characters and find_clips to pull clips from my library by character and emotion.",
    "Render with ffmpeg (1920x1080 for long-form, 1080x1920 for shorts unless I said otherwise), H.264 + AAC, -movflags +faststart. Check frames at the cuts and audio sync before delivering.",
    `When it's finished: call start_video_upload with style "${lane.id}", run its upload commands for the MP4 and one JPG frame, then call finish_video_upload with a title, caption and 5 hashtags. That puts it in my catalog.`,
  ].join("\n");
}
