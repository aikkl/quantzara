import type { Category, Platform, Profile } from "./types";

// The content sides of the catalog, in display order. RIHAN, FounderX, Founder Soft and 06 Trades come first.
export const LANES: { id: Category; num: string; title: string; kicker: string; blurb: string; art: string }[] = [
  { id: "rihan", num: "01", title: "RIHAN", kicker: "RIHAN", blurb: "The RIHAN catalog. Brand new and open now.", art: "/assets/host/pose-finger-raised.webp" },
  { id: "founderx", num: "02", title: "FounderX", kicker: "founderx.co", blurb: "Founder stories from founderx.co: how the biggest companies really started.", art: "/assets/host/pose-arms-crossed.webp" },
  { id: "foundersoft", num: "03", title: "Founder Soft", kicker: "@foundersoft", blurb: "Founder stories for @foundersoft: how the biggest companies really started.", art: "/assets/host/pose-open-hands.webp" },
  { id: "zerosix", num: "04", title: "06 Trades", kicker: "@zerosixtrades", blurb: "ICT lessons in under a minute from the blue-haired narrator of @zerosixtrades.", art: "/assets/zerosix/point.webp" },
  { id: "anime", num: "05", title: "Futures Four", kicker: "Anime", blurb: "Akane, Hina, Shion and Toki teach trading the anime way.", art: "/assets/anime/akane-wave.webp" },
  { id: "pro", num: "06", title: "Pro Desk", kicker: "Professional trading", blurb: "No-hype breakdowns of the concepts real traders use.", art: "/assets/host/pose-pointing.webp" },
  { id: "languages", num: "07", title: "Global Channels", kicker: "Different languages", blurb: "The same lessons, rebuilt for other languages.", art: "/assets/host/pose-open-hands.webp" },
  { id: "founderquant", num: "08", title: "FounderQuant", kicker: "@founderquant", blurb: "Trader stories for @founderquant: the founders behind trading's biggest firms.", art: "/assets/host/pose-arms-crossed.webp" },
  { id: "traders", num: "09", title: "Trader Stories", kicker: "Different traders", blurb: "Wins, blowups and lessons from famous traders.", art: "/assets/host/pose-thinking.webp" },
  { id: "tradezara", num: "10", title: "TradeZara", kicker: "Main page and funnels", blurb: "Product videos that send viewers to TradeZara.", art: "/assets/host/pose-thumbs-up.webp" },
];

export const laneById = (id: Category) => LANES.find((l) => l.id === id)!;

export const CATEGORIES: Category[] = LANES.map((l) => l.id);

/** The original catalogs that accounts made after RIHAN and FounderX were added do not see. */
export const OLD_ONLY: Category[] = ["anime", "pro", "traders", "tradezara"];

/** The catalogs this account may see and pick. Admins and older accounts see all of them; a newer
 *  account sees the rest, plus a hidden one only if it already holds it. Numbered in the order shown. */
export function lanesFor(p: Pick<Profile, "role" | "content_style" | "legacy_catalogs">) {
  const all = p.role === "admin" || p.legacy_catalogs !== false;
  return LANES.filter((l) => all || !OLD_ONLY.includes(l.id) || l.id === p.content_style)
    .map((l, i) => ({ ...l, num: String(i + 1).padStart(2, "0") }));
}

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
