import { NextResponse, type NextRequest } from "next/server";
import { handleMessage, tokenIsValid } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ token: string }> };

const rpcError = (code: number, message: string, status: number) =>
  NextResponse.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status });

// Claude's connector endpoint: https://quantzara.com/api/mcp/<token>
export async function POST(req: NextRequest, { params }: Ctx) {
  const { token } = await params;
  if (!(await tokenIsValid(token))) return rpcError(-32001, "Invalid or revoked connector link.", 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return rpcError(-32700, "Parse error", 400);
  }

  const batch = Array.isArray(body);
  const messages = (batch ? body : [body]) as Parameters<typeof handleMessage>[1][];
  console.log("mcp request", messages.map((m) => m?.method), req.headers.get("mcp-protocol-version"));
  const replies = (await Promise.all(messages.map((m) => handleMessage(token, m)))).filter(Boolean);

  if (replies.length === 0) return new NextResponse(null, { status: 202 });
  return NextResponse.json(batch ? replies : replies[0]);
}

// This server doesn't push messages, so there is no event stream to open.
export async function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
