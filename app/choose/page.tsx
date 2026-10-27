import { redirect } from "next/navigation";
import Header from "@/components/Header";
import { defaultHashtags } from "@/lib/hashtags";
import { LANES, thumbnailUrl } from "@/lib/lanes";
import { requireApproved } from "@/lib/supabase/server";
import type { Category } from "@/lib/types";
import StylePicker, { type StyleOption } from "./StylePicker";
import "./choose.css";

type PreviewRow = { id: string; title: string; category: Category; thumbnail_path: string | null; video_path: string };

export default async function ChoosePage() {
  const { supabase, profile } = await requireApproved();
  if (profile.content_style) redirect("/catalog");

  const [{ data: previews }, { data: taken }] = await Promise.all([
    supabase.rpc("style_previews"),
    supabase.rpc("taken_styles"),
  ]);
  const rows = (previews ?? []) as PreviewRow[];
  const takenSet = new Set(((taken ?? []) as { style: string }[]).map((t) => t.style));

  // Short-lived signed links so the preview clips play without unlocking downloads.
  const signed = rows.length
    ? (await supabase.storage.from("videos").createSignedUrls(rows.map((r) => r.video_path), 60 * 60)).data ?? []
    : [];
  const urlFor = (path: string) => signed.find((s) => s.path === path)?.signedUrl ?? null;

  const options: StyleOption[] = LANES.map((l) => ({
    ...l,
    taken: takenSet.has(l.id),
    hashtags: defaultHashtags(l.id),
    previews: rows
      .filter((r) => r.category === l.id)
      .map((r) => ({ id: r.id, title: r.title, thumb: thumbnailUrl(r.thumbnail_path), src: urlFor(r.video_path) })),
  }));
  const openCount = options.filter((o) => !o.taken).length;

  return (
    <>
      <Header />
      <main className="container" style={{ paddingTop: 40, paddingBottom: 40 }}>
        <div className="choose-head">
          <div>
            <p className="eyebrow">Step 1 of 2 · You&apos;re approved</p>
            <h1 style={{ fontSize: "clamp(1.9rem, 3.6vw, 2.8rem)" }}>Pick your video style</h1>
            <p className="section-blurb">
              Each style belongs to <strong style={{ color: "var(--text)" }}>one distributor only</strong>. Watch the previews,
              then lock in. It&apos;s yours until you opt out.
            </p>
          </div>
          <span className={`badge ${openCount ? "green" : "red"}`} style={{ fontSize: ".8rem", padding: "6px 12px" }}>
            {openCount} of {options.length} styles open
          </span>
        </div>
        <StylePicker options={options} />
      </main>
    </>
  );
}
