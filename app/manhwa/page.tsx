import Header from "@/components/Header";
import { r2DownloadUrl, r2List } from "@/lib/storage";
import { MANHWA_PREFIX, MANHWA_SERIES, chapterTitle, parseManhwaPath } from "@/lib/manhwa";
import { requireAdmin } from "@/lib/supabase/server";
import { mangaBySlug } from "@/lib/mangas";
import ManhwaUpload from "./ManhwaUpload";
import "../portal/portal.css";
import "./manhwa.css";

export const dynamic = "force-dynamic";

// Manhwa: every uploaded page in one continuous vertical scroll, Chapter 1 first.
export default async function ManhwaPage() {
  await requireAdmin();

  const keys = await r2List("videos", MANHWA_PREFIX).catch(() => [] as string[]);
  const byChapter = new Map<number, { page: number; key: string }[]>();
  for (const key of keys) {
    const p = parseManhwaPath(key);
    if (!p) continue;
    const list = byChapter.get(p.chapter) ?? [];
    list.push({ page: p.page, key });
    byChapter.set(p.chapter, list);
  }
  const chapters = await Promise.all([...byChapter.entries()].sort((a, b) => a[0] - b[0]).map(async ([number, pages]) => ({
    number,
    title: chapterTitle(number),
    pages: await Promise.all(pages.sort((a, b) => a.page - b.page).map(async (p) => ({
      page: p.page,
      src: await r2DownloadUrl("videos", p.key, 6 * 3600),
    }))),
  })));
  const nextChapter = chapters.length ? chapters[chapters.length - 1].number + 1 : 1;

  return (
    <>
      <Header workspace="manga" active="manhwa" manga={mangaBySlug("seven-houses-of-arya")} />
      <main className="manhwa-main">
        <div className="manhwa-intro">
          <p className="eyebrow">Manhwa</p>
          <h1>{MANHWA_SERIES}</h1>
          {chapters.length > 1 && (
            <nav className="manhwa-jump" aria-label="Chapters">
              {chapters.map((ch) => <a key={ch.number} href={`#ch-${ch.number}`} className="badge">Ch {ch.number}</a>)}
            </nav>
          )}
        </div>

        {chapters.length === 0 && <p className="muted">No pages uploaded yet. Add a chapter below.</p>}

        {chapters.map((ch) => (
          <section className="manhwa-chapter" key={ch.number} id={`ch-${ch.number}`}>
            <h2 className="manhwa-chapter-title">Chapter {ch.number}{ch.title ? `: ${ch.title}` : ""}</h2>
            <div className="manhwa-strip">
              {ch.pages.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.page} className="manhwa-page" src={p.src} alt={`Chapter ${ch.number}, page ${p.page}`} loading="lazy" />
              ))}
            </div>
          </section>
        ))}

        <details className="manhwa-add">
          <summary>Add or replace pages</summary>
          <ManhwaUpload nextChapter={nextChapter} />
        </details>
      </main>
    </>
  );
}
