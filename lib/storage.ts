import "server-only";
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { SupabaseClient } from "@supabase/supabase-js";

// Where video files and thumbnails live: Cloudflare R2 (NEXT_PUBLIC_STORAGE_BACKEND=r2) or Supabase Storage.
// Object paths are the same in both, so the videos table works with either.

export type Bucket = "videos" | "thumbnails";

export const usesR2 = () => process.env.NEXT_PUBLIC_STORAGE_BACKEND === "r2";

export const r2Configured = () =>
  Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);

let client: S3Client | null = null;
function r2() {
  if (!r2Configured()) throw new Error("Cloudflare R2 is not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).");
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
  return client;
}

const r2Bucket = (b: Bucket) =>
  b === "videos" ? process.env.R2_VIDEOS_BUCKET || "quantzara-videos" : process.env.R2_THUMBNAILS_BUCKET || "quantzara-thumbnails";

const contentDisposition = (filename: string) => `attachment; filename="${filename.replace(/["\\]/g, "")}"`;

/** A temporary link to play (or, with `download`, save) a private video. */
export async function videoUrl(supabase: SupabaseClient, path: string, expiresIn = 3600, download?: string): Promise<string | null> {
  if (usesR2()) {
    return getSignedUrl(r2(), new GetObjectCommand({
      Bucket: r2Bucket("videos"), Key: path,
      ResponseContentDisposition: download ? contentDisposition(download) : undefined,
    }), { expiresIn });
  }
  const { data } = await supabase.storage.from("videos").createSignedUrl(path, expiresIn, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}

/** Temporary play links for several videos, keyed by path. */
export async function videoUrls(supabase: SupabaseClient, paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  if (!paths.length) return {};
  if (usesR2()) {
    const entries = await Promise.all(paths.map(async (p) => [p, (await videoUrl(supabase, p, expiresIn))!] as const));
    return Object.fromEntries(entries);
  }
  const { data } = await supabase.storage.from("videos").createSignedUrls(paths, expiresIn);
  return Object.fromEntries((data ?? []).filter((d) => d.path && d.signedUrl).map((d) => [d.path!, d.signedUrl]));
}

/** A URL the file can be PUT to directly. Supabase needs a client allowed to insert at that path. */
export async function uploadUrl(supabase: SupabaseClient, bucket: Bucket, path: string, contentType: string, expiresIn = 7200): Promise<string> {
  if (usesR2()) return r2UploadUrl(bucket, path, contentType, expiresIn);
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Could not open the upload.");
  return data.signedUrl;
}

/** A temporary R2 download link; `filename` makes browsers save it under that name. */
export const r2DownloadUrl = (bucket: Bucket, path: string, expiresIn = 3600, filename?: string) =>
  getSignedUrl(r2(), new GetObjectCommand({
    Bucket: r2Bucket(bucket), Key: path,
    ResponseContentDisposition: filename ? contentDisposition(filename) : undefined,
  }), { expiresIn });

export const r2UploadUrl = (bucket: Bucket, path: string, contentType: string, expiresIn = 7200) =>
  getSignedUrl(r2(), new PutObjectCommand({ Bucket: r2Bucket(bucket), Key: path, ContentType: contentType }), { expiresIn });

/** Saves a small file the server already holds (e.g. an uploaded cover image). */
export async function putObject(supabase: SupabaseClient, bucket: Bucket, path: string, bytes: Uint8Array, contentType: string) {
  if (usesR2()) {
    await r2().send(new PutObjectCommand({ Bucket: r2Bucket(bucket), Key: path, Body: bytes, ContentType: contentType }));
    return;
  }
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
}

/** Deletes files; returns the paths that are gone (R2 also counts paths that were already missing). */
export async function removeObjects(supabase: SupabaseClient, bucket: Bucket, paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  if (usesR2()) {
    const out = await r2().send(new DeleteObjectsCommand({ Bucket: r2Bucket(bucket), Delete: { Objects: paths.map((Key) => ({ Key })) } }));
    const failed = new Set((out.Errors ?? []).map((e) => e.Key));
    return paths.filter((p) => !failed.has(p));
  }
  const { data } = await supabase.storage.from(bucket).remove(paths);
  const removed = new Set((data ?? []).map((o) => o.name));
  return paths.filter((p) => removed.has(p));
}

/** Every object key in R2 under `prefix`. */
export async function r2List(bucket: Bucket, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const res = await r2().send(new ListObjectsV2Command({ Bucket: r2Bucket(bucket), Prefix: prefix, ContinuationToken: token }));
    for (const o of res.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

export async function r2Exists(bucket: Bucket, path: string): Promise<boolean> {
  try {
    await r2().send(new HeadObjectCommand({ Bucket: r2Bucket(bucket), Key: path }));
    return true;
  } catch (e) {
    const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || (e as Error).name === "NotFound") return false;
    throw e;
  }
}

/** A video file's size in bytes, or null when it can't be read. */
export async function videoSize(supabase: SupabaseClient, path: string): Promise<number | null> {
  try {
    if (usesR2()) return (await r2().send(new HeadObjectCommand({ Bucket: r2Bucket("videos"), Key: path }))).ContentLength ?? null;
    const cut = path.lastIndexOf("/");
    const { data } = await supabase.storage.from("videos").list(cut < 0 ? "" : path.slice(0, cut), { search: path.slice(cut + 1), limit: 1 });
    const size = (data?.[0]?.metadata as { size?: number } | undefined)?.size;
    return typeof size === "number" ? size : null;
  } catch {
    return null;
  }
}

/** The whole file, e.g. to re-upload it to X. */
export async function downloadVideo(supabase: SupabaseClient, path: string): Promise<Blob> {
  if (usesR2()) {
    const res = await r2().send(new GetObjectCommand({ Bucket: r2Bucket("videos"), Key: path }));
    const bytes = await res.Body!.transformToByteArray();
    return new Blob([bytes as BlobPart], { type: res.ContentType || "video/mp4" });
  }
  const { data, error } = await supabase.storage.from("videos").download(path);
  if (error || !data) throw new Error(error?.message ?? "Could not read the video file.");
  return data;
}
