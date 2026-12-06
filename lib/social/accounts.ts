import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category } from "@/lib/types";
import type { LinkMethod, SocialPlatform } from "./config";
import { decrypt, encrypt } from "./crypto";
import { igRefresh } from "./instagram";
import { tiktokRefresh, tiktokRevoke } from "./tiktok";
import { xRefresh } from "./x";

/** category: the catalog the account is assigned to (it then only shows and posts there); null shows everywhere. */
export type LinkedAccount = {
  id: string; platform: SocialPlatform; via: LinkMethod; username: string; picture_url: string | null; category: Category | null; created_at: string;
};

/** Accounts usable in one catalog: assigned to it, or not assigned to any. */
export const forCatalog = <T extends { category: Category | null }>(accounts: T[], category: Category) =>
  accounts.filter((a) => !a.category || a.category === category);

/** Adds or updates one linked account (an account is unique per user, platform and its id on the platform). */
export async function saveAccount(
  supabase: SupabaseClient, userId: string, platform: SocialPlatform, via: LinkMethod,
  a: { externalId: string; username: string; accessToken: string; refreshToken?: string | null; expiresAt: Date | null; pictureUrl?: string | null },
) {
  const { error } = await supabase.from("social_accounts").upsert({
    user_id: userId, platform, via, external_id: a.externalId, username: a.username, picture_url: a.pictureUrl ?? null,
    token_enc: encrypt(a.accessToken), refresh_enc: a.refreshToken ? encrypt(a.refreshToken) : null,
    expires_at: a.expiresAt ? a.expiresAt.toISOString() : null, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,platform,external_id" });
  if (error) throw new Error(error.message);
}

export async function listLinked(supabase: SupabaseClient, userId: string): Promise<LinkedAccount[]> {
  const { data } = await supabase.from("social_accounts").select("id, platform, via, username, picture_url, category, created_at")
    .eq("user_id", userId).order("platform").order("username");
  return (data ?? []) as LinkedAccount[];
}

/** A social_accounts row as stored (tokens still encrypted). */
export type AccountRow = {
  id: string; platform: SocialPlatform; via: LinkMethod; external_id: string; username: string; picture_url: string | null;
  token_enc: string; refresh_enc: string | null; expires_at: string | null;
};

export type FreshToken = {
  accessToken: string; externalId: string; username: string; platform: SocialPlatform; via: LinkMethod;
  /** Set when the token was refreshed and has to be saved. */
  refreshed: { accessToken: string; refreshToken: string | null; expiresAt: Date | null } | null;
};

/** Decrypts a stored account's token, refreshing it when close to expiry. */
export async function freshToken(row: AccountRow): Promise<FreshToken> {
  let accessToken = decrypt(row.token_enc);
  let refreshed: FreshToken["refreshed"] = null;
  // Facebook Page tokens don't expire. X tokens last ~2h and TikTok tokens a day; Instagram Login tokens ~60 days (refresh under 7 days left).
  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : Infinity;
  const refreshWindow = row.via === "x" ? 5 * 60 * 1000 : row.via === "tiktok" ? 10 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  if (row.via !== "facebook" && expiresAt - Date.now() < refreshWindow) {
    const stored = row.refresh_enc ? decrypt(row.refresh_enc) : "";
    const fresh = row.via === "x" ? await xRefresh(stored)
      : row.via === "tiktok" ? await tiktokRefresh(stored)
      : await igRefresh(accessToken);
    accessToken = fresh.accessToken;
    refreshed = { accessToken, refreshToken: "refreshToken" in fresh ? (fresh.refreshToken as string | null) : null, expiresAt: fresh.expiresAt };
  }
  return { accessToken, externalId: row.external_id, username: row.username, platform: row.platform, via: row.via, refreshed };
}

/** Decrypted, fresh access token for one linked account (refreshes when close to expiry). */
export async function getAccessToken(supabase: SupabaseClient, userId: string, accountId: string) {
  const { data: row } = await supabase.from("social_accounts").select("*").eq("user_id", userId).eq("id", accountId).maybeSingle<AccountRow>();
  if (!row) throw new Error("That account isn't linked any more. Link it again on Linked accounts.");
  const token = await freshToken(row);
  if (token.refreshed) {
    await saveAccount(supabase, userId, row.platform, row.via, {
      externalId: row.external_id, username: row.username, pictureUrl: row.picture_url, ...token.refreshed,
    });
  }
  return token;
}

/** Before unlinking: also removes QuantZara on the platform's side where the platform offers it (TikTok). Never blocks the unlink. */
export async function revokeAtPlatform(supabase: SupabaseClient, userId: string, accountId: string) {
  const { data: row } = await supabase.from("social_accounts").select("*").eq("user_id", userId).eq("id", accountId).maybeSingle<AccountRow>();
  if (row?.platform !== "tiktok") return;
  await freshToken(row).then((t) => tiktokRevoke(t.accessToken)).catch(() => {});
}
