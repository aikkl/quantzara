import Link from "next/link";
import Header from "@/components/Header";
import { LANES } from "@/lib/lanes";
import { studioConfigured } from "@/lib/studio/agent";
import type { StudioJob } from "@/lib/studio/jobs";
import { requireAdmin } from "@/lib/supabase/server";
import { NewJobForm, SetupButton, StudioChat } from "./StudioClient";
import "./studio.css";

const STATUS: Record<StudioJob["status"], string> = {
  starting: "Starting", running: "Claude is working", waiting: "Waiting for you", finishing: "Saving",
  done: "Done", error: "Error", stopped: "Stopped",
};

// Studio: upload footage and narration, chat with Claude, and get a finished video in the catalog.
export default async function StudioPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { supabase } = await requireAdmin();
  const selected = (await searchParams).job;
  const [{ data: jobs }, { data: kits }, { data: settings }] = await Promise.all([
    supabase.from("studio_jobs").select("*").order("created_at", { ascending: false }).limit(50),
    supabase.from("creation_kits").select("id, title, category").order("created_at", { ascending: false }),
    supabase.from("studio_settings").select("key").eq("key", "agent_id"),
  ]);
  const list = (jobs ?? []) as StudioJob[];
  const job = list.find((j) => j.id === selected);
  const keySet = studioConfigured();
  const ready = keySet && (settings?.length ?? 0) > 0;

  return (
    <>
      <Header active="studio" />
      <main className="container studio">
        <div className="row-head" style={{ paddingTop: 32 }}>
          <div>
            <p className="eyebrow">Studio</p>
            <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Make a video with Claude</h1>
            <p className="section-blurb">
              Upload the footage and the narration or script, pick a creation kit and a model, and chat. Claude edits and renders the
              video in Anthropic&apos;s cloud and it lands in your catalog.
            </p>
          </div>
          {!ready && <SetupButton keySet={keySet} />}
        </div>

        <div className="studio-grid">
          <aside className="studio-jobs" aria-label="Jobs">
            <Link className={`studio-job ${!job ? "on" : ""}`} href="/studio"><strong>+ New video</strong></Link>
            {list.map((j) => (
              <Link key={j.id} className={`studio-job ${job?.id === j.id ? "on" : ""}`} href={`/studio?job=${j.id}`}>
                <strong>{j.title}</strong>
                <span className="muted small">{LANES.find((l) => l.id === j.category)?.title} · {STATUS[j.status]}</span>
              </Link>
            ))}
          </aside>
          <section className="studio-main">
            {job ? <StudioChat initialJob={job} /> : <NewJobForm kits={(kits ?? []) as { id: string; title: string; category: string }[]} disabled={!keySet} />}
          </section>
        </div>
      </main>
    </>
  );
}
