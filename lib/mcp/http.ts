import "server-only";
import { NextResponse } from "next/server";
import { handleMessage, tokenIsValid } from "./server";

const rpcError = (code: number, message: string, status: number) =>
  NextResponse.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status });

/** Answers one Streamable HTTP POST (JSON responses only) for a connector token. */
export async function serveMcp(req: Request, token: string | null) {
  if (!token || !(await tokenIsValid(token))) return rpcError(-32001, "Invalid or revoked connector link.", 401);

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
export const noStream = () => new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
