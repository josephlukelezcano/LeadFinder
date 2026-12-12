# Lead Finder: research docs

This folder is the shared background for the agents that will build Lead Finder. Read this page first, then the topic files your task needs.

## What we are building

Lead Finder is an installable, mobile-first web app (a PWA) that helps software developers find local businesses to sell websites to.

1. The user enters a city or zip code, or taps "Use my location", and picks a category (restaurants, salons, auto shops, ...).
2. The app lists nearby businesses with phone and address, sorted by opportunity:
   1. no website listed,
   2. website that needs a redesign,
   3. website that looks dated,
   4. everything else.
3. For a business with a website, **Check site** scores it with Google PageSpeed Insights (performance, accessibility, SEO and best practices on a mobile run), plus HTTPS, the footer copyright year and the mobile viewport tag. The result is one label, **Good**, **Dated** or **Needs a redesign**, with the reasons behind it.
4. Users can save leads.
5. An **Agent Console** inside the app lists the agents in `.claude/agents/` and lets the super admin chat with them. Agents can propose code changes. A change is committed to GitHub only when the admin clicks **Approve**, and Cloudflare Workers Builds then redeploys.

Constraints: hosted on **Cloudflare Workers** (one Worker serves the static app and the `/api/*` routes), **Supabase** for login and saved data, **no paid APIs**, and no secrets in the browser.

## Topic files

| # | File | What it covers |
|---|------|----------------|
| 1 | [01-lead-data-overpass-nominatim.md](01-lead-data-overpass-nominatim.md) | Finding businesses with the Overpass API, geocoding with Nominatim, both usage policies, how reliable OSM website data is, category-to-tag mapping, sort order |
| 2 | [02-website-scoring.md](02-website-scoring.md) | PageSpeed Insights API v5, the page checks (HTTPS, viewport, copyright year), and the proposed Good / Dated / Needs a redesign rubric |
| 3 | [03-pwa-installability.md](03-pwa-installability.md) | Manifest, service worker, install on Android and iPhone |
| 4 | [04-architecture-cloudflare-supabase.md](04-architecture-cloudflare-supabase.md) | One Worker for static assets and API, wrangler config, secrets, Workers Builds, Supabase Auth and Postgres with RLS, data model |
| 5 | [05-agent-console.md](05-agent-console.md) | Agent list, chat through the Claude API from the Worker, proposals, Approve, commit through the GitHub REST API, redeploy |
| 6 | [06-security.md](06-security.md) | Super admin, fine-grained GitHub token, path allow-list, secrets, rate limits, usage-policy compliance, threat list |
| 7 | [07-limits-and-long-jobs.md](07-limits-and-long-jobs.md) | Cloudflare Free plan limits and how slow PageSpeed calls and long agent jobs fit inside them |
| 8 | [08-testing-and-accessibility.md](08-testing-and-accessibility.md) | Test strategy (unit, Worker, end-to-end, RLS, security) and accessibility targets |
| - | [decisions.md](decisions.md) | Answers to the open questions |
| - | [build-plan.md](build-plan.md) | Build order and status |
| - | [expert-roster.md](expert-roster.md) | The agent team and the skills they share |
| - | [sources.md](sources.md) | Every source used, grouped by topic |

## Decisions already made (by the project owner)

- Cloudflare Workers, not another host. Static assets and API in one Worker.
- Supabase for authentication (email and password) and Postgres.
- Supabase login with email and password and Continue with Google. Anyone can register; one account with `profiles.role = 'super_admin'` is the only one that can use the Agent Console.
- Claude API is called only from the Worker. The key is a Worker secret.
- Commits only after a human clicks Approve, straight to `main`. The GitHub token is fine-grained and limited to this one repository.
- Agents may change only paths on an allow-list.
- No paid APIs.

## Open questions for the project owner

Answered in [decisions.md](decisions.md). Each topic file explains the trade-off.

1. **Overpass endpoint.** The main public Overpass instance (overpass-api.de) says that apps for people who are not OpenStreetMap mappers are strongly discouraged there, and that commercial apps are against its policy. Lead Finder should use another instance (see file 01). Which one, and do we contact its operator?
2. **Nominatim's "usage in LLMs" clause.** The Nominatim policy has a section aimed at code written by LLMs. It asks the developer to make a deliberate, informed decision to use the public server, and it bars offering it as a generic geocoder in no-code or vibe-coding platforms. Lead Finder is a single app, not a platform, but the owner should read the policy and confirm the choice (see file 01).
3. **Does lead search need an account?** Sign-up is open. Proposal: search and Check site require sign-in (to protect free quotas); info pages need none.
4. **Cloudflare Free plan CPU (10 ms per request).** Parsing a full PageSpeed response or a long streamed agent turn may approach that limit. File 07 lists ways to stay under it. If measurement shows it is not enough, Workers Paid ($5/month) is a hosting plan, not a paid API, but it is a cost, so the owner decides.

## How this fits the guide

This repo follows the guide "Build any web or mobile app with your own AI agent team" (worked example: Beach Day on Netlify). These docs are its step 5 (research). Lead Finder swaps Netlify for Cloudflare:

| Guide (Netlify) | Lead Finder (Cloudflare) |
|---|---|
| Netlify Functions | `/api/*` routes in the same Worker |
| Netlify environment variables | Worker vars and secrets |
| Redeploy on push | Workers Builds |
| `netlify.toml` | `wrangler.jsonc` |
| 60 s function limit | 10 ms CPU per request on Free; waiting on fetch doesn't count (file 07) |

## How to use these docs

- Facts from official docs carry a link in [sources.md](sources.md) or inline. Where something is a proposal or an unverified assumption, the text says so ("Proposal", "Verify").
- Docs were gathered in December 2026. Limits, quotas and model names change; check the linked page before relying on a number.
