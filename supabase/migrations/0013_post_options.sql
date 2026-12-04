-- Post options: Instagram as a Reel and/or a Story, Reels in or out of the feed, and for the
-- auto poster a caption style, posting hours and a random shift on each gap.

-- ---------------------------------------------------------------------------
-- Jobs remember what kind of post they are
-- ---------------------------------------------------------------------------
alter table public.publish_jobs
  add column kind text not null default 'reel' check (kind in ('reel', 'story', 'post')),
  add column share_to_feed boolean not null default true;
update public.publish_jobs set kind = 'post' where platform = 'x';

-- ---------------------------------------------------------------------------
-- Auto poster options
-- ---------------------------------------------------------------------------
alter table public.auto_posters
  add column ig_kinds text[] not null default '{reel}'
    check (cardinality(ig_kinds) between 1 and 2 and ig_kinds <@ array['reel', 'story']),
  add column share_to_feed boolean not null default true,
  add column caption_style text not null default 'full' check (caption_style in ('full', 'caption', 'tags', 'random')),
  add column hours_start int check (hours_start between 0 and 23),   -- posting hours, local time; null = any time
  add column hours_end int check (hours_end between 0 and 23),       -- end hour is exclusive; may wrap past midnight
  add column timezone text not null default 'UTC',
  add column jitter_minutes int not null default 0 check (jitter_minutes between 0 and 120);

-- p_at when it falls inside the posting hours, otherwise the next time the hours open.
create or replace function public.auto_post_in_window(p_at timestamptz, p_tz text, p_start int, p_end int) returns timestamptz
language plpgsql stable as $$
declare v_local timestamp; h int; v_open timestamp;
begin
  if p_start is null or p_end is null or p_start = p_end then return p_at; end if;
  v_local := p_at at time zone p_tz;
  h := extract(hour from v_local)::int;
  if (p_start < p_end and h >= p_start and h < p_end) or (p_start > p_end and (h >= p_start or h < p_end)) then
    return p_at;
  end if;
  v_open := date_trunc('day', v_local) + make_interval(hours => p_start);
  if v_open <= v_local then v_open := v_open + interval '1 day'; end if;
  return v_open at time zone p_tz;
end;
$$;

-- When the next post is due: one gap from p_from, shifted by up to ±jitter (never more than half the gap), inside posting hours.
create or replace function public.auto_post_next(s public.auto_posters, p_from timestamptz) returns timestamptz
language sql volatile as $$
  select public.auto_post_in_window(
    p_from + make_interval(hours => s.gap_hours)
      + make_interval(mins => round((random() * 2 - 1) * least(s.jitter_minutes, s.gap_hours * 30))::int),
    s.timezone, s.hours_start, s.hours_end);
$$;

drop function if exists public.save_auto_poster(boolean, int, uuid[]);

create or replace function public.save_auto_poster(
  p_enabled boolean, p_gap_hours int, p_account_ids uuid[],
  p_ig_kinds text[] default '{reel}', p_share_to_feed boolean default true, p_caption_style text default 'full',
  p_hours_start int default null, p_hours_end int default null, p_timezone text default 'UTC', p_jitter_minutes int default 0
)
returns public.auto_posters
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_old auto_posters;
  v_ids uuid[];
  v_kinds text[];
  v_tz text := coalesce(nullif(p_timezone, ''), 'UTC');
  v_row auto_posters;
begin
  if v_uid is null or not public.is_approved() then raise exception 'Only approved distributors can auto post.'; end if;
  if p_gap_hours is null or p_gap_hours < 1 or p_gap_hours > 72 then raise exception 'Gap hours must be between 1 and 72.'; end if;
  if p_caption_style not in ('full', 'caption', 'tags', 'random') then raise exception 'Unknown caption style.'; end if;
  if (p_hours_start is null) <> (p_hours_end is null) or p_hours_start not between 0 and 23 or p_hours_end not between 0 and 23 then
    raise exception 'Posting hours must be whole hours between 0 and 23.';
  end if;
  if coalesce(p_jitter_minutes, 0) not between 0 and 120 then raise exception 'The random shift must be 0 to 120 minutes.'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'UTC'; end if;

  select coalesce(array_agg(distinct k order by k), '{}') into v_kinds from unnest(coalesce(p_ig_kinds, '{}')) k where k in ('reel', 'story');
  if cardinality(v_kinds) = 0 then v_kinds := '{reel}'; end if;

  select coalesce(array_agg(id), '{}') into v_ids from social_accounts where user_id = v_uid and id = any(coalesce(p_account_ids, '{}'));
  if p_enabled and cardinality(v_ids) = 0 then raise exception 'Pick at least one linked account.'; end if;
  if p_enabled and (select content_style from profiles where id = v_uid) is null then raise exception 'Choose a content style first.'; end if;

  select * into v_old from auto_posters where user_id = v_uid;

  insert into auto_posters (user_id, enabled, gap_hours, account_ids, ig_kinds, share_to_feed, caption_style,
                            hours_start, hours_end, timezone, jitter_minutes, last_result)
  values (v_uid, p_enabled, p_gap_hours, v_ids, v_kinds, coalesce(p_share_to_feed, true), p_caption_style,
          p_hours_start, p_hours_end, v_tz, coalesce(p_jitter_minutes, 0),
          case when p_enabled then 'Waiting for the first post.' else 'Stopped.' end)
  on conflict (user_id) do update set
    enabled = excluded.enabled, gap_hours = excluded.gap_hours, account_ids = excluded.account_ids,
    ig_kinds = excluded.ig_kinds, share_to_feed = excluded.share_to_feed, caption_style = excluded.caption_style,
    hours_start = excluded.hours_start, hours_end = excluded.hours_end, timezone = excluded.timezone,
    jitter_minutes = excluded.jitter_minutes, updated_at = now(),
    last_result = case
      when not excluded.enabled then 'Stopped.'
      when not auto_posters.enabled then 'Waiting for the first post.'
      else auto_posters.last_result end
  returning * into v_row;

  -- First post as soon as posting hours allow; after that, one gap after the last post.
  update auto_posters set next_run_at = case
      when not p_enabled then null
      when v_old.user_id is null or not v_old.enabled or v_old.last_run_at is null
        then public.auto_post_in_window(now(), v_row.timezone, v_row.hours_start, v_row.hours_end)
      else public.auto_post_in_window(greatest(now(), v_old.last_run_at + make_interval(hours => p_gap_hours)),
                                      v_row.timezone, v_row.hours_start, v_row.hours_end)
    end
  where user_id = v_uid
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.save_auto_poster(boolean, int, uuid[], text[], boolean, text, int, int, text, int) from public, anon;
grant execute on function public.save_auto_poster(boolean, int, uuid[], text[], boolean, text, int, int, text, int) to authenticated;

-- Same as before, plus: waits for posting hours, one job per Instagram kind, random shift on the next gap.
create or replace function public.auto_post_claim_due(p_secret text, p_limit int default 3) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s auto_posters;
  v_gap interval;
  v_open timestamptz;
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

    v_open := public.auto_post_in_window(now(), s.timezone, s.hours_start, s.hours_end);
    if v_open > now() then
      update auto_posters set next_run_at = v_open, updated_at = now() where user_id = s.user_id;
      continue;
    end if;

    if v_profile.content_style is null then
      update auto_posters set next_run_at = public.auto_post_next(s, now()), updated_at = now(),
        last_result = 'Skipped: choose a content style first.' where user_id = s.user_id;
      continue;
    end if;
    if not exists (select 1 from social_accounts a where a.user_id = s.user_id and a.id = any(s.account_ids)) then
      update auto_posters set next_run_at = public.auto_post_next(s, now()), updated_at = now(),
        last_result = 'Skipped: none of the chosen accounts are linked any more.' where user_id = s.user_id;
      continue;
    end if;

    v_video := null;
    select * into v_video from videos v
    where v.is_published and v.category = v_profile.content_style
      and not exists (select 1 from claims c where c.video_id = v.id)
    order by random() limit 1;
    if v_video.id is null then
      update auto_posters set next_run_at = public.auto_post_next(s, now()), updated_at = now(),
        last_result = 'Skipped: no unclaimed videos left in your style. Trying again next round.' where user_id = s.user_id;
      continue;
    end if;

    v_claim := null;
    insert into claims (video_id, distributor_id) values (v_video.id, s.user_id)
    on conflict (video_id, distributor_id) do nothing returning id into v_claim;
    if v_claim is null then continue; end if;

    with targets as (
      select a.id as account_id, a.platform, k.kind
      from social_accounts a
      cross join lateral (
        select unnest(case when a.platform = 'x' then array['post'] else s.ig_kinds end) as kind
      ) k
      where a.user_id = s.user_id and a.id = any(s.account_ids)
    ), ins as (
      insert into publish_jobs (user_id, claim_id, video_id, platform, account_id, auto, kind, share_to_feed)
      select s.user_id, v_claim, v_video.id, t.platform, t.account_id, true, t.kind, s.share_to_feed from targets t
      returning id, account_id, kind, share_to_feed
    )
    select jsonb_agg(jsonb_build_object('job_id', ins.id, 'kind', ins.kind, 'share_to_feed', ins.share_to_feed,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    into v_jobs from ins join social_accounts a on a.id = ins.account_id;

    update auto_posters set last_run_at = now(), next_run_at = public.auto_post_next(s, now()), updated_at = now(),
      last_result = format('Posting "%s"…', v_video.title) where user_id = s.user_id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'user_id', s.user_id, 'claim_id', v_claim, 'jobs', v_jobs, 'caption_style', s.caption_style,
      'video', jsonb_build_object('id', v_video.id, 'title', v_video.title, 'caption', v_video.caption,
                                  'hashtags', v_video.hashtags, 'category', v_video.category, 'video_path', v_video.video_path)
    ));
  end loop;
  return v_out;
end;
$$;

-- Same as before, plus each job's kind.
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
    select jsonb_agg(jsonb_build_object('job_id', j.id, 'external_ref', j.external_ref, 'caption', j.caption, 'kind', j.kind,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    from publish_jobs j join social_accounts a on a.id = j.account_id
    where j.auto and j.status = 'processing' and j.external_ref is not null
  ), '[]'::jsonb);
end;
$$;

-- Same as before; the latest line now says Story when it was one.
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
    update auto_posters set last_result = format('Posted to %s: %s',
        case when j.platform = 'x' then 'X' when j.kind = 'story' then 'Instagram Stories' else 'Instagram Reels' end, p_result_url),
      updated_at = now() where user_id = j.user_id;
  elsif p_status = 'error' then
    update auto_posters set last_result = 'Last post failed: ' || coalesce(left(p_error, 200), 'unknown error'), updated_at = now()
    where user_id = j.user_id;
  end if;
end;
$$;
