import "server-only";
import { IG_API_VERSION, callbackUrl, fbConfig } from "./config";

// Facebook Login: one login returns every Instagram professional account connected to a Facebook
// Page you manage (Meta Business Suite links each one to a Page). While the Meta app is in
// development mode this works for the app's own admins and their accounts, with no tester invites.
const GRAPH = `https://graph.facebook.com/${IG_API_VERSION}`;
export const FB_SCOPES = ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement", "business_management"];

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body.error?.error_user_msg || body.error?.message || `Facebook error ${res.status}`);
  return body as T;
}

export function fbAuthUrl(state: string) {
  const { appId, configId } = fbConfig();
  const u = new URL(`https://www.facebook.com/${IG_API_VERSION}/dialog/oauth`);
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", callbackUrl("facebook"));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  if (configId) u.searchParams.set("config_id", configId);
  else u.searchParams.set("scope", FB_SCOPES.join(","));
  return u.toString();
}

type Page = {
  id: string; name: string; access_token?: string;
  instagram_business_account?: { id: string; username?: string; profile_picture_url?: string };
};

export type FbInstagramAccount = { externalId: string; username: string; pictureUrl: string | null; accessToken: string; pageName: string };

/** Code -> every Instagram account behind your Pages, each with a Page token (Page tokens from a long-lived login don't expire). */
export async function fbExchangeCode(code: string): Promise<FbInstagramAccount[]> {
  const { appId, appSecret } = fbConfig();
  const short = await json<{ access_token: string }>(await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({
    client_id: appId, client_secret: appSecret, redirect_uri: callbackUrl("facebook"), code,
  })}`));
  const long = await json<{ access_token: string }>(await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({
    grant_type: "fb_exchange_token", client_id: appId, client_secret: appSecret, fb_exchange_token: short.access_token,
  })}`));

  const accounts: FbInstagramAccount[] = [];
  let next: string | null = `${GRAPH}/me/accounts?${new URLSearchParams({
    fields: "id,name,access_token,instagram_business_account{id,username,profile_picture_url}", limit: "100", access_token: long.access_token,
  })}`;
  for (let page = 0; next && page < 20; page++) {
    const res: { data: Page[]; paging?: { next?: string } } = await json(await fetch(next));
    for (const p of res.data) {
      const ig = p.instagram_business_account;
      if (!ig || !p.access_token) continue;
      accounts.push({ externalId: ig.id, username: ig.username ?? p.name, pictureUrl: ig.profile_picture_url ?? null, accessToken: p.access_token, pageName: p.name });
    }
    next = res.paging?.next ?? null;
  }
  return accounts;
}
