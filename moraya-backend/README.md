# Moraya API

Backend API for Moraya Land Surveyors. The runtime is Cloudflare Workers,
the HTTP framework is Hono, and Supabase provides authentication, PostgreSQL
and storage.

## Requirements

- Node.js 20 or newer
- npm (included with Node.js)
- A Supabase project
- A Cloudflare account for deployment

## 1. Install the project

Open a terminal in the project directory and run:

```bash
npm install

## Public website leads (T14)

`POST /api/public/leads` is the only endpoint that needs no sign-in. It saves enquiries from the
website form into `website_leads`. Run `moraya-sql/27_website_leads.sql` before deploying, and set
the secret `LEAD_HASH_SECRET` (and optionally `TURNSTILE_SECRET_KEY`) with `wrangler secret put`.
Fields, protection and limits are in `docs/PUBLIC_LEADS.md`.
