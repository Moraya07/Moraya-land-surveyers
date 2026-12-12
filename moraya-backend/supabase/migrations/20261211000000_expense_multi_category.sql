-- One expense can have many categories (Task 3).
--
-- Design: add expenses.categories text[] (the new source of truth) and KEEP the
-- old expenses.category column as the "primary" (first) category. A trigger
-- keeps the two in sync, so older code/reports that still read or write the
-- single `category` column keep working.
--
--   insert with only `category`   -> categories = {category}
--   insert/update with categories -> category   = categories[1]
--   update of only `category`     -> categories = {category}
--
-- Safe to run once on an existing database. No data is lost: every existing
-- single-category expense is back-filled as a one-item list.

-- 1) column (nullable first so the back-fill can run)
alter table public.expenses
  add column if not exists categories text[];

-- 2) back-fill: old single category -> list of one
update public.expenses
   set categories = array[category]
 where categories is null
    or cardinality(categories) = 0;

-- 3) rules: at least 1, only valid values, no duplicates
create or replace function public.expense_categories_valid(c text[])
returns boolean
language sql
immutable
as $$
  select c is not null
     and cardinality(c) >= 1
     and c <@ array['TRAVEL','FOOD','TRANSPORT','OTHER']::text[]
     and cardinality(c) = cardinality(array(select distinct unnest(c)));
$$;

alter table public.expenses
  alter column categories set not null;

alter table public.expenses
  drop constraint if exists expenses_categories_valid;

alter table public.expenses
  add constraint expenses_categories_valid
  check (public.expense_categories_valid(categories));

-- 4) keep `category` (primary = first) and `categories` in sync
create or replace function public.expenses_sync_categories()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.categories is null or cardinality(new.categories) = 0 then
      new.categories := array[coalesce(new.category, 'OTHER')];
    end if;
  elsif new.categories is not distinct from old.categories
        and new.category is distinct from old.category then
    -- legacy writer changed only the single category
    new.categories := array[new.category];
  end if;

  new.category := new.categories[1];
  return new;
end;
$$;

drop trigger if exists expenses_sync_categories on public.expenses;

create trigger expenses_sync_categories
  before insert or update on public.expenses
  for each row execute function public.expenses_sync_categories();

-- 5) fast "any of its categories matches" filters
create index if not exists expenses_categories_gin_idx
  on public.expenses using gin (categories);
