import { NextResponse, type NextRequest } from "next/server";
import type { SocialPlatform } from "@/lib/social/config";
import { startPublish } from "@/lib/social/publish";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

// "Submit post": starts one posting job per selected platform.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const platforms = (Array.isArray(body.platforms) ? body.platforms : [])
    .filter((p: string): p is SocialPlatform => p === "instagram" || p === "x");
  if (!platforms.length) return NextResponse.json({ error: "Pick at least one account." }, { status: 400 });

  try {
    const jobs = await startPublish(supabase, user.id, {
      claimId: String(body.claimId ?? ""), videoId: String(body.videoId ?? ""), platforms,
      caption: String(body.caption ?? "").slice(0, 2200),
    });
    return NextResponse.json({ jobs });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
