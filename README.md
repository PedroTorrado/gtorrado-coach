# Coach

GT's marathon and health coach: a phone app (PWA) with Claude as the coach, built on Garmin, Runna (via Google Calendar) and the plan documents in `/knowledge`.

- **Today**: readiness vs baseline, today's Runna session with paces, today's gym session, carbs/protein for the day type, flags from the plan's rules, calendar items.
- **Coach**: chat with Claude (Sonnet 5.5). It reads Garmin, the Runna plan, calendars and the plan docs, asks questions with tappable answers, and saves agreed decisions to a coach log.
- **Morning briefing**: a push notification around 06:30 with 2–3 lines (Haiku drafts it; Sonnet only when something is flagged).
- **Settings**: notifications, monthly Claude cost, sync status.

Running, Strength, Nutrition and Lifestyle tabs arrive in phases 2 and 3.

## How it fits together

```
Garmin ──► garmin-claude worker (VPS) ──► Neon: schema "garmin"
Google Calendar, Anthropic API ◄──► this app (Vercel) ◄──► Neon: schema "app"
```

The app never logs in to Garmin. The garmin-claude worker does that and writes into the same Neon database (see that repo's README, "Storing the history in Postgres").

## Setup (once, about 30 minutes)

### 1. Neon
Use the `coach` database that garmin-claude writes to. Copy its connection string (Neon → Connect). The app creates its own tables in schema `app` when it's deployed.

### 2. Google OAuth client
1. https://console.cloud.google.com → create a project (e.g. "Coach").
2. **APIs & Services → Library → Google Calendar API → Enable.**
3. **OAuth consent screen**: External, app name "Coach", your email as support and developer contact. Add scope `.../auth/calendar.readonly`. Under **Test users** add your Gmail address. (Leaving it in "Testing" is fine for a single user, but Google then expires the refresh token after 7 days; click **Publish app** to avoid that. Google shows an "unverified app" warning on sign-in, which is expected for your own app.)
4. **Credentials → Create credentials → OAuth client ID → Web application.** Authorised redirect URI: `https://<your-app>.vercel.app/api/auth/callback`. Copy the client ID and secret.

### 3. Keys
No terminal? The Coach keys page (linked in the project thread) makes all five in the browser with copy buttons. Or, on your laptop:
```bash
openssl rand -base64 32   # SESSION_SECRET
openssl rand -base64 32   # ENCRYPTION_KEY
openssl rand -base64 32   # CRON_SECRET
npx web-push generate-vapid-keys   # public → NEXT_PUBLIC_VAPID_PUBLIC_KEY, private → VAPID_PRIVATE_KEY
```
Anthropic key (optional, see below): https://console.anthropic.com → API keys.

### 4. Vercel
1. **Add New → Project →** import `gtorrado/gtorrado-coach`. Framework: Next.js (detected).
2. **Environment Variables** (all environments):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon `coach` connection string |
| `ALLOWED_EMAIL` | your Gmail address (the only account that can sign in) |
| `APP_URL` | `https://<your-app>.vercel.app` (no trailing slash) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from step 2 |
| `SESSION_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET` | from step 3 |
| `ANTHROPIC_API_KEY` | optional: your Claude API key. Leave it out and the coach chat shows "coming soon" and the briefing is written by fixed rules, at no cost |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | from step 3 |
| `VAPID_SUBJECT` | `mailto:<your email>` |

3. **Deploy.** The build applies database migrations and loads the knowledge docs.

Secrets live only in Vercel's env vars. The Google refresh token is stored AES-256-GCM encrypted with `ENCRYPTION_KEY`.

## Install on iPhone and turn on notifications
1. Open `https://<your-app>.vercel.app` in **Safari** and sign in with Google.
2. Tap **Share → Add to Home Screen → Add**.
3. Open **Coach** from the Home Screen (notifications only work from there, iOS 16.4+).
4. **Settings → Turn on notifications → Allow.** A test notification arrives within seconds.
5. Settings → **Sync calendars now**: it should list counts for runna, strength, travel and primary ("not found" means a calendar name doesn't match; set `CAL_RUNNA`, `CAL_STRENGTH` or `CAL_TRAVEL`).

## Schedules
`vercel.json` runs `/api/jobs/briefing` daily at 06:30 UTC (06:30 London in winter, 07:30 in summer; Vercel Hobby may fire it any time within that hour) and `/api/jobs/sync` at 12:00 UTC. The calendars also refresh every morning before the briefing and whenever you tap **Sync calendars now**. For exact London times, call the same URLs from any scheduler with `Authorization: Bearer $CRON_SECRET`:
```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<your-app>.vercel.app/api/jobs/briefing
```
The briefing sends once per day; a second call the same day does nothing (add `?force=1` to resend).

## Knowledge docs
Put your exported plan docs in `/knowledge` with the names listed in `knowledge/README.md`, commit, and either redeploy or tap **Settings → Reload knowledge docs**. Each reload keeps the previous version in `app.knowledge_versions`.

## When Garmin stops syncing
Today shows "Garmin synced …" at the bottom and Settings shows any sync error. Garmin tokens live on the garmin-claude server, not here. If Garmin logged you out (for example after a password change), on the server run:
```bash
cd ~/garmin-claude && bash deploy/setup-vps.sh   # asks for Garmin email, password and 2FA code
```
or log in on your laptop with `python login.py` (garmin-claude repo) and put the printed token in `deploy/.env` as `GARMIN_TOKENS`, then `sudo docker compose up -d`.

## Google sign-in expired
Settings shows "Google Calendar: not connected". Tap it and sign in again.

## Costs
Settings shows month-to-date spend and a projection, from every call's token usage (`app.llm_calls`). Chat uses Sonnet 5.5 at low effort with the rules and docs prompt-cached for an hour; background jobs use Haiku 5.5. Expect roughly $10–25 a month, mostly chat. Chat requests have server-side refusal fallbacks switched on (`fallbacks: "default"`), so a rare safety decline is retried on another model instead of failing.

## Development
```bash
npm install
cp .env.example .env.local   # fill in; APP_URL=http://localhost:3000
npm run db:migrate
npm run dev
npm test            # unit tests (Runna parser, flags, auth, pricing…)
npx tsc --noEmit
```
