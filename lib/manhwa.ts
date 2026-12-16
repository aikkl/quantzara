// Manhwa on /manhwa: every uploaded page, chapter by chapter, in one continuous scroll.
// Pages live in R2 (videos bucket) at manhwa/chNN/pNN.jpg. The page finds them by listing
// that folder, so a new chapter shows up as soon as its pages are uploaded.

export const MANHWA_SERIES = "The Seven Houses of Arya";

// Chapter titles from the novel. A chapter missing here is shown as "Chapter N".
export const MANHWA_TITLES: Record<number, string> = {
  1: "The Boy from Willowbrook",
  2: "The Northern Road",
  3: "A Promise for Tomorrow",
  4: "The Promise That Never Came",
  5: "The Road Beyond Home",
  6: "The City of Ravensford",
  7: "The Trial",
  8: "Awakening",
  9: "Level Up",
  10: "The Duel",
  11: "The Hunt",
  12: "The Enemy",
  13: "The First Job",
  14: "Blood Money",
  15: "The Prisoner",
};

export const MANHWA_PREFIX = "manhwa/";

const two = (n: number) => String(n).padStart(2, "0");

export const manhwaPagePath = (chapter: number, page: number) =>
  `${MANHWA_PREFIX}ch${two(chapter)}/p${two(page)}.jpg`;

/** "manhwa/ch01/p03.jpg" -> { chapter: 1, page: 3 }, or null for anything else. */
export function parseManhwaPath(key: string): { chapter: number; page: number } | null {
  const m = key.match(/^manhwa\/ch(\d+)\/p(\d+)\.(jpg|jpeg|png|webp)$/i);
  return m ? { chapter: Number(m[1]), page: Number(m[2]) } : null;
}

export const chapterTitle = (n: number) => MANHWA_TITLES[n] ?? "";
