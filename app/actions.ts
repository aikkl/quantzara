"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/lib/social/config";
import { type Bucket, r2Configured, r2Exists, r2UploadUrl, removeObjects } from "@/lib/storage";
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
