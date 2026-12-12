# Workers Free plan limits

Source: https://developers.cloudflare.com/workers/platform/limits/
Retrieved: 2026-12-12

- 100,000 requests/day (error 1027 after; resets at midnight UTC).
- 10 ms CPU per request; time waiting on `fetch` does not count (error 1102 when exceeded).
- No wall-clock limit while the client stays connected; `ctx.waitUntil` extends at most 30 s after the response.
- 50 external subrequests per request (redirects count); 6 simultaneous connections waiting for headers; 128 MB memory.
- Workers Builds Free: 3,000 build minutes/month, 1 concurrent build, 20-minute timeout.
