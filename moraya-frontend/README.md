# Moraya Frontend

F0 project scaffold for Moraya Land Surveyors. This phase creates the Vite, React,
TypeScript, Tailwind and PWA foundation only. It intentionally does not create pages,
components, `src/main.tsx` or application routing; those are added by later prompts F1–F8.

## Requirements

- Node.js 20 LTS or newer (Node 20 is the version specified in the project brief)
- npm (included with Node.js)
- Git
- Windows PowerShell or Command Prompt

## Quick setup (Windows)

1. Extract the ZIP.
2. Open Command Prompt in the extracted `moraya-frontend` folder.
3. Run:

```cmd
setup.cmd
```

The script checks Node/npm, installs dependencies, creates `.env` from `.env.example`
if it does not already exist, and prepares the supplied logo files.

PWA icon PNGs are included as working defaults. To regenerate them from the supplied logo, run:

```cmd
npm run icons
```

Start the Vite development server after F7 adds `src/main.tsx`:

```cmd
npm run dev
```

Open `http://localhost:5173`.

## Manual setup

```cmd
cd moraya-frontend
node --version
npm --version
npm install
copy .env.example .env
npm run logo
npm run icons
```

## Logo assets

The logo you supplied is included in `assets-src/` and `public/`. The source is a
transparent WEBP image wrapped in SVG for compatibility with the F0 SVG asset pipeline;
it remains raster artwork, not a newly traced vector. A dark-theme variant brightens
the charcoal wordmark while preserving the red mark. Re-run `npm run logo` after
replacing the source logo files.

## Environment

Only this public frontend setting is used:

```env
VITE_API_BASE_URL=http://localhost:8787
```

Never put API keys, Supabase keys, passwords, or other secrets in frontend environment
variables.

## Commands

```cmd
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

**Build note:** F0 intentionally does not create `src/main.tsx` or any page files, as
specified in the master PDF. The production build/typecheck becomes runnable after the
subsequent F1–F7 prompts create the application source entry point. Do not add a
placeholder page to F0 just to make this phase appear complete.

## Cloudflare Pages deployment (after application phases)

- Build command: `npm run build`
- Build output directory: `dist`
- Configure SPA fallback so application routes resolve to `index.html`.
- Set `VITE_API_BASE_URL` to the deployed Moraya API base URL.
- Add the deployed Cloudflare Pages origin to the backend `ALLOWED_ORIGINS` secret.

## First Git commit

```cmd
git init
git add .
git commit -m "chore: scaffold Moraya frontend"
```

## Project phase

This archive contains F0 only. Continue with F1 through F8 in the order specified by
`Moraya_Frontend_Master_Prompts_ChatGPT_Updated (1).pdf`.


## Frontend phase progress

- F0: project scaffold, tooling, PWA configuration and supplied logo assets.
- F1: design tokens, global base styles, theme provider, logo components and `cn()` utility.

F1 files are now present under `src/theme/`, `src/components/` and `src/lib/`.
The application entry point is still intentionally deferred to a later phase.


- F2: English/Marathi common translations, translation provider, Indian money/date/time
  formatters, backend enum value lists, debounced values, URL query parameter hook and
  restricted safe local-storage wrappers.

F2 note: `useQueryParams` expects a stable `defaults` object (define it outside the
component or memoize it) so its derived params do not needlessly recalculate.
