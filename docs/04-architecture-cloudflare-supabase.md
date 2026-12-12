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

- The browser holds only public values: the Supabase project URL, the Supabase publishable key, and the user's session JWT.
- The three secrets (Claude, GitHub, PageSpeed) live in Worker secrets. The Supabase secret key is not used anywhere: the Worker forwards the user's JWT so RLS always applies.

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
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_…",
    "OVERPASS_ENDPOINTS": "https://overpass.private.coffee/api/interpreter,https://maps.vk.com/osm/tools/overpass/api/interpreter",
    "NOMINATIM_ENDPOINT": "https://nominatim.openstreetmap.org",
    "CONTACT_EMAIL": "<operator contact shown to OSM services>",
    "GITHUB_REPO": "josephlukelezcano/LeadFinder",
    "GITHUB_BRANCH": "main"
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

### Auth: email and password, Google, one super admin

Docs: passwords <https://supabase.com/docs/guides/auth/passwords>, Google <https://supabase.com/docs/guides/auth/social-login/auth-google>, JWT verification <https://supabase.com/docs/guides/auth/jwts>, signing keys <https://supabase.com/docs/guides/auth/signing-keys>.

Sign-in methods (from the recipe in the project's guide artifact):

- **Email and password**: `signUp`, `signInWithPassword`, `signOut`, and forgot password (`resetPasswordForEmail`, then `updateUser({ password })` on the return page).
- **Continue with Google**: `signInWithOAuth({ provider: "google", options: { redirectTo } })`. Setup is manual and done by the owner, not by agents: create a Google Cloud OAuth client (Web application), put the Supabase callback URL in it as the redirect URI, and paste the client ID and client secret **only into Supabase** (Authentication > Sign In / Providers > Google). While the Google app is in Testing, only listed test users can sign in.
- **URL configuration** in Supabase: Site URL = our Worker URL (`https://leadfinder.<account>.workers.dev` or the custom domain); redirect URLs `https://<our-host>/**` and `http://localhost:8787/**` (wrangler dev's default port; use whatever port local dev really runs on).
- **Anyone may register.** Every new account is a plain `user`. Exactly one account is promoted to `super_admin` by hand in the SQL editor. Only that account can open the Agents page, chat with agents, or approve changes.
- Email confirmation and password reset need working email; Supabase's built-in sender is rate-limited and meant for testing. Configure custom SMTP before real users arrive.
- The browser holds only the Supabase URL and the **publishable** key (`sb_publishable_…`). **The Worker never uses the Supabase secret key either**: it forwards the signed-in user's JWT, so RLS applies to every query, the Worker's included. One fewer secret to leak.

How the Worker checks a request:

1. The browser sends `Authorization: Bearer <access_token>` to `/api/*`.
2. The Worker verifies the JWT **locally** against the project's JWKS, `GET https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` (works when the project uses asymmetric signing keys; with legacy HS256 secrets you must ask the Auth server instead). Check `exp`, `iss` (`https://<ref>.supabase.co/auth/v1`), `aud` (`authenticated`), and read `sub`. Use a small JOSE library that runs on Workers (e.g. `jose`). Cache the JWKS for minutes, not days, so key rotation works.
3. **For admin routes**, the Worker reads the caller's role from `profiles` through PostgREST with the caller's own JWT (`GET /rest/v1/profiles?select=role&id=eq.<sub>`; RLS lets a user read only their own row). `role` must be `super_admin`. Never trust a role the browser sends.
   - Later optimization: a Supabase custom access token hook can copy the role into the JWT claims, which saves this lookup. Not needed for v1.

### Data model (proposal)

`supabase/migrations/20261212000001_profiles.sql` (the real file is in the repo):

```sql
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  role        text not null default 'user' check (role in ('user','super_admin')),
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Users can read their own row. No insert/update/delete policies:
-- nobody can change a role through the API, including their own.
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

-- At most one super admin, enforced by the database.
create unique index profiles_one_super_admin on public.profiles (role) where role = 'super_admin';

-- Create a profile for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper used by admin-only policies.
create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = (select auth.uid()) and role = 'super_admin');
$$;
```

`supabase/manual/promote-super-admin.sql` (run once by the owner in the SQL editor; never from the app):

```sql
-- 1. Find your account
select id, email, role from public.profiles where email = '<your email>';
-- 2. Promote it
update public.profiles set role = 'super_admin' where email = '<your email>';
```

`supabase/migrations/20261212000002_saved_leads.sql`:

```sql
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
```

Shared caches (geocodes, Overpass results, site checks) are **not** in Supabase: they live in Workers KV (binding `CACHE`), which the Worker writes without any Supabase key. Watch the KV Free write cap (about 1,000 writes/day); if it becomes a problem, cache Overpass results with the Cache API on a custom domain.

Agent Console tables (`agent_sessions`, `agent_messages`, `change_proposals`, `audit_log`) are in file 05 and in `supabase/migrations/20261212000003_agent_console.sql`. Their policies allow access only when `public.is_super_admin()` is true.

RLS notes from the Supabase docs (<https://supabase.com/docs/guides/database/postgres/row-level-security>):

- Enable RLS on **every** table in an exposed schema; a table without RLS is readable with the publishable key. Tick "Enable RLS on new tables automatically" when creating the project.
- Policies target roles: `anon` (not signed in) and `authenticated`.
- Wrapping `auth.uid()` in `(select auth.uid())` lets Postgres cache it per statement; index the policy column (`user_id`).
- `security definer` functions run with their owner's rights: always `set search_path = ''` and keep them tiny (as above).
- Views bypass RLS by default (they run as their owner) unless created with `security_invoker = true`.
- The secret / service-role key bypasses RLS entirely. We don't use it anywhere.
- Test policies with two different users plus the super admin (file 08).

### Who talks to Supabase?

- **Auth and saved leads: browser → Supabase directly** with the publishable key and the user's JWT; RLS does the protection. Fewer Worker requests (good for the free-plan quota), works naturally with offline sync.
- **Agent Console data: browser → Worker → Supabase**, forwarding the admin's JWT, so the Worker can add the Claude and GitHub steps and RLS still applies.

### Supabase Free plan notes

Free projects are paused after a period of inactivity (check the current pricing page for the exact rule). A paused project breaks login and saved leads until resumed. Keep this in mind for a low-traffic personal tool.

## API routes (proposal)

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | Uptime check |
| `GET /api/geocode?q=…&country=us` | user | City/zip → lat/lon (cached, throttled) |
| `GET /api/search?lat&lon&radius&category` | user | Businesses, normalized and tiered |
| `POST /api/check` | user | Score one website |
| `GET /api/agents` | super_admin | List agents from `.claude/agents` |
| `POST /api/agents/:name/chat` | super_admin | Stream one agent turn (SSE) |
| `GET /api/proposals` · `GET /api/proposals/:id` | super_admin | Pending/past change proposals with diffs |
| `POST /api/proposals/:id/approve` · `/reject` | super_admin | Commit to GitHub, or discard |

Whether lead search needs sign-in: proposal **yes, any registered user** (sign-up is open), to protect the Overpass/Nominatim/PSI budgets and the Worker request quota from anonymous traffic. The landing, How it works and Resources pages need no account. Only `super_admin` reaches the agent and proposal routes.

## Error handling conventions

- JSON errors: `{ "error": { "code": "rate_limited", "message": "…", "retryAfter": 30 } }` with a matching HTTP status.
- Upstream 429/504 from Overpass → our 503 with `retryAfter`, after trying the next endpoint.
- Never return upstream error bodies or stack traces to the browser.
