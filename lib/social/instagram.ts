import "server-only";
import { IG_API_VERSION, callbackUrl, igConfig } from "./config";

// Instagram API (Business/Creator accounts). Accounts linked with Instagram Login use graph.instagram.com;
// accounts linked with Facebook Login (through a Page) use graph.facebook.com. Posting works the same on both.
const GRAPH = `https://graph.instagram.com/${IG_API_VERSION}`;
export type IgGraph = "instagram" | "facebook";
const base = (g: IgGraph) => (g === "facebook" ? `https://graph.facebook.com/${IG_API_VERSION}` : GRAPH);
export const IG_SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const msg = body.error?.error_user_msg || body.error?.message || body.error_message || `Instagram error ${res.status}`;
    throw new Error(msg);
  }
  return body as T;
}

export function igAuthUrl(state: string) {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", igConfig().appId);
  u.searchParams.set("redirect_uri", callbackUrl("instagram"));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", IG_SCOPES.join(","));
  u.searchParams.set("state", state);
  u.searchParams.set("enable_fb_login", "0");
  // Always show Instagram's login screen, so you can link a different account than the one you're logged into.
  // (Without it Instagram reuses the current session, and its own "Switch account" link breaks the flow.)
  u.searchParams.set("force_reauth", "true");
  u.searchParams.set("force_authentication", "1");
  return u.toString();
}

/** Code -> long-lived (60 day) token + Instagram user id and username. */
export async function igExchangeCode(code: string) {
  const { appId, appSecret } = igConfig();
  const form = new URLSearchParams({
    client_id: appId, client_secret: appSecret, grant_type: "authorization_code",
    redirect_uri: callbackUrl("instagram"), code,
  });
  const short = await json<{ access_token: string; user_id: number | string }>(
    await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: form }),
  );
  const long = await json<{ access_token: string; expires_in: number }>(
    await fetch(`https://graph.instagram.com/access_token?${new URLSearchParams({
      grant_type: "ig_exchange_token", client_secret: appSecret, access_token: short.access_token,
    })}`),
  );
  const me = await json<{ user_id?: string; id: string; username: string }>(
    await fetch(`${GRAPH}/me?${new URLSearchParams({ fields: "user_id,username", access_token: long.access_token })}`),
  );
  return {
    accessToken: long.access_token,
    expiresAt: new Date(Date.now() + long.expires_in * 1000),
    externalId: String(me.user_id ?? me.id ?? short.user_id),
    username: me.username,
  };
}

export async function igRefresh(accessToken: string) {
  const r = await json<{ access_token: string; expires_in: number }>(
    await fetch(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
      grant_type: "ig_refresh_token", access_token: accessToken,
    })}`),
  );
  return { accessToken: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

/**
 * Step 1: Instagram pulls the video from a public URL into a container: a Reel (shown in the feed too
 * unless shareToFeed is false) or a Story (Stories take no caption or cover). A Reel's cover is a
 * public JPEG link that Instagram downloads along with the video.
 */
export async function igCreateMedia(
  g: IgGraph, igUserId: string, accessToken: string, videoUrl: string, caption: string,
  opts: { kind: "reel" | "story"; shareToFeed?: boolean; coverUrl?: string | null } = { kind: "reel" },
) {
  const params: Record<string, string> = opts.kind === "story"
    ? { media_type: "STORIES", video_url: videoUrl, access_token: accessToken }
    : { media_type: "REELS", video_url: videoUrl, caption, share_to_feed: opts.shareToFeed === false ? "false" : "true", access_token: accessToken };
  if (opts.kind !== "story" && opts.coverUrl) params.cover_url = opts.coverUrl;
  const r = await json<{ id: string }>(
    await fetch(`${base(g)}/${igUserId}/media`, { method: "POST", body: new URLSearchParams(params) }),
  );
  return r.id;
}

/** Step 2: IN_PROGRESS | FINISHED | ERROR | EXPIRED | PUBLISHED */
export async function igContainerStatus(g: IgGraph, containerId: string, accessToken: string) {
  const r = await json<{ status_code: string; status?: string }>(
    await fetch(`${base(g)}/${containerId}?${new URLSearchParams({ fields: "status_code,status", access_token: accessToken })}`),
  );
  return r;
}

/** Step 3: publish and return the post's permalink and the cover Instagram shows for it (thumbnail_url, video posts only). */
export async function igPublish(g: IgGraph, igUserId: string, accessToken: string, containerId: string) {
  const r = await json<{ id: string }>(
    await fetch(`${base(g)}/${igUserId}/media_publish`, {
      method: "POST",
      body: new URLSearchParams({ creation_id: containerId, access_token: accessToken }),
    }),
  );
  const read = async (fields: string) => json<{ permalink?: string; thumbnail_url?: string }>(
    await fetch(`${base(g)}/${r.id}?${new URLSearchParams({ fields, access_token: accessToken })}`),
  );
  // The post is already live: if the cover can't be read, still get its link.
  const m = await read("permalink,thumbnail_url").catch(() => read("permalink")).catch(() => ({ permalink: undefined, thumbnail_url: undefined }));
  return { mediaId: r.id, permalink: m.permalink, thumbnailUrl: m.thumbnail_url };
}
