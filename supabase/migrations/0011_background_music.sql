-- Background Music: free-license tracks filed by mood, for TradeZara videos.
-- Admin-only in the app; Claude finds and adds tracks through the connector token functions below.
-- Files live in the videos bucket (R2) under music/<mood>/.

create table public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default '',
  mood text not null,                        -- see lib/music.ts (hype, epic, sad, chill…)
  genre text not null default '',
  duration_seconds int,
  audio_path text not null unique,           -- videos bucket
  source text not null default '',           -- e.g. Mixkit, Incompetech
  source_url text not null default '',
  license text not null default '',
  license_url text not null default '',
  credit text not null default '',           -- attribution line to put in the caption, when the license needs one
  created_at timestamptz not null default now()
);
create index music_tracks_mood on public.music_tracks (mood);

alter table public.music_tracks enable row level security;
create policy "admins manage music" on public.music_tracks for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Connector functions (anon key + token)
-- ---------------------------------------------------------------------------

create or replace function public.mcp_find_music(p_token text, p_mood text, p_search text, p_limit int default 20)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((
    select jsonb_agg(q) from (
      select m.id as track_id, m.title, m.artist, m.mood, m.genre, m.duration_seconds, m.audio_path,
             m.source, m.license, m.credit
      from music_tracks m
      where (p_mood is null or m.mood = lower(p_mood))
        and (p_search is null or m.title ilike '%' || p_search || '%' or m.genre ilike '%' || p_search || '%'
             or m.artist ilike '%' || p_search || '%')
      order by random()
      limit greatest(1, least(coalesce(p_limit, 20), 100))
    ) q
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mcp_music_moods(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.mcp_owner(p_token);
  return coalesce((select jsonb_object_agg(mood, n) from (select mood, count(*) n from music_tracks group by mood) x), '{}'::jsonb);
end;
$$;

create or replace function public.mcp_add_music(
  p_token text, p_title text, p_artist text, p_mood text, p_genre text, p_duration int, p_audio_path text,
  p_source text, p_source_url text, p_license text, p_license_url text, p_credit text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.mcp_owner(p_token);
  if coalesce(trim(p_title), '') = '' then raise exception 'title is required'; end if;
  if coalesce(trim(p_mood), '') = '' then raise exception 'mood is required'; end if;
  if coalesce(p_audio_path, '') not like 'music/%' then raise exception 'audio_path must come from start_music_upload'; end if;
  insert into music_tracks (title, artist, mood, genre, duration_seconds, audio_path, source, source_url, license, license_url, credit)
  values (trim(p_title), coalesce(p_artist, ''), lower(trim(p_mood)), coalesce(p_genre, ''), p_duration, p_audio_path,
          coalesce(p_source, ''), coalesce(p_source_url, ''), coalesce(p_license, ''), coalesce(p_license_url, ''), coalesce(p_credit, ''))
  on conflict (audio_path) do update set title = excluded.title
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.mcp_find_music(text, text, text, int) to anon, authenticated;
grant execute on function public.mcp_music_moods(text) to anon, authenticated;
grant execute on function public.mcp_add_music(text, text, text, text, text, int, text, text, text, text, text, text) to anon, authenticated;
