import { NextResponse, type NextRequest } from "next/server";
import { saveAccount } from "@/lib/social/accounts";
import type { SocialPlatform } from "@/lib/social/config";
import { decrypt } from "@/lib/social/crypto";
import { igExchangeCode } from "@/lib/social/instagram";
import { xExchangeCode } from "@/lib/social/x";
import { createClient } from "@/lib/supabase/server";

// Instagram / X send the user back here after they approve QuantZara.
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  const url = new URL(request.url);
  const back = (q: string) => {
    const res = NextResponse.redirect(`${url.origin}/accounts?${q}`);
    res.cookies.delete({ name: `qz_oauth_${platform}`, path: "/api/connect" });
    return res;
  };
  if (platform !== "instagram" && platform !== "x") return back("error=Unknown+platform");

  const denied = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (denied) return back(`error=${encodeURIComponent("Linking was cancelled.")}`);

  const cookie = request.cookies.get(`qz_oauth_${platform}`)?.value;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!cookie || !code) return back(`error=${encodeURIComponent("That link expired. Please try again.")}`);

  let saved: { state: string; verifier: string; uid: string };
  try { saved = JSON.parse(decrypt(cookie)); } catch { return back(`error=${encodeURIComponent("That link expired. Please try again.")}`); }
  if (saved.state !== state) return back(`error=${encodeURIComponent("Security check failed. Please try again.")}`);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== saved.uid) return back(`error=${encodeURIComponent("Please log in again, then link.")}`);

  try {
    const acct = platform === "x"
      ? await xExchangeCode(code, saved.verifier)
      : await igExchangeCode(code.replace(/#_$/, ""));
    await saveAccount(supabase, user.id, platform as SocialPlatform, acct);
    return back(`linked=${platform}`);
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
}
