import Link from "next/link";
import Header from "@/components/Header";
import { fmt } from "@/lib/lanes";
import { requireApproved } from "@/lib/supabase/server";
import type { Post } from "@/lib/types";
import MyPostList, { type ClaimRow } from "./MyPostList";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "todo", label: "To post" },
  { id: "posted", label: "Posted" },
] as const;

export default async function MyPostsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { supabase, user } = await requireApproved();
  const requested = (await searchParams).show;
  const show = FILTERS.find((f) => f.id === requested)?.id ?? "all";
  const [{ data: claims }, { data: posts }] = await Promise.all([
    supabase.from("claims").select("id, video_id, downloaded_at, posted_at, created_at, videos(id, title, category, language, thumbnail_path)")
      .eq("distributor_id", user.id).order("created_at", { ascending: false }),
    supabase.from("posts").select("*").eq("distributor_id", user.id).order("created_at", { ascending: false }),
  ]);

  const allPosts = (posts ?? []) as Post[];
  const totalViews = allPosts.reduce((s, p) => s + p.views, 0);
  const verifiedViews = allPosts.filter((p) => p.status === "verified").reduce((s, p) => s + p.views, 0);
  const rows = (claims ?? []) as unknown as ClaimRow[];
  const todo = rows.filter((r) => !r.posted_at);
  const shown = show === "todo" ? todo : show === "posted" ? rows.filter((r) => r.posted_at) : rows;

  return (
    <>
      <Header active="my" />
      <main className="container">
        <div style={{ paddingTop: 32 }}>
          <p className="eyebrow">Tracking</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>My posts</h1>
          <p className="section-blurb">Your claimed videos, where you posted them and how many views they have.</p>
        </div>

        <div className="stats">
          <div className="panel stat"><span className="muted small">Waiting to post</span><b>{todo.length}</b></div>
          <div className="panel stat"><span className="muted small">Videos posted</span><b>{rows.length - todo.length}</b></div>
          <div className="panel stat"><span className="muted small">Total views</span><b>{fmt(totalViews)}</b></div>
          <div className="panel stat"><span className="muted small">Verified views</span><b className="grad-text">{fmt(verifiedViews)}</b></div>
        </div>

        {rows.length > 0 && (
          <nav className="tabs" aria-label="Filter">
            {FILTERS.map((f) => (
              <Link key={f.id} href={f.id === "all" ? "/my" : `/my?show=${f.id}`} aria-current={show === f.id ? "page" : undefined}>
                {f.label} ({f.id === "all" ? rows.length : f.id === "todo" ? todo.length : rows.length - todo.length})
              </Link>
            ))}
          </nav>
        )}

        {rows.length === 0 && (
          <p className="empty">You haven&apos;t claimed any videos yet. <Link href="/catalog" style={{ color: "var(--accent-soft)" }}>Browse the catalog</Link>.</p>
        )}
        {rows.length > 0 && shown.length === 0 && (
          <p className="empty">{show === "todo" ? "Nothing waiting. Everything you claimed is posted." : "Nothing posted yet."}</p>
        )}

        <MyPostList rows={shown} posts={allPosts} />
      </main>
    </>
  );
}
