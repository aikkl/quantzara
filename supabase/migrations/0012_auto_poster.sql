-- Auto post: a distributor picks accounts and a gap in hours. Every gap, a random unclaimed
-- video in their style is claimed and posted to those accounts, then tracked like a manual post.
--
-- Scheduling runs inside Postgres: pg_cron calls auto_post_tick() every 5 minutes, and when
-- something is due it calls the site's /api/auto-post/run with a secret that lives only in
-- app_secrets. The site passes the secret back to the auto_post_* functions below, which are
-- the only way it touches other people's rows (the site itself only has the anon key).

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Schedules
-- ---------------------------------------------------------------------------
create table public.auto_posters (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  enabled boolean not null default false,
  gap_hours int not null default 5 check (gap_hours between 1 and 72),
  account_ids uuid[] not null default '{}',
  next_run_at timestamptz,
  last_run_at timestamptz,
  last_result text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.auto_posters enable row level security;
-- Read-only from the app; changes go through save_auto_poster() so the timing can't be skipped.
create policy "read own auto poster or admin" on public.auto_posters
  for select using (user_id = auth.uid() or public.is_admin());

-- Posts made by the auto poster (shown separately on the Auto post page).
alter table public.publish_jobs add column auto boolean not null default false;
create index publish_jobs_auto_status on public.publish_jobs (status) where auto;

-- ---------------------------------------------------------------------------
-- The distributor's side
-- ---------------------------------------------------------------------------
create or replace function public.save_auto_poster(p_enabled boolean, p_gap_hours int, p_account_ids uuid[])
returns public.auto_posters
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_old auto_posters;
  v_ids uuid[];
  v_next timestamptz;
  v_row auto_posters;
begin
  if v_uid is null or not public.is_approved() then raise exception 'Only approved distributors can auto post.'; end if;
  if p_gap_hours is null or p_gap_hours < 1 or p_gap_hours > 72 then raise exception 'Gap hours must be between 1 and 72.'; end if;

  select coalesce(array_agg(id), '{}') into v_ids from social_accounts where user_id = v_uid and id = any(coalesce(p_account_ids, '{}'));
  if p_enabled and cardinality(v_ids) = 0 then raise exception 'Pick at least one linked account.'; end if;
  if p_enabled and (select content_style from profiles where id = v_uid) is null then raise exception 'Choose a content style first.'; end if;

  select * into v_old from auto_posters where user_id = v_uid;
  if not p_enabled then
    v_next := null;
  elsif v_old.user_id is null or not v_old.enabled then
    v_next := now();                                                          -- first post on the next round
  else
    v_next := greatest(now(), coalesce(v_old.last_run_at, now()) + make_interval(hours => p_gap_hours));
  end if;

  insert into auto_posters (user_id, enabled, gap_hours, account_ids, next_run_at, last_result)
  values (v_uid, p_enabled, p_gap_hours, v_ids, v_next, case when p_enabled then 'Waiting for the first post.' else 'Stopped.' end)
  on conflict (user_id) do update set
    enabled = excluded.enabled, gap_hours = excluded.gap_hours, account_ids = excluded.account_ids,
    next_run_at = excluded.next_run_at, updated_at = now(),
    last_result = case
      when not excluded.enabled then 'Stopped.'
      when not auto_posters.enabled then 'Waiting for the first post.'
      else auto_posters.last_result end
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.save_auto_poster(boolean, int, uuid[]) from public, anon;
grant execute on function public.save_auto_poster(boolean, int, uuid[]) to authenticated;

-- How many videos the auto poster can still pick from (published, in my style, claimed by nobody).
create or replace function public.auto_post_unclaimed_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from videos v
  where public.is_approved() and v.is_published
    and v.category = (select content_style from profiles where id = auth.uid())
    and not exists (select 1 from claims c where c.video_id = v.id);
$$;
revoke all on function public.auto_post_unclaimed_count() from public, anon;
grant execute on function public.auto_post_unclaimed_count() to authenticated;

-- ---------------------------------------------------------------------------
-- The runner's side (site + secret)
-- ---------------------------------------------------------------------------
create table public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;                    -- no policies: functions only
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets (name, value) values
  ('auto_post', encode(extensions.gen_random_bytes(32), 'hex')),
  ('auto_post_url', 'https://quantzara.com/api/auto-post/run')
on conflict (name) do nothing;

create or replace function public.auto_post_auth(p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or not exists (select 1 from app_secrets where name = 'auto_post' and value = p_secret) then
    raise exception 'not allowed' using errcode = '28000';
  end if;
end;
$$;
revoke all on function public.auto_post_auth(text) from public, anon, authenticated;

-- Claims a random unclaimed video for each due schedule and opens one job per chosen account.
create or replace function public.auto_post_claim_due(p_secret text, p_limit int default 3) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s auto_posters;
  v_gap interval;
  v_profile profiles;
  v_video videos;
  v_claim uuid;
  v_jobs jsonb;
  v_out jsonb := '[]'::jsonb;
begin
  perform public.auto_post_auth(p_secret);
  for s in
    select * from auto_posters
    where enabled and next_run_at <= now()
    order by next_run_at
    limit greatest(1, least(coalesce(p_limit, 3), 10))
    for update skip locked
  loop
    v_gap := make_interval(hours => s.gap_hours);
    select * into v_profile from profiles where id = s.user_id;

    if v_profile.role <> 'admin' and v_profile.status <> 'approved' then
      update auto_posters set enabled = false, next_run_at = null, updated_at = now(),
        last_result = 'Stopped: your account is no longer approved.' where user_id = s.user_id;
      continue;
    end if;
    if v_profile.content_style is null then
      update auto_posters set next_run_at = now() + v_gap, updated_at = now(),
        last_result = 'Skipped: choose a content style first.' where user_id = s.user_id;
      continue;
    end if;
    if not exists (select 1 from social_accounts a where a.user_id = s.user_id and a.id = any(s.account_ids)) then
      update auto_posters set next_run_at = now() + v_gap, updated_at = now(),
        last_result = 'Skipped: none of the chosen accounts are linked any more.' where user_id = s.user_id;
      continue;
    end if;

    v_video := null;
    select * into v_video from videos v
    where v.is_published and v.category = v_profile.content_style
      and not exists (select 1 from claims c where c.video_id = v.id)
    order by random() limit 1;
    if v_video.id is null then
      update auto_posters set next_run_at = now() + v_gap, updated_at = now(),
        last_result = 'Skipped: no unclaimed videos left in your style. Trying again next round.' where user_id = s.user_id;
      continue;
    end if;

    v_claim := null;
    insert into claims (video_id, distributor_id) values (v_video.id, s.user_id)
    on conflict (video_id, distributor_id) do nothing returning id into v_claim;
    if v_claim is null then continue; end if;                                -- claimed a moment ago: try next round

    with ins as (
      insert into publish_jobs (user_id, claim_id, video_id, platform, account_id, auto)
      select s.user_id, v_claim, v_video.id, a.platform, a.id, true
      from social_accounts a where a.user_id = s.user_id and a.id = any(s.account_ids)
      returning id, account_id
    )
    select jsonb_agg(jsonb_build_object('job_id', ins.id, 'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    into v_jobs from ins join social_accounts a on a.id = ins.account_id;

    update auto_posters set last_run_at = now(), next_run_at = now() + v_gap, updated_at = now(),
      last_result = format('Posting "%s"…', v_video.title) where user_id = s.user_id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'user_id', s.user_id, 'claim_id', v_claim, 'jobs', v_jobs,
      'video', jsonb_build_object('id', v_video.id, 'title', v_video.title, 'caption', v_video.caption,
                                  'hashtags', v_video.hashtags, 'category', v_video.category, 'video_path', v_video.video_path)
    ));
  end loop;
  return v_out;
end;
$$;

-- Auto jobs the platforms are still processing (anything stuck for 20 minutes is failed first).
create or replace function public.auto_post_processing(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.auto_post_auth(p_secret);
  with stuck as (
    update publish_jobs set status = 'error', error = 'The platform took too long to process the video.', updated_at = now()
    where auto and status in ('uploading', 'processing', 'publishing') and created_at < now() - interval '20 minutes'
    returning user_id
  )
  update auto_posters set last_result = 'Last post failed: the platform took too long to process the video.', updated_at = now()
  where user_id in (select user_id from stuck);

  return coalesce((
    select jsonb_agg(jsonb_build_object('job_id', j.id, 'external_ref', j.external_ref, 'caption', j.caption,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    from publish_jobs j join social_accounts a on a.id = j.account_id
    where j.auto and j.status = 'processing' and j.external_ref is not null
  ), '[]'::jsonb);
end;
$$;

-- Records a job's progress. A finished post is tracked like a manual one: claim marked posted, link added for review.
create or replace function public.auto_post_update_job(
  p_secret text, p_job_id uuid, p_status text, p_external_ref text, p_result_url text, p_error text, p_caption text
) returns void
language plpgsql security definer set search_path = public as $$
declare j publish_jobs;
begin
  perform public.auto_post_auth(p_secret);
  update publish_jobs set
    status = coalesce(p_status, status), external_ref = coalesce(p_external_ref, external_ref),
    result_url = coalesce(p_result_url, result_url), error = coalesce(left(p_error, 300), error),
    caption = coalesce(p_caption, caption), updated_at = now()
  where id = p_job_id and auto
  returning * into j;
  if j.id is null then raise exception 'auto post job not found'; end if;

  if p_status = 'done' and p_result_url is not null then
    update claims set posted_at = now() where id = j.claim_id and posted_at is null;
    update claims set downloaded_at = now() where id = j.claim_id and downloaded_at is null;
    insert into posts (claim_id, video_id, distributor_id, platform, url, views)
    values (j.claim_id, j.video_id, j.user_id, j.platform, p_result_url, 0);
    update auto_posters set last_result = format('Posted to %s: %s', case j.platform when 'x' then 'X' else 'Instagram' end, p_result_url),
      updated_at = now() where user_id = j.user_id;
  elsif p_status = 'error' then
    update auto_posters set last_result = 'Last post failed: ' || coalesce(left(p_error, 200), 'unknown error'), updated_at = now()
    where user_id = j.user_id;
  end if;
end;
$$;

-- Saves a refreshed (already encrypted) token.
create or replace function public.auto_post_save_token(
  p_secret text, p_account_id uuid, p_token_enc text, p_refresh_enc text, p_expires_at timestamptz
) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.auto_post_auth(p_secret);
  update social_accounts set token_enc = p_token_enc, refresh_enc = p_refresh_enc, expires_at = p_expires_at, updated_at = now()
  where id = p_account_id;
end;
$$;

grant execute on function public.auto_post_claim_due(text, int) to anon, authenticated;
grant execute on function public.auto_post_processing(text) to anon, authenticated;
grant execute on function public.auto_post_update_job(text, uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function public.auto_post_save_token(text, uuid, text, text, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The timer
-- ---------------------------------------------------------------------------
create or replace function public.auto_post_tick() returns void
language plpgsql security definer set search_path = public as $$
declare v_secret text; v_url text;
begin
  if not exists (select 1 from auto_posters where enabled and next_run_at <= now())
     and not exists (select 1 from publish_jobs where auto and status = 'processing') then
    return;
  end if;
  select value into v_secret from app_secrets where name = 'auto_post';
  select value into v_url from app_secrets where name = 'auto_post_url';
  perform net.http_post(
    url := v_url, body := '{}'::jsonb, timeout_milliseconds := 60000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-auto-post-secret', v_secret)
  );
end;
$$;
revoke all on function public.auto_post_tick() from public, anon, authenticated;

select cron.schedule('auto-post-tick', '*/5 * * * *', 'select public.auto_post_tick()');
