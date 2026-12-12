# Project decisions the team must follow

Source: docs/decisions.md and docs/README.md (this repository)
Retrieved: 2026-12-12

- One Cloudflare Worker serves the static app and `/api/*`. Supabase for login and saved leads. No paid APIs.
- Approve commits straight to `main`; Workers Builds redeploys.
- Overpass: private.coffee first, VK Maps fallback, never overpass-api.de. Nominatim within its policy.
- Search and Check site need sign-in; one `super_admin` runs the Agents page.
- Stay on the Workers Free plan.
