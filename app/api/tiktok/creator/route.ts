import { NextResponse, type NextRequest } from "next/server";
import { getAccessToken } from "@/lib/social/accounts";
import { tiktokCreatorInfo } from "@/lib/social/tiktok";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Asked each time the post form shows a TikTok account: who is posting and which visibility and
// interaction choices that account allows right now. TikTok requires showing these before every post.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const accountId = new URL(request.url).searchParams.get("account") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) return NextResponse.json({ error: "Unknown account." }, { status: 400 });

  try {
    const acct = await getAccessToken(supabase, user.id, accountId);
    if (acct.platform !== "tiktok") return NextResponse.json({ error: "That isn't a TikTok account." }, { status: 400 });
    return NextResponse.json({ creator: await tiktokCreatorInfo(acct.accessToken) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
