-- 09_settings_and_audit.sql

create table public.settings (
  key         text primary key check (key in ('company', 'bank', 'invoice')),
  value       jsonb not null default '{}'::jsonb,
  updated_by  uuid references public.employees (id),
  updated_at  timestamptz not null default now()
);

create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.employees (id),
  action       text not null,
  entity_type  text not null,
  entity_id    text not null,
  summary      text not null,
  old_value    jsonb,
  new_value    jsonb,
  reason       text,
  created_at   timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_action_idx on public.audit_logs (action);

-- Immutable: no UPDATE or DELETE.
create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.block_audit_changes();
