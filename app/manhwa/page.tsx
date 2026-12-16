import Header from "@/components/Header";
import { r2DownloadUrl, r2Exists } from "@/lib/storage";
import { MANHWA_CHAPTERS, manhwaPagePath } from "@/lib/manhwa";
import { requireAdmin } from "@/lib/supabase/server";
import "../portal/portal.css";
import "./manhwa.css";

// Manhwa: every chapter's pages in one continuous vertical scroll, Chapter 1 first.
export default async function ManhwaPage() {
  await requireAdmin();

  const chapters = await Promise.all(MANHWA_CHAPTERS.map(async (ch) => {
    const pages = await Promise.all(Array.from({ length: ch.pages }, (_, i) => i + 1).map(async (p) => {
      const path = manhwaPagePath(ch.number, p);
      const exists = await r2Exists("videos", path).catch(() => false);
      return exists ? { page: p, src: await r2DownloadUrl("videos", path) } : null;
    }));
    return { ...ch, pages: pages.filter((x): x is { page: number; src: string } => x !== null) };
  }));

  return (
    <>
      <Header active="manhwa" />
      <main className="manhwa-main">
        <div className="manhwa-intro">
          <p className="eyebrow">Manhwa</p>
          <h1>The Seven Houses of Arya</h1>
          <p className="muted small">
            All chapters in one scroll, in order. Pages that have not been uploaded yet are skipped.
          </p>
        </div>

        {chapters.map((ch) => (
          <section className="manhwa-chapter" key={ch.number} id={`ch-${ch.number}`}>
            <h2 className="manhwa-chapter-title">Chapter {ch.number}: {ch.title}</h2>
            {ch.pages.length === 0 && <p className="muted small">No pages uploaded yet.</p>}
            {ch.pages.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.page} className="manhwa-page" src={p.src} alt={`Chapter ${ch.number}, page ${p.page}`} loading="lazy" />
            ))}
          </section>
        ))}
      </main>
    </>
  );
}
