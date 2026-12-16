// Manhwa chapters shown on /manhwa as one continuous scroll, in chapter order.
// Page images live in R2 (videos bucket) at manhwa/chNN/pNN.jpg.
// To add a chapter: append it here and upload its pages to that path.

export type ManhwaChapter = { number: number; title: string; pages: number };

export const MANHWA_CHAPTERS: ManhwaChapter[] = [
  { number: 1, title: "The Boy from Willowbrook", pages: 12 },
];

const two = (n: number) => String(n).padStart(2, "0");

export const manhwaPagePath = (chapter: number, page: number) =>
  `manhwa/ch${two(chapter)}/p${two(page)}.jpg`;
