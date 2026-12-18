-- 27_website_leads.sql  (website task T14)
-- Enquiries from the public website form. Only the Worker (service-role key) writes here.
-- RLS is on with NO policies, so the browser, anon and authenticated roles can read and write nothing.
-- ip_hash is an HMAC of the visitor IP (secret LEAD_HASH_SECRET). The raw IP is never stored.
-- Safe to re-run. Run BEFORE deploying the backend.

create table if not exists public.website_leads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  phone       text not null,
  email       text,
  company     text,
  service     text not null,
  location    text not null,
  message     text,
  source_page text,
  utm         jsonb,
  ip_hash     text,
  status      text not null default 'new' check (status in ('new','contacted','closed','spam')),
  created_at  timestamptz not null default now()
);

create index if not exists website_leads_created_at_idx on public.website_leads (created_at desc);

alter table public.website_leads enable row level security;
revoke all on public.website_leads from anon, authenticated;
grant all on public.website_leads to service_role;

notify pgrst, 'reload schema';
