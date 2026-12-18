# Public leads endpoint (website task T14)

The website form on morayalandsurveyors.com saves enquiries with one public endpoint.
The browser calls it directly, so there is **no secret key** in the browser.

## Endpoint

`POST /api/public/leads` (JSON). No sign-in. Mounted in `src/routes.ts` above `requireAuth`.

| Field | Rule |
|---|---|
| name | required, 2 to 80 characters |
| phone | required, Indian mobile. `+91`, `91`, `0`, spaces and dashes are accepted. Stored as `+91XXXXXXXXXX` |
| email | optional, valid, 120 characters max |
| company | optional, 120 characters max |
| service | required: one of the 10 service slugs, or `other` |
| location | required, 2 to 120 characters |
| message | optional, 2000 characters max |
| sourcePage | optional, 200 characters max |
| utm | optional: `source`, `medium`, `campaign`, 80 characters each |
| website | honeypot, must be empty |
| turnstileToken | required only when `TURNSTILE_SECRET_KEY` is set |

Empty strings count as "not given" for the optional fields.

Success: `201 { data: { id } }`.
Errors use the usual shape `{ error: { code, message, fieldErrors?, requestId } }`:
`422 VALIDATION_ERROR` (with `fieldErrors`), `403 FORBIDDEN`, `429 RATE_LIMITED`,
`400 BAD_REQUEST` (body is not JSON), `503 SERVICE_UNAVAILABLE` (Turnstile enabled but Cloudflare cannot be reached).

## Protection (in this order)

1. **Origin check.** Only `https://morayalandsurveyors.com` is accepted (plus `http://localhost:5173` when `ENVIRONMENT` is not `production`). A missing or other Origin gets `403`.
2. **Rate limit.** 5 requests per 60 seconds per IP, binding `LEAD_IP_LIMITER` (namespace ids 1003 default, 2003 production). Without the binding (local dev, tests) a per-instance memory window is used. The IP is read from `CF-Connecting-IP` only.
3. **Honeypot.** If `website` is filled, the API answers `201` with a random id and saves nothing.
4. **Validation** (zod).
5. **Turnstile** (optional). If `TURNSTILE_SECRET_KEY` is set, `turnstileToken` is required and is verified with Cloudflare before saving. If the check cannot run, nothing is saved (fails closed).

Honest limits: the `Origin` header can be faked by a script outside a browser. The real defences are the rate limit, the honeypot and Turnstile. Rows are saved with status `new`; mark junk rows `spam` in Supabase.

## Data

Table `public.website_leads` (SQL file `moraya-sql/27_website_leads.sql`, same as migration `20261220000000_website_leads.sql`). RLS is on with no policies, so only the Worker (service-role key) can read or write it. `ip_hash` is the HMAC-SHA-256 (hex) of the visitor IP using `LEAD_HASH_SECRET`. The raw IP is never stored. If `LEAD_HASH_SECRET` is not set, `ip_hash` stays empty. There is no admin screen yet: read the rows in the Supabase table editor.

## Secrets and settings

| Name | Where | Required |
|---|---|---|
| `LEAD_HASH_SECRET` | `wrangler secret put LEAD_HASH_SECRET --env production` (use a long random value) | recommended |
| `TURNSTILE_SECRET_KEY` | `wrangler secret put TURNSTILE_SECRET_KEY --env production` | optional |
| `LEAD_IP_LIMITER` | binding in `wrangler.toml` (already added) | yes in production |

`ALLOWED_ORIGINS` already contains the website origin, so CORS works with no change.

## Deploy order

1. Run `moraya-sql/27_website_leads.sql` in the Supabase SQL editor (then `99_verify.sql`: 17 tables, RLS on 17).
2. Set the secrets above.
3. `npm run deploy`.
4. Send a test enquiry from the website and check the row in `website_leads`.
