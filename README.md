# LeadForge

Self-serve web app that scrapes, enriches, and AI-personalizes B2B leads, then exports
them as outreach-ready CSVs.

**Stack:** Next.js 16 (App Router, TS, Tailwind v4) · Supabase (Postgres + Auth, local stack) ·
Apify (`code_crafter/leads-finder` + `compass/crawler-google-places`) · Anymailfinder (email
find + verify) · Anthropic / OpenAI (personalization, user keys) · Instantly (stored for
downstream sending).

## Routes
- `/` — landing
- `/login` — Supabase auth (email/password), `/auth/signout`
- `/config` — onboarding: API keys (encrypted) + AI prompts
- `/scrape` — run a scrape; live status polling; CSV export
- `/order` — job history with per-source counts, cost, CSV download

## How a scrape runs
`POST /api/jobs` inserts a job and kicks `lib/pipeline.ts` detached. The pipeline:
1. **Scrape** — `leads-finder` with the form params.
2. **Fallback** — if results < `minLeads`, top up from Google Maps (`crawler-google-places`).
3. **Dedup** — merge sources, drop duplicate emails + company domains.
4. **Enrich** — Anymailfinder verifies existing emails / finds missing ones.
5. **Personalize** — Anthropic (or OpenAI) writes one opener per lead from your saved prompt.
6. **Persist + meter** — leads saved; job updated with counts, source split, and est. cost.

The browser polls `GET /api/jobs/[id]` for status. Export at `/api/jobs/[id]/export`.

## Security
- Per-user keys (Instantly / Anthropic / OpenAI) are encrypted with **AES-256-GCM**
  (`lib/crypto.ts`) using `MASTER_ENCRYPTION_KEY` before insert, decrypted only inside the
  job. Plaintext keys never reach the client or the database.
- Every table has **RLS**; users only see their own rows.
- Apify + Anymailfinder are platform keys in `.env.local` (owner-supplied).

## Local setup
Prereqs: Node 20+, Docker (for the Supabase local stack), Supabase CLI.

```bash
# 1. Start the local Supabase stack (ports remapped to 553xx in supabase/config.toml)
supabase start
supabase db reset            # applies supabase/migrations/0001_init.sql

# 2. Configure env
cp .env.example .env.local   # fill values from `supabase status`
# Generate the master key:
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Add platform keys: APIFY_TOKEN, ANYMAILFINDER_API_KEY

# 3. Run
npm install
npm run dev                  # http://localhost:3000  (tested on PORT=3007)
```

Then sign up, save your AI key + prompts on `/config`, and run a scrape on `/scrape`.

## Notes
- `LEADFORGE_MIN_LEADS` (default 25) is the Google Maps fallback threshold.
- Cost figures are estimates (see `COST` in `lib/pipeline.ts`); tune to your real rates.
- A scrape needs `APIFY_TOKEN` + `ANYMAILFINDER_API_KEY` set and at least one AI key saved
  in `/config`; without them a job fails fast with a clear error.
