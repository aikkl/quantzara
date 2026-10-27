import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAccessToken } from "./accounts";
import type { SocialPlatform } from "./config";
import { igContainerStatus, igCreateReel, igPublish } from "./instagram";
import { xMediaStatus, xPost, xUploadVideo } from "./x";

export type JobStatus = "uploading" | "processing" | "publishing" | "done" | "error";
export type PublishJob = {
  id: string; platform: SocialPlatform; status: JobStatus; result_url: string | null; error: string | null;
};

type JobRow = PublishJob & {
  user_id: string; claim_id: string; video_id: string; caption: string; external_ref: string | null; created_at: string;
};

const X_LIMIT = 280;
const fitForX = (text: string) => (text.length <= X_LIMIT ? text : text.slice(0, X_LIMIT - 1).trimEnd() + "…");
const mimeFor = (path: string) => (/\.mov$/i.test(path) ? "video/quicktime" : "video/mp4");

async function update(supabase: SupabaseClient, id: string, patch: Partial<JobRow>) {
  const { data } = await supabase.from("publish_jobs").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id).select("id, platform, status, result_url, error").single();
  return data as PublishJob;
}

/** A finished post is tracked like a manual one: claim marked posted, link added for review. */
async function track(supabase: SupabaseClient, job: JobRow, url: string) {
  const now = new Date().toISOString();
  await supabase.from("claims").update({ posted_at: now }).eq("id", job.claim_id).is("posted_at", null);
  await supabase.from("claims").update({ downloaded_at: now }).eq("id", job.claim_id).is("downloaded_at", null);
  await supabase.from("posts").insert({
    claim_id: job.claim_id, video_id: job.video_id, distributor_id: job.user_id, platform: job.platform, url, views: 0,
  });
}

async function fail(supabase: SupabaseClient, id: string, e: unknown) {
  return update(supabase, id, { status: "error", error: (e as Error).message?.slice(0, 300) || "Something went wrong." });
}

/** Creates one job per platform and runs its first step. */
export async function startPublish(
  supabase: SupabaseClient, userId: string,
  input: { claimId: string; videoId: string; platforms: SocialPlatform[]; caption: string },
): Promise<PublishJob[]> {
  const { data: claim } = await supabase.from("claims").select("id, video_id")
    .eq("id", input.claimId).eq("distributor_id", userId).maybeSingle();
  if (!claim || claim.video_id !== input.videoId) throw new Error("Claim this video first.");
  const { data: video } = await supabase.from("videos").select("video_path").eq("id", input.videoId).single();
  if (!video) throw new Error("Video not found.");

  const jobs: PublishJob[] = [];
  for (const platform of input.platforms) {
    const { data: job, error } = await supabase.from("publish_jobs").insert({
      user_id: userId, claim_id: input.claimId, video_id: input.videoId, platform, caption: input.caption,
    }).select("*").single<JobRow>();
    if (error || !job) throw new Error(error?.message || "Couldn't start the post.");

    try {
      const acct = await getAccessToken(supabase, userId, platform);
      if (platform === "instagram") {
        // Instagram downloads the file itself from a temporary signed link.
        const { data: signed } = await supabase.storage.from("videos").createSignedUrl(video.video_path, 60 * 60);
        if (!signed?.signedUrl) throw new Error("Couldn't prepare the video file.");
        const containerId = await igCreateReel(acct.externalId, acct.accessToken, signed.signedUrl, input.caption);
        jobs.push(await update(supabase, job.id, { status: "processing", external_ref: containerId }));
      } else {
        const { data: file } = await supabase.storage.from("videos").download(video.video_path);
        if (!file) throw new Error("Couldn't read the video file.");
        const up = await xUploadVideo(acct.accessToken, new Uint8Array(await file.arrayBuffer()), mimeFor(video.video_path));
        if (up.processing) {
          jobs.push(await update(supabase, job.id, { status: "processing", external_ref: up.mediaId }));
        } else {
          const post = await xPost(acct.accessToken, fitForX(input.caption), up.mediaId, acct.username);
          await track(supabase, job, post.url);
          jobs.push(await update(supabase, job.id, { status: "done", external_ref: up.mediaId, result_url: post.url }));
        }
      }
    } catch (e) {
      jobs.push(await fail(supabase, job.id, e));
    }
  }
  return jobs;
}

/** Moves a processing job forward: checks the platform, publishes when ready. */
export async function advancePublish(supabase: SupabaseClient, userId: string, jobId: string): Promise<PublishJob> {
  const { data: job } = await supabase.from("publish_jobs").select("*").eq("id", jobId).eq("user_id", userId).single<JobRow>();
  if (!job) throw new Error("Post not found.");
  if (job.status !== "processing" || !job.external_ref) return job;

  // Give up on anything stuck for 15 minutes.
  if (Date.now() - new Date(job.created_at).getTime() > 15 * 60 * 1000) {
    return fail(supabase, job.id, new Error("The platform took too long to process the video. Try again."));
  }

  try {
    const acct = await getAccessToken(supabase, userId, job.platform);
    if (job.platform === "instagram") {
      const s = await igContainerStatus(job.external_ref, acct.accessToken);
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(s.status || "Instagram couldn't process this video.");
      if (s.status_code !== "FINISHED") return job;
      await update(supabase, job.id, { status: "publishing" });
      const res = await igPublish(acct.externalId, acct.accessToken, job.external_ref);
      await track(supabase, job, res.permalink);
      return update(supabase, job.id, { status: "done", result_url: res.permalink });
    }
    const s = await xMediaStatus(acct.accessToken, job.external_ref);
    if (s.state === "failed") throw new Error(s.error || "X couldn't process this video.");
    if (s.state !== "succeeded") return job;
    await update(supabase, job.id, { status: "publishing" });
    const post = await xPost(acct.accessToken, fitForX(job.caption), job.external_ref, acct.username);
    await track(supabase, job, post.url);
    return update(supabase, job.id, { status: "done", result_url: post.url });
  } catch (e) {
    return fail(supabase, job.id, e);
  }
}
