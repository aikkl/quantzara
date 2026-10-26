import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Profile } from "@/lib/types";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a server component; middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

/** Signed-in user and profile, or null. */
export async function getSession() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  return { supabase, user, profile: profile ?? null };
}

/** For distributor pages: must be signed in and approved (admins always pass). */
export async function requireApproved() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  if (!s.profile || (s.profile.status !== "approved" && s.profile.role !== "admin")) redirect("/pending");
  return { ...s, user: s.user, profile: s.profile };
}

/** For catalog pages: approved and locked into a content style (admins see everything). */
export async function requireStyle() {
  const s = await requireApproved();
  if (s.profile.role !== "admin" && !s.profile.content_style) redirect("/choose");
  return s;
}

export async function requireAdmin() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  if (s.profile?.role !== "admin") redirect("/catalog");
  return { ...s, user: s.user, profile: s.profile };
}
