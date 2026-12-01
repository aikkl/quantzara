import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LinkMethod, SocialPlatform } from "./config";
import { decrypt, encrypt } from "./crypto";
import { igRefresh } from "./instagram";
import { xRefresh } from "./x";

export type LinkedAccount = { id: string; platform: SocialPlatform; via: LinkMethod; username: string; picture_url: string | null; created_at: string };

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
  const { data } = await supabase.from("social_accounts").select("id, platform, via, username, picture_url, created_at")
    .eq("user_id", userId).order("platform").order("username");
  return (data ?? []) as LinkedAccount[];
}

/** Decrypted, fresh access token for one linked account (refreshes when close to expiry). */
export async function getAccessToken(supabase: SupabaseClient, userId: string, accountId: string) {
  const { data: row } = await supabase.from("social_accounts").select("*").eq("user_id", userId).eq("id", accountId).maybeSingle();
  if (!row) throw new Error("That account isn't linked any more. Link it again on Linked accounts.");

  let accessToken = decrypt(row.token_enc);
  // Facebook Page tokens don't expire. X tokens last ~2h; Instagram Login tokens ~60 days (refresh under 7 days left).
  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : Infinity;
  const refreshWindow = row.via === "x" ? 5 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  if (row.via !== "facebook" && expiresAt - Date.now() < refreshWindow) {
    const fresh = row.via === "x"
      ? await xRefresh(row.refresh_enc ? decrypt(row.refresh_enc) : "")
      : await igRefresh(accessToken);
    accessToken = fresh.accessToken;
    await saveAccount(supabase, userId, row.platform, row.via, {
      externalId: row.external_id, username: row.username, accessToken, pictureUrl: row.picture_url,
      refreshToken: "refreshToken" in fresh ? (fresh.refreshToken as string | null) : null, expiresAt: fresh.expiresAt,
    });
  }
  return {
    accessToken, externalId: row.external_id as string, username: row.username as string,
    platform: row.platform as SocialPlatform, via: row.via as LinkMethod,
  };
}
