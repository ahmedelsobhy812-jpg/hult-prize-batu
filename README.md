# Hult Prize BATU

Registration and work-tracking platform for the Hult Prize organizing team at Borg El Arab Technological University.

- Next.js 15 (App Router), TypeScript, Tailwind CSS 4, Framer Motion
- Supabase for accounts, sessions, activity, monitoring and audit logs
- Google Sheets (through an Apps Script web app) as the only store of team registrations

## How registration stays safe

1. The browser creates one request ID per form and keeps it until the sheet confirms the team.
2. `begin_submission` checks, in the database, that the form is open and the user has access. It returns the same state for a repeated ID.
3. The server signs the request (HMAC-SHA256 over timestamp and body) and calls the Apps Script.
4. Apps Script takes a script lock, looks for the request ID in the sheet and appends only if it is absent. It answers with a receipt signed with the same secret.
5. `finish_submission` accepts the receipt only if the signature matches, then marks the submission as succeeded. The counter counts only succeeded submissions.

A timeout followed by a retry therefore cannot produce a second row.

## Environment variables

| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel | `https://zcthiicxuvjopqvgqths.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel | the project's anon (publishable) key |
| `NEXT_PUBLIC_SITE_URL` | Vercel | production URL, used in password reset links |
| `SHEETS_WEBAPP_URL` | Vercel | the Apps Script web app URL (ends in `/exec`) |
| `SHEETS_HMAC_SECRET` | Vercel | same value as `HMAC_SECRET` in Apps Script and `private.secrets.sheets_hmac` in the database |

No service-role key is used anywhere. All privileged work happens in `security definer` functions that check `is_admin()`.

## Connecting the Google Sheet

1. Create a new Google Sheet. Name it anything.
2. Extensions > Apps Script. Replace the contents of `Code.gs` with `apps-script/Code.gs`.
3. Project Settings > Script properties > add `HMAC_SECRET` with the shared secret.
4. Run the `setup` function once and approve the permissions.
5. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copy the `/exec` URL into `SHEETS_WEBAPP_URL`.
6. In the admin settings page, use "Test connection".

The `Registrations` tab and its header row are created on the first request. Do not rename or reorder the first columns.

To rotate the secret, update it in Supabase (`update private.secrets set value = '…' where name = 'sheets_hmac'`), Apps Script and Vercel together.

## Project accounts, credentials and WhatsApp

- After the Sheet confirms a registration, the server creates a project login (`/login`, "Project" tab). Credentials are shown to the submitting user (registration success screen and their dashboard), persist until that user's next *successful* registration, and are visible to nobody else.
- Passwords are stored as Supabase Auth hashes. A copy is kept AES-256-GCM encrypted (`CREDENTIAL_VAULT_KEY`) so the admin can retrieve it; decryption happens only in server actions, and every admin view is written to `audit_logs` (`project.credentials_view`).
- If the Sheet saved but account creation failed, a banner offers "Create the account now" (user) / "Recover accounts" (admin). The Sheet is never written twice.
- Migrations live in `supabase/migrations/` and are already applied to the linked project.
- Alerts use a **Telegram bot**. Create it with @BotFather, put the env vars from `.env.example` on Vercel, then register the webhook once (replace the three values):
  `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<your-domain>/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>`
  Each project presses "Connect Telegram" in its dashboard, opens the bot and taps Start. Only linked projects get alerts; the full text always stays on the site. `/stop` in the bot unlinks. `TELEGRAM_WORKER_SECRET` is the value of `private.secrets.worker_secret` in Supabase.
- `vercel.json` retries the queue daily (Hobby limit); new alerts are sent immediately when published. For faster retries use pg_cron + pg_net or the "Send queued alerts now" button.
- Startups contacts keep a plain `wa.me` WhatsApp link in the project dashboard (no WhatsApp API involved).

## Supabase checklist

- Authentication > URL configuration: set the site URL and add `https://<domain>/auth/callback` to the redirect URLs.
- Authentication > Providers > Google: add the OAuth client ID and secret. Authorized redirect URI: `https://zcthiicxuvjopqvgqths.supabase.co/auth/v1/callback`.
- Authentication > SMTP: configure a real provider. The built-in sender only delivers to team members and is rate limited, so password reset emails will not reach other users without it.
- Authentication > Passwords: enable leaked password protection.

## Admin account

The admin is a normal Supabase user with `role = 'admin'`. Change its password from Users > key icon. Email login goes through the same account.

## Settings that need a decision

- Team size: the original form says 2–5, its eligibility text says 2–4. The admin settings page holds the official range and the form and the statement follow it.
- New accounts: approval is on by default.
- Session timeout: 120 seconds without a heartbeat.

## Development

```
npm install
cp .env.example .env.local   # fill in the values
npm run dev
npm run lint                  # type-check
```

Database changes live in the Supabase project as migrations (`core_schema`, `accounts_and_auth_functions`, `sessions_events_submissions`, `monitoring_keepalive`).
