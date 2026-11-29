import "server-only";
import { createClient } from "@supabase/supabase-js";
import { defaultHashtags } from "@/lib/hashtags";
import { LANES } from "@/lib/lanes";
import { SITE_URL } from "@/lib/social/config";
import { r2Exists, uploadUrl, usesR2 } from "@/lib/storage";
import type { Category } from "@/lib/types";

// A small MCP server (Streamable HTTP, JSON responses) that lets Claude refill the catalog.
// Every call is authorised by the secret token in the connector URL, checked inside Postgres.

const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `QuantZara is the TradeZara distributor portal. When a distributor posts a video, it leaves the catalog and a refill request is queued for its style.
Your job: call get_refill_queue, make one fresh short vertical video (9:16) per request in that style, then upload it:
1. start_video_upload with the request_id.
2. PUT the MP4 to video_upload_url (and optionally a JPG frame to thumbnail_upload_url) using the curl commands it returns.
3. finish_video_upload with a new title, caption and 5 hashtags.
Never reuse a title from recent_titles_in_style. Make each video new, not a copy of the posted one.`;

const STYLES = LANES.map((l) => l.id);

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
        limits: "Video up to 50 MB. A thumbnail is optional (one JPG frame, about 720px wide).",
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
      return ok({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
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
