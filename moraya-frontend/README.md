# Moraya Land Surveyors

Moraya is a Progressive Web App for employee, site, daily work, expense, income,
salary, invoice and reporting workflows. The repository contains the React/Vite
frontend, the Cloudflare Workers/Hono API and the SQL schema.

## Repository structure

```text
Moraya-land-surveyers-main/
├── idea/                 Product and workflow specifications
├── moraya-frontend/      React 18, TypeScript, Vite and PWA
├── moraya-backend/       Cloudflare Workers, Hono and Supabase API
└── moraya-sql/           PostgreSQL schema and verification scripts
```

## Requirements

- Node.js 20 LTS or newer
- npm
- A Supabase project for local backend execution
- Cloudflare account for deployment

## 1. Configure and start the backend

Open a terminal in `moraya-backend`:

```cmd
cd moraya-backend
npm install
copy .dev.vars.example .dev.vars
```

Edit `.dev.vars` and enter the actual Supabase values and cryptographic keys.
Keep `.dev.vars` private; never commit it or copy its values into the frontend.

The local API is configured for `http://localhost:8787`, and the frontend
development origin is `http://localhost:5173`. The backend's local
`ALLOWED_ORIGINS` setting must include `http://localhost:5173`.

Start the API:

```cmd
npm run dev
```

The health endpoint is:

```text
http://localhost:8787/api/health
```

## 2. Configure and start the frontend

Open a second terminal in `moraya-frontend`:

```cmd
cd moraya-frontend
npm install
copy .env.example .env
```

The `.env` file should contain:

```env
VITE_API_BASE_URL=http://localhost:8787
```

This is a public API base URL, not a secret. Do not add Supabase keys, service-role
keys, passwords or other secrets to frontend environment variables.

Run the frontend checks and development server:

```cmd
npm run typecheck
npm run lint
npm run test
npm run dev
```

Open `http://localhost:5173`.

For a production build:

```cmd
npm run build
npm run preview
```

## 3. SQL setup

Use the scripts in `moraya-sql/README.md` and follow their stated execution order.
Review the reset script carefully before running it against any database. Do not
run destructive reset scripts against a database containing production data.

## 4. Deployment

### Frontend — Cloudflare Pages

- Build command: `npm run build`
- Build output directory: `dist`
- Configure SPA fallback to `index.html`.
- Set `VITE_API_BASE_URL` to the deployed API base URL.
- Add the deployed Pages origin to the backend `ALLOWED_ORIGINS` configuration.

### Backend — Cloudflare Workers

Use the backend `wrangler.toml` environments and the deployment commands in
`moraya-backend/README.md`. Set Supabase and cryptographic values as Worker secrets,
not as committed variables.

## Security notes

- The browser communicates only with the Moraya API; it must not connect directly
  to Supabase.
- Keep service-role keys and all backend secrets inside Worker environment secrets.
- Do not commit `.env`, `.dev.vars`, credentials or production data.
- Financial amounts are represented as integer paise in API requests and responses.


## Production build note

`VITE_API_BASE_URL` must be set when building for production. Without it the
app shows a clear "not connected to its server" error instead of calling `/api`
on the static host.
## Public website (landing page)

The public website lives in the same project, in `src/site/`. It is prerendered
to static HTML at build time, so search engines read the full text.

- `/`, `/privacy`, `/terms` are the website. Everything else is the work app.
- `src/main.tsx` picks the program: website bundle for public pages, app bundle
  for the rest. An installed app (standalone window) opens `/` as the app.
- All words and facts are in `src/site/content/*.ts`. Change them there.
- `npm run build` = typecheck, browser build, then `npm run prerender`
  (server build in `dist-ssr/`, then `scripts/prerender.mjs` writes the HTML,
  meta tags, JSON-LD and `sitemap.xml`).
- The enquiry form posts to `VITE_API_BASE_URL + /api/public/leads`
  (backend task T14 in the master prompt). Until that endpoint exists the form
  shows the "call or WhatsApp" message.
- Images/video: `public/images`, `public/video`. They are not precached by the PWA.
