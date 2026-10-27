import "server-only";
import { callbackUrl, xConfig } from "./config";
import { pkceChallenge } from "./crypto";

// X API v2 with OAuth 2.0 (PKCE, confidential client).
const API = "https://api.x.com/2";
export const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "media.write", "offline.access"];
const CHUNK = 4 * 1024 * 1024; // X allows up to 5 MB per append

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body.detail || body.title || body.error_description || body.errors?.[0]?.message || `X error ${res.status}`;
    throw new Error(msg);
  }
  return body as T;
}

const basicAuth = () => {
  const { clientId, clientSecret } = xConfig();
  return "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
};

export function xAuthUrl(state: string, verifier: string) {
  const u = new URL("https://x.com/i/oauth2/authorize");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", xConfig().clientId);
  u.searchParams.set("redirect_uri", callbackUrl("x"));
  u.searchParams.set("scope", X_SCOPES.join(" "));
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", pkceChallenge(verifier));
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number };

async function token(params: Record<string, string>) {
  const r = await json<TokenResponse>(
    await fetch(`${API}/oauth2/token`, {
      method: "POST",
      headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    }),
  );
  return { accessToken: r.access_token, refreshToken: r.refresh_token ?? null, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export async function xExchangeCode(code: string, verifier: string) {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: callbackUrl("x"), code_verifier: verifier, client_id: xConfig().clientId });
  const me = await json<{ data: { id: string; username: string } }>(
    await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${t.accessToken}` } }),
  );
  return { ...t, externalId: me.data.id, username: me.data.username };
}

export const xRefresh = (refreshToken: string) =>
  token({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: xConfig().clientId });

/** Uploads the whole video in chunks and finalizes. Returns the media id and whether X is still processing it. */
export async function xUploadVideo(accessToken: string, video: Uint8Array, mediaType = "video/mp4") {
  const auth = { Authorization: `Bearer ${accessToken}` };
  const init = await json<{ data: { id: string } }>(
    await fetch(`${API}/media/upload/initialize`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ media_type: mediaType, total_bytes: video.length, media_category: "tweet_video" }),
    }),
  );
  const id = init.data.id;
  for (let i = 0, seg = 0; i < video.length; i += CHUNK, seg++) {
    const form = new FormData();
    form.set("segment_index", String(seg));
    form.set("media", new Blob([video.slice(i, i + CHUNK)], { type: "application/octet-stream" }), "chunk");
    const res = await fetch(`${API}/media/upload/${id}/append`, { method: "POST", headers: auth, body: form });
    if (!res.ok) await json(res);
  }
  const fin = await json<{ data?: { processing_info?: { state: string } } }>(
    await fetch(`${API}/media/upload/${id}/finalize`, { method: "POST", headers: auth }),
  );
  const state = fin.data?.processing_info?.state;
  return { mediaId: id, processing: !!state && state !== "succeeded" };
}

/** pending | in_progress | succeeded | failed */
export async function xMediaStatus(accessToken: string, mediaId: string) {
  const r = await json<{ data?: { processing_info?: { state: string; error?: { message?: string } } } }>(
    await fetch(`${API}/media/upload?${new URLSearchParams({ command: "STATUS", media_id: mediaId })}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  );
  return { state: r.data?.processing_info?.state ?? "succeeded", error: r.data?.processing_info?.error?.message };
}

export async function xPost(accessToken: string, text: string, mediaId: string, username: string) {
  const r = await json<{ data: { id: string } }>(
    await fetch(`${API}/tweets`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text, media: { media_ids: [mediaId] } }),
    }),
  );
  return { postId: r.data.id, url: `https://x.com/${username}/status/${r.data.id}` };
}
