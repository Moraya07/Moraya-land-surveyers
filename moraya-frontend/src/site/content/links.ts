import { BLOG_POSTS, type BlogPost } from './blog';

/** Guide used when no article is about a service yet. It names every main service. */
const GENERAL_GUIDE = 'choose-land-surveyor-pune';

/**
 * Articles to link from a /services/<slug> page (Master Prompt T18: 1 to 2 posts).
 * Articles that list the service in relatedServices come first, newest first.
 * When none does, the general guide is used, so every service page links to at least one article.
 */
export function guidesForService(slug: string, max = 2): readonly BlogPost[] {
  const matches = BLOG_POSTS.filter((p) => p.relatedServices.includes(slug));
  const picked = matches.length ? matches : BLOG_POSTS.filter((p) => p.slug === GENERAL_GUIDE);
  return picked.slice(0, max);
}
