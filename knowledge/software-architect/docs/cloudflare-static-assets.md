# Workers static assets and routing

Source: https://developers.cloudflare.com/workers/static-assets/ and https://developers.cloudflare.com/workers/static-assets/routing/
Retrieved: 2026-12-12

- With an `assets` block, matching static files are served before the Worker runs; those requests are free and unlimited.
- `run_worker_first` takes `true` or route patterns (negative `!` patterns allowed). We use `["/api/*"]`.
- `not_found_handling: "single-page-application"` returns `index.html` for unknown paths.
- The Worker can serve assets itself through the `ASSETS` binding (`env.ASSETS.fetch(request)`).
- On Free, requests matched by `run_worker_first` get a 429 once the daily limit is used; assets keep working.
