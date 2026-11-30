"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/lib/social/config";
import { type Bucket, r2Configured, r2DownloadUrl, r2Exists, r2UploadUrl, removeObjects } from "@/lib/storage";
import { anthropic, studioConfigured, syncStudio } from "@/lib/studio/agent";
import { isStudioEffort, isStudioModel } from "@/lib/studio/config";
import { FILES_MARKER, type StudioInput, type StudioJob, startJob } from "@/lib/studio/jobs";
import { PORTAL_PREFIX, startPortalJob } from "@/lib/studio/portal";
import { buildClaudePrompt, type ChatRequest } from "@/lib/claude-chat";
import { createClient, requireAdmin, requireApproved } from "@/lib/supabase/server";
import type { Category, Platform, PostStatus, ProfileStatus } from "@/lib/types";

export type ActionResult = { ok: boolean; message: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const CATEGORIES: Category[] = ["anime", "pro", "languages", "traders", "tradezara"];

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------- Distributor ----------

export async function chooseStyle(category: Category): Promise<ActionResult> {
  const { supabase, user, profile } = await requireApproved();
  if (!CATEGORIES.includes(category)) return { ok: false, message: "Pick one of the five styles." };
  if (profile.content_style && profile.content_style !== category) {
    return { ok: false, message: "Opt out of your current style first." };
  }
  const { error } = await supabase.from("profiles").update({ content_style: category }).eq("id", user.id);
  if (error?.code === "23505") return { ok: false, message: "Someone just locked in this style. Pick another one." };
  if (error) return { ok: false, message: error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: "Locked in." };
}

export async function optOutOfStyle(): Promise<ActionResult> {
  const { supabase, user } = await requireApproved();
  const { error } = await supabase.from("profiles").update({ content_style: null }).eq("id", user.id);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/", "layout");
  redirect("/choose");
}

export async function markDownloaded(claimId: string): Promise<ActionResult> {
  const { supabase } = await requireApproved();
  const { error } = await supabase.from("claims").update({ downloaded_at: new Date().toISOString() })
    .eq("id", claimId).is("downloaded_at", null);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/my");
  return { ok: true, message: "Download recorded." };
}

export async function markPosted(claimId: string, videoId: string): Promise<ActionResult> {
  const { supabase } = await requireApproved();
  const { error } = await supabase.from("claims").update({ posted_at: new Date().toISOString() }).eq("id", claimId);
  if (error) return { ok: false, message: error.message };
  revalidatePath(`/catalog/${videoId}`);
  revalidatePath("/my");
  return { ok: true, message: "Marked as posted." };
}

export async function claimVideo(videoId: string): Promise<ActionResult> {
  const { supabase, user } = await requireApproved();
  const { error } = await supabase.from("claims").insert({ video_id: videoId, distributor_id: user.id });
  if (error && error.code !== "23505") return { ok: false, message: error.message };
  revalidatePath(`/catalog/${videoId}`);
  revalidatePath("/my");
  return { ok: true, message: "Claimed. Download it, post it, then add your link below." };
}

export async function unclaimVideo(claimId: string): Promise<ActionResult> {
  const { supabase } = await requireApproved();
  const { error } = await supabase.from("claims").delete().eq("id", claimId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/my");
  revalidatePath("/catalog");
  return { ok: true, message: "Claim removed." };
}

function cleanUrl(raw: string) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function addPost(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireApproved();
  const claimId = str(form, "claim_id");
  const videoId = str(form, "video_id");
  const platform = str(form, "platform") as Platform;
  const url = cleanUrl(str(form, "url"));
  const views = Math.max(0, Number.parseInt(str(form, "views") || "0", 10) || 0);
  if (!url) return { ok: false, message: "Paste the full link to your post, starting with https://" };

  const { error } = await supabase.from("posts").insert({
    claim_id: claimId, video_id: videoId, distributor_id: user.id, platform, url, views,
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/my");
  revalidatePath(`/catalog/${videoId}`);
  return { ok: true, message: "Post submitted for review." };
}

export async function updatePostViews(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase } = await requireApproved();
  const id = str(form, "post_id");
  const views = Math.max(0, Number.parseInt(str(form, "views") || "0", 10) || 0);
  const { error } = await supabase.from("posts").update({ views }).eq("id", id);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/my");
  return { ok: true, message: "Views updated. It goes back to review." };
}

export async function deletePost(postId: string): Promise<ActionResult> {
  const { supabase } = await requireApproved();
  const { error } = await supabase.from("posts").delete().eq("id", postId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/my");
  return { ok: true, message: "Post removed." };
}

// ---------- Admin ----------

export async function setProfileStatus(profileId: string, status: ProfileStatus): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  // Rejecting someone also frees their content style for the next distributor.
  const patch = status === "rejected" ? { status, content_style: null } : { status };
  const { error } = await supabase.from("profiles").update(patch).eq("id", profileId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: `Marked ${status}.` };
}

export async function releaseStyle(profileId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("profiles").update({ content_style: null }).eq("id", profileId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: "Style released." };
}

export async function reviewPost(postId: string, status: PostStatus, note = ""): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("posts").update({ status, admin_note: note }).eq("id", postId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: `Post ${status}.` };
}

/** Saves the catalog row after the browser has uploaded the files to Storage. */
export async function createVideo(input: {
  title: string; description: string; caption: string; hashtags: string;
  category: Category; language: string; video_path: string; thumbnail_path: string | null;
  duration_seconds: number | null;
}): Promise<ActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!input.title.trim()) return { ok: false, message: "Title is required." };
  if (!CATEGORIES.includes(input.category)) return { ok: false, message: "Pick a category." };
  const { error } = await supabase.from("videos").insert({ ...input, title: input.title.trim(), created_by: user.id });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  revalidatePath("/catalog");
  return { ok: true, message: "Video added to the catalog." };
}

/** A signed URL the admin's browser can PUT a file to (Cloudflare R2). */
export async function presignUpload(bucket: Bucket, path: string, contentType: string): Promise<ActionResult & { url?: string }> {
  await requireAdmin();
  if (bucket !== "videos" && bucket !== "thumbnails") return { ok: false, message: "Unknown bucket." };
  try {
    return { ok: true, message: "", url: await r2UploadUrl(bucket, path, contentType) };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function discardUpload(bucket: Bucket, paths: string[]): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (bucket !== "videos" && bucket !== "thumbnails") return { ok: false, message: "Unknown bucket." };
  await removeObjects(supabase, bucket, paths).catch(() => {});
  return { ok: true, message: "Removed." };
}

export async function setVideoPublished(videoId: string, isPublished: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("videos").update({ is_published: isPublished }).eq("id", videoId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  revalidatePath("/catalog");
  return { ok: true, message: isPublished ? "Published." : "Hidden from distributors." };
}

export async function deleteVideo(videoId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data: v } = await supabase.from("videos").select("video_path, thumbnail_path").eq("id", videoId).single();
  const { error } = await supabase.from("videos").delete().eq("id", videoId);
  if (error) return { ok: false, message: error.message };
  if (v?.video_path) await removeObjects(supabase, "videos", [v.video_path]);
  if (v?.thumbnail_path) await removeObjects(supabase, "thumbnails", [v.thumbnail_path]);
  revalidatePath("/admin");
  revalidatePath("/catalog");
  return { ok: true, message: "Video deleted." };
}

// ---------- Linked social accounts ----------

export async function unlinkAccount(platform: "instagram" | "x"): Promise<ActionResult> {
  const { supabase, user } = await requireApproved();
  const { error } = await supabase.from("social_accounts").delete().eq("user_id", user.id).eq("platform", platform);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/accounts");
  return { ok: true, message: "Unlinked." };
}

// ---------- Claude connector ----------

/** Creates a connector link for Claude. The full link is returned once; only its hash is stored. */
export async function createConnectorLink(): Promise<ActionResult & { url?: string }> {
  const { supabase, user } = await requireAdmin();
  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("mcp_tokens").insert({
    token_hash: createHash("sha256").update(token).digest("hex"), created_by: user.id,
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: "Connector link created.", url: `${SITE_URL}/api/mcp/${token}` };
}

export async function revokeConnectorLink(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("mcp_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: "Link turned off." };
}

export async function cancelRefill(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("refill_requests").update({ status: "cancelled" }).eq("id", id).in("status", ["waiting", "working"]);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin");
  return { ok: true, message: "Refill cancelled." };
}

// ---------- Storage move (Supabase -> Cloudflare R2) ----------

export type CopyItem = { bucket: Bucket; path: string; from: string; to: string; done: boolean };

/** Every catalog file with a link to read it from Supabase and a link to write it to R2. */
export async function storageCopyPlan(): Promise<ActionResult & { items?: CopyItem[] }> {
  const { supabase } = await requireAdmin();
  if (!r2Configured()) return { ok: false, message: "Add the Cloudflare R2 keys in Vercel first." };
  const { data: videos, error } = await supabase.from("videos").select("video_path, thumbnail_path");
  if (error) return { ok: false, message: error.message };

  const files: { bucket: Bucket; path: string }[] = [];
  for (const v of videos ?? []) {
    files.push({ bucket: "videos", path: v.video_path });
    if (v.thumbnail_path) files.push({ bucket: "thumbnails", path: v.thumbnail_path });
  }
  try {
    const items = await Promise.all(files.map(async ({ bucket, path }) => {
      const from = bucket === "videos"
        ? (await supabase.storage.from("videos").createSignedUrl(path, 7200)).data?.signedUrl ?? ""
        : supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl;
      const type = bucket === "thumbnails" ? "image/jpeg" : path.endsWith(".mov") ? "video/quicktime" : "video/mp4";
      return { bucket, path, from, to: await r2UploadUrl(bucket, path, type), done: await r2Exists(bucket, path) };
    }));
    return { ok: true, message: "", items };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

// ---------- Zara Creation (kits) ----------

export async function createKit(input: {
  title: string; category: Category; summary: string; process: string; voice_name: string; voice_settings: string;
  zip_path: string | null; voice_sample_path: string | null; video_path: string | null; thumbnail_path: string | null;
  duration_seconds: number | null;
}): Promise<ActionResult & { id?: string }> {
  const { supabase, user } = await requireAdmin();
  if (!input.title.trim()) return { ok: false, message: "Give the kit a title." };
  if (!CATEGORIES.includes(input.category)) return { ok: false, message: "Pick a style." };
  const { data, error } = await supabase.from("creation_kits").insert({ ...input, title: input.title.trim(), created_by: user.id }).select("id").single();
  if (error) return { ok: false, message: error.message };
  revalidatePath("/creation");
  return { ok: true, message: "Kit saved.", id: data.id };
}

export async function deleteKit(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data: k } = await supabase.from("creation_kits").select("zip_path, voice_sample_path, video_path, thumbnail_path").eq("id", id).single();
  const { error } = await supabase.from("creation_kits").delete().eq("id", id);
  if (error) return { ok: false, message: error.message };
  const files = [k?.zip_path, k?.voice_sample_path, k?.video_path].filter(Boolean) as string[];
  await removeObjects(supabase, "videos", files).catch(() => {});
  if (k?.thumbnail_path) await removeObjects(supabase, "thumbnails", [k.thumbnail_path]).catch(() => {});
  revalidatePath("/creation");
  return { ok: true, message: "Kit deleted." };
}

// ---------- Portal Creation (characters and clips) ----------

export async function createCharacter(input: { name: string; description: string; avatar_path: string | null }): Promise<ActionResult & { id?: string }> {
  const { supabase } = await requireAdmin();
  if (!input.name.trim()) return { ok: false, message: "Give the character a name." };
  const { data, error } = await supabase.from("characters").insert({ ...input, name: input.name.trim() }).select("id").single();
  if (error) return { ok: false, message: error.message };
  revalidatePath("/portal");
  return { ok: true, message: "Character added.", id: data.id };
}

export async function deleteCharacter(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const [{ data: c }, { data: clips }] = await Promise.all([
    supabase.from("characters").select("avatar_path").eq("id", id).single(),
    supabase.from("clips").select("video_path, thumbnail_path").eq("character_id", id),
  ]);
  const { error } = await supabase.from("characters").delete().eq("id", id);
  if (error) return { ok: false, message: error.message };
  await removeObjects(supabase, "videos", (clips ?? []).map((x) => x.video_path)).catch(() => {});
  await removeObjects(supabase, "thumbnails", [c?.avatar_path, ...(clips ?? []).map((x) => x.thumbnail_path)].filter(Boolean) as string[]).catch(() => {});
  revalidatePath("/portal");
  return { ok: true, message: "Character deleted." };
}

export async function createClip(input: {
  character_id: string; emotion: string; tags: string; description: string;
  video_path: string; thumbnail_path: string | null; duration_seconds: number | null; source: string;
}): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!input.emotion.trim()) return { ok: false, message: "Pick an emotion." };
  const { error } = await supabase.from("clips").insert({ ...input, emotion: input.emotion.trim().toLowerCase() });
  if (error) return { ok: false, message: error.message };
  revalidatePath(`/portal/${input.character_id}`);
  return { ok: true, message: "Clip added." };
}

export async function deleteClip(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data: x } = await supabase.from("clips").select("character_id, video_path, thumbnail_path").eq("id", id).single();
  const { error } = await supabase.from("clips").delete().eq("id", id);
  if (error) return { ok: false, message: error.message };
  if (x?.video_path) await removeObjects(supabase, "videos", [x.video_path]).catch(() => {});
  if (x?.thumbnail_path) await removeObjects(supabase, "thumbnails", [x.thumbnail_path]).catch(() => {});
  if (x) revalidatePath(`/portal/${x.character_id}`);
  return { ok: true, message: "Clip deleted." };
}

// ---------- Studio (Claude makes videos in Anthropic's sandbox) ----------

export async function setupStudio(): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!studioConfigured()) return { ok: false, message: "Add ANTHROPIC_API_KEY in Vercel first." };
  try {
    await syncStudio(supabase);
    return { ok: true, message: "Claude video studio is ready." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function createStudioJob(input: {
  id: string; title: string; category: Category; kit_id: string | null; model: string; effort: string;
  instructions: string; inputs: StudioInput[]; budget_dollars: number; publish: boolean;
}): Promise<ActionResult & { id?: string }> {
  const { supabase, user } = await requireAdmin();
  if (!studioConfigured()) return { ok: false, message: "Add ANTHROPIC_API_KEY in Vercel first." };
  if (!/^[0-9a-f-]{36}$/i.test(input.id)) return { ok: false, message: "Bad job id." };
  if (!input.title.trim()) return { ok: false, message: "Give the video a title." };
  if (!CATEGORIES.includes(input.category)) return { ok: false, message: "Pick a style." };
  if (!isStudioModel(input.model) || !isStudioEffort(input.effort)) return { ok: false, message: "Pick a model and effort." };
  const budget = Math.round(Math.min(Math.max(input.budget_dollars || 20, 1), 200) * 100);
  const { data: job, error } = await supabase.from("studio_jobs").insert({
    id: input.id, title: input.title.trim(), category: input.category, kit_id: input.kit_id || null,
    model: input.model, effort: input.effort, instructions: input.instructions.trim(),
    inputs: input.inputs.filter((f) => f.path.startsWith(`studio/${input.id}/`)), budget_cents: budget, publish: input.publish,
    output_path: `studio/${input.id}/final.mp4`, thumbnail_path: `studio-${input.id}.jpg`, created_by: user.id,
  }).select("*").single<StudioJob>();
  if (error || !job) return { ok: false, message: error?.message ?? "Couldn't save the job." };
  try {
    const sessionId = await startJob(supabase, job);
    await supabase.from("studio_jobs").update({ session_id: sessionId, status: "running", updated_at: new Date().toISOString() }).eq("id", job.id);
  } catch (e) {
    await supabase.from("studio_jobs").update({ status: "error", error: (e as Error).message }).eq("id", job.id);
    return { ok: false, message: (e as Error).message, id: job.id };
  }
  revalidatePath("/studio");
  return { ok: true, message: "Claude is on it.", id: job.id };
}

/** Starts a Portal chat: Claude cuts attached videos into clips and files them by character and emotion. */
export async function createPortalChat(input: {
  id: string; model: string; effort: string; instructions: string; inputs: StudioInput[]; budget_dollars: number;
}): Promise<ActionResult & { id?: string }> {
  const { supabase, user } = await requireAdmin();
  if (!studioConfigured()) return { ok: false, message: "Add ANTHROPIC_API_KEY in Vercel first." };
  if (!/^[0-9a-f-]{36}$/i.test(input.id)) return { ok: false, message: "Bad chat id." };
  if (!isStudioModel(input.model) || !isStudioEffort(input.effort)) return { ok: false, message: "Pick a model and effort." };
  const inputs = input.inputs.filter((f) => f.path.startsWith(`studio/${input.id}/`));
  const text = input.instructions.trim();
  if (!text && !inputs.length) return { ok: false, message: "Write a message or attach a video." };
  const title = (text.split(/\r?\n/)[0] || `Cut ${inputs[0]?.name ?? "a video"}`).slice(0, 80);
  const budget = Math.round(Math.min(Math.max(input.budget_dollars || 10, 1), 200) * 100);
  const { data: job, error } = await supabase.from("studio_jobs").insert({
    id: input.id, title, category: "traders", kit_id: null, model: input.model, effort: input.effort,
    instructions: text, inputs, budget_cents: budget, publish: false,
    output_path: `${PORTAL_PREFIX}${input.id}`, thumbnail_path: "", created_by: user.id,
  }).select("*").single<StudioJob>();
  if (error || !job) return { ok: false, message: error?.message ?? "Couldn't save the chat." };
  try {
    const sessionId = await startPortalJob(supabase, job, user.id);
    await supabase.from("studio_jobs").update({ session_id: sessionId, status: "running", updated_at: new Date().toISOString() }).eq("id", job.id);
  } catch (e) {
    await supabase.from("studio_jobs").update({ status: "error", error: (e as Error).message }).eq("id", job.id);
    return { ok: false, message: (e as Error).message, id: job.id };
  }
  revalidatePath("/portal");
  return { ok: true, message: "Claude is on it.", id: job.id };
}

export async function sendStudioMessage(jobId: string, text: string, files: StudioInput[] = []): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data: job } = await supabase.from("studio_jobs").select("session_id, status, inputs, output_path, thumbnail_path").eq("id", jobId).single();
  if (!job?.session_id) return { ok: false, message: "This job has no session." };
  if (job.status === "stopped") return { ok: false, message: "This chat was stopped. Start a new one." };
  const own = files.filter((f) => f.path.startsWith(`studio/${jobId}/`));
  if (!text.trim() && !own.length) return { ok: false, message: "Write a message." };
  let body = text.trim() || "Here are more files.";
  if (own.length) {
    const links = await Promise.all(own.map(async (f) => `- ${f.name}: ${await r2DownloadUrl("videos", f.path, 24 * 3600)}`));
    body += `${FILES_MARKER}\n${links.join("\n")}`;
    await supabase.from("studio_jobs").update({ inputs: [...((job.inputs as StudioInput[]) ?? []), ...own] }).eq("id", jobId);
  }
  if (job.status === "done") {
    // A revision: fresh upload links (the first ones expire after a day). The new cut replaces the catalog video in place.
    const [videoPut, thumbPut] = await Promise.all([
      r2UploadUrl("videos", job.output_path, "video/mp4", 24 * 3600),
      r2UploadUrl("thumbnails", job.thumbnail_path, "image/jpeg", 24 * 3600),
    ]);
    body += [
      "", "", "This is a revision of the finished video. When it's ready, upload it with these commands (each must print 200), then end with the RESULT line:",
      `curl -sS -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: video/mp4" --data-binary @final.mp4 "${videoPut}"`,
      `curl -sS -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: image/jpeg" --data-binary @thumb.jpg "${thumbPut}"`,
    ].join("\n");
  }
  try {
    await anthropic().beta.sessions.events.send(job.session_id, { events: [{ type: "user.message", content: [{ type: "text", text: body }] }] });
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  await supabase.from("studio_jobs").update({ status: "running", error: null, updated_at: new Date().toISOString() }).eq("id", jobId);
  return { ok: true, message: "Sent." };
}

export async function stopStudioJob(jobId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data: job } = await supabase.from("studio_jobs").select("session_id").eq("id", jobId).single();
  if (job?.session_id) await anthropic().beta.sessions.events.send(job.session_id, { events: [{ type: "user.interrupt" }] }).catch(() => {});
  await supabase.from("studio_jobs").update({ status: "stopped", updated_at: new Date().toISOString() }).eq("id", jobId);
  revalidatePath("/studio");
  return { ok: true, message: "Stopped." };
}

// ---------- Claude chats (your Claude plan) ----------

/** Builds the claude.ai prompt for a Studio or Portal chat, with download links for files uploaded under chat/<id>/. */
export async function prepareClaudeChat(id: string, req: ChatRequest): Promise<ActionResult & { prompt?: string }> {
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: "Bad chat id." };
  const files = req.files.filter((f) => f.path.startsWith(`chat/${id}/`));
  if (!req.text.trim() && !files.length) return { ok: false, message: "Write a message or attach a file." };
  if (req.mode === "video" && req.category && !CATEGORIES.includes(req.category)) return { ok: false, message: "Pick a style." };
  return { ok: true, message: "Ready.", prompt: await buildClaudePrompt(supabase, { ...req, files }) };
}
