import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

// Unique id for every build. The app compares it with /version.json on
// the server, so a new deploy is always noticed, whatever the cache holds.
const APP_VERSION = '2.0.0';
const BUILD_ID = `${APP_VERSION}-${new Date()
  .toISOString()
  .replace(/[-:T]/g, '')
  .slice(0, 12)}`;

function buildInfoPlugin(): Plugin {
  return {
    name: 'moraya-build-info',
    transformIndexHtml(html) {
      return html.replace('%MORAYA_BUILD%', BUILD_ID);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ build: BUILD_ID }),
      });
    },
  };
}

export default defineConfig({
  define: {
    __APP_BUILD__: JSON.stringify(BUILD_ID),
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    react(),
    buildInfoPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'moraya-logo.svg',
        'moraya-logo-dark.svg',
        'moraya-logo.webp',
        'moraya-logo-dark.webp',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'maskable-icon-512x512.png'
      ],
      manifest: {
        name: 'Moraya Land Surveyors',
        short_name: 'Moraya',
        description: 'Work, expenses, billing and reports',
        start_url: '/login',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#d71f26',
        background_color: '#f4f5f7',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        cacheId: 'moraya-v2',
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Pages are never stored in the precache. They always come from
        // the network first, so a new deploy shows at once.
        globPatterns: ['**/*.{js,css,svg,webp,png,woff2,ico}'],
        globIgnores: ['**/version.json', 'images/**', 'video/**', 'og-default.jpg'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }: { request: Request }) =>
              request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'moraya-pages',
              networkTimeoutSeconds: 4,
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-font-stylesheets' }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts' }
          }
        ]
      }
    })
  ],
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) return 'react-vendor';
          if (id.includes('react-router')) return 'router-vendor';
          if (id.includes('@tanstack')) return 'query-vendor';
          if (
            id.includes('react-hook-form') ||
            id.includes('@hookform') ||
            id.includes('/zod/')
          ) return 'forms-vendor';
        }
      }
    }
  }
});