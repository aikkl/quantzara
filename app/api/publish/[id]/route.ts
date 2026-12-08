import { NextResponse, type NextRequest } from "next/server";
import { advancePublish } from "@/lib/social/publish";
import { createClient } from "@/lib/supabase/server";
import { deletePostedFilesQuietly } from "@/lib/posted-files";

export const maxDuration = 60;

// Polled by the video page while a post is processing on Instagram/X.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  try {
    const job = await advancePublish(supabase, user.id, id);
    if (job.status === "done") await deletePostedFilesQuietly(supabase);
    return NextResponse.json({ job });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
