import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { removeObjects } from "@/lib/storage";

type Due = { video_id: string; file_path: string; thumb_path: string | null };

/**
 * Deletes the video file and thumbnail of every posted video the caller may clean up
 * (admins and the auto poster: all; a distributor: the videos they claimed).
 * The video row, claims and post links stay. Returns how many videos lost their file.
 */
export async function deletePostedFiles(supabase: SupabaseClient, secret?: string, rounds = 1): Promise<number> {
  const auth = secret ? { p_secret: secret } : {};
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    const { data, error } = await supabase.rpc("posted_files_due", { ...auth, p_limit: 200 });
    if (error) throw new Error(error.message);
    const due = (data ?? []) as Due[];
    if (!due.length) break;

    const gone = new Set(await removeObjects(supabase, "videos", due.map((d) => d.file_path)));
    const thumbs = due.map((d) => d.thumb_path).filter((t): t is string => Boolean(t));
    if (thumbs.length) await removeObjects(supabase, "thumbnails", thumbs).catch(() => []);

    const ids = due.filter((d) => gone.has(d.file_path)).map((d) => d.video_id);
    if (!ids.length) break;
    const { data: n, error: markError } = await supabase.rpc("mark_posted_files_deleted", { ...auth, p_ids: ids });
    if (markError) throw new Error(markError.message);
    total += (n as number) ?? 0;
    if (due.length < 200) break;
  }
  return total;
}

/** For hooks after a post: never lets a clean-up problem break the post itself. */
export async function deletePostedFilesQuietly(supabase: SupabaseClient, secret?: string) {
  try {
    return await deletePostedFiles(supabase, secret);
  } catch (e) {
    console.error("deleting posted video files failed", e);
    return 0;
  }
}
