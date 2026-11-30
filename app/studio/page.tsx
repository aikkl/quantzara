import Header from "@/components/Header";
import { requireAdmin } from "@/lib/supabase/server";
import { ClaudeChat } from "./StudioClient";
import "./studio.css";

// Studio: describe a video and attach files; it opens in claude.ai (your Claude plan), and
// Claude saves the finished video to the catalog through the QuantZara connector.
export default async function StudioPage() {
  const { supabase } = await requireAdmin();
  const { data: kits } = await supabase.from("creation_kits").select("id, title, category").order("created_at", { ascending: false });
  return (
    <>
      <Header active="studio" />
      <main className="studio-app solo">
        <ClaudeChat mode="video" kits={(kits ?? []) as { id: string; title: string; category: string }[]} />
      </main>
    </>
  );
}
