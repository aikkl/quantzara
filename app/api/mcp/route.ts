import type { NextRequest } from "next/server";
import { noStream, serveMcp } from "@/lib/mcp/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Same connector, with the token in an Authorization: Bearer header. Used by the Portal chat,
// whose token lives in an Anthropic vault so it never appears in prompts or agent settings.
export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  return serveMcp(req, auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null);
}

export const GET = noStream;
export const DELETE = noStream;
