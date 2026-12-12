# LeadFinder
Find local businesses that need a website. Search by area and category, spot businesses with no site or an outdated one, and save leads. Built by a team of AI agents on Cloudflare.

## What's in the repo

| Folder | What |
|---|---|
| `src/worker/` | The Cloudflare Worker: `/api` routes, login checks, rate limits, Check site, Agents page API |
| `src/worker/security/` | Allow-list, SSRF guard, auth, rate limits and Approve. Agents cannot change this folder |
| `src/app/`, `public/` | The app (phone-first PWA): search, saved leads, login, Agents page |
| `src/shared/` | Scoring rubric and categories, used by the Worker and the tests |
| `supabase/` | Database tables and row level security |
| `docs/` | Research and decisions (start with `docs/README.md`) |
| `.claude/agents`, `.claude/skills`, `knowledge/` | The agent team |

## Run it locally

```bash
npm install
```

```bash
npm test
```

```bash
npm run dev
```

For local secrets, create `.dev.vars` (git ignores it) with the same names as below.

## Deploy (Cloudflare Workers Builds)

1. Cloudflare dashboard > Workers & Pages > Create > Import a repository > pick this repo. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Branch: `main`.
2. In `wrangler.jsonc`, set `SUPABASE_PUBLISHABLE_KEY` to the Supabase publishable key (`sb_publishable_…`). It is safe in the browser; row level security protects the data.
3. Add the secrets (Worker > Settings > Variables and Secrets, type "Secret"):

| Secret | Where to get it | Used for |
|---|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com > API keys | Agents page chat |
| `GITHUB_TOKEN` | GitHub > Settings > Developer settings > Fine-grained token: only this repo, Contents read and write | Agents read the repo; Approve commits |
| `PAGESPEED_API_KEY` | Google Cloud > APIs > enable PageSpeed Insights API > Credentials > API key (free) | Check site scores |

4. Supabase > Authentication > URL Configuration: Site URL = your `*.workers.dev` address; add it to Redirect URLs too.
5. Google Cloud > OAuth client > Authorized JavaScript origins: add your `*.workers.dev` address.
6. Sign up in the app, then run `supabase/manual/promote-super-admin.sql` (with your email) in the Supabase SQL editor to see the Agents page.

## Variables (`wrangler.jsonc`, not secret)

`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `OVERPASS_ENDPOINTS` (tried in order), `NOMINATIM_ENDPOINT`, `CONTACT` (sent in the User-Agent), `GITHUB_REPO`, `GITHUB_BRANCH`. Optional: `CLAUDE_MODEL_OPUS`, `CLAUDE_MODEL_SONNET`, `CLAUDE_MODEL_HAIKU` to pin model IDs; if unset, the Worker uses the newest matching model from the Claude Models API.

## Limits built in

Search 60/hour and Check site 30/hour per user; Nominatim at most 1 request per second app-wide; search results cached for a day; Agents page 50 turns per day; agents may only change `src/app`, `src/shared`, `src/worker/routes`, `src/worker/lib` (not `github.js`), `public`, `tests` and `docs`, checked again on Approve.
