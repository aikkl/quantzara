import { NextResponse } from "next/server";
import { refreshJob, type StudioJob } from "@/lib/studio/jobs";
import { getSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Polled by the Studio page: the job's status and its chat so far.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getSession();
  if (profile?.role !== "admin") return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const { data: job } = await supabase.from("studio_jobs").select("*").eq("id", id).maybeSingle<StudioJob>();
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  try {
    return NextResponse.json(await refreshJob(supabase, job));
  } catch (e) {
    return NextResponse.json({ job, messages: [], error: (e as Error).message });
  }
}
