import type { NextRequest } from "next/server";
import { noStream, serveMcp } from "@/lib/mcp/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Claude's connector endpoint: https://quantzara.com/api/mcp/<token>
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  return serveMcp(req, (await params).token);
}

export const GET = noStream;
export const DELETE = noStream;
