import Header from "@/components/Header";
import { requireAdmin } from "@/lib/supabase/server";
import "../workspaces.css";

export const dynamic = "force-dynamic";

// Manga workspace: the 3D reader, chapters 1-15 (choose a chapter in its own top bar).
export default async function MangaPage() {
  await requireAdmin();
  return (
    <>
      <Header workspace="manga" active="manga" />
      <main className="manga-frame-wrap">
        <iframe className="manga-frame" src="/manga/reader/index.html#ch=1" title="The Seven Houses of Arya, 3D reader" />
      </main>
    </>
  );
}
