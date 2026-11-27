-- 10_doc_numbers.sql
-- next_doc_no('WE', 2026) -> 'WE-2026-00001'. Atomic, one counter per (prefix, year).

create table if not exists public.doc_counters (
  prefix   text    not null,
  year     integer not null,
  last_no  integer not null default 0,
  primary key (prefix, year)
);

create or replace function public.next_doc_no(p_prefix text, p_year integer)
returns text
language plpgsql
as $$
declare
  v_no integer;
begin
  if p_prefix is null or p_prefix !~ '^[A-Z]{2,6}$' then
    raise exception 'VALIDATION_ERROR: Invalid document prefix.';
  end if;

  insert into public.doc_counters as c (prefix, year, last_no)
  values (p_prefix, p_year, 1)
  on conflict (prefix, year)
  do update set last_no = c.last_no + 1
  returning c.last_no into v_no;

  return p_prefix || '-' || p_year::text || '-' || lpad(v_no::text, 5, '0');
end;
$$;
