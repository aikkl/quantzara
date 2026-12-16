import Header from "@/components/Header";
import { requireAdmin } from "@/lib/supabase/server";
import "../../workspaces.css";

export const dynamic = "force-dynamic";

// Live pages: three.js layout -> Kling repaint -> moving three.js page.
export default async function MangaLivePage() {
  await requireAdmin();
  return (
    <>
      <Header workspace="manga" active="manga-live" />
      <main className="manga-frame-wrap">
        <iframe className="manga-frame" src="/manga/reader/index.html#ch=live" title="Live manhwa page" />
      </main>
    </>
  );
}
