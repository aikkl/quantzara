// The manga library. Each manga has a 3D reader in manga-reader/<slug>/ (index.html + js/),
// served admin-only at /manga/reader/<slug>/. Add a manga: add its folder and one entry here.
export type Manga = {
  slug: string;          // folder name in manga-reader/ and the URL: /manga/<slug>
  title: string;
  blurb: string;
  chapters: number;
  cover: string;         // image inside the manga's folder, used on the library card
  live?: boolean;        // has live pages (reader hash #ch=live)
  painted?: string;      // page with the painted (Kling) pages, if any
};

export const MANGAS: Manga[] = [
  {
    slug: "seven-houses-of-arya",
    title: "The Seven Houses of Arya",
    blurb: "Jin, a boy from Willowbrook, and the road north.",
    chapters: 15,
    cover: "live/ch01_p05_top.jpg",
    live: true,
    painted: "/manhwa",
  },
  {
    slug: "thirteenth-shadow",
    title: "The Thirteenth Shadow",
    blurb: "The son who never awakened wakes up with a system.",
    chapters: 1,
    cover: "cover.jpg",
  },
];

export const mangaBySlug = (slug: string) => MANGAS.find((m) => m.slug === slug);
export const mangaFile = (m: Manga, file: string) => `/manga/reader/${m.slug}/${file}`;
