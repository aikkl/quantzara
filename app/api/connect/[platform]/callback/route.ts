import { NextResponse, type NextRequest } from "next/server";
import { saveAccount } from "@/lib/social/accounts";
import { type LinkMethod, platformOf } from "@/lib/social/config";
import { decrypt } from "@/lib/social/crypto";
import { fbExchangeCode } from "@/lib/social/facebook";
import { igExchangeCode } from "@/lib/social/instagram";
import { tiktokExchangeCode } from "@/lib/social/tiktok";
import { xExchangeCode } from "@/lib/social/x";
import { createClient } from "@/lib/supabase/server";

const METHODS: LinkMethod[] = ["instagram", "facebook", "x", "tiktok"];

// Instagram / Facebook / X / TikTok send the user back here after they approve QuantZara.
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const method = (await params).platform as LinkMethod;
  const url = new URL(request.url);
  const back = (q: string) => {
    const res = NextResponse.redirect(`${url.origin}/accounts?${q}`);
    res.cookies.delete({ name: `qz_oauth_${method}`, path: "/api/connect" });
    return res;
  };
  if (!METHODS.includes(method)) return back("error=Unknown+platform");

  const denied = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (denied) return back(`error=${encodeURIComponent("Linking was cancelled.")}`);

  const cookie = request.cookies.get(`qz_oauth_${method}`)?.value;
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
    if (method === "facebook") {
      const accounts = await fbExchangeCode(code);
      if (!accounts.length) {
        return back(`error=${encodeURIComponent("No Instagram accounts found. In Meta Business Suite, connect each Instagram account to a Facebook Page, then try again.")}`);
      }
      for (const a of accounts) await saveAccount(supabase, user.id, "instagram", "facebook", { ...a, expiresAt: null });
      return back(`linked=instagram&count=${accounts.length}`);
    }
    const acct = method === "x" ? await xExchangeCode(code, saved.verifier)
      : method === "tiktok" ? await tiktokExchangeCode(code)
      : await igExchangeCode(code.replace(/#_$/, ""));
    await saveAccount(supabase, user.id, platformOf(method), method, acct);
    return back(`linked=${method}`);
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
}
