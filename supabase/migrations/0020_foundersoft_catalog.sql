-- A new catalog, Founder Soft ('foundersoft'), for the @foundersoft account's founder stories.
-- FounderX ('founderx') belongs to someone else and stays as it is.
-- Run once in the Supabase SQL editor.

-- Every check constraint and function that lists the catalogs learns the new one.
-- They are rewritten from their live definitions (as 0018 did), so no older copy of a function comes back.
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
      and pg_get_constraintdef(c.oid) like '%''founderx''::text%'
      and pg_get_constraintdef(c.oid) not like '%''foundersoft''%'
  loop
    v_def := replace(r.def, '''founderx''::text', '''founderx''::text, ''foundersoft''::text');
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, v_def);
    raise notice 'constraint %.% now allows foundersoft', r.tbl, r.conname;
  end loop;

  for r in
    select p.oid::regprocedure as fn, pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and pg_get_functiondef(p.oid) like '%''rihan'', ''founderx''%'
      and pg_get_functiondef(p.oid) not like '%''foundersoft''%'
  loop
    v_def := replace(r.def, '''rihan'', ''founderx''', '''rihan'', ''founderx'', ''foundersoft''');
    v_def := replace(v_def, 'rihan or founderx', 'rihan, founderx or foundersoft');
    execute v_def;
    raise notice 'function % now knows foundersoft', r.fn;
  end loop;
end $$;

-- Check afterwards: both lists should be empty.
--   select conrelid::regclass, conname from pg_constraint
--     where contype = 'c' and pg_get_constraintdef(oid) like '%''founderx''%' and pg_get_constraintdef(oid) not like '%''foundersoft''%';
--   select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
--     and pg_get_functiondef(oid) like '%''founderx''%' and pg_get_functiondef(oid) not like '%''foundersoft''%';
