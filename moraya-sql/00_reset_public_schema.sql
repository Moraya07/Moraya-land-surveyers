-- 00_reset_public_schema.sql  (ONLY if an older Moraya schema is already in this Supabase project)
--
-- DELETES every table, view, function, sequence and custom type in the `public` schema,
-- including ALL DATA in them. It does NOT touch Supabase's own schemas (auth, storage, ...),
-- so your Auth users stay. Objects that belong to extensions are skipped.
--
-- Safety switch: change 'NO' to 'YES' below, then run. Then run 01 ... 13 as normal.
-- If you have old data you still want, export it first (Table Editor -> Export, or pg_dump).
--
-- After running, delete the old Auth users you no longer want (Authentication -> Users),
-- because file 14 links the Main Admin to an Auth user by email.

do $$
declare
  v_confirm text := 'NO';   -- <<< change to 'YES' to allow the reset
  r record;
begin
  if v_confirm <> 'YES' then
    raise exception 'Reset not confirmed. Edit v_confirm to YES in this file to proceed.';
  end if;

  -- views and materialized views
  for r in
    select c.relname, c.relkind
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('v', 'm')
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop %s if exists public.%I cascade',
                   case r.relkind when 'm' then 'materialized view' else 'view' end, r.relname);
  end loop;

  -- tables (cascade removes their triggers, indexes, constraints, policies)
  for r in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop table if exists public.%I cascade', r.relname);
  end loop;

  -- functions and procedures (this also drops any trigger on auth.users that used them)
  for r in
    select p.oid::regprocedure as sig, p.prokind
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind in ('f', 'p')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('drop %s if exists %s cascade',
                   case r.prokind when 'p' then 'procedure' else 'function' end, r.sig);
  end loop;

  -- standalone sequences
  for r in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'S'
  loop
    execute format('drop sequence if exists public.%I cascade', r.relname);
  end loop;

  -- custom types (enums etc.)
  for r in
    select t.typname
      from pg_type t join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public' and t.typtype in ('e', 'd', 'c')
       and not exists (select 1 from pg_class c where c.reltype = t.oid)
       and not exists (select 1 from pg_depend d where d.objid = t.oid and d.deptype = 'e')
  loop
    execute format('drop type if exists public.%I cascade', r.typname);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
