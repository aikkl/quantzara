-- Each distributor works one content style at a time, and marks claimed videos as posted.

alter table public.profiles
  add column content_style text check (content_style in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  add column style_chosen_at timestamptz;

alter table public.claims
  add column posted_at timestamptz;

-- The signed-in user's chosen style (null if none).
create or replace function public.my_style() returns text
language sql stable security definer set search_path = public as $$
  select content_style from profiles where id = auth.uid();
$$;

-- Distributors see published videos in their own style, plus anything they already claimed.
drop policy "approved distributors read published videos" on public.videos;
create policy "distributors read their style or claimed videos" on public.videos
  for select using (
    public.is_admin()
    or (public.is_approved() and is_published and category = public.my_style())
    or exists (select 1 from public.claims c where c.video_id = videos.id and c.distributor_id = auth.uid())
  );

-- Claiming is limited to videos in your current style.
drop policy "approved distributors claim" on public.claims;
create policy "approved distributors claim in their style" on public.claims
  for insert with check (
    distributor_id = auth.uid()
    and public.is_approved()
    and exists (select 1 from public.videos v where v.id = video_id and v.is_published and v.category = public.my_style())
  );

-- Distributors can mark their own claims as posted (and nothing else).
create policy "update own claim" on public.claims
  for update using (distributor_id = auth.uid() or public.is_admin());

create or replace function public.guard_claim_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.video_id is distinct from old.video_id or new.distributor_id is distinct from old.distributor_id) then
    raise exception 'Only posted_at can be changed';
  end if;
  return new;
end;
$$;

create trigger guard_claim_update
  before update on public.claims
  for each row execute function public.guard_claim_update();

-- Stamp when the style was chosen, so admins can see how long someone has been on it.
create or replace function public.stamp_style_change() returns trigger
language plpgsql as $$
begin
  if new.content_style is distinct from old.content_style then
    new.style_chosen_at := case when new.content_style is null then null else now() end;
  end if;
  return new;
end;
$$;

create trigger stamp_style_change
  before update on public.profiles
  for each row execute function public.stamp_style_change();
