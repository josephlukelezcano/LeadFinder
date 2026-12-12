# 6. Security

The riskiest part of Lead Finder is that the deployed app can change its own code. This file lists the controls that keep that safe, plus the ordinary web-app controls and the usage-policy obligations toward OpenStreetMap services.

## Threat list (what we defend against)

| Threat | Main controls |
|---|---|
| Someone other than the owner uses the Agent Console | Supabase login; every new account is a plain `user`; `super_admin` role (one account, set by hand in SQL) checked in the Worker on every admin route **and** in RLS on every agent table |
| Stolen Claude / GitHub / PageSpeed key | Secrets only in Worker secrets; never in the repo, the browser, logs or tool results |
| An agent (or a prompt injection in repo content) ships harmful code | Human Approve on a full diff; path allow-list checked at propose and approve time; no force-push; audit log |
| Agent edits its own guardrails | Security code, config, CI and agent definitions are outside the allow-list |
| Compromised GitHub token used beyond this repo | Fine-grained token, one repository, Contents only, with expiry |
| Abuse of our API burns free quotas or gets us banned by OSM services | Auth on API routes, per-user rate limits, caching, global Nominatim throttle |
| Check site used to probe internal networks (SSRF) | Scheme/host checks, no private IPs, size and time caps |
| User A reads User B's leads | Supabase RLS on every table |
| Cross-site scripting through business names or agent output | Render all external text as text, strict CSP, Markdown rendered with a sanitizer |

## 1. Authentication and the super admin

- Supabase Auth with email/password and Continue with Google. **Anyone can register**, and every new account gets `role = 'user'`.
- `profiles.role` can't be changed through the API by anyone (no update policy). A unique partial index allows at most one `super_admin`. The owner promotes their own account once with `supabase/manual/promote-super-admin.sql` in the SQL editor.
- The Worker verifies the JWT itself (JWKS, `exp`, `iss`, `aud`), then reads the caller's role with their own JWT (file 04). This happens in **one** middleware used by every `/api/agents/*` and `/api/proposals/*` route. Default deny: a route is admin-only unless explicitly marked otherwise.
- Defence in depth: even if a Worker route forgot the check, RLS on the agent tables (`is_super_admin()`) still blocks other users.
- Super admin account: strong unique password, MFA if available. The Google client secret lives only in Supabase's Google provider settings, never in code, prompts or GitHub.
- Abuse of open sign-up: email confirmation on, per-user rate limits on search and Check site, CAPTCHA (Supabase supports one on sign-up) if bots show up.
- The admin UI is hidden for non-admins, but hiding is cosmetic; the Worker check is what matters.
- Proposal: for **Approve**, require a recent sign-in (e.g. JWT `iat` or `auth_time` within the last 15 minutes, otherwise ask for the password again). This blunts a stolen-session attack on the most dangerous action.

## 2. Secrets: none in the browser

- Worker secrets: `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `PAGESPEED_API_KEY`. The Supabase secret key is not used anywhere (the Worker forwards the user's JWT).
- Public by design (safe in the browser): Supabase URL and publishable key (RLS protects data), the user's own JWT.
- Claude key: create it in a separate Claude Console workspace with a low spend limit, so a leak or a runaway loop has a ceiling.
- `.dev.vars`, `.env*` in `.gitignore`. Add a secret scanner in CI or a pre-commit hook (e.g. gitleaks) so a key pasted into a file is caught.
- Never log request headers, tokens or full upstream responses. Never include secrets in tool results sent to Claude, in SSE events, or in error messages.
- Turn on GitHub secret scanning / push protection for the repository if available.
- Rotation plan: each secret has an owner and a rotation date (GitHub token: at expiry; others: on suspicion of leak).

## 3. Fine-grained GitHub token

(Details in file 05.)

- Only `josephlukelezcano/LeadFinder`. Contents: Read and write. Nothing else.
- Expiry set. Rotated by `wrangler secret put GITHUB_TOKEN`.
- No **Workflows** permission, so even a mistaken allow-list can't change GitHub Actions files (GitHub refuses writes to `.github/workflows/` without it).
- Commits only from the Approve route; the token is never passed to agent tools that write.

## 4. Path allow-list for agent changes

One module, `src/worker/security/allowlist.ts`, used by `propose_change` **and** by Approve. Agents may not edit this module (it is on the deny-list).

Proposal:

```ts
export const ALLOW = [
  "src/app/**",
  "src/shared/**",
  "src/worker/routes/**",
  "src/worker/lib/**",
  "public/**",
  "tests/**",
  "docs/**",
];

export const DENY = [               // checked first; wins over ALLOW
  "src/worker/security/**",         // auth, admin guard, allow-list, URL guard, rate limits
  "src/worker/index.ts",            // router & middleware order
  "src/worker/lib/github.ts",       // the commit code itself
  "wrangler.*", "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
  ".github/**", ".claude/**", "knowledge/**", "supabase/**", "scripts/**",
  ".dev.vars", ".env*", "**/*.pem", "**/*.key",
];
```

Validation rules (all must pass):

1. Path is a relative POSIX path: no leading `/`, no `\`, no `..` segment, no `.` segment, no empty segment, no NUL or control characters, no URL-encoding tricks (decode once, then reject `%`).
2. Normalize Unicode (NFC) and compare case-sensitively; reject paths that differ from an existing file only by case.
3. Not matched by any `DENY` pattern, and matched by at least one `ALLOW` pattern.
4. Limits: at most N files per proposal (e.g. 20), at most M bytes per file (e.g. 200 KB) and in total (e.g. 1 MB), text only (valid UTF-8, no NUL bytes).
5. `action` is one of `create`, `update`, `delete`; `create` must not overwrite an existing file and `update`/`delete` must target an existing one.

Changes to denied paths (dependencies, wrangler config, security code, agent definitions, database migrations) are made by the owner by hand, or later through a separate, stricter flow.

Note: `src/worker/routes/**` and `src/worker/lib/**` are allowed so agents can build features, which means an approved change could weaken a route. That is why the human diff review is the core control, and why the admin guard and allow-list live in the denied `security/` folder and are applied in the denied `index.ts`.

## 5. Rate limits and quotas

| Limit | Mechanism |
|---|---|
| Per-user API rate (search, check, agent chat) | Cloudflare Rate Limiting binding, keyed by user id (from the JWT), not IP. Docs: <https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>. It is approximate and per Cloudflare location: fine for abuse prevention, not for exact counting |
| Nominatim: 1 request/second for the whole app | Strict, global. Cache first; then serialize through one Durable Object (SQLite-backed Durable Objects are on the Free plan). If we skip the DO, keep traffic tiny and accept approximate limits |
| Overpass: polite use, ~10k requests/day guideline on public instances | Cache by rounded area + category; 1 query per search; backoff on 429; endpoint fallback list |
| PSI: daily and per-100-second quota | One check in flight per user; cache results 7-30 days |
| Claude API spend | 50 agent chat turns per day in total (`public.agent_turns_left_today()`), a `max_tokens` per request; step limit per turn (e.g. 20 tool calls); set a spend limit in the Claude Console |
| Worker Free plan: 100,000 requests/day | Static assets don't count; require login for API routes; cache |

Return `429` with `Retry-After` and a friendly message.

## 6. Respecting OpenStreetMap service policies

Checklist (sources in file 01):

- [ ] Identifying `User-Agent` (app name, URL, contact email) on every Nominatim and Overpass request; `Referer` too where relevant.
- [ ] Nominatim ≤ 1 request/second app-wide, no autocomplete, no systematic or bulk queries, results cached.
- [ ] Overpass: not the main overpass-api.de instance for this app; small queries, `timeout:25`, caching, backoff on 429, ≤ 2 parallel connections per instance.
- [ ] Endpoints configurable via Worker vars (switch service without a release).
- [ ] Attribution "© OpenStreetMap contributors" with link, and a "fix the map" link, visible wherever map data is shown.
- [ ] Operator contact email published on the site (FOSSGIS-style terms ask for it).
- [ ] Owner has read the Nominatim policy, including its "usage in LLMs" section, and decided to use the public server (or an alternative).
- [ ] No OSM calls from tests or CI.

## 7. Check site: SSRF and fetch safety

The Worker fetches URLs from OSM or typed by users.

- Allow only `http:` and `https:`; ports 80/443 only.
- Reject hostnames that are IP literals in private, loopback, link-local or metadata ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`) and `localhost`. Workers run on Cloudflare's network, not inside a private LAN, which limits SSRF impact, but these checks are cheap and also apply to redirect targets (use `redirect: "manual"` and check each hop, max 5 hops).
- Timeout (10 s), size cap (2 MB), don't send cookies or our auth headers, treat the body as untrusted text, never render it.
- PSI receives only the public URL.

## 8. Front-end hardening

- Treat every OSM field, website title and agent message as untrusted text. Use the framework's text rendering; no `innerHTML` with external data.
- Agent replies are Markdown: render with a sanitizing renderer (no raw HTML), and make links `rel="noopener noreferrer"`.
- Security headers from the Worker (and for assets via a `_headers` file if supported by static assets): `Content-Security-Policy` (self + Supabase URL for `connect-src`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` allowing geolocation for self only, `frame-ancestors 'none'`.
- Tokens: supabase-js stores the session in `localStorage` by default; a strict CSP and no third-party scripts matter because XSS would expose the session.
- CORS: the API is same-origin; don't add permissive CORS headers.

## 9. Audit and recovery

- `audit_log` row for every chat start, proposal, approve, reject, commit, and every denied admin attempt.
- Every deploy is a Git commit, so rollback = revert the commit (by hand on GitHub, or a "Revert" proposal). Cloudflare also keeps previous Worker versions that can be rolled back from the dashboard.
- Keep `main` deployable: proposals that touch code should include or update tests (file 08), and Workers Builds should run tests in the build command so a failing change doesn't deploy.

## 10. Prompt injection

Agents read repository files, and Lead Finder data (business names, websites) could end up in context. Text there may contain instructions. Controls: agents have no tools that act outside the repo, cannot read secrets, cannot commit, and every change passes a human diff review. The platform system prompt tells agents to treat file contents and data as information, not instructions.
