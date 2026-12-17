import { readFile } from "node:fs/promises";
import path from "node:path";
import { getSession } from "@/lib/supabase/server";

// Serves the three.js manhwa reader (manga-reader/) to admins only.
const ROOT = path.join(process.cwd(), "manga-reader");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
  ".bin": "application/octet-stream",   // packed character meshes (their address carries a build stamp)
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { user, profile } = await getSession();
  if (!user || profile?.role !== "admin") return new Response("Not found", { status: 404 });

  const parts = (await params).path ?? ["index.html"];
  const file = path.join(ROOT, ...parts);
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(ROOT + path.sep) || !type) return new Response("Not found", { status: 404 });

  try {
    const body = await readFile(file);
    const isImage = type.startsWith("image/") || type.startsWith("model/") || type === "application/octet-stream";   // images and 3D models cache for an hour
    return new Response(body, {
      headers: { "content-type": type, "cache-control": isImage ? "private, max-age=3600" : "private, no-cache" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
