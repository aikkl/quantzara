-- Accounts assigned to a catalog, an auto poster per catalog, and admins working every catalog
-- without picking a style.
--
-- * A linked account can be assigned to one catalog (Futures Four, Pro Desk, ...). An assigned account
--   only shows (and only posts) in that catalog. Unassigned accounts show everywhere, as before.
-- * auto_posters is now one schedule per user per catalog. Distributors only have their own style;
--   admins can run one in every catalog at once.
-- * Admins can claim any video, in any catalog.

-- ---------------------------------------------------------------------------
-- Accounts belong to a catalog
-- ---------------------------------------------------------------------------
alter table public.social_accounts
  add column if not exists category text check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara'));

-- ---------------------------------------------------------------------------
-- Admins claim anything; distributors claim in their style
-- ---------------------------------------------------------------------------
drop policy if exists "approved distributors claim in their style" on public.claims;
create policy "claim in your style, admins claim anything" on public.claims
  for insert with check (
    distributor_id = auth.uid()
    and public.is_approved()
    and exists (
      select 1 from public.videos v
      where v.id = video_id and (public.is_admin() or (v.is_published and v.category = public.my_style()))
    )
  );

-- ---------------------------------------------------------------------------
-- One auto poster per user per catalog
-- ---------------------------------------------------------------------------
alter table public.auto_posters add column if not exists category text
  check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara'));
update public.auto_posters a set category = p.content_style from public.profiles p where p.id = a.user_id and a.category is null;
delete from public.auto_posters where category is null;                    -- schedules with no style could never post
alter table public.auto_posters alter column category set not null;
alter table public.auto_posters drop constraint if exists auto_posters_pkey;
alter table public.auto_posters add primary key (user_id, category);

-- Accounts one schedule may post to: the user's own, unassigned or assigned to that catalog.
create or replace function public.auto_post_accounts_ok(p_user uuid, p_category text, p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from social_accounts
  where user_id = p_user and id = any(coalesce(p_ids, '{}')) and (category is null or category = p_category);
$$;
revoke all on function public.auto_post_accounts_ok(uuid, text, uuid[]) from public, anon, authenticated;

drop function if exists public.save_auto_poster(boolean, int, uuid[], text[], boolean, text, int, int, text, int);

create or replace function public.save_auto_poster(
  p_enabled boolean, p_gap_hours int, p_account_ids uuid[],
  p_ig_kinds text[] default '{reel}', p_share_to_feed boolean default true, p_caption_style text default 'full',
  p_hours_start int default null, p_hours_end int default null, p_timezone text default 'UTC', p_jitter_minutes int default 0,
  p_category text default null
)
returns public.auto_posters
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_style text := (select content_style from profiles where id = auth.uid());
  v_cat text;
  v_old auto_posters;
  v_ids uuid[];
  v_kinds text[];
  v_tz text := coalesce(nullif(p_timezone, ''), 'UTC');
  v_row auto_posters;
begin
  if v_uid is null or not public.is_approved() then raise exception 'Only approved distributors can auto post.'; end if;

  -- Admins pick any catalog; distributors always post their own style.
  if public.is_admin() then
    v_cat := coalesce(p_category, v_style);
    if v_cat is null then raise exception 'Pick a catalog.'; end if;
  else
    if v_style is null then raise exception 'Choose a content style first.'; end if;
    if p_category is not null and p_category <> v_style then raise exception 'You can only auto post your own style.'; end if;
    v_cat := v_style;
  end if;
  if v_cat not in ('anime', 'pro', 'languages', 'traders', 'tradezara') then raise exception 'Unknown catalog.'; end if;

  if p_gap_hours is null or p_gap_hours < 1 or p_gap_hours > 72 then raise exception 'Gap hours must be between 1 and 72.'; end if;
  if p_caption_style not in ('full', 'caption', 'tags', 'random') then raise exception 'Unknown caption style.'; end if;
  if (p_hours_start is null) <> (p_hours_end is null) or p_hours_start not between 0 and 23 or p_hours_end not between 0 and 23 then
    raise exception 'Posting hours must be whole hours between 0 and 23.';
  end if;
  if coalesce(p_jitter_minutes, 0) not between 0 and 120 then raise exception 'The random shift must be 0 to 120 minutes.'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'UTC'; end if;

  select coalesce(array_agg(distinct k order by k), '{}') into v_kinds from unnest(coalesce(p_ig_kinds, '{}')) k where k in ('reel', 'story');
  if cardinality(v_kinds) = 0 then v_kinds := '{reel}'; end if;

  v_ids := public.auto_post_accounts_ok(v_uid, v_cat, p_account_ids);
  if p_enabled and cardinality(v_ids) = 0 then raise exception 'Pick at least one account for this catalog.'; end if;

  select * into v_old from auto_posters where user_id = v_uid and category = v_cat;

  insert into auto_posters (user_id, category, enabled, gap_hours, account_ids, ig_kinds, share_to_feed, caption_style,
                            hours_start, hours_end, timezone, jitter_minutes, last_result)
  values (v_uid, v_cat, p_enabled, p_gap_hours, v_ids, v_kinds, coalesce(p_share_to_feed, true), p_caption_style,
          p_hours_start, p_hours_end, v_tz, coalesce(p_jitter_minutes, 0),
          case when p_enabled then 'Waiting for the first post.' else 'Stopped.' end)
  on conflict (user_id, category) do update set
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
  where user_id = v_uid and category = v_cat
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.save_auto_poster(boolean, int, uuid[], text[], boolean, text, int, int, text, int, text) from public, anon;
grant execute on function public.save_auto_poster(boolean, int, uuid[], text[], boolean, text, int, int, text, int, text) to authenticated;

-- How many videos the auto poster can still pick from in a catalog (admins: any catalog; distributors: their style).
drop function if exists public.auto_post_unclaimed_count();
create or replace function public.auto_post_unclaimed_count(p_category text default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from videos v
  where public.is_approved() and v.is_published
    and v.category = case when public.is_admin() then coalesce(p_category, (select content_style from profiles where id = auth.uid()))
                          else (select content_style from profiles where id = auth.uid()) end
    and not exists (select 1 from claims c where c.video_id = v.id);
$$;
revoke all on function public.auto_post_unclaimed_count(text) from public, anon;
grant execute on function public.auto_post_unclaimed_count(text) to authenticated;

-- Same as before, but per catalog: picks from the schedule's catalog and only posts to accounts allowed there.
create or replace function public.auto_post_claim_due(p_secret text, p_limit int default 3) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s auto_posters;
  v_open timestamptz;
  v_profile profiles;
  v_ids uuid[];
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
    select * into v_profile from profiles where id = s.user_id;

    if v_profile.role <> 'admin' and v_profile.status <> 'approved' then
      update auto_posters set enabled = false, next_run_at = null, updated_at = now(),
        last_result = 'Stopped: your account is no longer approved.' where user_id = s.user_id and category = s.category;
      continue;
    end if;
    if v_profile.role <> 'admin' and v_profile.content_style is distinct from s.category then
      update auto_posters set enabled = false, next_run_at = null, updated_at = now(),
        last_result = 'Stopped: you switched to another style.' where user_id = s.user_id and category = s.category;
      continue;
    end if;

    v_open := public.auto_post_in_window(now(), s.timezone, s.hours_start, s.hours_end);
    if v_open > now() then
      update auto_posters set next_run_at = v_open, updated_at = now() where user_id = s.user_id and category = s.category;
      continue;
    end if;

    v_ids := public.auto_post_accounts_ok(s.user_id, s.category, s.account_ids);
    if cardinality(v_ids) = 0 then
      update auto_posters set next_run_at = public.auto_post_next(s, now()), updated_at = now(),
        last_result = 'Skipped: none of the chosen accounts are linked to this catalog any more.' where user_id = s.user_id and category = s.category;
      continue;
    end if;

    v_video := null;
    select * into v_video from videos v
    where v.is_published and v.category = s.category
      and not exists (select 1 from claims c where c.video_id = v.id)
    order by random() limit 1;
    if v_video.id is null then
      update auto_posters set next_run_at = public.auto_post_next(s, now()), updated_at = now(),
        last_result = 'Skipped: no unclaimed videos left in this catalog. Trying again next round.' where user_id = s.user_id and category = s.category;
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
      where a.id = any(v_ids)
    ), ins as (
      insert into publish_jobs (user_id, claim_id, video_id, platform, account_id, auto, kind, share_to_feed)
      select s.user_id, v_claim, v_video.id, t.platform, t.account_id, true, t.kind, s.share_to_feed from targets t
      returning id, account_id, kind, share_to_feed
    )
    select jsonb_agg(jsonb_build_object('job_id', ins.id, 'kind', ins.kind, 'share_to_feed', ins.share_to_feed,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    into v_jobs from ins join social_accounts a on a.id = ins.account_id;

    update auto_posters set last_run_at = now(), next_run_at = public.auto_post_next(s, now()), updated_at = now(),
      last_result = format('Posting "%s"…', v_video.title) where user_id = s.user_id and category = s.category;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'user_id', s.user_id, 'claim_id', v_claim, 'jobs', v_jobs, 'caption_style', s.caption_style,
      'video', jsonb_build_object('id', v_video.id, 'title', v_video.title, 'caption', v_video.caption,
                                  'hashtags', v_video.hashtags, 'category', v_video.category, 'video_path', v_video.video_path)
    ));
  end loop;
  return v_out;
end;
$$;

-- Same as before; a stuck post marks the schedule of the video's catalog.
create or replace function public.auto_post_processing(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.auto_post_auth(p_secret);
  with stuck as (
    update publish_jobs set status = 'error', error = 'The platform took too long to process the video.', updated_at = now()
    where auto and status in ('uploading', 'processing', 'publishing') and created_at < now() - interval '20 minutes'
    returning user_id, video_id
  )
  update auto_posters ap set last_result = 'Last post failed: the platform took too long to process the video.', updated_at = now()
  from stuck join videos v on v.id = stuck.video_id
  where ap.user_id = stuck.user_id and ap.category = v.category;

  return coalesce((
    select jsonb_agg(jsonb_build_object('job_id', j.id, 'external_ref', j.external_ref, 'caption', j.caption, 'kind', j.kind,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    from publish_jobs j join social_accounts a on a.id = j.account_id
    where j.auto and j.status = 'processing' and j.external_ref is not null
  ), '[]'::jsonb);
end;
$$;

-- Same as before; the latest line goes on the schedule of the video's catalog.
create or replace function public.auto_post_update_job(
  p_secret text, p_job_id uuid, p_status text, p_external_ref text, p_result_url text, p_error text, p_caption text
) returns void
language plpgsql security definer set search_path = public as $$
declare j publish_jobs; v_cat text;
begin
  perform public.auto_post_auth(p_secret);
  update publish_jobs set
    status = coalesce(p_status, status), external_ref = coalesce(p_external_ref, external_ref),
    result_url = coalesce(p_result_url, result_url), error = coalesce(left(p_error, 300), error),
    caption = coalesce(p_caption, caption), updated_at = now()
  where id = p_job_id and auto
  returning * into j;
  if j.id is null then raise exception 'auto post job not found'; end if;
  select category into v_cat from videos where id = j.video_id;

  if p_status = 'done' and p_result_url is not null then
    update claims set posted_at = now() where id = j.claim_id and posted_at is null;
    update claims set downloaded_at = now() where id = j.claim_id and downloaded_at is null;
    insert into posts (claim_id, video_id, distributor_id, platform, url, views)
    values (j.claim_id, j.video_id, j.user_id, j.platform, p_result_url, 0);
    update auto_posters set last_result = format('Posted to %s: %s',
        case when j.platform = 'x' then 'X' when j.kind = 'story' then 'Instagram Stories' else 'Instagram Reels' end, p_result_url),
      updated_at = now() where user_id = j.user_id and category = v_cat;
  elsif p_status = 'error' then
    update auto_posters set last_result = 'Last post failed: ' || coalesce(left(p_error, 200), 'unknown error'), updated_at = now()
    where user_id = j.user_id and category = v_cat;
  end if;
end;
$$;
