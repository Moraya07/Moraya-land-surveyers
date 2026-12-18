import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * Server build of the public website only. It is used at build time by
 * scripts/prerender.mjs to turn the React pages into static HTML.
 * (The main vite.config.ts builds the browser bundles.)
 */
export default defineConfig({
  plugins: [react()],
  build: {
    ssr: 'src/site/entry-server.tsx',
    outDir: 'dist-ssr',
    emptyOutDir: true,
    target: 'node20',
  },
});
