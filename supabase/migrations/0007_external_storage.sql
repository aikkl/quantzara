-- Video files can now live in Cloudflare R2 instead of Supabase Storage.
-- The connector then checks the files in R2 itself and tells Postgres what it found.

-- Paths of an open upload, so the server can check the files before publishing.
create or replace function public.mcp_upload_slot(p_token text, p_upload_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_slot upload_slots;
begin
  perform public.mcp_owner(p_token);
  select * into v_slot from upload_slots where id = p_upload_id;
  if v_slot.id is null then raise exception 'upload_id not found'; end if;
  return jsonb_build_object('video_path', v_slot.video_path, 'thumbnail_path', v_slot.thumbnail_path,
                            'finished', v_slot.used_at is not null);
end;
$$;

-- p_external_thumb: null = files are in Supabase Storage (checked here);
-- true/false = files are in R2, already checked by the server, and whether a thumbnail was uploaded.
drop function if exists public.mcp_finish_upload(text, uuid, text, text, text, text, int);
create or replace function public.mcp_finish_upload(
  p_token text, p_upload_id uuid, p_title text, p_caption text, p_hashtags text,
  p_language text, p_duration int, p_external_thumb boolean default null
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
  if p_external_thumb is null then
    if not exists (select 1 from storage.objects where bucket_id = 'videos' and name = v_slot.video_path) then
      raise exception 'the video file has not been uploaded yet (PUT it to video_upload_url first)';
    end if;
    v_has_thumb := exists (select 1 from storage.objects where bucket_id = 'thumbnails' and name = v_slot.thumbnail_path);
  else
    v_has_thumb := p_external_thumb;
  end if;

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

grant execute on function public.mcp_upload_slot(text, uuid) to anon, authenticated;
grant execute on function public.mcp_finish_upload(text, uuid, text, text, text, text, int, boolean) to anon, authenticated;
