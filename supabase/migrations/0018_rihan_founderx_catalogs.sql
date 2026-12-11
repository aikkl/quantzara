-- Two new catalogs, RIHAN ('rihan') and FounderX ('founderx'), shown above the others.
-- The four original catalogs Futures Four ('anime'), Pro Desk ('pro'), Trader Stories ('traders') and
-- TradeZara ('tradezara') stay for the accounts that exist when this runs, and are hidden from newer accounts.
-- Run once in the Supabase SQL editor.

-- 1) Every check constraint and function that lists the styles learns the two new ones.
--    They are rewritten from their live definitions, so no older copy of a function comes back.
do $$
declare
  r record;
  v_def text;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, pg_get_constraintdef(c.oid) as def
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public' and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%''tradezara''::text%'
      and pg_get_constraintdef(c.oid) not like '%''founderx''%'
  loop
    v_def := replace(r.def, '''tradezara''::text', '''tradezara''::text, ''rihan''::text, ''founderx''::text');
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, v_def);
    raise notice 'constraint %.% now allows rihan and founderx', r.tbl, r.conname;
  end loop;

  for r in
    select p.oid::regprocedure as fn, pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and pg_get_functiondef(p.oid) like '%''traders'', ''tradezara''%'
      and pg_get_functiondef(p.oid) not like '%''founderx''%'
  loop
    v_def := replace(r.def, '''traders'', ''tradezara''', '''traders'', ''tradezara'', ''rihan'', ''founderx''');
    v_def := replace(v_def, 'traders or tradezara', 'traders, tradezara, rihan or founderx');
    execute v_def;
    raise notice 'function % now knows rihan and founderx', r.fn;
  end loop;
end $$;

-- 2) Who still sees the four original catalogs: every account that exists now. New accounts start without them.
alter table public.profiles add column if not exists legacy_catalogs boolean not null default false;
update public.profiles set legacy_catalogs = true where not legacy_catalogs;

-- 3) Distributors cannot give themselves the old catalogs back, or lock into one they cannot see.
--    Admins can still change both, for example to assign an old catalog to a newer account.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null for the SQL editor / service role; RLS already blocks anonymous updates.
  if auth.uid() is null then return new; end if;
  if not public.is_admin() then
    if new.role is distinct from old.role or new.status is distinct from old.status then
      raise exception 'Only admins can change role or status';
    end if;
    if new.legacy_catalogs is distinct from old.legacy_catalogs then
      raise exception 'Only admins can change which catalogs an account sees';
    end if;
    if new.content_style is distinct from old.content_style and not new.legacy_catalogs
       and new.content_style in ('anime', 'pro', 'traders', 'tradezara') then
      raise exception 'That style is not open to new accounts';
    end if;
  end if;
  return new;
end;
$$;

-- Check afterwards: both lists should be empty.
--   select conrelid::regclass, conname from pg_constraint
--     where contype = 'c' and pg_get_constraintdef(oid) like '%''tradezara''%' and pg_get_constraintdef(oid) not like '%''founderx''%';
--   select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
--     and pg_get_functiondef(oid) like '%''tradezara''%' and pg_get_functiondef(oid) not like '%''founderx''%';
