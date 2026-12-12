# Secrets and Workers Builds

Source: https://developers.cloudflare.com/workers/configuration/secrets/ and https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
Retrieved: 2026-12-12

- `npx wrangler secret put NAME` (deploys immediately) or dashboard Variables and Secrets. Local dev: git-ignored `.dev.vars`.
- Workers Builds: connect the GitHub repo in the dashboard; every push to the production branch (default `main`) runs the build command then `npx wrangler deploy`. Settings live in Cloudflare.
- Build variables are not available at runtime. Build watch paths can skip docs-only changes.
