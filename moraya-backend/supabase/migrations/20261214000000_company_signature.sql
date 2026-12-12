-- Task 11: company signature image (shown on invoices and reports).
-- 1) settings gets a 4th key, 'signature' (holds only the file's path, type and time).
-- 2) a private Storage bucket 'company-assets' holds the image file.
-- Safe to run more than once. No existing data is changed.

alter table public.settings drop constraint if exists settings_key_check;

alter table public.settings
  add constraint settings_key_check
  check (key in ('company', 'bank', 'invoice', 'signature'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-assets',
  'company-assets',
  false,
  524288,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
