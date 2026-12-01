import "server-only";
import { createClient } from "@supabase/supabase-js";
import { defaultHashtags } from "@/lib/hashtags";
import { LANES, thumbnailUrl } from "@/lib/lanes";
import { SITE_URL } from "@/lib/social/config";
import { EMOTIONS } from "@/lib/emotions";
import { MOODS } from "@/lib/music";
import { r2DownloadUrl, r2Exists, r2UploadUrl, uploadUrl, usesR2 } from "@/lib/storage";
import type { Category } from "@/lib/types";

// A small MCP server (Streamable HTTP, JSON responses) that lets Claude refill the catalog.
// Every call is authorised by the secret token in the connector URL, checked inside Postgres.

const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `QuantZara is the TradeZara distributor portal. When a distributor posts a video, it leaves the catalog and a refill request is queued for its style.
Your job: call get_refill_queue, make one fresh short vertical video (9:16) per request in that style, then upload it:
1. start_video_upload with the request_id.
2. PUT the MP4 to video_upload_url (and optionally a JPG frame to thumbnail_upload_url) using the curl commands it returns.
3. finish_video_upload with a new title, caption and 5 hashtags.
Never reuse a title from recent_titles_in_style. Make each video new, not a copy of the posted one.

Zara Creation: list_creation_kits gives step-by-step recipes for past videos, with download links for each kit's zip, finished video and a 15-second voice sample. Follow a kit's process to make a new video in the same style.
Portal Creation: a library of short clips filed by character and emotion. Use list_characters and find_clips to pull b-roll that matches each line (e.g. a crying clip for a loss, celebrating for a win).
To add to the library from a video: cut it into one clip per scene, decide the character and emotion of each, add_character for new people (with a face screenshot as avatar), then start_clip_upload and finish_clip_upload for each clip.
Background Music: free-license tracks filed by mood. Use find_music to pick a track that fits the video (e.g. dark for a crash, hype for a win). If the track has a credit line, add it to the caption.`;

const STYLES = LANES.map((l) => l.id);
const LINK_TTL = 6 * 3600;

const TOOLS = [
  {
    name: "get_refill_queue",
    title: "Get refill queue",
    description: "Lists posted videos that need a fresh replacement, oldest first. Each item has the request_id, the style and what that style is, the posted video's title, caption and hashtags as a reference, and recent titles in the style so you don't repeat them.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 50, description: "How many requests to return (default 10)." } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_catalog_status",
    title: "Get catalog status",
    description: "Shows, for each of the 5 content styles, how many videos are live in the catalog and how many refills are waiting.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "start_video_upload",
    title: "Start video upload",
    description: "Opens an upload for a new video. Pass request_id to replace a posted video, or style to add an extra video to that style. Returns upload URLs (valid 2 hours) and ready-to-run curl commands. Upload the file, then call finish_video_upload.",
    inputSchema: {
      type: "object",
      properties: {
        request_id: { type: "string", description: "A request_id from get_refill_queue." },
        style: { type: "string", enum: STYLES, description: "Use instead of request_id to add an extra video to a style." },
        file_extension: { type: "string", enum: ["mp4", "mov"], description: "Default mp4." },
      },
    },
  },
  {
    name: "finish_video_upload",
    title: "Finish video upload",
    description: "Publishes the uploaded video to the catalog with its title, caption and hashtags, and closes the refill request it replaces.",
    inputSchema: {
      type: "object",
      required: ["upload_id", "title", "caption", "hashtags"],
      properties: {
        upload_id: { type: "string", description: "From start_video_upload." },
        title: { type: "string", description: "Short title, e.g. 'Order Blocks in 30 Seconds'." },
        caption: { type: "string", description: "The caption distributors will copy." },
        hashtags: { type: "string", description: "5 hashtags separated by spaces, e.g. '#trading #futures #tradezara #fvg #daytrading'." },
        language: { type: "string", description: "Default English." },
        duration_seconds: { type: "integer", minimum: 1 },
      },
    },
  },
  {
    name: "list_creation_kits",
    title: "List creation kits",
    description: "Recipes for past videos (Zara Creation): title, style, summary, step-by-step process, ElevenLabs voice and settings, and download links (valid 6 hours) for the kit zip, the finished video and a 15-second voice sample.",
    inputSchema: { type: "object", properties: { style: { type: "string", enum: STYLES, description: "Only kits for this style." } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_characters",
    title: "List characters",
    description: "Characters in the Portal Creation clip library, with their avatar, description, number of clips and clips per emotion.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "find_clips",
    title: "Find clips",
    description: `Finds clips in the library by character and/or emotion (or text in tags/description), in random order, with download links valid 6 hours. Emotions used: ${EMOTIONS.join(", ")}.`,
    inputSchema: {
      type: "object",
      properties: {
        character_id: { type: "string" },
        emotion: { type: "string", description: "e.g. crying, happy, thinking." },
        search: { type: "string", description: "Text to match in tags or description, e.g. night, city." },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "add_character",
    title: "Add character",
    description: "Adds a character to the clip library. Returns its character_id and avatar_upload_url: PUT one clear JPG screenshot of their face there.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", description: "A short label, e.g. 'Young trader, black hoodie'." },
        description: { type: "string", description: "What they look like and where they appear." },
      },
    },
  },
  {
    name: "start_clip_upload",
    title: "Start clip upload",
    description: "Opens an upload for one clip of a character. Returns video_path, thumbnail_path and upload URLs (valid 2 hours) with curl commands. Upload, then call finish_clip_upload.",
    inputSchema: {
      type: "object",
      required: ["character_id"],
      properties: { character_id: { type: "string" }, file_extension: { type: "string", enum: ["mp4", "mov", "webm"] } },
    },
  },
  {
    name: "finish_clip_upload",
    title: "Finish clip upload",
    description: "Files an uploaded clip in the library under its character and emotion.",
    inputSchema: {
      type: "object",
      required: ["character_id", "video_path", "emotion"],
      properties: {
        character_id: { type: "string" },
        video_path: { type: "string", description: "From start_clip_upload." },
        thumbnail_path: { type: "string", description: "From start_clip_upload, if you uploaded a thumbnail." },
        emotion: { type: "string", description: `One word. Prefer: ${EMOTIONS.join(", ")}.` },
        tags: { type: "string", description: "Comma-separated: setting, action, shot type." },
        description: { type: "string" },
        duration_seconds: { type: "number" },
        source: { type: "string", description: "The video it was cut from." },
      },
    },
  },
  {
    name: "start_kit_upload",
    title: "Start kit upload",
    description: "Opens an upload for a new creation kit (after you finish a video). Returns paths and upload URLs (valid 2 hours) for the kit zip, the finished video, a 15-second voice sample and a thumbnail. Upload what you have, then call finish_kit_upload.",
    inputSchema: { type: "object", required: ["title"], properties: { title: { type: "string" }, voice_sample_extension: { type: "string", enum: ["mp3", "wav"] } } },
  },
  {
    name: "finish_kit_upload",
    title: "Finish kit upload",
    description: "Saves the creation kit in Zara Creation with its process and voice. Only pass the paths of files you actually uploaded.",
    inputSchema: {
      type: "object",
      required: ["title", "style", "process"],
      properties: {
        title: { type: "string" },
        style: { type: "string", enum: STYLES },
        summary: { type: "string" },
        process: { type: "string", description: "Step-by-step: reference, research, script, narration, edit, music, export." },
        voice_name: { type: "string", description: "ElevenLabs voice used." },
        voice_settings: { type: "string", description: "e.g. stability 27, similarity 75, model v4." },
        zip_path: { type: "string" },
        video_path: { type: "string" },
        voice_sample_path: { type: "string" },
        thumbnail_path: { type: "string" },
        duration_seconds: { type: "integer" },
      },
    },
  },
  {
    name: "find_music",
    title: "Find background music",
    description: `Finds free-license background tracks by mood (or text in title/genre/artist), in random order, with download links valid 6 hours. Also returns how many tracks each mood has. Moods: ${MOODS.map((m) => `${m.id} (${m.use})`).join("; ")}. If a track has a credit line, put it in the video caption.`,
    inputSchema: {
      type: "object",
      properties: {
        mood: { type: "string", description: "e.g. hype, epic, sad, chill." },
        search: { type: "string", description: "Text to match in title, genre or artist, e.g. piano, lo-fi." },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "start_music_upload",
    title: "Start music upload",
    description: "Opens an upload for one background track. Returns audio_path and an upload URL (valid 2 hours) with a curl command. Upload, then call finish_music_upload. Only add music with a license that allows use in videos.",
    inputSchema: {
      type: "object",
      required: ["mood", "title"],
      properties: {
        mood: { type: "string", description: `Prefer: ${MOODS.map((m) => m.id).join(", ")}.` },
        title: { type: "string" },
        file_extension: { type: "string", enum: ["mp3", "wav", "m4a"] },
      },
    },
  },
  {
    name: "finish_music_upload",
    title: "Finish music upload",
    description: "Files an uploaded track in Background Music under its mood, with its license and credit line.",
    inputSchema: {
      type: "object",
      required: ["audio_path", "title", "mood", "license"],
      properties: {
        audio_path: { type: "string", description: "From start_music_upload." },
        title: { type: "string" },
        artist: { type: "string" },
        mood: { type: "string" },
        genre: { type: "string" },
        duration_seconds: { type: "integer" },
        source: { type: "string", description: "Where it came from, e.g. Mixkit." },
        source_url: { type: "string" },
        license: { type: "string", description: "e.g. Mixkit Stock Music Free License, CC BY 4.0." },
        license_url: { type: "string" },
        credit: { type: "string", description: "The attribution line the license asks for. Leave empty when none is needed." },
      },
    },
  },
];

type Json = Record<string, unknown>;
type RpcMessage = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json };

class ToolError extends Error {}

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function rpc<T>(fn: string, args: Json): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw new ToolError(error.message);
  return data as T;
}

export const tokenIsValid = (token: string) => rpc<boolean>("mcp_check", { p_token: token }).catch(() => false);

const styleGuide = (style: Category) => {
  const lane = LANES.find((l) => l.id === style)!;
  return { name: lane.title, kind: lane.kicker, about: lane.blurb, suggested_hashtags: defaultHashtags(style) };
};

async function callTool(token: string, name: string, args: Json): Promise<Json> {
  switch (name) {
    case "get_refill_queue": {
      const rows = await rpc<Json[]>("mcp_refill_queue", { p_token: token, p_limit: Number(args.limit) || 10 });
      return {
        waiting: rows.length,
        requests: rows.map((r) => ({ ...r, style_guide: styleGuide(r.style as Category) })),
        next_step: rows.length ? "Make a fresh video for each request, then call start_video_upload with its request_id." : "Nothing to refill right now.",
      };
    }
    case "get_catalog_status": {
      const styles = await rpc<Json[]>("mcp_status", { p_token: token });
      return { styles: styles.map((s) => ({ ...s, name: styleGuide(s.style as Category).name })) };
    }
    case "start_video_upload": {
      const slot = await rpc<{ upload_id: string; style: Category; video_path: string; thumbnail_path: string; expires_at: string }>(
        "mcp_begin_upload",
        { p_token: token, p_request_id: args.request_id || null, p_style: args.style || null, p_ext: args.file_extension || "mp4" },
      );
      const supabase = db();
      const type = slot.video_path.endsWith(".mov") ? "video/quicktime" : "video/mp4";
      let videoPut: string;
      let thumbPut: string | null = null;
      try {
        [videoPut, thumbPut] = await Promise.all([
          uploadUrl(supabase, "videos", slot.video_path, type),
          uploadUrl(supabase, "thumbnails", slot.thumbnail_path, "image/jpeg").catch(() => null),
        ]);
      } catch (e) {
        throw new ToolError(`Could not open the upload: ${(e as Error).message}`);
      }
      return {
        upload_id: slot.upload_id,
        style: slot.style,
        style_guide: styleGuide(slot.style),
        expires_at: slot.expires_at,
        video_upload_url: videoPut,
        thumbnail_upload_url: thumbPut,
        upload_video_command: `curl -sS -X PUT -H "Content-Type: ${type}" --data-binary @video.${type === "video/mp4" ? "mp4" : "mov"} "${videoPut}"`,
        upload_thumbnail_command: thumbPut ? `curl -sS -X PUT -H "Content-Type: image/jpeg" --data-binary @thumb.jpg "${thumbPut}"` : null,
        limits: "One file up to 5 GB (no need to shrink long videos). A thumbnail is optional (one JPG frame, about 720px wide).",
        next_step: "Run the upload command(s), then call finish_video_upload with this upload_id.",
      };
    }
    case "finish_video_upload": {
      // With R2 the files aren't visible to Postgres, so check them here first.
      let externalThumb: boolean | null = null;
      if (usesR2()) {
        const slot = await rpc<{ video_path: string; thumbnail_path: string; finished: boolean }>("mcp_upload_slot", { p_token: token, p_upload_id: args.upload_id });
        if (slot.finished) throw new ToolError("this upload was already finished");
        if (!(await r2Exists("videos", slot.video_path))) throw new ToolError("the video file has not been uploaded yet (PUT it to video_upload_url first)");
        externalThumb = await r2Exists("thumbnails", slot.thumbnail_path);
      }
      const done = await rpc<Json>("mcp_finish_upload", {
        p_token: token,
        p_upload_id: args.upload_id,
        p_title: String(args.title ?? ""),
        p_caption: String(args.caption ?? ""),
        p_hashtags: String(args.hashtags ?? ""),
        p_language: args.language ? String(args.language) : null,
        p_duration: args.duration_seconds ? Math.round(Number(args.duration_seconds)) : null,
        ...(externalThumb === null ? {} : { p_external_thumb: externalThumb }),
      });
      return { ...done, catalog_url: `${SITE_URL}/catalog/${done.video_id}`, message: "Published. Distributors in this style can post it now." };
    }
    case "list_creation_kits": {
      const kits = await rpc<Json[]>("mcp_list_kits", { p_token: token, p_style: args.style || null });
      const link = (p: unknown) => (typeof p === "string" && p ? r2DownloadUrl("videos", p, LINK_TTL) : null);
      return {
        kits: await Promise.all(kits.map(async (k) => ({
          kit_id: k.id, title: k.title, style: k.category, summary: k.summary, process: k.process,
          voice_name: k.voice_name, voice_settings: k.voice_settings, duration_seconds: k.duration_seconds,
          zip_download_url: await link(k.zip_path), video_download_url: await link(k.video_path),
          voice_sample_download_url: await link(k.voice_sample_path), thumbnail_url: thumbnailUrl(k.thumbnail_path as string | null),
        }))),
      };
    }
    case "list_characters": {
      const chars = await rpc<Json[]>("mcp_list_characters", { p_token: token });
      return { characters: chars.map((c) => ({ ...c, avatar_url: thumbnailUrl(c.avatar_path as string | null) })), emotions: EMOTIONS };
    }
    case "find_clips": {
      const clips = await rpc<Json[]>("mcp_find_clips", {
        p_token: token, p_character_id: args.character_id || null, p_emotion: args.emotion ? String(args.emotion).toLowerCase() : null,
        p_search: args.search || null, p_limit: Number(args.limit) || 20,
      });
      return {
        clips: await Promise.all(clips.map(async (c) => ({
          ...c, download_url: await r2DownloadUrl("videos", String(c.video_path), LINK_TTL), thumbnail_url: thumbnailUrl(c.thumbnail_path as string | null),
        }))),
      };
    }
    case "add_character": {
      const avatarPath = `avatars/${crypto.randomUUID()}.jpg`;
      const id = await rpc<string>("mcp_add_character", { p_token: token, p_name: String(args.name ?? ""), p_description: String(args.description ?? ""), p_avatar_path: avatarPath });
      const put = await r2UploadUrl("thumbnails", avatarPath, "image/jpeg");
      return {
        character_id: id, avatar_upload_url: put,
        upload_avatar_command: `curl -sS -X PUT -H "Content-Type: image/jpeg" --data-binary @face.jpg "${put}"`,
      };
    }
    case "start_clip_upload": {
      const characterId = String(args.character_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(characterId)) throw new ToolError("character_id must be a UUID from list_characters or add_character.");
      const ext = ["mov", "webm"].includes(String(args.file_extension)) ? String(args.file_extension) : "mp4";
      const type = ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "video/mp4";
      const base = `clips/${characterId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const [videoPut, thumbPut] = await Promise.all([
        r2UploadUrl("videos", `${base}.${ext}`, type), r2UploadUrl("thumbnails", `${base}.jpg`, "image/jpeg"),
      ]);
      return {
        video_path: `${base}.${ext}`, thumbnail_path: `${base}.jpg`, video_upload_url: videoPut, thumbnail_upload_url: thumbPut,
        upload_video_command: `curl -sS -X PUT -H "Content-Type: ${type}" --data-binary @clip.${ext} "${videoPut}"`,
        upload_thumbnail_command: `curl -sS -X PUT -H "Content-Type: image/jpeg" --data-binary @clip.jpg "${thumbPut}"`,
        next_step: "Upload the clip (and a JPG frame), then call finish_clip_upload with these paths.",
      };
    }
    case "finish_clip_upload": {
      const characterId = String(args.character_id ?? "");
      const videoPath = String(args.video_path ?? "");
      if (!videoPath.startsWith(`clips/${characterId}/`)) throw new ToolError("video_path must come from start_clip_upload for this character.");
      if (!(await r2Exists("videos", videoPath))) throw new ToolError("the clip has not been uploaded yet (PUT it to video_upload_url first)");
      const thumbArg = typeof args.thumbnail_path === "string" ? args.thumbnail_path : "";
      const thumb = thumbArg.startsWith(`clips/${characterId}/`) && (await r2Exists("thumbnails", thumbArg)) ? thumbArg : null;
      const id = await rpc<string>("mcp_add_clip", {
        p_token: token, p_character_id: characterId, p_emotion: String(args.emotion ?? ""), p_tags: String(args.tags ?? ""),
        p_description: String(args.description ?? ""), p_video_path: videoPath, p_thumbnail_path: thumb,
        p_duration: args.duration_seconds ? Number(args.duration_seconds) : null, p_source: String(args.source ?? ""),
      });
      return { clip_id: id, has_thumbnail: Boolean(thumb), message: "Filed in Portal Creation." };
    }
    case "start_kit_upload": {
      const slug = String(args.title ?? "kit").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "kit";
      const base = `kits/${Date.now()}-${slug}`;
      const sampleExt = args.voice_sample_extension === "wav" ? "wav" : "mp3";
      const paths = { zip_path: `${base}/kit.zip`, video_path: `${base}/video.mp4`, voice_sample_path: `${base}/voice-sample-15s.${sampleExt}`, thumbnail_path: `${base.replace("kits/", "kits-")}.jpg` };
      const [zip, video, sample, thumb] = await Promise.all([
        r2UploadUrl("videos", paths.zip_path, "application/zip"),
        r2UploadUrl("videos", paths.video_path, "video/mp4"),
        r2UploadUrl("videos", paths.voice_sample_path, sampleExt === "wav" ? "audio/wav" : "audio/mpeg"),
        r2UploadUrl("thumbnails", paths.thumbnail_path, "image/jpeg"),
      ]);
      return {
        ...paths,
        upload_commands: {
          zip: `curl -sS -X PUT -H "Content-Type: application/zip" --data-binary @kit.zip "${zip}"`,
          video: `curl -sS -X PUT -H "Content-Type: video/mp4" --data-binary @video.mp4 "${video}"`,
          voice_sample: `curl -sS -X PUT -H "Content-Type: ${sampleExt === "wav" ? "audio/wav" : "audio/mpeg"}" --data-binary @voice-sample.${sampleExt} "${sample}"`,
          thumbnail: `curl -sS -X PUT -H "Content-Type: image/jpeg" --data-binary @thumb.jpg "${thumb}"`,
        },
        next_step: "Upload the files you have, then call finish_kit_upload with the same paths.",
      };
    }
    case "finish_kit_upload": {
      const check = async (key: string, bucket: "videos" | "thumbnails", prefix: string) => {
        const v = typeof args[key] === "string" ? String(args[key]) : "";
        if (!v) return null;
        if (!v.startsWith(prefix)) throw new ToolError(`${key} must come from start_kit_upload.`);
        if (!(await r2Exists(bucket, v))) throw new ToolError(`${key} has not been uploaded yet.`);
        return v;
      };
      const [zip, video, sample, thumb] = await Promise.all([
        check("zip_path", "videos", "kits/"), check("video_path", "videos", "kits/"),
        check("voice_sample_path", "videos", "kits/"), check("thumbnail_path", "thumbnails", "kits-"),
      ]);
      const id = await rpc<string>("mcp_add_kit", {
        p_token: token, p_title: String(args.title ?? ""), p_style: String(args.style ?? ""), p_summary: String(args.summary ?? ""),
        p_process: String(args.process ?? ""), p_voice_name: String(args.voice_name ?? ""), p_voice_settings: String(args.voice_settings ?? ""),
        p_zip_path: zip, p_video_path: video, p_voice_sample_path: sample, p_thumbnail_path: thumb,
        p_duration: args.duration_seconds ? Math.round(Number(args.duration_seconds)) : null,
      });
      return { kit_id: id, url: `${SITE_URL}/creation/${id}`, message: "Saved in Zara Creation." };
    }
    case "find_music": {
      const [tracks, moods] = await Promise.all([
        rpc<Json[]>("mcp_find_music", {
          p_token: token, p_mood: args.mood ? String(args.mood).toLowerCase() : null, p_search: args.search || null, p_limit: Number(args.limit) || 20,
        }),
        rpc<Json>("mcp_music_moods", { p_token: token }),
      ]);
      return {
        moods,
        tracks: await Promise.all(tracks.map(async (t) => ({ ...t, download_url: await r2DownloadUrl("videos", String(t.audio_path), LINK_TTL) }))),
      };
    }
    case "start_music_upload": {
      const mood = String(args.mood ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
      if (!mood) throw new ToolError("mood is required.");
      const ext = ["wav", "m4a"].includes(String(args.file_extension)) ? String(args.file_extension) : "mp3";
      const type = ext === "wav" ? "audio/wav" : ext === "m4a" ? "audio/mp4" : "audio/mpeg";
      const slug = String(args.title ?? "track").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "track";
      const audioPath = `music/${mood}/${Date.now()}-${slug}.${ext}`;
      const put = await r2UploadUrl("videos", audioPath, type);
      return {
        audio_path: audioPath, audio_upload_url: put,
        upload_audio_command: `curl -sS -X PUT -H "Content-Type: ${type}" --data-binary @track.${ext} "${put}"`,
        next_step: "Upload the file, then call finish_music_upload with this audio_path.",
      };
    }
    case "finish_music_upload": {
      const audioPath = String(args.audio_path ?? "");
      if (!audioPath.startsWith("music/")) throw new ToolError("audio_path must come from start_music_upload.");
      if (!(await r2Exists("videos", audioPath))) throw new ToolError("the track has not been uploaded yet (PUT it to audio_upload_url first)");
      const id = await rpc<string>("mcp_add_music", {
        p_token: token, p_title: String(args.title ?? ""), p_artist: String(args.artist ?? ""), p_mood: String(args.mood ?? ""),
        p_genre: String(args.genre ?? ""), p_duration: args.duration_seconds ? Math.round(Number(args.duration_seconds)) : null,
        p_audio_path: audioPath, p_source: String(args.source ?? ""), p_source_url: String(args.source_url ?? ""),
        p_license: String(args.license ?? ""), p_license_url: String(args.license_url ?? ""), p_credit: String(args.credit ?? ""),
      });
      return { track_id: id, message: "Filed in Background Music." };
    }
    default:
      throw new ToolError(`Unknown tool: ${name}`);
  }
}

/** Handles one JSON-RPC message. Returns null for notifications. */
export async function handleMessage(token: string, msg: RpcMessage): Promise<Json | null> {
  const { id, method, params = {} } = msg;
  if (id === undefined || id === null) return null; // notification, e.g. notifications/initialized
  const ok = (result: Json) => ({ jsonrpc: "2.0", id, result });

  switch (method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      // Answer with the client's version when it's a newer dated one too: this server only uses
      // plain tools, which every version supports, and a mismatch makes some clients fall back to OAuth.
      const version = PROTOCOL_VERSIONS.includes(asked) || /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : PROTOCOL_VERSIONS[0];
      console.log("mcp initialize", { asked, answered: version, client: (params.clientInfo as Json | undefined)?.name });
      return ok({
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "quantzara", title: "QuantZara", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call": {
      const name = String(params.name ?? "");
      try {
        const result = await callTool(token, name, (params.arguments as Json) ?? {});
        return ok({ content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result });
      } catch (e) {
        if (!(e instanceof ToolError)) console.error("mcp tool failed", name, e);
        return ok({ content: [{ type: "text", text: (e as Error).message || "Something went wrong." }], isError: true });
      }
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}
