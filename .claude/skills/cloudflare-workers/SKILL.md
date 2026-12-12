---
name: cloudflare-workers
description: How Lead Finder runs on one Cloudflare Worker with static assets, secrets, KV, rate limiting and Workers Builds, within Free plan limits. Use for wrangler config, routing, deploys or limits.
---

# Cloudflare Workers

Full research: `docs/04-architecture-cloudflare-supabase.md`, `docs/07-limits-and-long-jobs.md`.

## Rules
- One Worker. `assets.directory = ./dist`, `not_found_handling = single-page-application`, `run_worker_first = ["/api/*"]`. Static assets are free and don't count toward requests.
- Secrets (never in code or the browser): `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `PAGESPEED_API_KEY`. Set with `npx wrangler secret put`. Local dev uses a git-ignored `.dev.vars`.
- Free plan: 100,000 Worker requests/day, 10 ms CPU per request (waiting on fetch doesn't count), 50 subrequests per request, 6 open connections.
- Keep CPU low: stream with `HTMLRewriter`, avoid parsing huge JSON, measure with `wrangler tail`.
- Workers Builds deploys every push to `main` (`npx wrangler deploy`). Build command runs tests first.
- Caches in KV (binding `CACHE`); mind the ~1,000 writes/day Free cap.
