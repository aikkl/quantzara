-- A new catalog, FounderQuant ('founderquant'), for the @founderquant account's trader stories.
-- Run once in the Supabase SQL editor.

-- Every check constraint and function that lists the catalogs learns the new one,
-- rewritten from its live definition (as 0018, 0020 and 0021 did).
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
      and pg_get_constraintdef(c.oid) like '%''zerosix''::text%'
      and pg_get_constraintdef(c.oid) not like '%''founderquant''%'
  loop
    v_def := replace(r.def, '''zerosix''::text', '''zerosix''::text, ''founderquant''::text');
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, v_def);
    raise notice 'constraint %.% now allows founderquant', r.tbl, r.conname;
  end loop;

  for r in
    select p.oid::regprocedure as fn, pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and pg_get_functiondef(p.oid) like '%''foundersoft'', ''zerosix''%'
      and pg_get_functiondef(p.oid) not like '%''founderquant''%'
  loop
    v_def := replace(r.def, '''foundersoft'', ''zerosix''', '''foundersoft'', ''zerosix'', ''founderquant''');
    v_def := replace(v_def, 'rihan, founderx, foundersoft or zerosix', 'rihan, founderx, foundersoft, zerosix or founderquant');
    execute v_def;
    raise notice 'function % now knows founderquant', r.fn;
  end loop;
end $$;

-- Check afterwards: both lists should be empty.
--   select conrelid::regclass, conname from pg_constraint
--     where contype = 'c' and pg_get_constraintdef(oid) like '%''zerosix''%' and pg_get_constraintdef(oid) not like '%''founderquant''%';
--   select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
--     and pg_get_functiondef(oid) like '%''zerosix''%' and pg_get_functiondef(oid) not like '%''founderquant''%';
