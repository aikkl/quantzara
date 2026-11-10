-- Auto-refill: when a distributor posts a video, it leaves the catalog and a refill request
-- is queued for its style. Claude picks requests up through the MCP connector, makes a fresh
-- video and uploads it. Connector calls use the anon key plus a secret token, checked here.

-- ---------------------------------------------------------------------------
-- Refill requests
-- ---------------------------------------------------------------------------
create table public.refill_requests (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  source_video_id uuid unique references public.videos (id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'cancelled')),
  new_video_id uuid references public.videos (id) on delete set null,
  created_at timestamptz not null default now(),
  picked_at timestamptz,
  done_at timestamptz
);

alter table public.refill_requests enable row level security;

-- Admins see everything; distributors see the queue for their own style (no personal data).
create policy "admins and own-style distributors read refills" on public.refill_requests
  for select using (public.is_admin() or (public.is_approved() and category = public.my_style()));
create policy "admins manage refills" on public.refill_requests
  for all using (public.is_admin()) with check (public.is_admin());

-- Retire a posted video and queue its replacement (once per video).
create or replace function public.queue_refill(p_video_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_category text;
begin
  update videos set is_published = false where id = p_video_id and is_published
  returning category into v_category;
  if v_category is not null then
    insert into refill_requests (category, source_video_id) values (v_category, p_video_id)
    on conflict (source_video_id) do nothing;
  end if;
end;
$$;

revoke all on function public.queue_refill(uuid) from public, anon, authenticated;

create or replace function public.refill_on_posted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.posted_at is not null and old.posted_at is null then
    perform public.queue_refill(new.video_id);
  end if;
  return new;
end;
$$;

create trigger refill_on_posted
  after update of posted_at on public.claims
  for each row execute function public.refill_on_posted();

-- Submitting a post link also counts as posted.
create or replace function public.refill_on_post_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.queue_refill(new.video_id);
  return new;
end;
$$;

create trigger refill_on_post_link
  after insert on public.posts
  for each row execute function public.refill_on_post_link();

-- ---------------------------------------------------------------------------
-- Connector tokens (only the SHA-256 hash is stored)
-- ---------------------------------------------------------------------------
create table public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

alter table public.mcp_tokens enable row level security;

create policy "admins manage connector tokens" on public.mcp_tokens
  for all using (public.is_admin()) with check (public.is_admin());

-- Returns the admin who owns a valid token, or raises.
create or replace function public.mcp_owner(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  update mcp_tokens set last_used_at = now()
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null
  returning created_by into v_owner;
  if v_owner is null then raise exception 'invalid connector token' using errcode = '28000'; end if;
  return v_owner;
end;
$$;

revoke all on function public.mcp_owner(text) from public, anon, authenticated;

create or replace function public.mcp_check(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return true;
exception when others then
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Upload slots: a path the connector may upload to, for 2 hours
-- ---------------------------------------------------------------------------
create table public.upload_slots (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.refill_requests (id) on delete set null,
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  video_path text not null unique,
  thumbnail_path text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '2 hours',
  used_at timestamptz
);

alter table public.upload_slots enable row level security;
create policy "admins read upload slots" on public.upload_slots for select using (public.is_admin());

-- Security definer so the storage policy can see slots without exposing the table.
create or replace function public.upload_slot_open(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from upload_slots s
    where s.used_at is null and s.expires_at > now()
      and ((p_bucket = 'videos' and s.video_path = p_name) or (p_bucket = 'thumbnails' and s.thumbnail_path = p_name))
  );
$$;

create policy "connector uploads to open slots" on storage.objects
  for insert with check (bucket_id in ('videos', 'thumbnails') and public.upload_slot_open(bucket_id, name));

-- ---------------------------------------------------------------------------
-- Connector functions (anon key + token)
-- ---------------------------------------------------------------------------

-- Published videos and open refills per style.
create or replace function public.mcp_status(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return (
    select jsonb_agg(jsonb_build_object(
      'style', s.style,
      'published_videos', (select count(*) from videos v where v.category = s.style and v.is_published),
      'refills_waiting', (select count(*) from refill_requests r where r.category = s.style and r.status in ('waiting', 'working'))
    ) order by s.ord)
    from unnest(array['anime', 'pro', 'languages', 'traders', 'tradezara']) with ordinality as s(style, ord)
  );
end;
$$;

-- Open refill requests, oldest first, with the posted video as a reference.
create or replace function public.mcp_refill_queue(p_token text, p_limit int default 10) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((
    select jsonb_agg(row_to_json(q)::jsonb order by q.requested_at)
    from (
      select r.id as request_id, r.category as style, r.status, r.created_at as requested_at,
             v.title as posted_title, v.caption as posted_caption, v.hashtags as posted_hashtags,
             v.language as posted_language, v.duration_seconds as posted_duration_seconds,
             (select coalesce(jsonb_agg(x.title), '[]'::jsonb) from (
                select title from videos where category = r.category order by created_at desc limit 25
              ) x) as recent_titles_in_style
      from refill_requests r
      left join videos v on v.id = r.source_video_id
      where r.status in ('waiting', 'working')
      order by r.created_at
      limit greatest(1, least(coalesce(p_limit, 10), 50))
    ) q
  ), '[]'::jsonb);
end;
$$;

-- Opens an upload slot for a refill request or a style, and marks the request as being worked on.
create or replace function public.mcp_begin_upload(p_token text, p_request_id uuid, p_style text, p_ext text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid := public.mcp_owner(p_token);
  v_style text := p_style;
  v_ext text := lower(coalesce(nullif(p_ext, ''), 'mp4'));
  v_stamp text := to_char(now(), 'YYYYMMDDHH24MISS') || '-' || substr(md5(random()::text), 1, 8);
  v_slot upload_slots;
begin
  if v_ext not in ('mp4', 'mov') then raise exception 'file_extension must be mp4 or mov'; end if;
  if p_request_id is not null then
    update refill_requests set status = 'working', picked_at = coalesce(picked_at, now())
    where id = p_request_id and status in ('waiting', 'working')
    returning category into v_style;
    if v_style is null then raise exception 'refill request not found or already done'; end if;
  end if;
  if v_style is null or v_style not in ('anime', 'pro', 'languages', 'traders', 'tradezara') then
    raise exception 'give a request_id, or a style: anime, pro, languages, traders or tradezara';
  end if;
  insert into upload_slots (request_id, category, video_path, thumbnail_path, created_by)
  values (p_request_id, v_style, v_style || '/claude-' || v_stamp || '.' || v_ext, 'claude-' || v_stamp || '.jpg', v_owner)
  returning * into v_slot;
  return jsonb_build_object('upload_id', v_slot.id, 'style', v_style, 'video_path', v_slot.video_path,
                            'thumbnail_path', v_slot.thumbnail_path, 'expires_at', v_slot.expires_at);
end;
$$;

-- Publishes an uploaded video and closes its refill request.
create or replace function public.mcp_finish_upload(
  p_token text, p_upload_id uuid, p_title text, p_caption text, p_hashtags text,
  p_language text, p_duration int
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid := public.mcp_owner(p_token);
  v_slot upload_slots;
  v_has_thumb boolean;
  v_video_id uuid;
begin
  select * into v_slot from upload_slots where id = p_upload_id for update;
  if v_slot.id is null then raise exception 'upload_id not found'; end if;
  if v_slot.used_at is not null then raise exception 'this upload was already finished'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'title is required'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'videos' and name = v_slot.video_path) then
    raise exception 'the video file has not been uploaded yet (PUT it to video_upload_url first)';
  end if;
  v_has_thumb := exists (select 1 from storage.objects where bucket_id = 'thumbnails' and name = v_slot.thumbnail_path);

  insert into videos (title, caption, hashtags, category, language, video_path, thumbnail_path, duration_seconds, is_published, created_by)
  values (trim(p_title), coalesce(p_caption, ''), coalesce(p_hashtags, ''), v_slot.category,
          coalesce(nullif(trim(p_language), ''), 'English'), v_slot.video_path,
          case when v_has_thumb then v_slot.thumbnail_path end, p_duration, true, v_owner)
  returning id into v_video_id;

  update upload_slots set used_at = now() where id = v_slot.id;
  if v_slot.request_id is not null then
    update refill_requests set status = 'done', done_at = now(), new_video_id = v_video_id where id = v_slot.request_id;
  end if;
  return jsonb_build_object('video_id', v_video_id, 'style', v_slot.category, 'has_thumbnail', v_has_thumb,
                            'replaced_request', v_slot.request_id);
end;
$$;

grant execute on function public.mcp_check(text) to anon, authenticated;
grant execute on function public.mcp_status(text) to anon, authenticated;
grant execute on function public.mcp_refill_queue(text, int) to anon, authenticated;
grant execute on function public.mcp_begin_upload(text, uuid, text, text) to anon, authenticated;
grant execute on function public.mcp_finish_upload(text, uuid, text, text, text, text, int) to anon, authenticated;
