import "server-only";
import { callbackUrl, tiktokConfig } from "./config";

// TikTok API v2: Login Kit for Web (OAuth 2.0 with the client secret) and the Content Posting API
// (Direct Post). Until TikTok audits the app, it only accepts posts that are "Only me" on private
// accounts, and only the sandbox's target users can log in.
const API = "https://open.tiktokapis.com/v2";
/** Direct Post needs video.publish; user.info.basic gives the open id, display name and avatar. */
export const TIKTOK_SCOPES = ["user.info.basic", "video.publish"];

export type TikTokPrivacy = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";
const PRIVACY: TikTokPrivacy[] = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"];

/** What the creator chose for one post. Nothing here has a default: TikTok requires each to be picked by hand. */
export type TikTokPostSettings = {
  privacy: TikTokPrivacy; allowComment: boolean; allowDuet: boolean; allowStitch: boolean;
  /** Promotes the creator's own business ("Your brand"). */
  brandOrganic: boolean;
  /** Paid partnership with a third party ("Branded content"). Can't be posted as Only me. */
  brandContent: boolean;
};

/** The account as TikTok sees it right now: who is posting and what they are allowed to choose. */
export type TikTokCreator = {
  nickname: string; username: string; avatarUrl: string | null; privacyOptions: TikTokPrivacy[];
  commentDisabled: boolean; duetDisabled: boolean; stitchDisabled: boolean; maxDurationSec: number;
};

const MESSAGES: Record<string, string> = {
  access_token_invalid: "TikTok access has expired or was removed. Link the account again on Linked accounts.",
  scope_not_authorized: "QuantZara isn't allowed to post to this TikTok account. Link it again and allow posting.",
  rate_limit_exceeded: "Too many requests to TikTok. Wait a minute and try again.",
  spam_risk_too_many_posts: "This TikTok account has reached today's limit for posts made through apps. Try again later.",
  spam_risk_user_banned_from_posting: "TikTok isn't letting this account post right now.",
  spam_risk_text: "TikTok rejected the caption as spam. Change it and try again.",
  spam_risk: "TikTok rejected this post as risky.",
  reached_active_user_cap: "QuantZara has reached TikTok's limit of accounts that can post today. Try again tomorrow.",
  unaudited_client_can_only_post_to_private_accounts:
    "Until TikTok approves QuantZara, it can only post to private TikTok accounts. Set your account to private (TikTok → Settings → Privacy), then try again.",
  privacy_level_option_mismatch: "That visibility isn't available for this TikTok account. Pick again.",
  file_format_check_failed: "TikTok doesn't support this video's format.",
  duration_check_failed: "TikTok doesn't allow a video of this length on this account.",
  frame_rate_check_failed: "TikTok doesn't support this video's frame rate.",
  picture_size_check_failed: "TikTok doesn't support this video's size.",
  auth_removed: "QuantZara was removed from this TikTok account while posting. Link it again.",
  internal: "TikTok had a problem processing the video. Try again.",
};
const explain = (code: string | undefined, fallback: string) => (code && MESSAGES[code]) || fallback;

/** Calls a TikTok API endpoint with the user's token and returns its `data`. Errors come back as { error: { code, message } }. */
async function api<T>(path: string, accessToken: string, opts: { method?: "GET" | "POST"; body?: unknown; fix?: (text: string) => string } = {}): Promise<T> {
  const post = (opts.method ?? "POST") === "POST";
  const res = await fetch(`${API}${path}`, {
    method: post ? "POST" : "GET",
    headers: { Authorization: `Bearer ${accessToken}`, ...(post ? { "Content-Type": "application/json; charset=UTF-8" } : {}) },
    body: post && opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let body: { data?: T; error?: { code?: string; message?: string } } = {};
  try { body = JSON.parse(opts.fix ? opts.fix(text) : text); } catch {}
  const code = body.error?.code;
  if (!res.ok || (code && code !== "ok")) throw new Error(explain(code, body.error?.message || `TikTok error ${res.status}`));
  return (body.data ?? {}) as T;
}

export function tiktokAuthUrl(state: string) {
  const u = new URL("https://www.tiktok.com/v2/auth/authorize/");
  u.searchParams.set("client_key", tiktokConfig().clientKey);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", TIKTOK_SCOPES.join(","));
  u.searchParams.set("redirect_uri", callbackUrl("tiktok"));
  u.searchParams.set("state", state);
  // Always show TikTok's authorization page, so the creator sees which account and permissions they approve.
  u.searchParams.set("disable_auto_auth", "1");
  return u.toString();
}

type TokenResponse = {
  access_token?: string; refresh_token?: string; expires_in?: number; open_id?: string; scope?: string;
  error?: string; error_description?: string;
};

/** Access tokens last a day; the refresh token (about a year) is replaced on every refresh. */
async function token(params: Record<string, string>) {
  const { clientKey, clientSecret } = tiktokConfig();
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, ...params }),
    cache: "no-store",
  });
  const r: TokenResponse = await res.json().catch(() => ({}));
  if (!res.ok || !r.access_token) {
    throw new Error(params.grant_type === "refresh_token"
      ? "TikTok access has expired or was removed. Link the account again on Linked accounts."
      : r.error_description || `TikTok error ${res.status}`);
  }
  return {
    accessToken: r.access_token, refreshToken: r.refresh_token ?? null, openId: r.open_id ?? "",
    expiresAt: new Date(Date.now() + (r.expires_in ?? 86400) * 1000),
    scopes: (r.scope ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  };
}

/** Removes QuantZara's access to the account on TikTok's side. */
export async function tiktokRevoke(accessToken: string) {
  const { clientKey, clientSecret } = tiktokConfig();
  await fetch(`${API}/oauth/revoke/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, token: accessToken }),
    cache: "no-store",
  });
}

/** Code -> tokens, plus the open id, display name, avatar and @handle of the account. */
export async function tiktokExchangeCode(code: string) {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: callbackUrl("tiktok") });
  if (!t.openId) throw new Error("TikTok didn't say which account this is. Try linking again.");
  if (!t.scopes.includes("video.publish")) {
    await tiktokRevoke(t.accessToken).catch(() => {});
    throw new Error("TikTok didn't give QuantZara permission to post. Link again and leave posting switched on.");
  }
  const [me, creator] = await Promise.all([
    api<{ user?: { open_id?: string; display_name?: string; avatar_url?: string } }>(
      "/user/info/?fields=open_id,display_name,avatar_url", t.accessToken, { method: "GET" }),
    // The @handle only comes from creator info; the display name is shown when TikTok won't give it right now.
    tiktokCreatorInfo(t.accessToken).catch(() => null),
  ]);
  return {
    accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt,
    externalId: t.openId,
    username: creator?.username || me.user?.display_name || "TikTok account",
    pictureUrl: me.user?.avatar_url ?? null,
  };
}

export async function tiktokRefresh(refreshToken: string) {
  const t = await token({ grant_type: "refresh_token", refresh_token: refreshToken });
  return { accessToken: t.accessToken, refreshToken: t.refreshToken ?? refreshToken, expiresAt: t.expiresAt };
}

/** Asked before every post: TikTok requires showing who is posting and only the choices this account allows. */
export async function tiktokCreatorInfo(accessToken: string): Promise<TikTokCreator> {
  const d = await api<{
    creator_avatar_url?: string; creator_username?: string; creator_nickname?: string; privacy_level_options?: string[];
    comment_disabled?: boolean; duet_disabled?: boolean; stitch_disabled?: boolean; max_video_post_duration_sec?: number;
  }>("/post/publish/creator_info/query/", accessToken);
  return {
    nickname: d.creator_nickname || d.creator_username || "", username: d.creator_username || "",
    avatarUrl: d.creator_avatar_url || null,
    privacyOptions: (d.privacy_level_options ?? []).filter((p): p is TikTokPrivacy => PRIVACY.includes(p as TikTokPrivacy)),
    commentDisabled: !!d.comment_disabled, duetDisabled: !!d.duet_disabled, stitchDisabled: !!d.stitch_disabled,
    maxDurationSec: d.max_video_post_duration_sec ?? 0,
  };
}

/** Reads the post settings sent by the browser; null unless a visibility was really chosen. */
export function parseTikTokSettings(raw: unknown): TikTokPostSettings | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!PRIVACY.includes(r.privacy as TikTokPrivacy)) return null;
  return {
    privacy: r.privacy as TikTokPrivacy, allowComment: r.allowComment === true, allowDuet: r.allowDuet === true,
    allowStitch: r.allowStitch === true, brandOrganic: r.brandOrganic === true, brandContent: r.brandContent === true,
  };
}

const TITLE_LIMIT = 2200; // UTF-16 units
const WHOLE_LIMIT = 64 * 1024 * 1024; // up to here the file goes up in one piece
const CHUNK = 32 * 1024 * 1024; // larger files: 32 MB pieces, the last one carrying the remainder

/**
 * Posts a video straight to the creator's profile with the settings they chose. Checks them against
 * TikTok's current creator info first, then opens the post and uploads the file. Returns the publish id.
 */
export async function tiktokStartPost(
  accessToken: string, video: Uint8Array, mediaType: string, caption: string, s: TikTokPostSettings, durationSec?: number | null,
  /** The moment of the video TikTok shows as the cover (TikTok takes no cover image through the API). */
  coverMs?: number | null,
) {
  const creator = await tiktokCreatorInfo(accessToken);
  if (!creator.privacyOptions.includes(s.privacy)) throw new Error(MESSAGES.privacy_level_option_mismatch);
  if (s.brandContent && s.privacy === "SELF_ONLY") throw new Error("Branded content can't be private on TikTok. Choose another visibility.");
  if (durationSec && creator.maxDurationSec && durationSec > creator.maxDurationSec) {
    throw new Error(`This video is longer than this TikTok account can post (${creator.maxDurationSec} seconds at most).`);
  }

  const size = video.length;
  const chunk = size <= WHOLE_LIMIT ? size : CHUNK;
  const count = Math.max(1, Math.floor(size / chunk));
  const init = await api<{ publish_id: string; upload_url: string }>("/post/publish/video/init/", accessToken, {
    body: {
      post_info: {
        title: caption.slice(0, TITLE_LIMIT), privacy_level: s.privacy,
        disable_comment: creator.commentDisabled || !s.allowComment,
        disable_duet: creator.duetDisabled || !s.allowDuet,
        disable_stitch: creator.stitchDisabled || !s.allowStitch,
        brand_organic_toggle: s.brandOrganic, brand_content_toggle: s.brandContent,
        ...(coverMs != null && coverMs >= 0 ? { video_cover_timestamp_ms: Math.round(coverMs) } : {}),
      },
      source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: count },
    },
  });
  if (!init.publish_id || !init.upload_url) throw new Error("TikTok didn't open the upload. Try again.");

  // Pieces go up in order; TikTok answers 206 for each and 201 once it has the whole file.
  for (let i = 0; i < count; i++) {
    const first = i * chunk;
    const last = i === count - 1 ? size - 1 : first + chunk - 1;
    const res = await fetch(init.upload_url, {
      method: "PUT",
      headers: { "Content-Type": mediaType, "Content-Range": `bytes ${first}-${last}/${size}` },
      body: new Blob([video.slice(first, last + 1)], { type: mediaType }),
    });
    if (res.status !== 201 && res.status !== 206) throw new Error(`TikTok didn't accept the video upload (${res.status}). Try again.`);
  }
  return init.publish_id;
}

/** Post ids are 64-bit numbers, too big for JSON.parse, so they are turned into strings first. */
const keepPostIds = (text: string) => text.replace(/("publicaly_available_post_id"\s*:\s*\[)([^\]]*)\]/, (_m, head: string, ids: string) =>
  `${head}${ids.split(",").map((id) => id.replace(/["\s]/g, "")).filter(Boolean).map((id) => `"${id}"`).join(",")}]`);

/** processing | done | failed. TikTok only gives the post id for public posts that passed moderation. */
export async function tiktokPostStatus(accessToken: string, publishId: string) {
  const d = await api<{ status?: string; fail_reason?: string; publicaly_available_post_id?: string[] }>(
    "/post/publish/status/fetch/", accessToken, { body: { publish_id: publishId }, fix: keepPostIds });
  if (d.status === "FAILED") {
    return { state: "failed" as const, error: explain(d.fail_reason, "TikTok couldn't post this video."), postId: null };
  }
  return { state: d.status === "PUBLISH_COMPLETE" ? "done" as const : "processing" as const, error: null, postId: d.publicaly_available_post_id?.[0] ?? null };
}

/** The post's link when TikTok gave its id; otherwise the profile, where a private post shows for its owner. */
export const tiktokPostUrl = (username: string, postId: string | null) =>
  `https://www.tiktok.com/@${encodeURIComponent(username)}${postId ? `/video/${postId}` : ""}`;
