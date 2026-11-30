import Link from "next/link";
import Header from "@/components/Header";
import { studioConfigured } from "@/lib/studio/agent";
import type { StudioJob } from "@/lib/studio/jobs";
import { requireAdmin } from "@/lib/supabase/server";
import { NewChat, SetupButton, StudioChat } from "./StudioClient";
import "./studio.css";

const DOT: Record<StudioJob["status"], string> = {
  starting: "violet", running: "violet", waiting: "amber", finishing: "violet", done: "green", error: "red", stopped: "",
};

// Studio: a chat with Claude that makes videos and saves them to the catalog.
export default async function StudioPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { supabase } = await requireAdmin();
  const selected = (await searchParams).job;
  const [{ data: jobs }, { data: kits }, { data: settings }] = await Promise.all([
    supabase.from("studio_jobs").select("*").not("output_path", "like", "portal/%").order("created_at", { ascending: false }).limit(50),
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
      <main className="studio-app">
        <aside className="chat-list" aria-label="Video chats">
          <Link className="new-chat" href="/studio">＋ New video</Link>
          {list.map((j) => (
            <Link key={j.id} className={`chat-item ${job?.id === j.id ? "on" : ""}`} href={`/studio?job=${j.id}`}>
              <span className={`dot ${DOT[j.status]}`} aria-hidden="true" />
              <span className="chat-item-title">{j.title}</span>
            </Link>
          ))}
          {!ready && <SetupButton keySet={keySet} />}
        </aside>
        {job ? <StudioChat key={job.id} initialJob={job} /> : <NewChat kits={(kits ?? []) as { id: string; title: string; category: string }[]} disabled={!keySet} />}
      </main>
    </>
  );
}
