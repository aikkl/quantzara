import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Custom Instagram Reel covers. Meta takes a Reel cover only as a public JPEG link (cover_url, max 8 MB,
 * 9:16 recommended); the browser turns a JPG or PNG into a JPEG, and the server keeps it next to the
 * catalog thumbnails, whose bucket is public, under covers/<user id>/.
 */
export const COVER_MAX_BYTES = 8 * 1024 * 1024;
/** Uploads go through a Vercel function, which takes request bodies up to 4.5 MB. */
export const COVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

export const newCoverPath = (userId: string) => `covers/${userId}/${randomUUID()}.jpg`;

/** Only a cover this user uploaded can be used or removed by them. */
export const isOwnCoverPath = (userId: string, path: unknown): path is string =>
  typeof path === "string" && new RegExp(`^covers/${userId}/[0-9a-f-]{36}\\.jpg$`, "i").test(path);

/** JPEG files start with FF D8 FF. */
export const isJpeg = (bytes: Uint8Array) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
