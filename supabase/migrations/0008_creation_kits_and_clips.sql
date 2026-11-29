-- Zara Creation (how each video was made, with its files) and Portal Creation
-- (a library of short clips per character and emotion that Claude can build videos from).
-- Admin-only in the app; Claude reaches them through the connector token functions below.

create table public.creation_kits (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  summary text not null default '',
  process text not null default '',          -- step-by-step: how the video was made
  voice_name text not null default '',       -- ElevenLabs voice used
  voice_settings text not null default '',   -- e.g. "stability 27, similarity 75, model v4"
  zip_path text,                             -- videos bucket (private)
  voice_sample_path text,                    -- videos bucket: 15 s clip for cloning the voice
  video_path text,                           -- videos bucket: the finished video
  thumbnail_path text,                       -- thumbnails bucket (public)
  duration_seconds int,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  avatar_path text,                          -- thumbnails bucket: a screenshot of the character
  created_at timestamptz not null default now()
);

create table public.clips (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  emotion text not null,
  tags text not null default '',
  description text not null default '',
  video_path text not null unique,           -- videos bucket
  thumbnail_path text,                       -- thumbnails bucket
  duration_seconds numeric(8, 2),
  source text not null default '',           -- where it was cut from
  created_at timestamptz not null default now()
);
create index clips_character_emotion on public.clips (character_id, emotion);

alter table public.creation_kits enable row level security;
alter table public.characters enable row level security;
alter table public.clips enable row level security;
create policy "admins manage kits" on public.creation_kits for all using (public.is_admin()) with check (public.is_admin());
create policy "admins manage characters" on public.characters for all using (public.is_admin()) with check (public.is_admin());
create policy "admins manage clips" on public.clips for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Connector functions (anon key + token)
-- ---------------------------------------------------------------------------

create or replace function public.mcp_list_kits(p_token text, p_style text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((
    select jsonb_agg(to_jsonb(k) - 'created_by' order by k.created_at desc)
    from creation_kits k where p_style is null or k.category = p_style
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mcp_list_characters(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'character_id', c.id, 'name', c.name, 'description', c.description, 'avatar_path', c.avatar_path,
      'clips', (select count(*) from clips x where x.character_id = c.id),
      'emotions', (select coalesce(jsonb_object_agg(e.emotion, e.n), '{}'::jsonb)
                   from (select emotion, count(*) n from clips x where x.character_id = c.id group by emotion) e)
    ) order by c.name)
    from characters c
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mcp_find_clips(p_token text, p_character_id uuid, p_emotion text, p_search text, p_limit int default 20)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((
    select jsonb_agg(q) from (
      select x.id as clip_id, x.character_id, c.name as character, x.emotion, x.tags, x.description,
             x.video_path, x.thumbnail_path, x.duration_seconds, x.source
      from clips x join characters c on c.id = x.character_id
      where (p_character_id is null or x.character_id = p_character_id)
        and (p_emotion is null or x.emotion = lower(p_emotion))
        and (p_search is null or x.tags ilike '%' || p_search || '%' or x.description ilike '%' || p_search || '%')
      order by random()
      limit greatest(1, least(coalesce(p_limit, 20), 100))
    ) q
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mcp_add_character(p_token text, p_name text, p_description text, p_avatar_path text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.mcp_owner(p_token);
  if coalesce(trim(p_name), '') = '' then raise exception 'name is required'; end if;
  insert into characters (name, description, avatar_path) values (trim(p_name), coalesce(p_description, ''), p_avatar_path)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.mcp_set_character_avatar(p_token text, p_character_id uuid, p_avatar_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  update characters set avatar_path = p_avatar_path where id = p_character_id;
  if not found then raise exception 'character not found'; end if;
end;
$$;

create or replace function public.mcp_add_clip(
  p_token text, p_character_id uuid, p_emotion text, p_tags text, p_description text,
  p_video_path text, p_thumbnail_path text, p_duration numeric, p_source text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.mcp_owner(p_token);
  if not exists (select 1 from characters where id = p_character_id) then raise exception 'character not found'; end if;
  if coalesce(trim(p_emotion), '') = '' then raise exception 'emotion is required'; end if;
  insert into clips (character_id, emotion, tags, description, video_path, thumbnail_path, duration_seconds, source)
  values (p_character_id, lower(trim(p_emotion)), coalesce(p_tags, ''), coalesce(p_description, ''),
          p_video_path, p_thumbnail_path, p_duration, coalesce(p_source, ''))
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.mcp_list_kits(text, text) to anon, authenticated;
grant execute on function public.mcp_list_characters(text) to anon, authenticated;
grant execute on function public.mcp_find_clips(text, uuid, text, text, int) to anon, authenticated;
grant execute on function public.mcp_add_character(text, text, text, text) to anon, authenticated;
grant execute on function public.mcp_set_character_avatar(text, uuid, text) to anon, authenticated;
grant execute on function public.mcp_add_clip(text, uuid, text, text, text, text, text, numeric, text) to anon, authenticated;

-- Claude can save a new kit after making a video (files are uploaded to R2 first).
create or replace function public.mcp_add_kit(
  p_token text, p_title text, p_style text, p_summary text, p_process text, p_voice_name text, p_voice_settings text,
  p_zip_path text, p_video_path text, p_voice_sample_path text, p_thumbnail_path text, p_duration int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_owner uuid := public.mcp_owner(p_token); v_id uuid;
begin
  if coalesce(trim(p_title), '') = '' then raise exception 'title is required'; end if;
  if p_style not in ('anime', 'pro', 'languages', 'traders', 'tradezara') then
    raise exception 'style must be anime, pro, languages, traders or tradezara';
  end if;
  insert into creation_kits (title, category, summary, process, voice_name, voice_settings, zip_path, video_path,
                             voice_sample_path, thumbnail_path, duration_seconds, created_by)
  values (trim(p_title), p_style, coalesce(p_summary, ''), coalesce(p_process, ''), coalesce(p_voice_name, ''),
          coalesce(p_voice_settings, ''), p_zip_path, p_video_path, p_voice_sample_path, p_thumbnail_path, p_duration, v_owner)
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.mcp_add_kit(text, text, text, text, text, text, text, text, text, text, text, int) to anon, authenticated;
