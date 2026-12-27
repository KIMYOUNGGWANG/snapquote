# SnapQuote

SnapQuote is a field-first quoting app for owner-operators and small trade crews.

Core promise:

> Quote the job before you drive off.

It is built for the jobs where office software usually fails:

- weak-signal basements, crawlspaces, and job sites
- dirty hands where voice is faster than typing
- rough or broken English that still needs to become a clean customer quote

## Current status

As of 2026-12-27: private beta with no real users yet. The core loop is
capture → AI estimate → PDF → email/SMS → customer approval portal → Stripe payment →
job completion report with balance payment.

Tests replace the AI with a fake, so they do not prove that production can generate a quote.
CI (`.github/workflows/test.yml`) runs the type check, lint, and `pnpm test`. It does not run the build or Playwright.

Blocking a paid launch:

- The OpenAI account has no credits (checked 2026-12-27), so production `/api/generate` returns 500
- `RESEND_FROM_EMAIL` is set in Vercel and Supabase; the sending domain must be verified in Resend
- Automatic follow-up is off. `cron-scheduler` is deployed, but the schedule must be enabled by hand (commands at
  the end of `supabase/migrations/20261201090000_schedule_followup_automation.sql`)

Full feature, API, and schema inventory: [docs/DEVELOPMENT_STATUS.md](./docs/DEVELOPMENT_STATUS.md)

## Core workflows

- Photo / voice / text capture -> transcript -> structured English estimate
- PDF preview, download, email and SMS delivery
- Customer portal (`/q/[token]`): approve or request changes, pay, view completion report
- Stripe Connect payment links (full, deposit, custom) with server-side payment ledger
- Job completion report: photos matched to line items by AI, then balance payment link
- Offline capture with IndexedDB and later sync
- Subscription plans (Free / Starter / Pro / Team) with monthly usage limits
- Team workspaces, QuickBooks invoice sync, referrals

## Tech stack

| Area | Stack |
| --- | --- |
| Frontend | Next.js 16, React 18, TypeScript, Tailwind CSS |
| Local-first | IndexedDB via `idb`, hand-written service worker (`public/sw.js`) |
| Backend | Supabase Auth, Postgres + RLS, Storage, Edge Functions |
| AI | Gemini `gemini-2.5-flash` when `GEMINI_API_KEY` is set, otherwise OpenAI `gpt-4o`; `whisper-1` for voice |
| Documents | `@react-pdf/renderer` (client-side) |
| Payments | Stripe Connect (customer payments) + Stripe Billing (subscriptions) |
| Messaging | Resend and optional Twilio |
| Integrations | QuickBooks Online |

## Quick start

1. Install dependencies.

```bash
pnpm install
```

2. Copy the example environment file and fill in the required values.

```bash
cp .env.example .env.local
```

3. Start the app.

```bash
pnpm dev
```

Open `http://localhost:3000`.

## Environment variables

Use `.env.example` as the source of truth.

Required for the core quote flow:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`

Required for billing:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_BILLING_WEBHOOK_SECRET`
- `STRIPE_BILLING_PRICE_STARTER_MONTHLY`
- `STRIPE_BILLING_PRICE_PRO_MONTHLY`
- `STRIPE_BILLING_PRICE_TEAM_MONTHLY`

Required for email and operational alerts:

- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` — sender address on a domain verified in Resend (e.g. `no-reply@<your-domain>`).
  Without it, mail goes from `onboarding@resend.dev`, which Resend only delivers to the account owner.
- `OPS_ALERT_EMAIL`

Optional but recommended:

- `CRON_SECRET`
- `RATE_LIMIT_PROVIDER=upstash`
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER`
- `GEMINI_API_KEY`

## Supabase Auth setup

OAuth and magic-link redirects must point at a domain that actually resolves.
If sign-in lands on `snapquote.app` with `DNS_PROBE_FINISHED_NXDOMAIN`, either
connect DNS for that domain or replace it in Supabase with the real production
URL.

In Supabase Dashboard -> Authentication -> URL Configuration:

- Set Site URL to the real production app URL.
- Add Redirect URLs for production, local development, and Vercel previews:
  - `https://<production-domain>/**`
  - `http://localhost:3000/**`
  - `https://*-<vercel-team-or-account-slug>.vercel.app/**`

In Authentication -> Providers -> Google:

- Enable Google.
- Add the Google Client ID and Client Secret.
- In Google Cloud, set the authorized redirect URI to the Supabase callback URL:
  `https://<project-ref>.supabase.co/auth/v1/callback`.

If custom Supabase email templates are enabled, make sure magic-link templates
use `{{ .RedirectTo }}` rather than hard-coding `{{ .SiteURL }}` so the app's
`/auth/callback` redirect is honored.

## Useful commands

```bash
pnpm dev
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
pnpm start
pnpm validate:env --preset=beta
pnpm smoke:deploy --base-url=http://127.0.0.1:3000
```

## Project structure

```text
app/
  api/                     48 API routes (AI, billing, payments, messaging, portal, team, QuickBooks)
  new-estimate/            Core field quote builder
  history/                 Saved quotes, payments, completion reports
  q/[token]/               Public customer portal
  landing/, pricing/       Marketing and self-serve pricing

components/
  new-estimate/            Quote builder pieces
  job-completion/          Completion report flow
  customer-portal/         Portal UI
  estimate-pdf.tsx         PDF document renderer

lib/
  ai/                      Prompts and provider selection
  server/                  Auth, usage quota, Stripe, QuickBooks, team helpers
  db.ts, sync.ts           IndexedDB stores and Supabase sync

supabase/
  migrations/              Source of truth for the schema
  functions/               cron-scheduler, send-message
```

## Documentation

`.gitignore` excludes `*.md`, so only these docs are tracked:

- [Development status](./docs/DEVELOPMENT_STATUS.md) — what the code does today
- [Master specification](./MASTER_SPECIFICATION.md) — product, market, pricing
- [Lead catcher plan](./docs/LEAD_CATCHER_PLAN.md)
- [Agent context](./AGENTS.md)

## License

MIT
