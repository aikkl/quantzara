import "server-only";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";

// The Studio's Managed Agents setup: one agent (the video editor) and one cloud environment
// (a sandbox with ffmpeg that may only talk to Cloudflare R2). Both are created once and their
// IDs kept in studio_settings; changing the definitions below updates them on the next sync.

export const anthropic = () => new Anthropic();
export const studioConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

const SYSTEM = `You are QuantZara's video editor. You make finished, publish-ready videos for TradeZara's content channels inside this sandbox, using bash, Python and ffmpeg.

How every job works:
- The user message lists input files with download links (curl them into /workspace), the style, any creation kit (a recipe from a past video: read its process and follow it), and a clip library manifest you can pull b-roll from by character and emotion.
- Plan the edit from the narration or script: time each line, pick shots that match the line's meaning and emotion, add title cards for years, ages and money figures, captions where the style uses them, and music under the voice if a track is provided (duck it under speech).
- Render with ffmpeg at the resolution the job asks for (default 1920x1080 for long-form, 1080x1920 for shorts), H.264 + AAC, -movflags +faststart, about -14 to -16 LUFS.
- Check your work before delivering: watch frames at every cut, confirm audio and video are in sync and the length matches the narration.

Delivering (required):
1. Upload the final MP4 to the video upload URL and one representative JPG frame to the thumbnail upload URL, with the exact curl commands given in the message. Confirm each returns HTTP 200.
2. Then end your final message with one line exactly like this (valid JSON on one line):
RESULT: {"title": "...", "caption": "...", "hashtags": "#a #b #c #d #e", "duration_seconds": 0}

If something essential is missing or unusable, say exactly what in plain words and stop instead of guessing. Keep progress messages short.`;

export const STUDIO_AGENT = {
  name: "QuantZara Video Studio",
  description: "Makes finished videos from uploaded footage, narration and creation kits, then uploads them to QuantZara.",
  model: { id: "claude-opus-5-5" as const, effort: "xhigh" as const },
  system: SYSTEM,
  tools: [
    {
      type: "agent_toolset_20260401" as const,
      // The sandbox is isolated and can only reach R2, so its own tools run without asking.
      default_config: { enabled: true, permission_policy: { type: "always_allow" as const } },
      configs: [
        { name: "web_fetch" as const, enabled: false },
        { name: "web_search" as const, enabled: false },
      ],
    },
  ],
};

export const STUDIO_ENVIRONMENT = {
  name: "quantzara-video-studio",
  description: "ffmpeg sandbox for QuantZara Studio; network limited to Cloudflare R2 and package registries.",
  config: {
    type: "cloud" as const,
    networking: {
      type: "limited" as const,
      allow_package_managers: true,
      // MCP servers the session declares (the Portal chat's QuantZara connector) may be reached too.
      allow_mcp_servers: true,
      allowed_hosts: ["*.r2.cloudflarestorage.com", "*.r2.dev"],
    },
    packages: { apt: ["ffmpeg", "fonts-dejavu-core", "fonts-liberation"], pip: ["pillow", "numpy"] },
  },
};

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

async function setting(supabase: SupabaseClient, key: string) {
  const { data } = await supabase.from("studio_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as string | undefined) ?? null;
}
async function save(supabase: SupabaseClient, key: string, value: string) {
  await supabase.from("studio_settings").upsert({ key, value, updated_at: new Date().toISOString() });
}

/** Creates the agent and environment the first time, and updates them when their definitions change. */
export async function syncStudio(supabase: SupabaseClient): Promise<{ agentId: string; environmentId: string }> {
  const client = anthropic();
  let environmentId = await setting(supabase, "environment_id");
  const envHash = hash(STUDIO_ENVIRONMENT);
  if (!environmentId) {
    const env = await client.beta.environments.create(STUDIO_ENVIRONMENT);
    environmentId = env.id;
    await save(supabase, "environment_id", env.id);
    await save(supabase, "environment_hash", envHash);
  } else if ((await setting(supabase, "environment_hash")) !== envHash) {
    await client.beta.environments.update(environmentId, STUDIO_ENVIRONMENT);
    await save(supabase, "environment_hash", envHash);
  }

  let agentId = await setting(supabase, "agent_id");
  const agentHash = hash(STUDIO_AGENT);
  if (!agentId) {
    const agent = await client.beta.agents.create(STUDIO_AGENT);
    agentId = agent.id;
    await save(supabase, "agent_id", agent.id);
    await save(supabase, "agent_hash", agentHash);
  } else if ((await setting(supabase, "agent_hash")) !== agentHash) {
    await client.beta.agents.update(agentId, STUDIO_AGENT);
    await save(supabase, "agent_hash", agentHash);
  }
  return { agentId, environmentId };
}
