// Moods Background Music is filed under, each with when to use it in a TradeZara video.
export const MOODS = [
  { id: "hype", label: "Hype & Energy", use: "Fast intros, big green days, montages." },
  { id: "confident", label: "Confident & Luxury", use: "Payout reveals, lifestyle, funded-account flexes." },
  { id: "motivational", label: "Motivational", use: "Discipline talks, comebacks, \"you can do this\" endings." },
  { id: "epic", label: "Epic & Cinematic", use: "Trader legends, record trades, trailers." },
  { id: "tension", label: "Tension & Suspense", use: "News drops, waiting for the entry, live trades." },
  { id: "dark", label: "Dark & Crash", use: "Market crashes, blown accounts, the 2008 story." },
  { id: "sad", label: "Sad & Emotional", use: "Losses, revenge trading, trader story low points." },
  { id: "chill", label: "Chill & Lo-fi", use: "Desk sessions, studying charts, calm explainers." },
  { id: "corporate", label: "Tech & Corporate", use: "Pro Desk breakdowns, product demos, AI features." },
  { id: "happy", label: "Happy & Upbeat", use: "Light lessons, tips, anime episodes." },
] as const;

export type Mood = (typeof MOODS)[number]["id"];

export const moodLabel = (id: string) => MOODS.find((m) => m.id === id)?.label ?? id.charAt(0).toUpperCase() + id.slice(1);
