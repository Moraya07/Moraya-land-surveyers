import { chooseLandSurveyorPune } from './choose-land-surveyor-pune';
import { plotSubDivisionSteps } from './plot-sub-division-steps';
import { roadSurveyDeliverables } from './road-survey-deliverables';
import { topographicSurveyContourMap } from './topographic-survey-contour-map';
import { totalStationVsDgps } from './total-station-vs-dgps';
import { whatIsBoundarySurvey } from './what-is-boundary-survey';
import type { BlogBlock, BlogPost } from './types';

export type { BlogBlock, BlogPost } from './types';

/** To add an article: create a file in this folder, import it here and add it to the list. */
const ALL_POSTS: readonly BlogPost[] = [
  whatIsBoundarySurvey,
  totalStationVsDgps,
  topographicSurveyContourMap,
  plotSubDivisionSteps,
  roadSurveyDeliverables,
  chooseLandSurveyorPune,
];

/** Newest first. Same date: the one listed later in ALL_POSTS comes first. */
export const BLOG_POSTS: readonly BlogPost[] = ALL_POSTS.map((post, index) => ({ post, index }))
  .sort((a, b) => b.post.date.localeCompare(a.post.date) || b.index - a.index)
  .map(({ post }) => post);

export const AUTHOR = 'Moraya Land Surveyors';
export const BLOG_PATH = '/blog';
export const blogPath = (slug: string): string => `${BLOG_PATH}/${slug}`;

export function findPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}

/** Text of a block with the link markup removed: [anchor](/path) becomes anchor. */
export function stripLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
}

export function blockText(block: BlogBlock): string {
  switch (block.type) {
    case 'ul':
    case 'ol':
      return block.items.map(stripLinks).join(' ');
    case 'callout':
      return `${block.title} ${stripLinks(block.text)}`;
    default:
      return stripLinks(block.text);
  }
}

export const wordCount = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

/** Words in the body, headings included. */
export function bodyWords(post: BlogPost): number {
  return post.body.reduce((sum, block) => sum + wordCount(blockText(block)), 0);
}

/** About 200 words a minute, never less than 1. */
export function readingMinutes(post: BlogPost): number {
  return Math.max(1, Math.round(bodyWords(post) / 200));
}

export function headingId(text: string): string {
  return stripLinks(text)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Table of contents: one entry per h2. */
export function tableOfContents(post: BlogPost): { id: string; text: string }[] {
  return post.body.flatMap((b) => (b.type === 'h2' ? [{ id: headingId(b.text), text: b.text }] : []));
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** 2026-12-02 becomes "2 December 2026". Fixed format, so server and browser always agree. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}
