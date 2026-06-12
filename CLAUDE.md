# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> ⚠️ **Next.js 16.2** — read the matching guide in `node_modules/next/dist/docs/` before writing Next code. Conventions differ from older versions (notably: `middleware.ts` is replaced by `proxy.ts` exporting `proxy()`; `cookies()` is async).

## What this is

LeadForge — a lead-scraping SaaS. A user supplies a niche/location, the app scrapes business leads, enriches emails, generates AI personalization per lead, and exports CSV. Stack: Next.js 16 (App Router, RSC) + React 19 + TypeScript + Tailwind v4 + Supabase (Postgres/Auth/RLS). Deployed on Netlify + Supabase cloud.

## Commands

```bash
npm run dev      # next dev — local dev server
npm run build    # next build — must stay green before deploy
npm run lint     # eslint (flat config, eslint-config-next)
```

No test suite exists. Verification is manual: build green + exercise routes.

**Supabase local stack** (ports remapped off the defaults to avoid a clash with another project):
```bash
supabase start                              # API :55321  DB :55322  Studio :55323
supabase db reset                           # re-apply all migrations to local DB
supabase migration new <name>               # scaffold a new migration in supabase/migrations/
supabase gen types typescript --local > src/lib/supabase/types.ts   # regen DB types after a schema change
```

**Cloud** (project ref `zwdrdizzokzpwrrbrkgn`, Frankfurt): `supabase db push` to ship migrations; `netlify deploy --build --prod` to deploy.

Node 24 runs TS natively, but `npx tsx -e "<inline>"` breaks under Git Bash — write a temp `.mts` file and run `node file.mts` instead.

## Architecture

### The pipeline is the core
`src/lib/pipeline.ts::runPipeline(jobId, userId, params)` is the whole product. Phases, each writing status + `progress` back to the `jobs` row so the client can poll: **scraping → enriching → personalizing → done/failed**. It never throws to its caller — all failures land in the job row's `error`/`status`.

Source strategy (non-demo): `leads-finder` (Apify, off by default — needs a PAID Apify plan, gated behind `LEADFORGE_ENABLE_LEADSFINDER=true`) → **Google Maps** (`compass/crawler-google-places`, the real primary on the free plan) runs whenever more leads are still needed → dedup by email+domain → Anymailfinder find/verify *only if* `ANYMAILFINDER_API_KEY` is set, else free fallback scrapes the lead's website for a contact email → AI personalization (always runs) → persist to `leads`. A running USD cost estimate is metered per phase (`COST` table in pipeline.ts) and shown to the user.

### Job dispatch differs by environment — this is the deploy gotcha
`POST /api/jobs` creates the job row, then kicks the pipeline:
- **Locally** (persistent Node server): `void runPipeline(...)` detached fire-and-forget.
- **On Netlify** (serverless — a detached promise is killed on function return): when `SITE_URL`/`URL` is set, it HTTP-POSTs to the **Netlify Background Function** `netlify/functions/pipeline-background.mts` (15-min budget), authenticated with `x-pipeline-secret` === `PIPELINE_SECRET`.

The client polls `GET /api/jobs/[id]` for status + progress. There is no websocket/queue.

**Bundling rule (load-bearing):** the pipeline and the background function must **never** transitively import `next/headers`, or the standalone function fails at runtime with `ERR_MODULE_NOT_FOUND` and jobs hang in `pending`. This is why key access is split:
- `src/lib/keys.ts` — `getDecryptedKeys()`, admin client + crypto only. Used by the pipeline/background fn.
- `src/lib/config.ts` — `getConfig()`/`isOnboarded()`, cookie-based server client (`next/headers`). Used by RSC/routes only.

Do not import `config.ts` (or anything reaching `supabase/server.ts`) from pipeline code.

### Security model
- User API keys (Instantly/Anthropic/OpenAI) are encrypted **at rest** with AES-256-GCM (`src/lib/crypto.ts`, `MASTER_ENCRYPTION_KEY` = 32-byte base64). Ciphertext is stored in `configs.*_key_enc` with a `v1:` prefix; the `POST /api/config` route masks keys on read. Platform keys (Apify/Anymailfinder/Supabase) live in env, never the DB.
- Every table (`configs`, `jobs`, `leads`) has full RLS scoped to `auth.uid() = user_id`. The pipeline uses the **service-role admin client** (jobs run outside a request session) but always filters by `userId` manually.
- Auth gating is enforced in `src/app/(app)/layout.tsx` (server `getUser()` → `redirect('/login')`). Note: the Netlify build **removed `proxy.ts`** because `@netlify/plugin-nextjs` couldn't bundle Next 16 edge middleware — so the layout guard is the real gate in production, not middleware.
- **Default-deny by convention:** there is no wired middleware, so routing is default-*allow*. Every API route and the app layout MUST call `requireUser()` (`src/lib/auth.ts`) before touching user data. An ESLint `no-restricted-imports` fence keeps `auth.ts`/`config.ts`/`next/headers` out of the pipeline + Netlify-function import graph (they'd break the standalone bundle). When you add a route, call `requireUser()` — nothing protects it otherwise.
- **Rate limiting + abuse:** `POST /api/jobs` creates jobs via the `create_job` Postgres RPC (`supabase/migrations/0004_*`), which serializes per user with `pg_advisory_xact_lock` and enforces an hourly cap (`LEADFORGE_HOURLY_JOB_CAP`, default 5) atomically — over the cap returns 429. Live (non-demo, paid Apify) scraping is gated to `LEADFORGE_LIVE_ALLOWLIST` (comma-sep user ids); everyone else is demo-only.
- **Pipeline trust boundary:** `runPipeline(jobId)` takes only the jobId — it atomically claims the row (`pending`→`scraping`) and reads `user_id`+`params` from the DB, so the public `pipeline-background` function (constant-time `PIPELINE_SECRET` check, fail-closed) can't be told to run a pipeline for an arbitrary user or with attacker params. The claim also prevents double execution.
- **SSRF:** the free email scraper (`src/lib/webEmail.ts`) pins connections to a validated public IP via an undici `Agent` `connect.lookup` (blocks loopback/RFC1918/link-local/ULA/IPv4-mapped, defeats DNS rebinding), follows ≤3 redirects manually, and allows http/https only.
- **Session cookies (accepted tradeoff):** `@supabase/ssr` requires JS-readable (non-httpOnly) cookies so the browser client works; an XSS bug could therefore read the session. Mitigation is keeping the XSS surface clean (no `dangerouslySetInnerHTML`, React auto-escaping) — not a permanent guarantee. Don't introduce raw HTML sinks.
- **Auth throttling (Supabase-side):** login/signup/reset rate limits are enforced by Supabase Auth, not app code. **Verify + record the configured values** in the Supabase dashboard (Auth → Rate Limits) here when set. Also enable "Confirm email" (Auth → Providers → Email); the `/auth/callback` route handles the confirmation code exchange.
- **Known advisory:** `npm audit` shows 2 moderate `postcss <8.5.10` issues pulled in transitively by Next's toolchain — **build-time only, not runtime-reachable**. `npm audit fix --force` would downgrade Next to 9.x (breaking), so it's intentionally left; revisit when Next bumps its bundled postcss.

### Supabase clients (`src/lib/supabase/`)
Three contexts, do not mix them up: `client.ts` (browser), `server.ts` (per-request, cookie-based, RSC/routes/actions), `admin.ts` (service-role, server jobs — bypasses RLS). The new Supabase CLI issues `sb_publishable_*` (anon) + `sb_secret_*` (service-role) keys, not legacy JWTs; supabase-js v2 accepts them.

### Demo mode (default ON — this is a showcase, not a daily driver)
`/scrape` has a Demo toggle. When `params.demo`, the pipeline skips Apify/Anymailfinder/dedup and uses `src/lib/demoLeads.ts` to generate realistic synthetic leads at zero scraping cost — but **real AI personalization still runs**. Turn it off to hit live Apify.

## Routes & layout
- `src/app/(app)/` — authed app shell (sidebar + guard): `config` (key/prompt onboarding), `scrape` (job form + live polling UI), `order` (job history).
- `src/app/api/` — `config` (encrypted key CRUD), `jobs` (create/list), `jobs/[id]` (status), `jobs/[id]/export` (CSV).
- `src/app/{login,auth/callback,auth/signout,page}` — auth (incl. confirmation-code exchange) + landing.
- `src/lib/` — `pipeline`, `apify`, `enrich`, `personalize`, `dedup`, `webEmail`, `csv`, `demoLeads`, `crypto`, `keys`, `config`, `auth` (request-only `requireUser`), `env` (fail-fast `assertServerEnv`), `validation` (pure input parsers), `jobStatus`, `types`.

## Conventions
- Tailwind v4: design tokens live in `@theme` (OKLCH) in `src/app/globals.css`. **No `tailwind.config.js`.** Brand identity: near-black + lime-chartreuse + off-white.
- Multi-provider AI: Anthropic primary, OpenAI fallback (`src/lib/personalize.ts`), selected by the user's saved `ai_provider`.
- CSV export uses RFC 4180 escaping + a UTF-8 BOM for Excel compatibility (`src/lib/csv.ts`).
- DB types in `src/lib/supabase/types.ts` are **generated** — regenerate them after any migration, don't hand-edit.

## Env vars
Platform (`.env.local` / Netlify): `APIFY_TOKEN`, `ANYMAILFINDER_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MASTER_ENCRYPTION_KEY`, `PIPELINE_SECRET`, `SITE_URL`, `LEADFORGE_MIN_LEADS`, `LEADFORGE_ENABLE_LEADSFINDER`, `LEADFORGE_HOURLY_JOB_CAP` (default 5), `LEADFORGE_LIVE_ALLOWLIST` (comma-sep user ids allowed to run live/paid scraping). Required at boot (`assertServerEnv`): `MASTER_ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PIPELINE_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Windows deploy flake
`publishStaticDir` rename ops can fail on leftover build state. Clean before redeploy (keep `.netlify/state.json`):
```bash
rm -rf .next .netlify/.next .netlify/deploy .netlify/functions-internal .netlify/edge-functions
```
