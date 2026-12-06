import { NextResponse, type NextRequest } from "next/server";
import { configuredMethods, type LinkMethod } from "@/lib/social/config";
import { encrypt, randomToken } from "@/lib/social/crypto";
import { fbAuthUrl } from "@/lib/social/facebook";
import { igAuthUrl } from "@/lib/social/instagram";
import { tiktokAuthUrl } from "@/lib/social/tiktok";
import { xAuthUrl } from "@/lib/social/x";
import { createClient } from "@/lib/supabase/server";

const METHODS: LinkMethod[] = ["instagram", "facebook", "x", "tiktok"];
const NAMES: Record<LinkMethod, string> = { instagram: "Instagram", facebook: "Facebook", x: "X", tiktok: "TikTok" };

// Starts linking (Instagram, Facebook = all your Instagram accounts, X or TikTok): remembers a state
// (and, for X, a PKCE verifier) in a short-lived cookie, then redirects to the platform.
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const method = (await params).platform as LinkMethod;
  const origin = new URL(request.url).origin;
  if (!METHODS.includes(method)) return NextResponse.redirect(`${origin}/accounts`);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);
  if (!configuredMethods()[method]) {
    return NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(`${NAMES[method]} linking isn't set up yet.`)}`);
  }

  const state = randomToken(16);
  const verifier = randomToken(48);
  const url = method === "x" ? xAuthUrl(state, verifier) : method === "tiktok" ? tiktokAuthUrl(state)
    : method === "facebook" ? fbAuthUrl(state) : igAuthUrl(state);

  const res = NextResponse.redirect(url);
  res.cookies.set(`qz_oauth_${method}`, encrypt(JSON.stringify({ state, verifier, uid: user.id })), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/api/connect", maxAge: 600,
  });
  return res;
}
