-- Many linked accounts per platform (e.g. every Instagram account in your Meta business),
-- and posting to a chosen account instead of "the" Instagram account.

alter table public.social_accounts drop constraint if exists social_accounts_user_id_platform_key;
alter table public.social_accounts add constraint social_accounts_user_platform_external_key unique (user_id, platform, external_id);

-- How the account was linked: 'instagram' (Instagram Login, graph.instagram.com),
-- 'facebook' (Facebook Login through a Page, graph.facebook.com) or 'x'.
alter table public.social_accounts add column via text;
update public.social_accounts set via = case when platform = 'x' then 'x' else 'instagram' end where via is null;
alter table public.social_accounts alter column via set not null;
alter table public.social_accounts add constraint social_accounts_via_check check (via in ('instagram', 'facebook', 'x'));
alter table public.social_accounts add column picture_url text;

-- Which account a post went to (older jobs used the single account per platform).
alter table public.publish_jobs add column account_id uuid references public.social_accounts (id) on delete set null;
