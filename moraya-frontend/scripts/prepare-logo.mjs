import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const sourcePath = resolve('assets-src/moraya-logo.svg');
const darkSourcePath = resolve('assets-src/moraya-logo-dark.svg');
const outputDir = resolve('public');

if (!existsSync(sourcePath)) {
  console.error(
    'Moraya logo not found. Expected assets-src/moraya-logo.svg. ' +
    'The supplied logo is included in this project.'
  );
  process.exit(1);
}

function sanitizeSvg(svg) {
  return svg
    .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, '')
    .replace(/<!--([\s\S]*?)-->/g, '')
    .replace(/<c2pa:[^>]*>[\s\S]*?<\/c2pa:[^>]*>/gi, '')
    .replace(/\s(?:width|height)=(["'])[^"']*\1/gi, '')
    .replace(/\s(?:data-c2pa|data-provenance)[\w:-]*=(["'])[^"']*\1/gi, '');
}

await mkdir(outputDir, { recursive: true });

const original = sanitizeSvg(await readFile(sourcePath, 'utf8'));
await writeFile(resolve(outputDir, 'moraya-logo.svg'), original, 'utf8');

let dark;
if (existsSync(darkSourcePath)) {
  dark = sanitizeSvg(await readFile(darkSourcePath, 'utf8'));
} else {
  dark = original
    .replace(/#111111/gi, '#f4f4f4')
    .replace(/rgb\(\s*17\s*,\s*17\s*,\s*17\s*\)/gi, '#f4f4f4');
}
await writeFile(resolve(outputDir, 'moraya-logo-dark.svg'), dark, 'utf8');

console.log('Moraya light and dark logo assets prepared in public/.');
