import { notFound } from "next/navigation";
import Header from "@/components/Header";
import { mangaBySlug, mangaFile } from "@/lib/mangas";
import { requireAdmin } from "@/lib/supabase/server";
import "../../workspaces.css";

export const dynamic = "force-dynamic";

// One manga: its 3D reader (pick a chapter in the reader's own top bar).
export default async function MangaReader({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const manga = mangaBySlug((await params).slug);
  if (!manga) notFound();
  return (
    <>
      <Header workspace="manga" active="manga-reader" manga={manga} />
      <main className="manga-frame-wrap">
        <iframe className="manga-frame" src={`${mangaFile(manga, "index.html")}#ch=1`} title={`${manga.title}, 3D reader`} />
      </main>
    </>
  );
}
