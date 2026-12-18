// Turns the public website pages into real HTML files after `vite build`.
// Run by `npm run build`. Needs dist/ (browser build) and dist-ssr/ (server build).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

const ssr = await import(pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href);
const { render, headFor, PUBLIC_PATHS, SITE, buildFeed, lastModified } = ssr;

const template = await readFile(path.join(dist, 'index.html'), 'utf8');
const START = '<!--seo-head-start-->';
const END = '<!--seo-head-end-->';
if (!template.includes(START) || !template.includes(END) || !template.includes('<div id="root"></div>')) {
  throw new Error('index.html is missing the SEO markers or the #root element.');
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const defaultImage = `${SITE.url}/og-default.jpg`;

function headBlock(head) {
  const t = esc(head.title);
  const d = esc(head.description);
  const lines = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta name="robots" content="index,follow" />`,
    `<link rel="canonical" href="${head.canonical}" />`,
    `<meta property="og:type" content="${head.ogType ?? 'website'}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:site_name" content="${esc(SITE.name)}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${head.canonical}" />`,
    `<meta property="og:image" content="${head.image ?? defaultImage}" />`,
    ...(head.ogType === 'article'
      ? [
          head.published ? `<meta property="article:published_time" content="${head.published}" />` : '',
          head.modified ? `<meta property="article:modified_time" content="${head.modified}" />` : '',
        ].filter(Boolean)
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)} blog" href="${SITE.url}/feed.xml" />`,
    ...head.jsonLd.map(
      (obj) =>
        `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`,
    ),
  ];
  return lines.join('\n    ');
}

const failures = [];
const seen = { title: new Map(), description: new Map(), canonical: new Map() };
function unique(kind, value, route) {
  const other = seen[kind].get(value);
  if (other) failures.push(`${route}: ${kind} is the same as ${other}`);
  else seen[kind].set(value, route);
}

for (const route of PUBLIC_PATHS) {
  const head = headFor(route);
  unique('title', head.title, route);
  unique('description', head.description, route);
  unique('canonical', head.canonical, route);
  const body = render(route);

  const before = template.slice(0, template.indexOf(START));
  const after = template.slice(template.indexOf(END) + END.length);
  let html = `${before}${headBlock(head)}${after}`
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
    .replace('<html lang="en">', '<html lang="en-IN">');

  const h1Count = (body.match(/<h1[\s>]/g) ?? []).length;
  if (h1Count !== 1) failures.push(`${route}: expected 1 <h1>, found ${h1Count}`);
  if (head.title.length > 70) failures.push(`${route}: title is too long`);
  if (head.description.length > 160) failures.push(`${route}: description is too long`);

  const out = route === '/' ? path.join(dist, 'index.html') : path.join(dist, route, 'index.html');
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, html);
  console.log(`prerendered ${route} -> ${path.relative(root, out)} (${(html.length / 1024).toFixed(1)} KB)`);
}

const today = new Date().toISOString().slice(0, 10);
const sitemap =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  PUBLIC_PATHS.map(
    (r) =>
      `  <url><loc>${SITE.url}${r === '/' ? '/' : r}</loc><lastmod>${lastModified(r, today)}</lastmod></url>`,
  ).join('\n') +
  `\n</urlset>\n`;
await writeFile(path.join(dist, 'sitemap.xml'), sitemap);
console.log('wrote dist/sitemap.xml');

const feed = buildFeed();
await writeFile(path.join(dist, 'feed.xml'), feed);
console.log('wrote dist/feed.xml');
const postRoutes = PUBLIC_PATHS.filter((r) => r.startsWith('/blog/')).length;
const feedItems = (feed.match(/<item>/g) ?? []).length;
if (feedItems !== postRoutes) failures.push(`feed.xml has ${feedItems} items but there are ${postRoutes} blog posts`);

if (failures.length) {
  console.error('\nPrerender checks failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
