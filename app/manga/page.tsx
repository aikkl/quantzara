import Link from "next/link";
import Header from "@/components/Header";
import { MANGAS, mangaFile } from "@/lib/mangas";
import { requireAdmin } from "@/lib/supabase/server";
import "../workspaces.css";

export const dynamic = "force-dynamic";

// Manga workspace home: the library, one card per manga.
export default async function MangaLibrary() {
  await requireAdmin();
  return (
    <>
      <Header workspace="manga" active="manga" />
      <main className="container ws-main">
        <p className="eyebrow">Manga workspace</p>
        <h1>Library</h1>
        <div className="manga-lib">
          {MANGAS.map((m) => (
            <Link className="ws-card manga-card" key={m.slug} href={`/manga/${m.slug}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="cover" src={mangaFile(m, m.cover)} alt="" />
              <div>
                <h2>{m.title}</h2>
                <p className="muted small">{m.blurb}</p>
                <p className="muted small manga-meta">{m.chapters} chapters</p>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
