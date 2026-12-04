-- Scheduled auto posts: pick an account and videos, press Randomize, and each video gets its own
-- posting time (to the second). Scheduling claims the videos straight away so nobody else takes them;
-- the same pg_cron timer and /api/auto-post/run runner post each one when its time comes.

create table public.auto_post_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  video_id uuid not null references public.videos (id) on delete cascade,
  claim_id uuid references public.claims (id) on delete set null,
  account_ids uuid[] not null,
  ig_kinds text[] not null default '{reel}' check (cardinality(ig_kinds) between 1 and 2 and ig_kinds <@ array['reel', 'story']),
  share_to_feed boolean not null default true,
  caption_style text not null default 'full' check (caption_style in ('full', 'caption', 'tags', 'random')),
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'sent', 'skipped', 'canceled')),
  result text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index auto_post_queue_due on public.auto_post_queue (scheduled_at) where status = 'scheduled';
create index auto_post_queue_user on public.auto_post_queue (user_id, category, scheduled_at);

alter table public.auto_post_queue enable row level security;
-- Read-only from the app; changes go through the functions below.
create policy "read own queue or admin" on public.auto_post_queue
  for select using (user_id = auth.uid() or public.is_admin());

-- The catalog a user may schedule in: admins any, distributors their own style.
create or replace function public.auto_post_my_catalog(p_category text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_style text := (select content_style from profiles where id = auth.uid()); v_cat text;
begin
  if auth.uid() is null or not public.is_approved() then raise exception 'Only approved distributors can auto post.'; end if;
  if public.is_admin() then v_cat := coalesce(p_category, v_style);
  else
    if v_style is null then raise exception 'Choose a content style first.'; end if;
    if p_category is not null and p_category <> v_style then raise exception 'You can only auto post your own style.'; end if;
    v_cat := v_style;
  end if;
  if v_cat is null or v_cat not in ('anime', 'pro', 'languages', 'traders', 'tradezara') then raise exception 'Pick a catalog.'; end if;
  return v_cat;
end;
$$;
revoke all on function public.auto_post_my_catalog(text) from public, anon;
grant execute on function public.auto_post_my_catalog(text) to authenticated;

-- Videos nobody has claimed in a catalog (newest first), for the picker.
create or replace function public.auto_post_unclaimed(p_category text default null) returns table (
  id uuid, title text, thumbnail_path text, duration_seconds int, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select v.id, v.title, v.thumbnail_path, v.duration_seconds, v.created_at from videos v
  where v.is_published and v.category = public.auto_post_my_catalog(p_category)
    and not exists (select 1 from claims c where c.video_id = v.id)
  order by v.created_at desc
  limit 1000;
$$;
revoke all on function public.auto_post_unclaimed(text) from public, anon;
grant execute on function public.auto_post_unclaimed(text) to authenticated;

-- Schedules videos. p_items: [{"video_id": uuid, "at": timestamptz}, ...]. Each video is claimed now.
-- Returns how many were scheduled (a video someone claimed in the meantime is left out).
create or replace function public.auto_post_schedule(
  p_category text, p_items jsonb, p_account_ids uuid[],
  p_ig_kinds text[] default '{reel}', p_share_to_feed boolean default true, p_caption_style text default 'full'
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cat text := public.auto_post_my_catalog(p_category);
  v_ids uuid[];
  v_kinds text[];
  it jsonb;
  v_video uuid;
  v_at timestamptz;
  v_claim uuid;
  n int := 0;
begin
  if p_caption_style not in ('full', 'caption', 'tags', 'random') then raise exception 'Unknown caption style.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Pick at least one video.'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'Schedule at most 500 videos at once.'; end if;

  v_ids := public.auto_post_accounts_ok(v_uid, v_cat, p_account_ids);
  if cardinality(v_ids) = 0 then raise exception 'Pick at least one account for this catalog.'; end if;

  select coalesce(array_agg(distinct k order by k), '{}') into v_kinds from unnest(coalesce(p_ig_kinds, '{}')) k where k in ('reel', 'story');
  if cardinality(v_kinds) = 0 then v_kinds := '{reel}'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_video := (it->>'video_id')::uuid;
    v_at := (it->>'at')::timestamptz;
    if v_at < now() - interval '5 minutes' then raise exception 'A posting time is in the past. Press Randomize again.'; end if;
    if v_at > now() + interval '400 days' then raise exception 'Posting times must be within the next 400 days.'; end if;

    if not exists (select 1 from videos v where v.id = v_video and v.is_published and v.category = v_cat) then continue; end if;
    if exists (select 1 from claims c where c.video_id = v_video) then continue; end if;

    v_claim := null;
    insert into claims (video_id, distributor_id) values (v_video, v_uid)
    on conflict (video_id, distributor_id) do nothing returning id into v_claim;
    if v_claim is null then continue; end if;

    insert into auto_post_queue (user_id, category, video_id, claim_id, account_ids, ig_kinds, share_to_feed, caption_style, scheduled_at)
    values (v_uid, v_cat, v_video, v_claim, v_ids, v_kinds, coalesce(p_share_to_feed, true), p_caption_style, v_at);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.auto_post_schedule(text, jsonb, uuid[], text[], boolean, text) from public, anon;
grant execute on function public.auto_post_schedule(text, jsonb, uuid[], text[], boolean, text) to authenticated;

-- New times for my waiting posts. p_items: [{"id": uuid, "at": timestamptz}, ...].
create or replace function public.auto_post_retime(p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare it jsonb; v_at timestamptz; n int := 0; c int;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    v_at := (it->>'at')::timestamptz;
    if v_at < now() - interval '5 minutes' or v_at > now() + interval '400 days' then raise exception 'Posting times must be in the next 400 days.'; end if;
    update auto_post_queue set scheduled_at = v_at, updated_at = now()
    where id = (it->>'id')::uuid and user_id = auth.uid() and status = 'scheduled';
    get diagnostics c = row_count; n := n + c;
  end loop;
  return n;
end;
$$;
revoke all on function public.auto_post_retime(jsonb) from public, anon;
grant execute on function public.auto_post_retime(jsonb) to authenticated;

-- Cancels my waiting posts and gives their videos back (the claim is removed unless it was used).
create or replace function public.auto_post_unschedule(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  with gone as (
    update auto_post_queue set status = 'canceled', result = 'Canceled.', updated_at = now()
    where id = any(coalesce(p_ids, '{}')) and user_id = auth.uid() and status = 'scheduled'
    returning claim_id
  ), freed as (
    delete from claims c using gone
    where c.id = gone.claim_id and c.distributor_id = auth.uid() and c.posted_at is null and c.downloaded_at is null
      and not exists (select 1 from publish_jobs j where j.claim_id = c.id)
    returning c.id
  )
  select count(*) into n from gone;
  return n;
end;
$$;
revoke all on function public.auto_post_unschedule(uuid[]) from public, anon;
grant execute on function public.auto_post_unschedule(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- The runner's side
-- ---------------------------------------------------------------------------
-- Opens jobs for scheduled posts whose time has come. Same shape as auto_post_claim_due.
create or replace function public.auto_post_queue_due(p_secret text, p_limit int default 5) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  q auto_post_queue;
  v_profile profiles;
  v_video videos;
  v_ids uuid[];
  v_jobs jsonb;
  v_out jsonb := '[]'::jsonb;
begin
  perform public.auto_post_auth(p_secret);
  for q in
    select * from auto_post_queue where status = 'scheduled' and scheduled_at <= now()
    order by scheduled_at limit greatest(1, least(coalesce(p_limit, 5), 10))
    for update skip locked
  loop
    select * into v_profile from profiles where id = q.user_id;
    if v_profile.role <> 'admin' and (v_profile.status <> 'approved' or v_profile.content_style is distinct from q.category) then
      update auto_post_queue set status = 'skipped', result = 'Skipped: your account can no longer post in this catalog.', updated_at = now() where id = q.id;
      continue;
    end if;
    select * into v_video from videos where id = q.video_id;
    if v_video.id is null or q.claim_id is null or not exists (select 1 from claims where id = q.claim_id) then
      update auto_post_queue set status = 'skipped', result = 'Skipped: the video or its claim is gone.', updated_at = now() where id = q.id;
      continue;
    end if;
    v_ids := public.auto_post_accounts_ok(q.user_id, q.category, q.account_ids);
    if cardinality(v_ids) = 0 then
      update auto_post_queue set status = 'skipped', result = 'Skipped: none of the chosen accounts are linked to this catalog any more.', updated_at = now() where id = q.id;
      continue;
    end if;

    with targets as (
      select a.id as account_id, a.platform, k.kind
      from social_accounts a
      cross join lateral (select unnest(case when a.platform = 'x' then array['post'] else q.ig_kinds end) as kind) k
      where a.id = any(v_ids)
    ), ins as (
      insert into publish_jobs (user_id, claim_id, video_id, platform, account_id, auto, kind, share_to_feed)
      select q.user_id, q.claim_id, q.video_id, t.platform, t.account_id, true, t.kind, q.share_to_feed from targets t
      returning id, account_id, kind, share_to_feed
    )
    select jsonb_agg(jsonb_build_object('job_id', ins.id, 'kind', ins.kind, 'share_to_feed', ins.share_to_feed,
                                        'account', to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at'))
    into v_jobs from ins join social_accounts a on a.id = ins.account_id;

    update auto_post_queue set status = 'sent', result = 'Posting…', updated_at = now() where id = q.id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'user_id', q.user_id, 'claim_id', q.claim_id, 'jobs', v_jobs, 'caption_style', q.caption_style,
      'video', jsonb_build_object('id', v_video.id, 'title', v_video.title, 'caption', v_video.caption,
                                  'hashtags', v_video.hashtags, 'category', v_video.category, 'video_path', v_video.video_path)
    ));
  end loop;
  return v_out;
end;
$$;
grant execute on function public.auto_post_queue_due(text, int) to anon, authenticated;

-- The timer also wakes the runner for scheduled posts.
create or replace function public.auto_post_tick() returns void
language plpgsql security definer set search_path = public as $$
declare v_secret text; v_url text;
begin
  if not exists (select 1 from auto_posters where enabled and next_run_at <= now())
     and not exists (select 1 from auto_post_queue where status = 'scheduled' and scheduled_at <= now())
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

-- Check every 2 minutes so a scheduled post goes out within 2 minutes of its time (it returns at once when nothing is due).
-- A run takes under 60 s, so runs never overlap.
select cron.unschedule('auto-post-tick');
select cron.schedule('auto-post-tick', '*/2 * * * *', 'select public.auto_post_tick()');
