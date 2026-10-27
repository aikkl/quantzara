-- Linked social accounts (Instagram, X) and one-click posting jobs.

-- One row per linked account. Tokens are AES-256-GCM encrypted by the server
-- with TOKEN_ENCRYPTION_KEY, so even the owner only ever sees ciphertext.
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'x')),
  external_id text not null,
  username text not null default '',
  token_enc text not null,
  refresh_enc text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform)
);

alter table public.social_accounts enable row level security;
create policy "own social accounts" on public.social_accounts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- A "Submit post" request for one platform. The browser polls it forward step by step.
create table public.publish_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  claim_id uuid not null references public.claims (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'x')),
  caption text not null default '',
  status text not null default 'uploading'
    check (status in ('uploading', 'processing', 'publishing', 'done', 'error')),
  external_ref text,          -- Instagram container id / X media id while processing
  result_url text,            -- link to the live post when done
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.publish_jobs enable row level security;
create policy "own publish jobs" on public.publish_jobs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admins read publish jobs" on public.publish_jobs
  for select using (public.is_admin());

create index publish_jobs_user_idx on public.publish_jobs (user_id, created_at desc);
