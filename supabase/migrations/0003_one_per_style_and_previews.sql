-- One distributor per content style, plus safe read-only helpers for the style picker.

-- Only one distributor can hold each style at a time (admins are exempt).
create unique index one_distributor_per_style
  on public.profiles (content_style)
  where content_style is not null and role = 'distributor';

-- Which styles are already taken by someone else. Returns no personal data.
create or replace function public.taken_styles() returns table (style text)
language sql stable security definer set search_path = public as $$
  select content_style from profiles
  where content_style is not null and role = 'distributor' and id <> auth.uid();
$$;

-- Up to 3 newest published videos per style, so approved people can preview before choosing.
create or replace function public.style_previews()
returns table (id uuid, title text, category text, thumbnail_path text, video_path text)
language sql stable security definer set search_path = public as $$
  select v.id, v.title, v.category, v.thumbnail_path, v.video_path
  from (
    select *, row_number() over (partition by category order by created_at desc) as rn
    from videos where is_published
  ) v
  where v.rn <= 3 and public.is_approved();
$$;

revoke all on function public.taken_styles() from anon;
revoke all on function public.style_previews() from anon;
