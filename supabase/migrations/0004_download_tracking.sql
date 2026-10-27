-- Track when a distributor downloads a claimed video (before they mark it posted).
alter table public.claims add column downloaded_at timestamptz;
