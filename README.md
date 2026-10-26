# QuantZara: TradeZara distributor portal

Distributors apply, get approved, pick videos from the catalog, post them, and submit their post links and views. The admin uploads videos, approves people and verifies posts.

Built with Next.js 15 and Supabase (Auth, Postgres with row-level security, Storage). Deployed on Vercel.

## Pages

| Path | Who | What |
|---|---|---|
| `/` | everyone | Landing page and the five content sides |
| `/signup`, `/login` | everyone | Apply (name, channels, languages, pitch) and log in |
| `/pending` | signed in, not approved | Application status |
| `/catalog` | approved | Videos in five rows: Anime, Pro Desk, Languages, Trader Stories, TradeZara |
| `/catalog/[id]` | approved | Preview, caption, claim, download, add post link |
| `/my` | approved | Claimed videos, posts, views, review status |
| `/admin` | admin | Post review, distributors, videos, upload |
| `/account` | signed in | Edit details, change password |

## One-time setup

1. Create a Supabase project at supabase.com.
2. In the SQL Editor, run `supabase/migrations/0001_init.sql`. This creates the tables, security rules and the `videos` / `thumbnails` storage buckets.
3. In Authentication -> URL Configuration, set:
   - Site URL: `https://quantzara.com`
   - Redirect URLs: `https://quantzara.com/auth/callback`, `http://localhost:3000/auth/callback`
4. Copy `.env.local.example` to `.env.local` and fill in the Project URL and anon key from Project Settings -> API. Add the same two variables in Vercel -> Project -> Settings -> Environment Variables.
5. Sign up on the site, then make yourself admin in the SQL Editor:
   ```sql
   update public.profiles set role = 'admin', status = 'approved' where email = 'you@example.com';
   ```

## Run locally

```bash
npm install
npm run dev
```

## Limits to know

- Supabase free plan: 1 GB storage, 50 MB per file. Pro raises both; then change `MAX_MB` in `app/admin/UploadVideoForm.tsx`.
- Views are self-reported by distributors and verified by the admin. Changing a link or view count sends the post back to review.
