import { NextResponse, type NextRequest } from "next/server";
import { configuredPlatforms, type SocialPlatform } from "@/lib/social/config";
import { encrypt, randomToken } from "@/lib/social/crypto";
import { igAuthUrl } from "@/lib/social/instagram";
import { xAuthUrl } from "@/lib/social/x";
import { createClient } from "@/lib/supabase/server";

// Starts "Link Instagram" / "Link X": remembers a state (and PKCE verifier) in a short-lived cookie, then redirects.
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  const origin = new URL(request.url).origin;
  if (platform !== "instagram" && platform !== "x") return NextResponse.redirect(`${origin}/accounts`);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);
  if (!configuredPlatforms()[platform as SocialPlatform]) {
    return NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(`${platform === "x" ? "X" : "Instagram"} linking isn't set up yet.`)}`);
  }

  const state = randomToken(16);
  const verifier = randomToken(48);
  const url = platform === "x" ? xAuthUrl(state, verifier) : igAuthUrl(state);

  const res = NextResponse.redirect(url);
  res.cookies.set(`qz_oauth_${platform}`, encrypt(JSON.stringify({ state, verifier, uid: user.id })), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/api/connect", maxAge: 600,
  });
  return res;
}
