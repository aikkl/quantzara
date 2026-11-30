import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LANES } from "@/lib/lanes";
import { r2DownloadUrl, r2Exists, r2UploadUrl } from "@/lib/storage";
import type { Category, CreationKit } from "@/lib/types";
import { anthropic, syncStudio } from "./agent";
import { isPortalJob, PORTAL_FIRST_LINE } from "./portal";

// One Studio job = one Managed Agents session. Inputs are passed as R2 download links, the
// sandbox uploads the finished MP4 back to R2, and we file it in the catalog when it's there.

const LINK_TTL = 24 * 3600; // long renders: links stay valid for a day

export type StudioInput = { name: string; path: string; kind: "video" | "audio" | "script" | "image" | "other" };

export interface StudioJob {
  id: string;
  title: string;
  category: Category;
  kit_id: string | null;
  model: string;
  effort: string;
  instructions: string;
  inputs: StudioInput[];
  budget_cents: number;
  publish: boolean;
  session_id: string | null;
  status: "starting" | "running" | "waiting" | "finishing" | "done" | "error" | "stopped";
  output_path: string;
  thumbnail_path: string;
  video_id: string | null;
  cost_cents: number | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export type StudioMessage = { id: string; role: "you" | "claude" | "step" | "error"; text: string; at: string; files?: string[] };

/** Marker before the download links appended to a follow-up message that carries new files. */
export const FILES_MARKER = "\n\nNew files (download each with curl -L -o <name> '<url>'):";

/** Writes a manifest of the clip library so the sandbox can pull b-roll by character and emotion. */
async function libraryManifestUrl(supabase: SupabaseClient, jobId: string): Promise<{ url: string; clips: number } | null> {
  const { data: clips } = await supabase.from("clips")
    .select("id, emotion, tags, description, video_path, duration_seconds, source, characters(name, description)")
    .limit(2000);
  if (!clips?.length) return null;
  const items = await Promise.all(clips.map(async (c) => {
    const ch = (c as unknown as { characters: { name: string; description: string } | null }).characters;
    return {
      character: ch?.name ?? "", character_description: ch?.description ?? "", emotion: c.emotion, tags: c.tags,
      description: c.description, duration_seconds: c.duration_seconds, download_url: await r2DownloadUrl("videos", c.video_path, LINK_TTL),
    };
  }));
  const path = `studio/${jobId}/clip-library.json`;
  const put = await r2UploadUrl("videos", path, "application/json", 600);
  const res = await fetch(put, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clips: items }) });
  if (!res.ok) return null;
  return { url: await r2DownloadUrl("videos", path, LINK_TTL), clips: items.length };
}

async function buildPrompt(supabase: SupabaseClient, job: StudioJob): Promise<string> {
  const lane = LANES.find((l) => l.id === job.category)!;
  const lines: string[] = [
    `Job: make the video "${job.title}".`,
    `Channel style: ${lane.title} (${lane.kicker}) - ${lane.blurb}`,
    "",
    "Instructions from the user:",
    job.instructions || "(none beyond the files and the kit)",
    "",
    "Input files (download each with curl -L -o <name> '<url>'):",
  ];
  for (const f of job.inputs) lines.push(`- ${f.name} [${f.kind}]: ${await r2DownloadUrl("videos", f.path, LINK_TTL)}`);
  if (!job.inputs.length) lines.push("- (no files uploaded)");

  if (job.kit_id) {
    const { data: kit } = await supabase.from("creation_kits").select("*").eq("id", job.kit_id).maybeSingle<CreationKit>();
    if (kit) {
      lines.push("", `Creation kit to follow: "${kit.title}"`);
      if (kit.voice_name) lines.push(`ElevenLabs voice used: ${kit.voice_name}${kit.voice_settings ? ` (${kit.voice_settings})` : ""}`);
      if (kit.zip_path) lines.push(`Kit files (zip): ${await r2DownloadUrl("videos", kit.zip_path, LINK_TTL)}`);
      if (kit.video_path) lines.push(`Finished example video from this kit (match its look and pace): ${await r2DownloadUrl("videos", kit.video_path, LINK_TTL)}`);
      lines.push("Kit process:", kit.process || "(no steps written)");
    }
  }

  const library = await libraryManifestUrl(supabase, job.id);
  lines.push("", library
    ? `Clip library: ${library.clips} clips filed by character and emotion. Manifest (JSON with download links): ${library.url}`
    : "Clip library: empty for now, so use the uploaded footage only.");

  const [videoPut, thumbPut] = await Promise.all([
    r2UploadUrl("videos", job.output_path, "video/mp4", LINK_TTL),
    r2UploadUrl("thumbnails", job.thumbnail_path, "image/jpeg", LINK_TTL),
  ]);
  lines.push(
    "",
    "Deliver with exactly these commands (each must print 200):",
    `curl -sS -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: video/mp4" --data-binary @final.mp4 "${videoPut}"`,
    `curl -sS -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: image/jpeg" --data-binary @thumb.jpg "${thumbPut}"`,
    "Then end with the RESULT line described in your instructions.",
  );
  return lines.join("\n");
}

export async function startJob(supabase: SupabaseClient, job: StudioJob): Promise<string> {
  const { agentId, environmentId } = await syncStudio(supabase);
  const session = await anthropic().beta.sessions.create({
    agent: { type: "agent_with_overrides", id: agentId, model: { id: job.model, effort: job.effort as "medium" | "high" | "xhigh" | "max" } },
    environment_id: environmentId,
    title: `Studio: ${job.title}`.slice(0, 200),
    metadata: { quantzara_job: job.id },
    budget: { type: "limit", max_list_cost: { amount: String(job.budget_cents), currency: "USD" } },
    initial_events: [{ type: "user.message", content: [{ type: "text", text: await buildPrompt(supabase, job) }] }],
  });
  return session.id;
}

const textOf = (content: unknown) =>
  Array.isArray(content) ? content.filter((b) => b && b.type === "text").map((b) => String(b.text)).join("\n").trim() : "";

function stepLabel(name: string, input: Record<string, unknown>) {
  const cmd = typeof input.command === "string" ? input.command : typeof input.file_path === "string" ? input.file_path : "";
  const short = cmd.replace(/https?:\/\/\S+/g, "<link>").split("\n")[0].slice(0, 140);
  return `${name}${short ? `: ${short}` : ""}`;
}

/** Reads the session's progress, and files the video in the catalog once it has been uploaded. */
export async function refreshJob(supabase: SupabaseClient, job: StudioJob): Promise<{ job: StudioJob; messages: StudioMessage[] }> {
  if (!job.session_id) return { job, messages: [] };
  const client = anthropic();
  const [session, page] = await Promise.all([
    client.beta.sessions.retrieve(job.session_id),
    client.beta.sessions.events.list(job.session_id, { order: "desc", limit: 200 }),
  ]);
  const events = [...page.data].reverse();

  const messages: StudioMessage[] = [];
  let lastIdle: { reason: string } | null = null;
  let resultLine: string | null = null;
  events.forEach((e, i) => {
    const ev = e as unknown as { id: string; type: string; processed_at: string; content?: unknown; name?: string; input?: Record<string, unknown>; stop_reason?: { type: string }; error?: { message?: string; type?: string } };
    if (ev.type === "user.message") {
      lastIdle = null; // a newer message means Claude has work to do, even if the session hasn't flipped to running yet
      const t = textOf(ev.content);
      if (i === 0 && (t.startsWith("Job: make the video") || t.startsWith(PORTAL_FIRST_LINE))) {
        messages.push({ id: ev.id, role: "you", text: job.instructions || `Make "${job.title}".`, files: job.inputs.map((f) => f.name), at: ev.processed_at });
      } else {
        const [withLinks] = t.split("\n\nThis is a revision of the finished video.");
        const [body, links] = withLinks.split(FILES_MARKER);
        const files = links ? [...links.matchAll(/^- (.+?): https?:\/\//gm)].map((m) => m[1]) : undefined;
        messages.push({ id: ev.id, role: "you", text: body.trim(), files, at: ev.processed_at });
      }
    } else if (ev.type === "agent.message") {
      const t = textOf(ev.content);
      const m = t.match(/RESULT:\s*(\{.*\})\s*$/m);
      if (m) resultLine = m[1];
      if (t) messages.push({ id: ev.id, role: "claude", text: t.replace(/RESULT:\s*\{.*\}\s*$/m, "").trim() || "Done.", at: ev.processed_at });
    } else if (ev.type === "agent.tool_use") {
      messages.push({ id: ev.id, role: "step", text: stepLabel(ev.name ?? "tool", ev.input ?? {}), at: ev.processed_at });
    } else if (ev.type === "agent.mcp_tool_use") {
      const input = ev.input ?? {};
      const hint = [input.name, input.emotion, input.search].filter((v) => typeof v === "string" && v).join(", ");
      messages.push({ id: ev.id, role: "step", text: `${ev.name ?? "tool"}${hint ? `: ${hint}` : ""}`, at: ev.processed_at });
    } else if (ev.type === "session.error") {
      messages.push({ id: ev.id, role: "error", text: ev.error?.message || ev.error?.type || "Something went wrong in the sandbox.", at: ev.processed_at });
    } else if (ev.type === "session.status_idle") {
      lastIdle = { reason: ev.stop_reason?.type ?? "end_turn" };
    } else if (ev.type === "session.status_running") {
      lastIdle = null;
    }
  });

  const cost = session.usage?.list_cost?.amount ? Number(session.usage.list_cost.amount) : job.cost_cents;
  let next: Partial<StudioJob> = { cost_cents: cost };
  const idle = lastIdle as { reason: string } | null;

  if (job.status !== "done" && job.status !== "stopped") {
    if (session.status === "running" || session.status === "rescheduling") next.status = "running";
    else if (isPortalJob(job) && (idle || session.status === "terminated")) {
      // Portal chats never "finish": an idle session just means it's the user's turn.
      next.status = session.status === "terminated" ? "error" : "waiting";
      if (session.status === "terminated") next.error = "This chat's session ended. Start a new one.";
      else if (idle?.reason === "budget_reached") next.error = "Stopped at the spending cap. Start a new chat with a higher cap.";
    } else if (idle || session.status === "terminated") {
      if (await r2Exists("videos", job.output_path)) {
        next = { ...next, ...(await finishJob(supabase, job, resultLine)) };
      } else if (session.status === "terminated") {
        next = { ...next, status: "error", error: "The session ended without uploading a video." };
      } else {
        next.status = "waiting";
        if (idle?.reason === "budget_reached") next.error = "Stopped at the spending cap. Raise the cap in the Anthropic Console session, or start a new job with a higher cap.";
      }
    }
  }
  const { data } = await supabase.from("studio_jobs").update({ ...next, updated_at: new Date().toISOString() }).eq("id", job.id).select("*").single<StudioJob>();
  return { job: data ?? { ...job, ...next }, messages };
}

async function finishJob(supabase: SupabaseClient, job: StudioJob, resultJson: string | null): Promise<Partial<StudioJob>> {
  if (job.video_id) return { status: "done" };
  let meta: { title?: string; caption?: string; hashtags?: string; duration_seconds?: number } = {};
  try { meta = resultJson ? JSON.parse(resultJson) : {}; } catch { /* use defaults */ }
  const { data: owner } = await supabase.auth.getUser();
  const hasThumb = await r2Exists("thumbnails", job.thumbnail_path);
  const { data: video, error } = await supabase.from("videos").insert({
    title: (meta.title || job.title).slice(0, 200),
    caption: meta.caption ?? "",
    hashtags: meta.hashtags ?? "",
    category: job.category,
    language: "English",
    video_path: job.output_path,
    thumbnail_path: hasThumb ? job.thumbnail_path : null,
    duration_seconds: meta.duration_seconds ? Math.round(meta.duration_seconds) : null,
    is_published: job.publish,
    created_by: owner.user?.id ?? null,
  }).select("id").single();
  if (error) return { status: "error", error: `The video was made but couldn't be saved: ${error.message}` };
  return { status: "done", video_id: video.id, error: null };
}
