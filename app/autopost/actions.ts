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

const hour = (h: number | null) => (h === null || !Number.isInteger(h) || h < 0 || h > 23 ? null : h);

/** Turns the auto poster on/off or changes its options (timing is decided in the database). */
export async function saveAutoPoster(enabled: boolean, s: AutoPostSettings): Promise<AutoPostState> {
  const supabase = await createClient();
  const start = hour(s.hoursStart), end = hour(s.hoursEnd);
  const { error } = await supabase.rpc("save_auto_poster", {
    p_enabled: enabled,
    p_gap_hours: Math.round(s.gapHours),
    p_account_ids: s.accountIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50),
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
