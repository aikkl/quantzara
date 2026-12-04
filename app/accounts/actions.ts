"use server";

import { revalidatePath } from "next/cache";
import { requireApproved } from "@/lib/supabase/server";
import type { Category } from "@/lib/types";

const CATEGORIES: Category[] = ["anime", "pro", "languages", "traders", "tradezara"];

/** Assigns one of my linked accounts to a catalog (null: show it in every catalog). */
export async function assignAccount(accountId: string, category: Category | null): Promise<{ ok: boolean; message: string }> {
  const { supabase, user } = await requireApproved();
  if (category !== null && !CATEGORIES.includes(category)) return { ok: false, message: "Unknown catalog." };
  const { error } = await supabase.from("social_accounts").update({ category, updated_at: new Date().toISOString() })
    .eq("user_id", user.id).eq("id", accountId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/accounts");
  revalidatePath("/autopost");
  return { ok: true, message: "Saved." };
}
