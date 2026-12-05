# Moraya frontend v2.0.0 - redesign and deploy

## What changed
- Colors, radius, shadows and type sizes: `src/theme/tokens.css`, `tailwind.config.ts`
  (every page picks these up).
- Website view (1024px and wider): grouped sidebar, top bar with name,
  wide content. The worker now gets the full sidebar too.
- App view (below 1024px): app bar, rounded bottom tabs, floating add button.
- New landing page and new login page. EN/MR and theme toggle kept everywhere
  (`src/components/layout/PublicToolbar.tsx`).
- New text in `src/i18n/en` and `src/i18n/mr` (`landing.*`, `nav.group.*`).

## Why you still saw the old version, and the fix
The service worker kept an old copy of `index.html`. Now:
1. Pages are never cached first. The network is used first (`vite.config.ts`).
2. Every build has an id. The app reads `/version.json` on open, on return
   to the app and every 10 minutes. If the id is new, it clears old caches
   and the old service worker, then reloads (`src/lib/pwaUpdate.ts`).
3. `public/_headers` stops caching of `index.html`, `sw.js`, `version.json`.
4. The sidebar shows `v2.0.0` (hover shows the build id) so you can check
   which version is running.

## Deploy
```
npm install
npm run build
npx wrangler deploy
```
Check: open `https://YOUR-SITE/version.json`. It must show a new `build`
(like `2.0.0-202612051430`). If it does, the new files are live.

If one device still shows the old design, once only: close the app, open the
site in a browser tab, and refresh. After this release it updates by itself.
For a new release later, change `APP_VERSION` in `vite.config.ts`.

## UI audit fixes (tables and alignment)
- Tables (`ResponsiveList`): every column keeps its width, text stays on one
  line, and a narrow screen scrolls sideways instead of squeezing. Columns can
  set `minWidth` or `wrap` if needed.
- Row action menu (`ActionMenu`): opens on top of the page, so a table or card
  can no longer cut it off. Opens upward near the bottom of the screen.
- Admin dashboard: net balance card and stat tiles no longer overflow between
  1024px and 1279px wide.
- Invoice items table, invoice form fields and worker pages: no squeezed
  numbers; worker pages are wider on desktop.
