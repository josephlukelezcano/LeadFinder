# PageSpeed Insights API v5

Source: https://developers.google.com/speed/docs/insights/v5/get-started and https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed
Retrieved: 2026-12-12

- `GET https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?url=...`
- `category` repeatable: PERFORMANCE, ACCESSIBILITY, BEST_PRACTICES, SEO. Without it only Performance runs.
- `strategy`: DESKTOP (default) or MOBILE. `key` optional but recommended.
- Scores at `lighthouseResult.categories.<cat>.score`, 0-1, can be null. `runtimeError` when the page couldn't load.
- Bands: 0-49 poor, 50-89 needs improvement, 90-100 good. A run takes about 10-30 s.
- The real-world (CrUX) section is marked soon to be discontinued: score only from `lighthouseResult`.
