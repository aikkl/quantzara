import { requireApproved } from "@/lib/supabase/server";
import Dashboard from "../Dashboard";

export const dynamic = "force-dynamic";

// Social media workspace: the posting dashboard.
export default async function SocialPage() {
  const { supabase, user, profile } = await requireApproved();
  return <Dashboard supabase={supabase} userId={user.id} profile={profile} />;
}
