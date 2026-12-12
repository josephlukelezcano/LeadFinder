# Example: request flow for Check site

```
Browser ──POST /api/check {url}──► Worker
  Worker: verify JWT ─► rate limit (per user) ─► URL guard ─► KV cache?
     ├─ hit  ─► return cached result
     └─ miss ─► in parallel: fetch site (HTMLRewriter: viewport, copyright)  +  PSI runPagespeed (MOBILE, 4 categories)
                ─► scoreSite(signals) ─► KV put (7-30 days) ─► JSON {label, reasons, scores}
```
Subrequests: about 10 of the 50 allowed. CPU: watch PSI JSON parsing.
