-- Studio: Claude makes videos in Anthropic's hosted sandbox (Managed Agents) and the
-- result is saved straight into the catalog. Admin-only.

-- IDs of the Managed Agents agent and environment, created once from the Studio page.
create table public.studio_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table public.studio_jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('anime', 'pro', 'languages', 'traders', 'tradezara')),
  kit_id uuid references public.creation_kits (id) on delete set null,
  model text not null,
  effort text not null,
  instructions text not null default '',
  inputs jsonb not null default '[]'::jsonb,       -- [{name, path, kind}] in the videos bucket
  budget_cents int not null default 2000,
  publish boolean not null default true,           -- put the finished video straight into the catalog
  session_id text,
  status text not null default 'starting'
    check (status in ('starting', 'running', 'waiting', 'finishing', 'done', 'error', 'stopped')),
  output_path text not null,                       -- where the sandbox uploads the MP4 (videos bucket)
  thumbnail_path text not null,                    -- where it uploads a JPG frame (thumbnails bucket)
  video_id uuid references public.videos (id) on delete set null,
  cost_cents int,
  error text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.studio_settings enable row level security;
alter table public.studio_jobs enable row level security;
create policy "admins manage studio settings" on public.studio_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admins manage studio jobs" on public.studio_jobs for all using (public.is_admin()) with check (public.is_admin());
