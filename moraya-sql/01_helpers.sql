-- 01_helpers.sql
-- Shared helper functions. Safe to re-run.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Audit rows are immutable (spec: "Audit rows are immutable").
create or replace function public.block_audit_changes()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs rows cannot be changed or deleted';
end;
$$;
