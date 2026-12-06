-- TikTok as a linked account and a place to post (alongside Instagram and X).
-- Only the lists of allowed platforms change; no rows are touched.

-- Drop the old "platform" / "via" checks whatever they were named, then add them back with TikTok.
do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.social_accounts'::regclass, 'public.publish_jobs'::regclass)
      and pg_get_constraintdef(oid) ~ '\m(platform|via)\M'
      and pg_get_constraintdef(oid) ~ 'instagram'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.social_accounts
  add constraint social_accounts_platform_check check (platform in ('instagram', 'x', 'tiktok')),
  add constraint social_accounts_via_check check (via in ('instagram', 'facebook', 'x', 'tiktok'));

alter table public.publish_jobs
  add constraint publish_jobs_platform_check check (platform in ('instagram', 'x', 'tiktok'));
