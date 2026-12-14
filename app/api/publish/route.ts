import { NextResponse, type NextRequest } from "next/server";
import { startPublish } from "@/lib/social/publish";
import { parseTikTokSettings, type TikTokPostSettings } from "@/lib/social/tiktok";
import { createClient } from "@/lib/supabase/server";
import { deletePostedFilesQuietly } from "@/lib/posted-files";

export const maxDuration = 60;

// "Submit post": starts one posting job per chosen account.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const accountIds = (Array.isArray(body.accountIds) ? body.accountIds : [])
    .filter((id: unknown): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
  if (!accountIds.length) return NextResponse.json({ error: "Pick at least one account." }, { status: 400 });

  // TikTok: the creator's own choices for each TikTok account (visibility, comments, Duet, Stitch, disclosure).
  const tiktok: Record<string, TikTokPostSettings> = {};
  for (const id of accountIds) {
    const settings = parseTikTokSettings(body.tiktok?.[id]);
    if (settings) tiktok[id] = settings;
  }

  try {
    const jobs = await startPublish(supabase, user.id, {
      claimId: String(body.claimId ?? ""), videoId: String(body.videoId ?? ""), accountIds,
      caption: String(body.caption ?? "").slice(0, 2200),
      igKinds: (Array.isArray(body.igKinds) ? body.igKinds : ["reel"]).filter((k: unknown): k is "reel" | "story" => k === "reel" || k === "story"),
      shareToFeed: body.shareToFeed !== false,
      tiktok,
      coverPath: typeof body.coverPath === "string" && body.coverPath ? body.coverPath : null,
    });
    await deletePostedFilesQuietly(supabase);
    return NextResponse.json({ jobs });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
