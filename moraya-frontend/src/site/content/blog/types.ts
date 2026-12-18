/**
 * One block of an article. Text may hold internal links written as
 * [anchor text](/services/boundary-survey). Only addresses that start with "/"
 * are turned into links.
 */
export type BlogBlock =
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: readonly string[] }
  | { type: 'ol'; items: readonly string[] }
  | { type: 'callout'; title: string; text: string };

/** One article. Add a file in this folder and list it in index.ts. */
export interface BlogPost {
  /** Address part: /blog/<slug>. Lower case, digits and hyphens. */
  slug: string;
  /** The H1 of the article. */
  title: string;
  /** Full <title>, 60 characters at most. */
  metaTitle: string;
  /** 155 characters at most. */
  metaDescription: string;
  /** One or two sentences for the cards on the home page and the blog index. */
  excerpt: string;
  /** First published, YYYY-MM-DD. */
  date: string;
  /** Last changed, YYYY-MM-DD. Not earlier than date. */
  updated: string;
  category: string;
  /** A real photo or drawing of ours. Without it the card shows a brand-colour tile with an icon. */
  image?: { src: string; alt: string };
  body: readonly BlogBlock[];
  /** Service slugs shown in the "Related services" box. The first one also picks the tile icon. */
  relatedServices: readonly string[];
}
