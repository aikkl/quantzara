import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import { EMOTIONS, emotionLabel } from "@/lib/emotions";
import { thumbnailUrl } from "@/lib/lanes";
import { r2DownloadUrl } from "@/lib/storage";
import { requireAdmin } from "@/lib/supabase/server";
import type { Character, Clip } from "@/lib/types";
import { AddClipsForm, ClipTile, DeleteCharacterButton } from "../PortalForms";
import "../portal.css";

export default async function CharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: character }, { data: rows }] = await Promise.all([
    supabase.from("characters").select("*").eq("id", id).maybeSingle<Character>(),
    supabase.from("clips").select("*").eq("character_id", id).order("created_at", { ascending: false }),
  ]);
  if (!character) notFound();
  const clips = (rows ?? []) as Clip[];
  const urls = await Promise.all(clips.map((c) => r2DownloadUrl("videos", c.video_path)));
  const emotions = [...new Set([...EMOTIONS.filter((e) => clips.some((c) => c.emotion === e)), ...clips.map((c) => c.emotion)])];
  const avatar = thumbnailUrl(character.avatar_path);

  return (
    <>
      <Header active="portal" />
      <main className="container">
        <p style={{ paddingTop: 24 }}><Link className="muted small" href="/portal">← Portal Creation</Link></p>
        <div className="char-head">
          <div className="char-avatar">{avatar ? <img src={avatar} alt="" /> : null}</div>
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>Character</p>
            <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>{character.name}</h1>
            <p className="muted small" style={{ margin: "4px 0 0" }}>{character.description || "No description"} · {clips.length} clip{clips.length === 1 ? "" : "s"}</p>
          </div>
        </div>

        {emotions.length === 0 && <p className="empty" style={{ marginTop: 22 }}>No clips yet. Upload some below or have Claude cut a video.</p>}
        {emotions.map((e) => {
          const list = clips.map((c, i) => ({ c, url: urls[i] })).filter(({ c }) => c.emotion === e);
          return (
            <section className="emotion-row" key={e} aria-label={emotionLabel(e)}>
              <h3>{emotionLabel(e)} <span className="muted small">{list.length}</span></h3>
              <div className="clip-grid">
                {list.map(({ c, url }) => <ClipTile key={c.id} clip={c} src={url} poster={thumbnailUrl(c.thumbnail_path)} />)}
              </div>
            </section>
          );
        })}

        <section className="row">
          <AddClipsForm characterId={character.id} />
        </section>
        <DeleteCharacterButton id={character.id} />
      </main>
    </>
  );
}
