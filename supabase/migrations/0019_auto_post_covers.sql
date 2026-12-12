-- Auto posts get a cover. The runner asks for the catalog thumbnail of the videos it is about to
-- post and sends it to Instagram as the Reel cover. Run once in the Supabase SQL editor.

create or replace function public.auto_post_thumbnails(p_secret text, p_video_ids uuid[])
returns table (video_id uuid, thumbnail_path text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.auto_post_auth(p_secret);
  return query
    select v.id, v.thumbnail_path from videos v
    where v.id = any(p_video_ids) and v.thumbnail_path is not null and v.file_deleted_at is null;
end;
$$;
revoke all on function public.auto_post_thumbnails(text, uuid[]) from public;
grant execute on function public.auto_post_thumbnails(text, uuid[]) to anon, authenticated;
