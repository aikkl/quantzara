"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type AutoPostState = { ok?: string; error?: string };

/** Turns the auto poster on/off or changes its gap and accounts (timing is decided in the database). */
export async function saveAutoPoster(enabled: boolean, gapHours: number, accountIds: string[]): Promise<AutoPostState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_auto_poster", {
    p_enabled: enabled, p_gap_hours: Math.round(gapHours), p_account_ids: accountIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50),
  });
  if (error) return { error: error.message };
  revalidatePath("/autopost");
  return { ok: enabled ? "Auto post is on." : "Auto post is off." };
}
