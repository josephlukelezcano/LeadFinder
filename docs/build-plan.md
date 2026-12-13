# Build plan

The order the orchestrator follows. Each wave runs its experts in parallel; reviews run in parallel too.

| Step | Status | What |
|---|---|---|
| Login (guide step 11) | Done in repo | `supabase-auth-engineer` added; migrations for profiles, saved leads and Agent Console tables; promotion script; RLS test passes on local Postgres. Owner finished the dashboard setup: Supabase project created (URL `https://iecnlveopsnifcnxddxn.supabase.co`), migrations run, Google provider enabled, test user added. Still to do at deploy: Supabase URL Configuration and Google JavaScript origins with the Cloudflare address. |
| Build (guide step 12) | Done | Wave 1: architect (layout), Wren (flows), Sable (look). Wave 2: OSM/PageSpeed integrator (`/api/geocode`, `/api/search`, `/api/check`), PWA engineer (shell, manifest, service worker), Supabase auth engineer (login screens, Worker token and role checks), Agent Console engineer (Agents page), Cloudflare engineer (`wrangler.jsonc`, build). Wave 3: security and QA reviews in parallel. |
| Deploy (guide step 13) | Done | Live at https://leadfinder.jlezcano.workers.dev. Workers Builds connected to the repo (Cloudflare GitHub app needs access to this repo); secrets `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `PAGESPEED_API_KEY` added in Cloudflare. |
| Test and install (guide step 14) | Done | Tested on the owner's phone and installed to the home screen. |
