/**
 * Real survey drawings for the "Recent Survey Projects" section.
 * The section is left out of the page while this list is empty.
 *
 * To add one: put a WebP file (1200 px wide, under 150 KB) in
 * public/images/projects/ and add a row below. Blur names, survey numbers
 * and phone numbers on the drawing first. No client names without permission.
 */
export interface Project {
  id: string;
  /** Plain text, for example "Gas pipeline L-section, Pune". */
  title: string;
  /** A service slug from services.ts, for example "pipeline-survey". */
  category: string;
  /** Town or city only. */
  location: string;
  /** For example "/images/projects/gas-pipeline-l-section-pune.webp". */
  image: string;
  /** Describes what the drawing shows. */
  alt: string;
  year?: number;
}

export const PROJECTS: readonly Project[] = [];
