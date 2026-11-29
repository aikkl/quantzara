import type { Category, Platform } from "./types";

// The five content sides of the catalog, in display order.
export const LANES: { id: Category; num: string; title: string; kicker: string; blurb: string; art: string }[] = [
  { id: "anime", num: "01", title: "Futures Four", kicker: "Anime", blurb: "Akane, Hina, Shion and Toki teach trading the anime way.", art: "/assets/anime/akane-wave.webp" },
  { id: "pro", num: "02", title: "Pro Desk", kicker: "Professional trading", blurb: "No-hype breakdowns of the concepts real traders use.", art: "/assets/host/pose-pointing.webp" },
  { id: "languages", num: "03", title: "Global Channels", kicker: "Different languages", blurb: "The same lessons, rebuilt for other languages.", art: "/assets/host/pose-open-hands.webp" },
  { id: "traders", num: "04", title: "Trader Stories", kicker: "Different traders", blurb: "Wins, blowups and lessons from famous traders.", art: "/assets/host/pose-thinking.webp" },
  { id: "tradezara", num: "05", title: "TradeZara", kicker: "Main page and funnels", blurb: "Product videos that send viewers to TradeZara.", art: "/assets/host/pose-thumbs-up.webp" },
];

export const laneById = (id: Category) => LANES.find((l) => l.id === id)!;

export const PLATFORMS: { id: Platform; label: string }[] = [
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "x", label: "X" },
  { id: "facebook", label: "Facebook" },
  { id: "other", label: "Other" },
];

export const platformLabel = (p: Platform) => PLATFORMS.find((x) => x.id === p)?.label ?? p;

export function thumbnailUrl(path: string | null) {
  if (!path) return null;
  if (process.env.NEXT_PUBLIC_STORAGE_BACKEND === "r2") return `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${path}`;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/thumbnails/${path}`;
}

export const fmt = (n: number) => new Intl.NumberFormat("en", { notation: "compact" }).format(n);
