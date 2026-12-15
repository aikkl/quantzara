"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Category } from "@/lib/types";

export type AutoPostState = { ok?: string; error?: string };
export type AutoPostSettings = {
  /** The catalog this schedule posts from (distributors: always their style). */
  category: Category;
  gapHours: number; accountIds: string[];
  igKinds: ("reel" | "story")[]; shareToFeed: boolean; captionStyle: "full" | "caption" | "tags" | "random";
  hoursStart: number | null; hoursEnd: number | null; timezone: string; jitterMinutes: number;
};

/** TikTok has every post confirmed by hand, so TikTok accounts are left out of auto posting. */
async function withoutTikTok(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]) {
  const clean = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
  if (!clean.length) return clean;
  const { data } = await supabase.from("social_accounts").select("id").in("id", clean).eq("platform", "tiktok");
  const tiktok = new Set((data ?? []).map((r) => r.id as string));
  return clean.filter((id) => !tiktok.has(id));
}

const hour = (h: number | null) => (h === null || !Number.isInteger(h) || h < 0 || h > 23 ? null : h);

/** Turns the auto poster on/off or changes its options (timing is decided in the database). */
export async function saveAutoPoster(enabled: boolean, s: AutoPostSettings): Promise<AutoPostState> {
  const supabase = await createClient();
  const start = hour(s.hoursStart), end = hour(s.hoursEnd);
  const { error } = await supabase.rpc("save_auto_poster", {
    p_enabled: enabled,
    p_gap_hours: Math.round(s.gapHours),
    p_account_ids: await withoutTikTok(supabase, s.accountIds),
    p_ig_kinds: s.igKinds.filter((k) => k === "reel" || k === "story"),
    p_share_to_feed: s.shareToFeed,
    p_caption_style: s.captionStyle,
    p_hours_start: start !== null && end !== null ? start : null,
    p_hours_end: start !== null && end !== null ? end : null,
    p_timezone: String(s.timezone || "UTC").slice(0, 64),
    p_jitter_minutes: Math.round(s.jitterMinutes),
    p_category: s.category,
  });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  return { ok: enabled ? "Auto post is on." : "Auto post is off." };
}

// ---------------------------------------------------------------------------
// Scheduled posts: chosen videos, each with its own time
// ---------------------------------------------------------------------------
export type PostOptions = { igKinds: ("reel" | "story")[]; shareToFeed: boolean; captionStyle: AutoPostSettings["captionStyle"] };
const UUID = /^[0-9a-f-]{36}$/i;
const okTime = (at: string) => !Number.isNaN(Date.parse(at));

/** Claims the videos and schedules each at its time. */
export async function scheduleVideos(category: Category, items: { videoId: string; at: string }[], accountIds: string[], o: PostOptions): Promise<AutoPostState> {
  const clean = items.filter((i) => UUID.test(i.videoId) && okTime(i.at)).slice(0, 500).map((i) => ({ video_id: i.videoId, at: new Date(i.at).toISOString() }));
  if (!clean.length) return { error: "Pick at least one video." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("auto_post_schedule", {
    p_category: category, p_items: clean, p_account_ids: await withoutTikTok(supabase, accountIds),
    p_ig_kinds: o.igKinds.filter((k) => k === "reel" || k === "story"), p_share_to_feed: o.shareToFeed, p_caption_style: o.captionStyle,
  });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  const n = (data as number) ?? 0;
  const missed = clean.length - n;
  return { ok: `Scheduled ${n} post${n === 1 ? "" : "s"}.${missed ? ` ${missed} video${missed === 1 ? " was" : "s were"} claimed by someone else and left out.` : ""}` };
}

/** New times for waiting posts. */
export async function retimeQueue(items: { id: string; at: string }[]): Promise<AutoPostState> {
  const clean = items.filter((i) => UUID.test(i.id) && okTime(i.at)).slice(0, 500).map((i) => ({ id: i.id, at: new Date(i.at).toISOString() }));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("auto_post_retime", { p_items: clean });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  return { ok: `New times for ${data as number} post${data === 1 ? "" : "s"}.` };
}

/** Override: one waiting post goes out now instead of at its time (the 2-minute timer picks it up). Other posts keep their times. */
export async function postNow(id: string): Promise<AutoPostState> {
  if (!UUID.test(id)) return { error: "Unknown post." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("auto_post_retime", { p_items: [{ id, at: new Date().toISOString() }] });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  return data ? { ok: "Posting now. It goes out within 2 minutes." } : { error: "That post isn't waiting any more." };
}

/** Cancels waiting posts; their videos go back to unclaimed. */
export async function unscheduleQueue(ids: string[]): Promise<AutoPostState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("auto_post_unschedule", { p_ids: ids.filter((id) => UUID.test(id)).slice(0, 500) });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  return { ok: `Canceled ${data as number} post${data === 1 ? "" : "s"}. The videos are unclaimed again.` };
}
