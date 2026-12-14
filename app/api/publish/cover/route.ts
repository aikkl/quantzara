import { NextResponse, type NextRequest } from "next/server";
import { thumbnailUrl } from "@/lib/lanes";
import { COVER_UPLOAD_MAX_BYTES, isJpeg, isOwnCoverPath, newCoverPath } from "@/lib/social/covers";
import { putObject, removeObjects } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 30;

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("status, role").eq("id", user.id).single();
  if (!profile || (profile.status !== "approved" && profile.role !== "admin")) return null;
  return { supabase, user };
}

// Uploads a custom Instagram Reel cover (a JPEG the browser made from the chosen JPG or PNG).
export async function POST(request: NextRequest) {
  const s = await signedIn();
  if (!s) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob) || !file.size) return NextResponse.json({ error: "Choose a JPG or PNG image." }, { status: 400 });
  if (file.size > COVER_UPLOAD_MAX_BYTES) return NextResponse.json({ error: "That image is too large. Use one under 4 MB." }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(bytes)) return NextResponse.json({ error: "Instagram only takes JPEG covers. Choose a JPG or PNG image." }, { status: 415 });

  const path = newCoverPath(s.user.id);
  try {
    await putObject(s.supabase, "thumbnails", path, bytes, "image/jpeg");
  } catch (e) {
    console.error("cover upload failed", e);
    return NextResponse.json({ error: "Couldn't save the cover. Try again." }, { status: 500 });
  }
  return NextResponse.json({ path, url: thumbnailUrl(path) });
}

// Removes a cover the user uploaded and no longer wants.
export async function DELETE(request: NextRequest) {
  const s = await signedIn();
  if (!s) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const path = request.nextUrl.searchParams.get("path");
  if (!isOwnCoverPath(s.user.id, path)) return NextResponse.json({ error: "Not your cover." }, { status: 400 });
  await removeObjects(s.supabase, "thumbnails", [path]).catch(() => []);
  return NextResponse.json({ ok: true });
}
