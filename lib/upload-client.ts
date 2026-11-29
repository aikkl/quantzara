import { discardUpload, presignUpload } from "@/app/actions";
import { createClient } from "@/lib/supabase/client";

// Browser uploads for admins: straight to Cloudflare R2 through a signed URL, or to Supabase Storage.

type Bucket = "videos" | "thumbnails";
const usesR2 = process.env.NEXT_PUBLIC_STORAGE_BACKEND === "r2";

/** Uploads one file. Returns an error message, or null when it worked. */
export async function uploadMedia(bucket: Bucket, path: string, file: Blob, contentType: string): Promise<string | null> {
  if (!usesR2) {
    const { error } = await createClient().storage.from(bucket).upload(path, file, { contentType });
    return error?.message ?? null;
  }
  const signed = await presignUpload(bucket, path, contentType);
  if (!signed.ok || !signed.url) return signed.message;
  const res = await fetch(signed.url, { method: "PUT", body: file, headers: { "Content-Type": contentType } }).catch(() => null);
  return res?.ok ? null : `Upload failed${res ? ` (${res.status})` : ""}. Check your connection and try again.`;
}

/** Removes files from an upload that didn't finish. */
export async function discardMedia(bucket: Bucket, paths: string[]) {
  if (!usesR2) await createClient().storage.from(bucket).remove(paths);
  else await discardUpload(bucket, paths);
}
