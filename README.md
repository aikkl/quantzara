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
| `/music` | admin | Background Music: free-license tracks by mood, play, download, credit lines (run `0011_background_music.sql`) |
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

## One-tap posting (Instagram + X)

Distributors link accounts on `/accounts`, then press **Submit post** on any claimed video.
Run `supabase/migrations/0005_social_accounts_and_publish_jobs.sql` first, then set these on the Vercel project:

| Variable | Where it comes from |
|---|---|
| `TOKEN_ENCRYPTION_KEY` | Any long random string (already set) |
| `NEXT_PUBLIC_SITE_URL` | `https://quantzara.com` (already set) |
| `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | Meta app → Instagram → API setup with Instagram login |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | X developer portal → your app → Keys and tokens → OAuth 2.0 Client ID and Secret |

**Meta app:** create a Business app, add the Instagram product ("API setup with Instagram login"), set the redirect URL to
`https://quantzara.com/api/connect/instagram/callback`, and add each distributor under App roles → Instagram testers.
In development mode, only those testers can link, so no app review is needed for a private team.

**X app:** in User authentication settings choose OAuth 2.0, type "Web App", permissions "Read and write", callback
`https://quantzara.com/api/connect/x/callback`, website `https://quantzara.com`. Posting is billed pay-per-use from your X developer credits.

## Run locally

```bash
npm install
npm run dev
```

## Limits to know

- Supabase free plan: 1 GB storage, 50 MB per file. Pro raises both; then change `MAX_MB` in `app/admin/UploadVideoForm.tsx`.
- Views are self-reported by distributors and verified by the admin. Changing a link or view count sends the post back to review.
