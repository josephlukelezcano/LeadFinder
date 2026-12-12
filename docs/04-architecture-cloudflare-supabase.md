# 4. Architecture: one Cloudflare Worker + Supabase

## Overview

```
                ┌──────────────────────── Cloudflare Worker "leadfinder" ────────────────────────┐
 Phone / PWA ──►│  Static assets (dist/: HTML, JS, CSS, icons, manifest, sw.js)  ← served free  │
                │  /api/* routes (run_worker_first)                                              │
                │    /api/geocode   ──► Nominatim (cached, 1 req/s global)                       │
                │    /api/search    ──► Overpass (cached, endpoint list)                         │
                │    /api/check     ──► target site + PageSpeed Insights (key = secret)          │
                │    /api/leads     ──► Supabase Postgres (user's JWT, RLS)                      │
                │    /api/agents/*  ──► Claude API (key = secret)   [super admin only]           │
                │    /api/proposals/* ► GitHub REST API (token = secret) [super admin only]      │
                └────────────────────────────────────────────────────────────────────────────────┘
                         ▲ push to main                                 │ commit on Approve
                         └──────────── Workers Builds ◄── GitHub repo ◄─┘
```

- The browser holds only public values: the Supabase project URL, the Supabase publishable (anon) key, and the user's session JWT.
- Every secret (Claude, GitHub, PageSpeed, Supabase service key) lives in Worker secrets.

## Cloudflare Workers with static assets

Docs: <https://developers.cloudflare.com/workers/static-assets/>, routing: <https://developers.cloudflare.com/workers/static-assets/routing/>, config: <https://developers.cloudflare.com/workers/wrangler/configuration/>.

Key facts:

- With an `assets` block, Cloudflare serves matching static files **before** the Worker runs (asset-first). Requests served as static assets are **free and unlimited**; they don't count toward the Worker request quota.
- `run_worker_first` can be `true` or a list of route patterns (negative patterns with `!` are allowed). We want the Worker to run first only for `/api/*`.
- `not_found_handling: "single-page-application"` returns `index.html` for unknown paths, so client-side routes like `/saved` work on reload.
- The Worker can serve assets itself through the `ASSETS` binding: `env.ASSETS.fetch(request)`.
- On the Free plan, requests matched by `run_worker_first` get a 429 once the daily Worker request limit is exceeded; static assets keep being served.

### `wrangler.jsonc` (proposal)

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "leadfinder",
  "main": "src/worker/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],   // only if a dependency (e.g. an SDK) needs Node APIs
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "vars": {
    "SUPABASE_URL": "https://<project-ref>.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "<public anon/publishable key>",
    "OVERPASS_ENDPOINTS": "https://overpass.private.coffee/api/interpreter,https://maps.vk.com/osm/tools/overpass/api/interpreter",
    "NOMINATIM_ENDPOINT": "https://nominatim.openstreetmap.org",
    "CONTACT_EMAIL": "<operator contact shown to OSM services>",
    "GITHUB_REPO": "josephlukelezcano/LeadFinder",
    "GITHUB_BRANCH": "main",
    "ADMIN_USER_ID": "<Supabase auth user UUID of the super admin>"
  },
  "kv_namespaces": [{ "binding": "CACHE", "id": "<kv id>" }],
  "ratelimits": [
    { "name": "RL_SEARCH", "namespace_id": "1001", "simple": { "limit": 30, "period": 60 } },
    { "name": "RL_CHECK",  "namespace_id": "1002", "simple": { "limit": 10, "period": 60 } },
    { "name": "RL_AGENT",  "namespace_id": "1003", "simple": { "limit": 10, "period": 60 } }
  ],
  "observability": { "enabled": true }
}
```

Verify exact key names (`ratelimits`, `observability`, `secrets`) against the current configuration page when writing the real file; Cloudflare evolves the schema.

### Secrets

Docs: <https://developers.cloudflare.com/workers/configuration/secrets/>.

| Secret | Used for |
|---|---|
| `ANTHROPIC_API_KEY` | Claude Messages API (Agent Console) |
| `GITHUB_TOKEN` | Fine-grained PAT, this repo only, Contents read/write |
| `PAGESPEED_API_KEY` | PSI v5 |
| `SUPABASE_SECRET_KEY` | Server-side access to admin-only tables (the "service role" / secret key). Bypasses RLS, so use it only in admin routes |

- Set with `npx wrangler secret put NAME` (deploys immediately) or in the dashboard (Workers > Settings > Variables and Secrets). Values are hidden after saving.
- Local dev: `.dev.vars` (or `.env`) file, **git-ignored**.
- Wrangler can declare required secrets in config so a deploy fails if one is missing (the docs describe a `secrets.required` list). Use it.
- Workers Builds **build** variables are not available at runtime; runtime values must be Worker vars/secrets.

### Workers Builds (deploy on push)

Docs: <https://developers.cloudflare.com/workers/ci-cd/builds/>, configuration: <https://developers.cloudflare.com/workers/ci-cd/builds/configuration/>.

- Connect the GitHub repo to the Worker in the Cloudflare dashboard (Workers & Pages > the Worker > Settings > Build). Settings live in Cloudflare, not in wrangler config.
- On every push to the **production branch** (default `main`): optional build command (`npm ci && npm run build`) then deploy command (default `npx wrangler deploy`).
- Pushes to other branches can run preview builds (deploy command for previews, e.g. `npx wrangler versions upload`). Useful later for "approve to preview, then promote".
- Build watch paths can skip builds for docs-only changes (e.g. exclude `docs/**`).
- Free plan limits: 3,000 build minutes per month, 1 concurrent build, 20-minute build timeout.
- The Worker name in `wrangler.jsonc` must match the Worker connected in the dashboard.

## Repository layout (proposal)

```
/
├── wrangler.jsonc
├── package.json
├── vite.config.ts            # builds src/app → dist/
├── public/                   # copied into dist/: manifest, icons, sw.js
├── src/
│   ├── app/                  # front end (small framework or none; mobile-first)
│   ├── worker/
│   │   ├── index.ts          # router: /api/* only; everything else falls through to assets
│   │   ├── routes/           # geocode, search, check, leads, agents, proposals
│   │   ├── lib/              # overpass, nominatim, psi, scoring (pure), github, claude, auth
│   │   └── security/         # allow-list, admin guard, URL guard, rate limits  (agents may NOT edit)
│   └── shared/               # types shared by app and worker
├── supabase/migrations/      # SQL for tables + RLS
├── tests/                    # unit, worker, e2e
├── .claude/agents/           # agent definitions shown in the Agent Console
└── docs/
```

Front-end framework is the front-end agent's choice. Keep the bundle small (phones on mobile data). Cloudflare's Vite plugin (`@cloudflare/vite-plugin`) can run the Worker and the front end together in dev.

## Supabase

### Auth (email and password)

Docs: <https://supabase.com/docs/guides/auth/passwords>, JWT verification: <https://supabase.com/docs/guides/auth/jwts>, signing keys: <https://supabase.com/docs/guides/auth/signing-keys>.

- Browser uses `@supabase/supabase-js`: `signInWithPassword({ email, password })`. The session (access JWT + refresh token) stays in the browser.
- **Turn off public sign-ups** in the Supabase dashboard (Auth settings). Create the super admin user by hand (or by invite). Add other users by invite if the owner wants them (README, open question 3).
- Email confirmation and password reset need working email; Supabase's built-in sender is rate-limited and meant for testing. Configure custom SMTP for production.
- The browser sends `Authorization: Bearer <access_token>` to `/api/*`.
- The Worker verifies the JWT **locally** against the project's JWKS: `GET https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` (works when the project uses asymmetric signing keys; with legacy HS256 secrets you must ask the Auth server instead). Check `exp`, `iss` (`https://<ref>.supabase.co/auth/v1`), `aud` (`authenticated`), and read `sub` (user id). Use a small JOSE library that runs on Workers (e.g. `jose`). Cache the JWKS briefly (minutes, not days) so key rotation works.
- **Admin check**: `payload.sub === env.ADMIN_USER_ID`. Do not trust email alone, and never trust anything the browser says about roles.

### Data model (proposal)

`supabase/migrations/0001_init.sql`:

```sql
-- Saved leads: one row per user per business
create table public.saved_leads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  osm_id       text not null,              -- "node/123"
  name         text not null,
  category     text,
  phone        text,
  address      text,
  website      text,
  lat          double precision,
  lon          double precision,
  status       text not null default 'new' check (status in ('new','contacted','interested','won','lost')),
  notes        text,
  last_check   jsonb,                      -- copy of the latest Check site result
  label        text check (label in ('none','needs_redesign','dated','good','unchecked')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, osm_id)
);
create index saved_leads_user_id_idx on public.saved_leads (user_id);

alter table public.saved_leads enable row level security;

create policy "own leads: select" on public.saved_leads
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own leads: insert" on public.saved_leads
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own leads: update" on public.saved_leads
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own leads: delete" on public.saved_leads
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Shared caches, written only by the Worker with the secret key (RLS on, no policies = no client access)
create table public.site_checks (
  url         text primary key,
  result      jsonb not null,
  checked_at  timestamptz not null default now()
);
alter table public.site_checks enable row level security;

create table public.geocode_cache (
  query       text primary key,
  lat         double precision not null,
  lon         double precision not null,
  display     text,
  created_at  timestamptz not null default now()
);
alter table public.geocode_cache enable row level security;
```

Agent Console tables (`agent_sessions`, `agent_messages`, `change_proposals`, `audit_log`) are in file 05. They also have RLS enabled with **no** policies, so only the Worker (secret key) can touch them.

RLS notes from the Supabase docs (<https://supabase.com/docs/guides/database/postgres/row-level-security>):

- Enable RLS on **every** table in an exposed schema; a table without RLS is readable with the public key.
- Policies target roles: `anon` (not signed in) and `authenticated`.
- Wrapping `auth.uid()` in `(select auth.uid())` lets Postgres cache it per statement; index the policy column (`user_id`).
- Views bypass RLS by default (they run as their owner) unless created with `security_invoker = true`.
- The secret / service-role key bypasses RLS entirely: Worker only, never the browser.
- Test policies with two different users (file 08).

### Who talks to Supabase?

Two valid options for saved leads:

1. **Browser → Supabase directly** with the publishable key + user JWT; RLS does the protection. Fewer Worker requests (good for the free-plan quota), works naturally with offline sync.
2. **Browser → Worker → Supabase**, forwarding the user's JWT so RLS still applies. One place for validation and logging.

Proposal: option 1 for saved leads, option 2 (with the secret key, admin-checked) for everything agent-related and for the shared caches.

### Supabase Free plan notes

Free projects are paused after a period of inactivity (check the current pricing page for the exact rule). A paused project breaks login and saved leads until resumed. Keep this in mind for a low-traffic personal tool.

## API routes (proposal)

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | Uptime check |
| `GET /api/geocode?q=…&country=us` | user | City/zip → lat/lon (cached, throttled) |
| `GET /api/search?lat&lon&radius&category` | user | Businesses, normalized and tiered |
| `POST /api/check` | user | Score one website |
| `GET /api/agents` | admin | List agents from `.claude/agents` |
| `POST /api/agents/:name/chat` | admin | Stream one agent turn (SSE) |
| `GET /api/proposals` · `GET /api/proposals/:id` | admin | Pending/past change proposals with diffs |
| `POST /api/proposals/:id/approve` · `/reject` | admin | Commit to GitHub, or discard |

Whether lead search needs sign-in: proposal **yes**, to protect the Overpass/Nominatim/PSI budgets and the Worker request quota from anonymous traffic.

## Error handling conventions

- JSON errors: `{ "error": { "code": "rate_limited", "message": "…", "retryAfter": 30 } }` with a matching HTTP status.
- Upstream 429/504 from Overpass → our 503 with `retryAfter`, after trying the next endpoint.
- Never return upstream error bodies or stack traces to the browser.
