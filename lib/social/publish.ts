import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { downloadVideo, videoUrl } from "@/lib/storage";
import { getAccessToken } from "./accounts";
import type { LinkMethod, SocialPlatform } from "./config";
import { type IgGraph, igContainerStatus, igCreateReel, igPublish } from "./instagram";
import { xMediaStatus, xPost, xUploadVideo } from "./x";

export type JobStatus = "uploading" | "processing" | "publishing" | "done" | "error";
export type PublishJob = {
  id: string; platform: SocialPlatform; account_id: string | null; status: JobStatus; result_url: string | null; error: string | null;
};

type JobRow = PublishJob & {
  user_id: string; claim_id: string; video_id: string; caption: string; external_ref: string | null; created_at: string;
};

const graphOf = (via: LinkMethod): IgGraph => (via === "facebook" ? "facebook" : "instagram");
const X_LIMIT = 280;
const fitForX = (text: string) => (text.length <= X_LIMIT ? text : text.slice(0, X_LIMIT - 1).trimEnd() + "…");
const mimeFor = (path: string) => (/\.mov$/i.test(path) ? "video/quicktime" : "video/mp4");

async function update(supabase: SupabaseClient, id: string, patch: Partial<JobRow>) {
  const { data } = await supabase.from("publish_jobs").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id).select("id, platform, account_id, status, result_url, error").single();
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

/** The account a job posts to (older jobs only stored the platform, back when there was one account each). */
async function jobAccountId(supabase: SupabaseClient, job: JobRow) {
  if (job.account_id) return job.account_id;
  const { data } = await supabase.from("social_accounts").select("id").eq("user_id", job.user_id).eq("platform", job.platform)
    .order("created_at").limit(1).maybeSingle();
  if (!data) throw new Error("That account isn't linked any more.");
  return data.id as string;
}

/** Creates one job per chosen account and runs its first step. */
export async function startPublish(
  supabase: SupabaseClient, userId: string,
  input: { claimId: string; videoId: string; accountIds: string[]; caption: string },
): Promise<PublishJob[]> {
  const { data: claim } = await supabase.from("claims").select("id, video_id")
    .eq("id", input.claimId).eq("distributor_id", userId).maybeSingle();
  if (!claim || claim.video_id !== input.videoId) throw new Error("Claim this video first.");
  const { data: video } = await supabase.from("videos").select("video_path").eq("id", input.videoId).single();
  if (!video) throw new Error("Video not found.");

  const { data: accounts } = await supabase.from("social_accounts").select("id, platform").eq("user_id", userId).in("id", input.accountIds);
  if (!accounts?.length) throw new Error("Pick at least one linked account.");

  const jobs: PublishJob[] = [];
  for (const account of accounts as { id: string; platform: SocialPlatform }[]) {
    const { data: job, error } = await supabase.from("publish_jobs").insert({
      user_id: userId, claim_id: input.claimId, video_id: input.videoId, platform: account.platform, account_id: account.id, caption: input.caption,
    }).select("*").single<JobRow>();
    if (error || !job) throw new Error(error?.message || "Couldn't start the post.");

    try {
      const acct = await getAccessToken(supabase, userId, account.id);
      if (acct.platform === "instagram") {
        // Instagram downloads the file itself from a temporary signed link.
        const link = await videoUrl(supabase, video.video_path);
        if (!link) throw new Error("Couldn't prepare the video file.");
        const containerId = await igCreateReel(graphOf(acct.via), acct.externalId, acct.accessToken, link, input.caption);
        jobs.push(await update(supabase, job.id, { status: "processing", external_ref: containerId }));
      } else {
        const file = await downloadVideo(supabase, video.video_path);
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
    const acct = await getAccessToken(supabase, userId, await jobAccountId(supabase, job));
    if (job.platform === "instagram") {
      const s = await igContainerStatus(graphOf(acct.via), job.external_ref, acct.accessToken);
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(s.status || "Instagram couldn't process this video.");
      if (s.status_code !== "FINISHED") return job;
      await update(supabase, job.id, { status: "publishing" });
      const res = await igPublish(graphOf(acct.via), acct.externalId, acct.accessToken, job.external_ref);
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
