import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EMOTIONS } from "@/lib/emotions";
import { SITE_URL } from "@/lib/social/config";
import { r2DownloadUrl } from "@/lib/storage";
import { anthropic, syncStudio } from "./agent";
import type { StudioJob } from "./jobs";

// Portal chat: the Studio agent with a different job. It cuts videos into clips and files them
// in Portal Creation (characters × emotions) through the QuantZara connector tools, and answers
// questions about the clip library. Same sandbox; the connector token sits in an Anthropic vault.

export const PORTAL_PREFIX = "portal/";
export const isPortalJob = (job: Pick<StudioJob, "output_path">) => job.output_path.startsWith(PORTAL_PREFIX);
export const PORTAL_FIRST_LINE = "Portal chat.";

const MCP_URL = `${SITE_URL}/api/mcp`;
const PORTAL_TOOLS = ["list_characters", "find_clips", "add_character", "start_clip_upload", "finish_clip_upload"];

const SYSTEM = `You manage QuantZara's Portal Creation: a library of short video clips filed by character and emotion, which the video editor later pulls b-roll from. You work in a sandbox with bash, Python and ffmpeg, and you have the QuantZara tools: list_characters, find_clips, add_character, start_clip_upload, finish_clip_upload.

When the user attaches a video to cut:
1. Download it (curl the link into /workspace). Find the cuts with ffmpeg scene detection and split one clip per scene. Skip title cards, black frames, text-only shots and clips under 1 second. Re-encode clips as H.264 MP4 with -movflags +faststart.
2. Look at frames from each clip to decide who is on screen and what emotion they show. Call list_characters first and reuse existing characters. Emotions, one word, prefer: ${EMOTIONS.join(", ")}.
3. For a new person, call add_character with a short label and description, then PUT one clear JPG of their face to the avatar upload URL.
4. For every clip: start_clip_upload, PUT the clip and a JPG frame with the given curl commands (each must succeed), then finish_clip_upload with the character, emotion, a few tags (setting, action, shot type), a one-line description and the source file name.
5. Finish with a short summary: clips added per character and emotion, and anything you skipped and why.

When the user asks about the library, answer from list_characters and find_clips. Keep progress messages short and plain. If a file is missing or unusable, say exactly what and stop.`;

async function setting(supabase: SupabaseClient, key: string) {
  const { data } = await supabase.from("studio_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as string | undefined) ?? null;
}

/** A vault holding a dedicated connector token for the Portal chat, created the first time. */
async function portalVault(supabase: SupabaseClient, userId: string): Promise<string> {
  const saved = await setting(supabase, "portal_vault_id");
  if (saved) return saved;
  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("mcp_tokens").insert({ token_hash: createHash("sha256").update(token).digest("hex"), created_by: userId });
  if (error) throw new Error(`Couldn't create the Portal connector token: ${error.message}`);
  const client = anthropic();
  const vault = await client.beta.vaults.create({ display_name: "QuantZara Portal chat", metadata: { app: "quantzara" } });
  await client.beta.vaults.credentials.create(vault.id, {
    display_name: "QuantZara connector",
    auth: { type: "static_bearer", mcp_server_url: MCP_URL, token },
  });
  await supabase.from("studio_settings").upsert({ key: "portal_vault_id", value: vault.id, updated_at: new Date().toISOString() });
  return vault.id;
}

async function firstMessage(job: StudioJob): Promise<string> {
  const lines = [PORTAL_FIRST_LINE, "", job.instructions || "Cut the attached video into clips and file them."];
  if (job.inputs.length) {
    lines.push("", "Attached files (download each with curl -L -o <name> '<url>'):");
    for (const f of job.inputs) lines.push(`- ${f.name} [${f.kind}]: ${await r2DownloadUrl("videos", f.path, 24 * 3600)}`);
  }
  return lines.join("\n");
}

export async function startPortalJob(supabase: SupabaseClient, job: StudioJob, userId: string): Promise<string> {
  const [{ agentId, environmentId }, vaultId] = await Promise.all([syncStudio(supabase), portalVault(supabase, userId)]);
  const session = await anthropic().beta.sessions.create({
    agent: {
      type: "agent_with_overrides",
      id: agentId,
      model: { id: job.model, effort: job.effort as "medium" | "high" | "xhigh" | "max" },
      system: SYSTEM,
      mcp_servers: [{ type: "url", name: "quantzara", url: MCP_URL }],
      tools: [
        {
          type: "agent_toolset_20260401",
          default_config: { enabled: true, permission_policy: { type: "always_allow" } },
          configs: [{ name: "web_fetch", enabled: false }, { name: "web_search", enabled: false }],
        },
        {
          // QuantZara's own connector, limited to the clip-library tools.
          type: "mcp_toolset",
          mcp_server_name: "quantzara",
          default_config: { enabled: false },
          configs: PORTAL_TOOLS.map((name) => ({ name, enabled: true, permission_policy: { type: "always_allow" as const } })),
        },
      ],
    },
    environment_id: environmentId,
    vault_ids: [vaultId],
    title: `Portal: ${job.title}`.slice(0, 200),
    metadata: { quantzara_job: job.id, kind: "portal" },
    budget: { type: "limit", max_list_cost: { amount: String(job.budget_cents), currency: "USD" } },
    initial_events: [{ type: "user.message", content: [{ type: "text", text: await firstMessage(job) }] }],
  });
  return session.id;
}
