import Link from "next/link";
import { getSession } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import "@/app/workspaces.css";
import type { Manga } from "@/lib/mangas";

type Active = "catalog" | "my" | "admin" | "accounts" | "creation" | "portal" | "studio" | "music" | "autopost" | "manhwa" | "manga" | "manga-reader" | "manga-live";

// workspace: "social" (default) shows the posting tabs, "manga" the manga tabs, "none" no tabs (the chooser).
// manga: the manga being read, for its own tabs next to Library.
export default async function Header({ active, workspace = "social", manga }: { active?: Active; workspace?: "social" | "manga" | "none"; manga?: Manga }) {
  const { user, profile } = await getSession();
  const approved = profile && (profile.status === "approved" || profile.role === "admin");
  const cur = (k: string) => (active === k ? "page" : undefined);
  const isAdmin = profile?.role === "admin";

  return (
    <header className="topbar">
      <Link className="brand" href="/">
        <span className="brand-mark">QZ</span>
        <span>QuantZara</span>
      </Link>

      {isAdmin && workspace !== "none" && (
        <nav className="ws-switch" aria-label="Workspace">
          <Link href="/social" aria-current={workspace === "social" ? "page" : undefined}>Social</Link>
          <Link href="/manga" aria-current={workspace === "manga" ? "page" : undefined}>Manga</Link>
        </nav>
      )}

      {isAdmin && workspace === "manga" && (
        <nav className="nav" aria-label="Manga">
          <Link href="/manga" aria-current={cur("manga")}>Library</Link>
          {manga && <span className="nav-sep" aria-hidden="true">/</span>}
          {manga && <Link href={`/manga/${manga.slug}`} aria-current={cur("manga-reader")}>{manga.title}</Link>}
          {manga?.live && <Link href={`/manga/${manga.slug}/live`} aria-current={cur("manga-live")}>Live pages</Link>}
          {manga?.painted && <Link href={manga.painted} aria-current={cur("manhwa")}>Painted pages</Link>}
        </nav>
      )}

      {approved && workspace === "social" && (
        <nav className="nav" aria-label="Portal">
          <Link href="/catalog" aria-current={cur("catalog")}>Catalog</Link>
          <Link href="/my" aria-current={cur("my")}>My posts</Link>
          <Link href="/accounts" aria-current={cur("accounts")}>Linked accounts</Link>
          {profile?.role === "admin" && <Link href="/admin" aria-current={cur("admin")}>Admin</Link>}
          {profile?.role === "admin" && <Link href="/music" aria-current={cur("music")}>Background Music</Link>}
          {profile?.role === "admin" && <Link href="/studio" aria-current={cur("studio")}>Studio</Link>}
          {profile?.role === "admin" && <Link href="/creation" aria-current={cur("creation")}>Zara Creation</Link>}
          {profile?.role === "admin" && <Link href="/portal" aria-current={cur("portal")}>Portal Creation</Link>}
          <Link href="/autopost" aria-current={cur("autopost")}>Auto post</Link>
        </nav>
      )}

      <div className="topbar-right">
        {user ? (
          <>
            <span className="who">{profile?.full_name || user.email}</span>
            <form action={signOut}>
              <button className="btn btn-ghost btn-sm" type="submit">Log out</button>
            </form>
          </>
        ) : (
          <>
            <Link className="btn btn-ghost btn-sm" href="/login">Log in</Link>
            <Link className="btn btn-cta btn-sm" href="/signup">Apply</Link>
          </>
        )}
      </div>
    </header>
  );
}
