/**
 * Client feedback for the "What Clients Say About Us" section.
 * The section is left out of the page while this list is empty.
 *
 * Only real words from a real person who agreed to be quoted. Do not invent
 * names, shorten a quote into something the person did not say, or add stars
 * the person did not give. `npm run check:content` stops the build if an
 * entry still looks unfinished.
 */
export interface Testimonial {
  /** The person's own words. */
  quote: string;
  name: string;
  /** For example "Site Engineer". */
  role: string;
  company?: string;
  /** Whole number from 1 to 5. Leave out if the person gave no rating. */
  rating?: 1 | 2 | 3 | 4 | 5;
  /** When it was given, as YYYY-MM-DD. */
  date: string;
}

export const TESTIMONIALS: readonly Testimonial[] = [];
