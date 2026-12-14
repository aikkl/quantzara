import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { thumbnailUrl } from "@/lib/lanes";
import { downloadVideo, videoSize, videoUrl } from "@/lib/storage";
import { type FreshToken, getAccessToken } from "./accounts";
import type { LinkMethod, SocialPlatform } from "./config";
import { COVER_MAX_BYTES, isOwnCoverPath } from "./covers";
import { type IgGraph, igContainerStatus, igCreateMedia, igPublish } from "./instagram";
import { type TikTokPostSettings, tiktokCreatorInfo, tiktokPostStatus, tiktokPostUrl, tiktokStartPost } from "./tiktok";
import { xMediaStatus, xPost, xUploadVideo } from "./x";

export type JobStatus = "uploading" | "processing" | "publishing" | "done" | "error";
/** Instagram posts as a Reel or a Story; X and TikTok always get a normal post. */
export type PostKind = "reel" | "story" | "post";
export type IgKind = "reel" | "story";
export type PostOptions = {
  kind: PostKind; shareToFeed: boolean;
  /** TikTok only: what the creator chose for this post (visibility, comments, Duet, Stitch, disclosure). */
  tiktok?: TikTokPostSettings;
  /** The video's length, checked against what the TikTok account may post. */
  durationSec?: number | null;
  /** The catalog thumbnail (public JPEG link), used as the Instagram Reel cover. */
  coverUrl?: string | null;
  /** coverUrl is a cover the user uploaded: if Instagram can't use it, the Reel fails instead of posting without it. */
  customCover?: boolean;
};

/**
 * The site takes catalog thumbnails about 1 second into the video (half way for very short ones),
 * so TikTok, which only takes a moment of the video as its cover, shows that same frame.
 */
export const coverMomentMs = (durationSec?: number | null) =>
  Math.round(Math.min(1, durationSec && durationSec > 0 ? durationSec / 2 : 1) * 1000);

/** The public link of a video's catalog thumbnail, or null when it has none. */
export const coverUrlFor = (thumbnailPath: string | null | undefined) => thumbnailUrl(thumbnailPath ?? null);

/** A broken cover link would make Instagram fail the whole post, so a cover is only sent when it loads. */
async function reachableImage(url: string) {
  return (await coverProblem(url)) === null;
}

/** Why Instagram couldn't use this cover link (it must load as a JPEG of at most 8 MB), or null when it can. */
async function coverProblem(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return "it couldn't be loaded";
    const type = res.headers.get("content-type") ?? "image/";
    if (!type.startsWith("image/")) return "it isn't an image";
    if (Number(res.headers.get("content-length") ?? 0) > COVER_MAX_BYTES) return "it is larger than 8 MB";
    return null;
  } catch {
    return "it couldn't be loaded";
  }
}
/**
 * Instagram Stories take videos of at most 60 seconds and 100 MB; Reels take far more. A Story of a longer
 * or bigger video used to be sent anyway and fail at Instagram with no reason given.
 */
const STORY_MAX_SECONDS = 60;
const STORY_MAX_BYTES = 100_000_000;
const STORY_LIMITS = "Instagram Stories take videos of at most 60 seconds and 100 MB";

async function storyProblem(supabase: SupabaseClient, videoPath: string, durationSec?: number | null): Promise<string | null> {
  if (durationSec && durationSec > STORY_MAX_SECONDS) return `this one is ${Math.round(durationSec)} seconds long`;
  const size = await videoSize(supabase, videoPath);
  if (size && size > STORY_MAX_BYTES) return `this file is ${Math.round(size / 1_000_000)} MB`;
  return null;
}

export type PublishJob = {
  id: string; platform: SocialPlatform; account_id: string | null; kind: PostKind; status: JobStatus; result_url: string | null; error: string | null;
  /** Instagram only, on the check that publishes it: the cover Instagram shows (the media's thumbnail_url). */
  cover_thumbnail_url?: string | null;
};

type JobRow = PublishJob & {
  user_id: string; claim_id: string; video_id: string; caption: string; external_ref: string | null; share_to_feed: boolean; created_at: string;
};

const graphOf = (via: LinkMethod): IgGraph => (via === "facebook" ? "facebook" : "instagram");
const X_LIMIT = 280;
const fitForX = (text: string) => (text.length <= X_LIMIT ? text : text.slice(0, X_LIMIT - 1).trimEnd() + "…");
const mimeFor = (path: string) => (/\.mov$/i.test(path) ? "video/quicktime" : "video/mp4");

async function update(supabase: SupabaseClient, id: string, patch: Partial<JobRow>) {
  const { data } = await supabase.from("publish_jobs").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id).select("id, platform, account_id, kind, status, result_url, error").single();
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

/**
 * Starts one post on its platform. Instagram pulls the file into a Reel or Story container; X takes an
 * upload and is posted straight away when it needs no processing; TikTok takes an upload and posts it
 * itself once processed. Returns the platform's reference, plus the live link when the post is already up.
 */
export async function beginPost(
  supabase: SupabaseClient, acct: FreshToken, videoPath: string, caption: string, opts: PostOptions = { kind: "reel", shareToFeed: true },
): Promise<{ ref: string; url?: string }> {
  if (acct.platform === "instagram") {
    // Instagram downloads the file itself from a temporary signed link.
    const link = await videoUrl(supabase, videoPath);
    if (!link) throw new Error("Couldn't prepare the video file.");
    const kind = opts.kind === "story" ? "story" : "reel";
    if (kind === "story") {
      const problem = await storyProblem(supabase, videoPath, opts.durationSec);
      if (problem) throw new Error(`${STORY_LIMITS} and ${problem}, so the Story wasn't posted.`);
    }
    let coverUrl: string | null = null;
    if (kind === "reel" && opts.coverUrl) {
      if (opts.customCover) {
        // Never post a Reel without the cover the user chose: stop and say why instead.
        const problem = await coverProblem(opts.coverUrl);
        if (problem) throw new Error(`Your custom cover wasn't used because ${problem}, so the Reel wasn't posted. Upload the cover again or remove it.`);
        coverUrl = opts.coverUrl;
      } else if (await reachableImage(opts.coverUrl)) {
        coverUrl = opts.coverUrl;
      }
    }
    return {
      ref: await igCreateMedia(graphOf(acct.via), acct.externalId, acct.accessToken, link, caption, { kind, shareToFeed: opts.shareToFeed, coverUrl }),
    };
  }
  if (acct.platform === "tiktok") {
    // TikTok requires the creator to choose the visibility and interactions for every post themself.
    if (!opts.tiktok) throw new Error("TikTok needs you to choose who can see each post. Post it from the video's page.");
    const file = await downloadVideo(supabase, videoPath);
    const video = new Uint8Array(await file.arrayBuffer());
    return {
      ref: await tiktokStartPost(acct.accessToken, video, mimeFor(videoPath), caption, opts.tiktok, opts.durationSec, coverMomentMs(opts.durationSec)),
    };
  }
  const file = await downloadVideo(supabase, videoPath);
  const up = await xUploadVideo(acct.accessToken, new Uint8Array(await file.arrayBuffer()), mimeFor(videoPath));
  if (up.processing) return { ref: up.mediaId };
  const post = await xPost(acct.accessToken, fitForX(caption), up.mediaId, acct.username);
  return { ref: up.mediaId, url: post.url };
}

/**
 * Checks a post the platform is still processing and publishes it once ready. Returns the live link, or null while it's still processing.
 * onPublished gets the cover Instagram shows for the new post (its thumbnail_url), when Instagram gives one.
 */
export async function finishPost(
  acct: FreshToken, ref: string, caption: string, kind: PostKind, onPublishing?: () => Promise<unknown>,
  onPublished?: (info: { coverThumbnailUrl: string | null }) => void,
): Promise<string | null> {
  if (acct.platform === "instagram") {
    const s = await igContainerStatus(graphOf(acct.via), ref, acct.accessToken);
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
      const why = s.status || "Instagram couldn't process this video.";
      throw new Error(kind === "story" ? `${why} (${STORY_LIMITS}.)` : why);
    }
    if (s.status_code !== "FINISHED") return null;
    await onPublishing?.();
    const out = await igPublish(graphOf(acct.via), acct.externalId, acct.accessToken, ref);
    onPublished?.({ coverThumbnailUrl: out.thumbnailUrl ?? null });
    return out.permalink ?? (kind === "story"
      ? `https://www.instagram.com/stories/${acct.username}/${out.mediaId}/`
      : `https://www.instagram.com/${acct.username}/`);
  }
  if (acct.platform === "tiktok") {
    const s = await tiktokPostStatus(acct.accessToken, ref);
    if (s.state === "failed") throw new Error(s.error);
    if (s.state !== "done") return null;
    // The stored name can be a display name when TikTok gave no @handle at linking; the link needs the handle.
    const handle = (await tiktokCreatorInfo(acct.accessToken).catch(() => null))?.username || acct.username;
    return tiktokPostUrl(handle, s.postId);
  }
  const s = await xMediaStatus(acct.accessToken, ref);
  if (s.state === "failed") throw new Error(s.error || "X couldn't process this video.");
  if (s.state !== "succeeded") return null;
  await onPublishing?.();
  return (await xPost(acct.accessToken, fitForX(caption), ref, acct.username)).url;
}

/** The jobs one account gets: X and TikTok one normal post; Instagram one per chosen kind (Reel, Story). */
export function kindsFor(platform: SocialPlatform, igKinds: IgKind[]): PostKind[] {
  if (platform !== "instagram") return ["post"];
  const kinds = igKinds.filter((k) => k === "reel" || k === "story");
  return kinds.length ? [...new Set(kinds)] : ["reel"];
}

/** Creates one job per chosen account (and per Instagram kind) and runs its first step. */
export async function startPublish(
  supabase: SupabaseClient, userId: string,
  input: {
    claimId: string; videoId: string; accountIds: string[]; caption: string; igKinds?: IgKind[]; shareToFeed?: boolean;
    /** Post settings for each chosen TikTok account, by account id. */
    tiktok?: Record<string, TikTokPostSettings>;
    /** A cover the user uploaded for the Instagram Reel (covers/<user id>/...jpg); without it the catalog thumbnail is used. */
    coverPath?: string | null;
  },
): Promise<PublishJob[]> {
  const { data: claim } = await supabase.from("claims").select("id, video_id")
    .eq("id", input.claimId).eq("distributor_id", userId).maybeSingle();
  if (!claim || claim.video_id !== input.videoId) throw new Error("Claim this video first.");
  const { data: video } = await supabase.from("videos").select("video_path, thumbnail_path, category, duration_seconds")
    .eq("id", input.videoId).single();
  if (!video) throw new Error("Video not found.");

  // Accounts assigned to another catalog can't post this video.
  const { data: accounts } = await supabase.from("social_accounts").select("id, platform").eq("user_id", userId).in("id", input.accountIds)
    .or(`category.is.null,category.eq.${video.category}`);
  if (!accounts?.length) throw new Error("Pick at least one account linked to this catalog.");
  if (accounts.some((a) => a.platform === "tiktok" && !input.tiktok?.[a.id])) throw new Error("Choose who can see your TikTok post first.");
  const shareToFeed = input.shareToFeed !== false;
  if (input.coverPath && !isOwnCoverPath(userId, input.coverPath)) throw new Error("Upload your cover again.");
  const customCover = input.coverPath ? coverUrlFor(input.coverPath) : null;
  if (input.coverPath && !customCover) throw new Error("Upload your cover again.");

  const jobs: PublishJob[] = [];
  for (const account of accounts as { id: string; platform: SocialPlatform }[]) {
    for (const kind of kindsFor(account.platform, input.igKinds ?? ["reel"])) {
      const { data: job, error } = await supabase.from("publish_jobs").insert({
        user_id: userId, claim_id: input.claimId, video_id: input.videoId, platform: account.platform, account_id: account.id,
        caption: input.caption, kind, share_to_feed: shareToFeed,
      }).select("*").single<JobRow>();
      if (error || !job) throw new Error(error?.message || "Couldn't start the post.");

      try {
        const acct = await getAccessToken(supabase, userId, account.id);
        const started = await beginPost(supabase, acct, video.video_path, input.caption, {
          kind, shareToFeed, tiktok: input.tiktok?.[account.id], durationSec: video.duration_seconds,
          coverUrl: customCover ?? coverUrlFor(video.thumbnail_path), customCover: !!customCover,
        });
        if (started.url) {
          await track(supabase, job, started.url);
          jobs.push(await update(supabase, job.id, { status: "done", external_ref: started.ref, result_url: started.url }));
        } else {
          jobs.push(await update(supabase, job.id, { status: "processing", external_ref: started.ref }));
        }
      } catch (e) {
        jobs.push(await fail(supabase, job.id, e));
      }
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
    let cover: string | null = null;
    const url = await finishPost(acct, job.external_ref, job.caption, job.kind, () => update(supabase, job.id, { status: "publishing" }),
      (info) => { cover = info.coverThumbnailUrl; });
    if (!url) return job;
    await track(supabase, job, url);
    return { ...(await update(supabase, job.id, { status: "done", result_url: url })), cover_thumbnail_url: cover };
  } catch (e) {
    return fail(supabase, job.id, e);
  }
}
