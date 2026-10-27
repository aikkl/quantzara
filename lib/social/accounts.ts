import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SocialPlatform } from "./config";
import { decrypt, encrypt } from "./crypto";
import { igRefresh } from "./instagram";
import { xRefresh } from "./x";

export type LinkedAccount = { platform: SocialPlatform; username: string; created_at: string };

export async function saveAccount(
  supabase: SupabaseClient, userId: string, platform: SocialPlatform,
  a: { externalId: string; username: string; accessToken: string; refreshToken?: string | null; expiresAt: Date },
) {
  const { error } = await supabase.from("social_accounts").upsert({
    user_id: userId, platform, external_id: a.externalId, username: a.username,
    token_enc: encrypt(a.accessToken), refresh_enc: a.refreshToken ? encrypt(a.refreshToken) : null,
    expires_at: a.expiresAt.toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,platform" });
  if (error) throw new Error(error.message);
}

export async function listLinked(supabase: SupabaseClient, userId: string): Promise<LinkedAccount[]> {
  const { data } = await supabase.from("social_accounts").select("platform, username, created_at").eq("user_id", userId);
  return (data ?? []) as LinkedAccount[];
}

/** Decrypted, fresh access token for a linked account (refreshes when close to expiry). */
export async function getAccessToken(supabase: SupabaseClient, userId: string, platform: SocialPlatform) {
  const { data: row } = await supabase.from("social_accounts").select("*").eq("user_id", userId).eq("platform", platform).maybeSingle();
  if (!row) throw new Error(`Link your ${platform === "x" ? "X" : "Instagram"} account first.`);

  let accessToken = decrypt(row.token_enc);
  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : Infinity;
  // X tokens last ~2h; Instagram long-lived tokens ~60 days (refresh when under 7 days left).
  const refreshWindow = platform === "x" ? 5 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  if (expiresAt - Date.now() < refreshWindow) {
    const fresh = platform === "x"
      ? await xRefresh(row.refresh_enc ? decrypt(row.refresh_enc) : "")
      : await igRefresh(accessToken);
    accessToken = fresh.accessToken;
    await saveAccount(supabase, userId, platform, {
      externalId: row.external_id, username: row.username, accessToken,
      refreshToken: "refreshToken" in fresh ? (fresh.refreshToken as string | null) : null, expiresAt: fresh.expiresAt,
    });
  }
  return { accessToken, externalId: row.external_id as string, username: row.username as string };
}
