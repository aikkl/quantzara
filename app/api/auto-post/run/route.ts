import { NextResponse, type NextRequest } from "next/server";
import { BadSecret, runAutoPoster } from "@/lib/social/autopost";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Called by Postgres (pg_cron + pg_net) every few minutes while an auto post is due.
// The secret lives only in the database; the auto_post_* functions check it.
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-auto-post-secret");
  if (!secret) return NextResponse.json({ error: "not allowed" }, { status: 401 });
  try {
    return NextResponse.json(await runAutoPoster(secret));
  } catch (e) {
    if (e instanceof BadSecret) return NextResponse.json({ error: "not allowed" }, { status: 401 });
    console.error("auto post run failed", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
