// Content library types + manifest handling for The Honest Companion portal.
// The catalog merges (1) the seeded manifest shipped in /content/manifest.json
// with (2) user uploads persisted in IndexedDB, so a static GitHub Pages
// deployment still supports a fully client-side, private library.

export type ContentKind = "book" | "doc" | "comic" | "video" | "story";

export interface ContentFile {
  /** Path relative to the site base (for seeded items) or a blob: URL (uploads). */
  path: string;
  /** Local file name for display. */
  name: string;
  mime?: string;
  size?: number;
}

export interface ContentItem {
  id: string;
  kind: ContentKind;
  title: string;
  description: string;
  tags: string[];
  files: ContentFile[];
  /** Seeded items come from the repo manifest; uploads live in IndexedDB. */
  origin: "seeded" | "upload";
  addedAt: string;
  /** Optional extra fields (video links, comic page order). */
  link?: string;
  poster?: string;
}

export interface Manifest {
  version: number;
  generatedAt: string;
  items: Omit<ContentItem, "origin">[];
}

export const KIND_LABELS: Record<ContentKind, string> = {
  book: "Books & Workbook",
  doc: "Tutorials & Docs",
  comic: "Comics",
  video: "Videos",
  story: "Stories",
};

export const KIND_ORDER: ContentKind[] = ["book", "doc", "comic", "video", "story"];

export function slugId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
