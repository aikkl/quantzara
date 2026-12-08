-- Posted videos lose their file. Once a video has been posted (claim marked posted or a post link
-- added), the site deletes its video file and thumbnail from storage. The video row, its claims,
-- post links, views and review status all stay. Nothing is deleted while a post of it is still
-- uploading or processing on a platform.

alter table public.videos add column file_deleted_at timestamptz;

-- Who may run the clean-up: admins (all videos), the auto poster (secret, all videos),
-- or an approved distributor (only videos they claimed).
create or replace function public.posted_files_allowed(p_secret text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is not null then
    perform public.auto_post_auth(p_secret);
    return true;
  end if;
  if auth.uid() is null or not public.is_approved() then raise exception 'not allowed'; end if;
  return public.is_admin();
end;
$$;
revoke all on function public.posted_files_allowed(text) from public, anon, authenticated;

-- Posted videos whose file is still stored and that have no post still in progress.
create or replace function public.posted_files_due(p_secret text default null, p_limit int default 200)
returns table (video_id uuid, file_path text, thumb_path text)
language plpgsql stable security definer set search_path = public as $$
declare v_all boolean := public.posted_files_allowed(p_secret);
begin
  return query
    select v.id, v.video_path, v.thumbnail_path from videos v
    where v.file_deleted_at is null
      and (exists (select 1 from claims c where c.video_id = v.id and c.posted_at is not null)
           or exists (select 1 from posts p where p.video_id = v.id))
      and not exists (select 1 from publish_jobs j where j.video_id = v.id and j.status in ('uploading', 'processing', 'publishing'))
      and (v_all or exists (select 1 from claims c where c.video_id = v.id and c.distributor_id = auth.uid()))
    order by v.created_at
    limit least(greatest(coalesce(p_limit, 200), 1), 500);
end;
$$;
revoke all on function public.posted_files_due(text, int) from public;
grant execute on function public.posted_files_due(text, int) to anon, authenticated;

-- Records that the files of these videos were deleted (only posted ones, under the same rules).
create or replace function public.mark_posted_files_deleted(p_ids uuid[], p_secret text default null) returns int
language plpgsql security definer set search_path = public as $$
declare v_all boolean := public.posted_files_allowed(p_secret); n int;
begin
  update videos v set file_deleted_at = now(), thumbnail_path = null, is_published = false
  where v.id = any(p_ids) and v.file_deleted_at is null
    and (exists (select 1 from claims c where c.video_id = v.id and c.posted_at is not null)
         or exists (select 1 from posts p where p.video_id = v.id))
    and (v_all or exists (select 1 from claims c where c.video_id = v.id and c.distributor_id = auth.uid()));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.mark_posted_files_deleted(uuid[], text) from public;
grant execute on function public.mark_posted_files_deleted(uuid[], text) to anon, authenticated;

