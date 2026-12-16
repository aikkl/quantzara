import Link from "next/link";
import Header from "@/components/Header";
import type { Profile } from "@/lib/types";
import { MANGAS, mangaFile } from "@/lib/mangas";
import "./workspaces.css";

// After login (admins): pick a workspace.
export default function Workspaces({ profile }: { profile: Profile }) {
  const firstName = (profile.full_name || profile.email || "").split(/[\s@]/)[0];
  return (
    <>
      <Header workspace="none" />
      <main className="container ws-main">
        <p className="eyebrow">Welcome back{firstName ? `, ${firstName}` : ""}</p>
        <h1>Pick a workspace</h1>
        <div className="ws-grid">
          <Link className="ws-card" href="/social">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/anime/akane-wave.webp" alt="" />
            <div>
              <h2>Social media</h2>
              <p className="muted small">Catalog, posting, auto post, accounts.</p>
            </div>
          </Link>
          <Link className="ws-card" href="/manga">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="cover" src={mangaFile(MANGAS[0], MANGAS[0].cover)} alt="" />
            <div>
              <h2>Manga</h2>
              <p className="muted small">The manga library: {MANGAS.length} series so far.</p>
            </div>
          </Link>
        </div>
      </main>
    </>
  );
}
