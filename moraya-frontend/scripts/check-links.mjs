// Crawls the prerendered website in dist/ and checks the internal link rules
// from Master Prompt T18. Run by `npm run build` (after prerender) or alone:
//   npm run prerender && npm run check:links
//
// Checks:
//  - every internal link points to a real page or file (a broken-link crawl)
//  - every service page links to 3 other services, 1 or 2 articles and the contact section
//  - every article links to 2+ service pages, with descriptive anchor text
//  - the footer on every page links to all services and all service areas
//  - every inner page has a breadcrumb, one h1, and is listed in sitemap.xml
//  - no two service-area pages share more than 30% of their text
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

const failures = [];
const fail = (page, message) => failures.push(`${page}: ${message}`);

/* ---------- read every prerendered page ---------- */
const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
const sitemapPaths = [...sitemap.matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
if (!sitemapPaths.length) throw new Error('dist/sitemap.xml lists no pages. Run npm run prerender first.');

const pages = new Map(); // route -> html
for (const route of sitemapPaths) {
  const file = route === '/' ? path.join(dist, 'index.html') : path.join(dist, route, 'index.html');
  pages.set(route, await readFile(file, 'utf8'));
}

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
const textOf = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Everything inside the page's #root, split into the main area and the footer. */
function parts(html) {
  const main = html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? '';
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '';
  return { main, footer };
}

function links(fragment) {
  const out = [];
  for (const m of fragment.matchAll(/<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
    out.push({ href: decode(m[1]), text: textOf(m[2]) });
  }
  return out;
}

/** "/services/x?y#z" -> "/services/x". Returns null for links that are not on this site. */
function internalPath(href) {
  if (!href.startsWith('/') || href.startsWith('//')) return null;
  const clean = href.split('#')[0].split('?')[0];
  return clean.replace(/\/+$/, '') || '/';
}

/* ---------- 1. broken links ---------- */
// Addresses that belong to the work app, not to the website. Linking to them is intended.
const APP_PATHS = new Set(['/login']);

async function exists(p) {
  if (pages.has(p) || APP_PATHS.has(p)) return true;
  try {
    return (await stat(path.join(dist, p))).isFile();
  } catch {
    return false;
  }
}

for (const [route, html] of pages) {
  for (const { href } of links(html)) {
    const p = internalPath(href);
    if (p === null) continue;
    if (!(await exists(p))) fail(route, `broken internal link ${href}`);
  }
  // In-page anchors: #contact and friends must exist on the page they point to.
  for (const { href } of links(html)) {
    const hash = href.split('#')[1];
    if (!hash) continue;
    const target = internalPath(href) ?? route;
    const targetHtml = href.startsWith('#') ? html : pages.get(target);
    if (targetHtml && !targetHtml.includes(`id="${hash}"`)) fail(route, `link ${href} points to a missing #${hash}`);
  }
}

/* ---------- 2. rules per page type ---------- */
const serviceRoutes = sitemapPaths.filter((r) => r.startsWith('/services/'));
const blogRoutes = sitemapPaths.filter((r) => r.startsWith('/blog/'));
const areaRoutes = sitemapPaths.filter((r) => r.startsWith('/service-areas/'));

const BAD_ANCHORS = /^(click here|here|read more|learn more|more|this|link|see more|view)$/i;

for (const route of serviceRoutes) {
  const { main } = parts(pages.get(route));
  const found = links(main);
  const otherServices = new Set(
    found.map((l) => internalPath(l.href)).filter((p) => p && p.startsWith('/services/') && p !== route),
  );
  if (otherServices.size < 3) fail(route, `links to ${otherServices.size} other services, needs 3`);
  const posts = new Set(found.map((l) => internalPath(l.href)).filter((p) => p && p.startsWith('/blog/')));
  if (posts.size < 1 || posts.size > 2) fail(route, `links to ${posts.size} articles, needs 1 or 2`);
  if (!found.some((l) => l.href.endsWith('#contact'))) fail(route, 'has no link to the contact section');
}

for (const route of blogRoutes) {
  const { main } = parts(pages.get(route));
  const toServices = links(main).filter((l) => internalPath(l.href)?.startsWith('/services/'));
  const distinct = new Set(toServices.map((l) => internalPath(l.href)));
  if (distinct.size < 2) fail(route, `links to ${distinct.size} service pages, needs 2+`);
}

for (const [route, html] of pages) {
  for (const l of links(html)) {
    if (BAD_ANCHORS.test(l.text)) fail(route, `link to ${l.href} has a non-descriptive anchor "${l.text}"`);
  }
}

/* ---------- 3. footer, breadcrumbs, h1 ---------- */
const servicePaths = serviceRoutes;
for (const [route, html] of pages) {
  const { footer } = parts(html);
  const footerPaths = new Set(links(footer).map((l) => internalPath(l.href)));
  for (const s of servicePaths) if (!footerPaths.has(s)) fail(route, `footer does not link to ${s}`);
  for (const a of areaRoutes) if (!footerPaths.has(a)) fail(route, `footer does not link to ${a}`);
  if (!footerPaths.has('/service-areas')) fail(route, 'footer does not link to /service-areas');

  const h1s = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1s !== 1) fail(route, `has ${h1s} h1 elements`);
  if (route !== '/' && !/<nav[^>]*aria-label="Breadcrumb"/.test(html)) fail(route, 'has no breadcrumb');
  if (route !== '/' && !html.includes('"@type":"BreadcrumbList"')) fail(route, 'has no BreadcrumbList JSON-LD');
}

// Every home-page grid card for a service links to that service's page.
const homeServiceLinks = new Set(links(pages.get('/')).map((l) => internalPath(l.href)));
for (const s of servicePaths) if (!homeServiceLinks.has(s)) fail('/', `home page does not link to ${s}`);

/* ---------- 4. service-area pages: sitemap and near-duplicate text ---------- */
if (!sitemapPaths.includes('/service-areas')) fail('/service-areas', 'is not in sitemap.xml');
if (areaRoutes.length < 8) fail('/service-areas', `only ${areaRoutes.length} area pages in the sitemap, expected 8`);

const words = (t) => t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
function shingles(text, n = 5) {
  const w = words(text);
  const set = new Set();
  for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(' '));
  return set;
}
// Whole <main> text of each area page, shared process and call-to-action included. This is the strict check.
const areaShingles = new Map(areaRoutes.map((r) => [r, shingles(textOf(parts(pages.get(r)).main))]));
let worst = { value: 0, pair: '' };
for (const a of areaRoutes) {
  for (const b of areaRoutes) {
    if (a === b) continue;
    const sa = areaShingles.get(a);
    const sb = areaShingles.get(b);
    let same = 0;
    for (const s of sa) if (sb.has(s)) same++;
    const share = sa.size ? same / sa.size : 0;
    if (share > worst.value) worst = { value: share, pair: `${a} vs ${b}` };
    if (share > 0.3) fail(a, `shares ${(share * 100).toFixed(0)}% of its text with ${b} (limit 30%)`);
  }
}
for (const a of areaRoutes) {
  const words400 = words(textOf(parts(pages.get(a)).main)).length;
  if (words400 < 400) fail(a, `has only ${words400} words in <main>, needs 400+`);
}

if (failures.length) {
  console.error('check:links failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log(
  `check:links ok (${pages.size} pages, ${serviceRoutes.length} services, ${blogRoutes.length} articles, ` +
    `${areaRoutes.length} areas; highest area text overlap ${(worst.value * 100).toFixed(0)}% ${worst.pair})`,
);
