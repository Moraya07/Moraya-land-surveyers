// Stops the build if client-facing content files still hold unfinished text.
// Run by `npm run check:content` (and by `npm run build`).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const BLOG_DIR = 'src/site/content/blog';
const FILES = [
  'src/site/content/testimonials.ts',
  'src/site/content/clients.ts',
  'src/site/content/projects.ts',
  'src/site/content/areas.ts',
  ...(await readdir(path.join(root, BLOG_DIR)))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => `${BLOG_DIR}/${f}`),
];
const BANNED = [/\bTODO\b/i, /\blorem\b/i, /\bplaceholder\b/i, /\bipsum\b/i, /\bFIXME\b/i, /\bTBD\b/];

// Comments explain how to fill a file in. Only the data itself is checked.
const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

const problems = [];
for (const file of FILES) {
  const data = stripComments(await readFile(path.join(root, file), 'utf8'));
  data.split('\n').forEach((line, i) => {
    for (const rule of BANNED) {
      if (rule.test(line)) problems.push(`${file}:${i + 1}: ${line.trim()}  (matches ${rule})`);
    }
  });
}

if (problems.length) {
  console.error('check:content failed. Unfinished text found:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`check:content ok (${FILES.length} files)`);
