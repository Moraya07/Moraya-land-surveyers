/**
 * Client logos for the "Our Clients" strip. The strip is left out of the page
 * while this list is empty. Add a client only with their permission, and use
 * their own logo file. Never use logos from the reference site.
 *
 * To add one: put the logo (WebP, PNG or SVG, about 320 x 160 px) in
 * public/images/clients/ and add a row below.
 */
export interface Client {
  name: string;
  /** For example "/images/clients/acme-infra.webp". */
  logo: string;
  /** Must include the client name, for example "Acme Infra logo". */
  alt: string;
  /** Optional link to the client's website (https only). */
  url?: string;
}

export const CLIENTS: readonly Client[] = [];
