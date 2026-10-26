-- QuantZara distributor portal: tables, roles, row-level security and storage.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  handles text not null default '',          -- social handles, free text
  languages text not null default '',        -- languages they post in, free text
  pitch text not null default '',            -- why they want to join
  role text not null default 'distributor' check (role in ('distributor', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- Helpers used by the policies below. security definer so they can read profiles without recursion.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and (status = 'approved' or role = 'admin'));
$$;

-- Create a profile when someone signs up, using the fields from the sign-up form.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, handles, languages, pitch)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'handles', ''),
    coalesce(new.raw_user_meta_data ->> 'languages', ''),
    coalesce(new.raw_user_meta_data ->> 'pitch', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Distributors may edit their own details but never their role or approval status.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null for the SQL editor / service role; RLS already blocks anonymous updates.
  if auth.uid() is null then return new; end if;
  if not public.is_admin() and (new.role is distinct from old.role or new.status is distinct from old.status) then
    raise exception 'Only admins can change role or status';
  end if;
  return new;
end;
$$;

create trigger guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

alter table public.profiles enable row level security;

create policy "read own profile or admin reads all" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "update own profile or admin updates all" on public.profiles
  for update using (id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Videos (the catalog)
-- ---------------------------------------------------------------------------
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  caption text not null default '',          -- suggested caption distributors can copy
  hashtags text not null default '',
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  language text not null default 'English',
  video_path text not null,                  -- object path in the private "videos" bucket
  thumbnail_path text,                       -- object path in the public "thumbnails" bucket
  duration_seconds int,
  is_published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.videos enable row level security;

create policy "approved distributors read published videos" on public.videos
  for select using ((is_published and public.is_approved()) or public.is_admin());
create policy "admins insert videos" on public.videos for insert with check (public.is_admin());
create policy "admins update videos" on public.videos for update using (public.is_admin());
create policy "admins delete videos" on public.videos for delete using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Claims (a distributor picked a video)
-- ---------------------------------------------------------------------------
create table public.claims (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  distributor_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (video_id, distributor_id)
);

alter table public.claims enable row level security;

create policy "read own claims or admin" on public.claims
  for select using (distributor_id = auth.uid() or public.is_admin());
create policy "approved distributors claim" on public.claims
  for insert with check (distributor_id = auth.uid() and public.is_approved());
create policy "remove own claim" on public.claims
  for delete using (distributor_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Posts (where a claimed video was posted, and how it's doing)
-- ---------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  distributor_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'instagram', 'youtube', 'x', 'facebook', 'other')),
  url text not null,
  views int not null default 0 check (views >= 0),
  status text not null default 'submitted' check (status in ('submitted', 'verified', 'rejected')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts enable row level security;

create policy "read own posts or admin" on public.posts
  for select using (distributor_id = auth.uid() or public.is_admin());
create policy "approved distributors add posts to their claims" on public.posts
  for insert with check (
    distributor_id = auth.uid()
    and public.is_approved()
    and exists (select 1 from public.claims c where c.id = claim_id and c.distributor_id = auth.uid() and c.video_id = posts.video_id)
  );
create policy "update own posts or admin" on public.posts
  for update using (distributor_id = auth.uid() or public.is_admin());
create policy "delete own posts or admin" on public.posts
  for delete using (distributor_id = auth.uid() or public.is_admin());

-- Distributors can update link and views; only admins can verify/reject.
-- A distributor changing the link or views sends the post back for review.
create or replace function public.guard_post_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null and not public.is_admin() then
    if new.status is distinct from old.status or new.admin_note is distinct from old.admin_note
       or new.distributor_id is distinct from old.distributor_id or new.claim_id is distinct from old.claim_id
       or new.video_id is distinct from old.video_id then
      raise exception 'Only admins can change review fields';
    end if;
    if new.url is distinct from old.url or new.views is distinct from old.views then
      new.status := 'submitted';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_post_update
  before update on public.posts
  for each row execute function public.guard_post_update();

create index posts_distributor_idx on public.posts (distributor_id);
create index posts_video_idx on public.posts (video_id);
create index claims_distributor_idx on public.claims (distributor_id);

-- ---------------------------------------------------------------------------
-- Storage: private videos (signed links for approved users), public thumbnails
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('videos', 'videos', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('thumbnails', 'thumbnails', true)
  on conflict (id) do nothing;

create policy "approved users read videos" on storage.objects
  for select using (bucket_id = 'videos' and public.is_approved());
create policy "admins upload videos" on storage.objects
  for insert with check (bucket_id in ('videos', 'thumbnails') and public.is_admin());
create policy "admins update media" on storage.objects
  for update using (bucket_id in ('videos', 'thumbnails') and public.is_admin());
create policy "admins delete media" on storage.objects
  for delete using (bucket_id in ('videos', 'thumbnails') and public.is_admin());

-- ---------------------------------------------------------------------------
-- After you sign up on the site, make yourself the admin (replace the email):
--   update public.profiles set role = 'admin', status = 'approved' where email = 'you@example.com';
-- Run that here in the SQL editor: the guard trigger lets it through because there is no signed-in user there.
-- ---------------------------------------------------------------------------
