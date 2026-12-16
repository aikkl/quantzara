import { notFound } from "next/navigation";
import Header from "@/components/Header";
import { mangaBySlug, mangaFile } from "@/lib/mangas";
import { requireAdmin } from "@/lib/supabase/server";
import "../../../workspaces.css";

export const dynamic = "force-dynamic";

// Live pages: three.js layout -> Kling repaint -> moving three.js page.
export default async function MangaLive({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const manga = mangaBySlug((await params).slug);
  if (!manga || !manga.live) notFound();
  return (
    <>
      <Header workspace="manga" active="manga-live" manga={manga} />
      <main className="manga-frame-wrap">
        <iframe className="manga-frame" src={`${mangaFile(manga, "index.html")}#ch=live`} title={`${manga.title}, live pages`} />
      </main>
    </>
  );
}
