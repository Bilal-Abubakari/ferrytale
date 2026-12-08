# Launching Ferrytale

Everything in the repo is ready to deploy. What's left needs accounts and keys that only the owner can create. This guide lists them, then walks through the deploy in order. None of these values belong in git: each step says where it goes.

## 1. Accounts and keys you'll need

| # | What | Where to get it | Where it goes | Required? |
|---|---|---|---|---|
| 1 | **Supabase project** (free tier is fine to start) | supabase.com → New project. Pick a region near your players. | Its **project ref** and **database password** go in GitHub secrets (step 3) | Yes, for online features |
| 2 | **Supabase access token** | supabase.com/dashboard/account/tokens (or just run `npx supabase login`, which signs in through the browser) | GitHub secret `SUPABASE_ACCESS_TOKEN` | Yes, for the deploy workflow (or run the CLI yourself) |
| 3 | **Supabase URL and anon / publishable key** | Project → Settings → API | Vercel env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Yes |
| 4 | **Supabase service role key** | Created automatically | Nowhere. Edge Functions receive it from Supabase, so never copy it anywhere | n/a |
| 5 | **SMTP provider** (Resend, Postmark, SES, …) and a sending address | Your provider | Supabase → Auth → SMTP settings | Yes, for magic links (the built-in mailer only sends a few emails an hour, to team members) |
| 6 | **VAPID key pair** for Web Push | `npx web-push generate-vapid-keys --json` | Public key: Vercel `VITE_VAPID_PUBLIC_KEY` **and** Supabase secret `VAPID_PUBLIC_KEY`. Private key: Supabase secret `VAPID_PRIVATE_KEY` only | Yes, for reminders |
| 7 | **A contact email** for push services | Any address you read | Supabase secret `VAPID_SUBJECT=mailto:you@…` | Yes, for reminders |
| 8 | **CRON_SECRET** | `openssl rand -hex 32` | Supabase secret `CRON_SECRET`, and once in the scheduling SQL (step 5) | Yes, for reminders |
| 9 | **Vercel account**, linked to the GitHub repo | vercel.com → Add New → Project → import `ferrytale` | Vercel | Yes |
| 10 | **Domain** (optional) | Any registrar | Vercel → Domains; then `ALLOWED_ORIGINS` and the Supabase redirect URLs | Optional (`*.vercel.app` works) |
| 11 | **Google OAuth client** (optional) | Google Cloud Console → APIs & Services → Credentials → OAuth client (Web). Consent screen: app name, the privacy URL `https://<site>/privacy`, support email | Supabase → Auth → Providers → Google (client id + secret); then Vercel `VITE_GOOGLE_SIGN_IN=true` | Optional |
| 12 | **Sentry or GlitchTip project** (optional) | sentry.io → new Browser JavaScript project → DSN | Vercel `VITE_SENTRY_DSN` | Optional |

## 2. Supabase: auth settings (dashboard)

In **Authentication → Sign In / Providers**:
- **Allow anonymous sign-ins:** on. Every player starts as a guest.
- **Email:** on, with **Confirm email** on. Magic links are used, so no passwords.
- **Google:** only if you have item 11.

In **Authentication → URL Configuration**:
- **Site URL:** `https://<your domain or project>.vercel.app`
- **Redirect URLs:** the same URL, plus `https://<project>-*.vercel.app/**` if you want preview deploys to sign in.

In **Authentication → Rate Limits**:
- Keep anonymous sign-ins at the default (30 an hour per IP). The local value of 2000 in `config.jsonc` is only there so the tests can run.
- Optional: turn on CAPTCHA (Cloudflare Turnstile) under **Attack Protection** if bots start farming guest accounts.

In **Authentication → Emails → SMTP**: your provider from item 5.

In **Authentication → Emails → Templates**, paste the branded templates:
- **Magic Link:** `supabase/templates/magic-link.html`
- **Change Email Address:** `supabase/templates/email-change.html`. Linking an email to a guest uses this one.

## 3. Supabase: database and functions

You can deploy from your machine:

```sh
npx supabase login                       # opens the browser, or uses SUPABASE_ACCESS_TOKEN
npx supabase link --project-ref <ref>
npx supabase db push                     # applies supabase/migrations
npx supabase secrets set \
  VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:… \
  CRON_SECRET=… ALLOWED_ORIGINS=https://<your site>
npx supabase functions deploy
```

Or from GitHub:
1. Add the secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` and `SUPABASE_DB_PASSWORD` (Settings → Secrets → Actions), in an environment named `production`.
2. Run **Actions → Deploy Supabase → Run workflow**.

The workflow never runs by itself. Run `supabase secrets set` once from your machine either way.

`ALLOWED_ORIGINS` is a comma-separated list. The functions reply with CORS only for these origins. Add every domain that serves the game.

Remote config defaults (`hints_per_day` and the others) come with the migrations, and existing values are never overwritten.

## 4. Vercel

1. Import the GitHub repo. Keep the root directory as the repo root: `vercel.json` sets the install and build commands and the output folder (`apps/web/dist`).
2. Add these environment variables (Production, and Preview if you want online features there):

   | Variable | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | item 3. Not needed if you added Supabase through Vercel's Supabase integration: the build also reads its `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL` |
   | `VITE_SUPABASE_ANON_KEY` | item 3. Same: the integration's `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or publishable key) works. Its service role key is never read by the build |
   | `VITE_VAPID_PUBLIC_KEY` | item 6 (public half) |
   | `VITE_GOOGLE_SIGN_IN` | `false` (or `true` with item 11) |
   | `VITE_SENTRY_DSN` | item 12, optional |
   | `SITE_URL` | optional; defaults to Vercel's production domain (used by the social share card) |

3. Deploy. With the Git integration, every push to `main` deploys, so the 4:30 pm push window covers deploys too.

`vercel.json` also sets:
- **Caching:** hashed assets are immutable for a year; `index.html`, `sw.js` and the manifest are `no-cache`, so updates arrive promptly.
- **Security headers:** a strict CSP (scripts only from the site; network only to `*.supabase.co` and Sentry ingest), HSTS, `nosniff`, no framing, and a locked-down Permissions-Policy.
- **Clean URLs:** `/privacy` is the public privacy policy.

If you use a **Supabase custom domain** or **GlitchTip**, add that host to `connect-src` in `vercel.json`. The PWA e2e tests run under this exact policy (`vite preview` reads it), so a missing host shows up as a failing test.

## 5. Push reminders: schedule the hourly job

In the Supabase SQL editor (pg_cron and pg_net are enabled by the migrations):

```sql
select public.schedule_push_reminders('https://<ref>.supabase.co/functions/v1/push-reminders', '<CRON_SECRET>');
```

Run it again whenever you rotate `CRON_SECRET`. To check it:

```sql
select jobname, schedule from cron.job;
select * from cron.job_run_details order by start_time desc limit 5;
```

## 6. Smoke test after the first deploy

- [ ] The title screen loads, and in DevTools → Application the service worker is active and the manifest is valid.
- [ ] Reload offline (DevTools → Network → Offline): the game still plays.
- [ ] Win level 1. The per-level leaderboard shows your captain name within a few seconds.
- [ ] The Daily Puzzle: solve it, and check the leaderboard and share text.
- [ ] Link an email. The magic link arrives through your SMTP and comes back to the site signed in.
- [ ] Turn on reminders on Android Chrome (or an installed iOS app). Then run `select net.http_post(...)` from the cron job's command by hand, at your chosen hour, to see a notification.
- [ ] Use *Delete my data* on a test account: the row disappears from `auth.users`.
- [ ] `/privacy` loads. The response headers include `content-security-policy`.
- [ ] Optional: throw an error from the console (`setTimeout(() => { throw new Error('test') })`) and see it in Sentry and in `events`.

## 7. After launch

- **Releases:** merge to `main` after 4:30 pm. Vercel deploys, and players see "A new version is ready" the next time they open the game.
- **Database changes:** add a migration, test it locally (`supabase db reset`, `pnpm test:backend`), then run *Deploy Supabase*.
- **Monitoring:** see the README section on monitoring for crash and Web Vitals queries.
- **Rotating keys:** see `supabase/README.md` for VAPID. For `CRON_SECRET`, set it, then re-run step 5.
