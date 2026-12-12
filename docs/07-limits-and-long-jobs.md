# 7. Cloudflare limits, slow PageSpeed calls and long agent jobs

## Free plan limits that matter

From <https://developers.cloudflare.com/workers/platform/limits/> (December 2026; re-check before relying on a number):

| Limit | Workers Free | Workers Paid | What it means for us |
|---|---|---|---|
| Requests | 100,000 / day (resets midnight UTC; error 1027 after) | no daily cap | Static assets are free and don't count. Only `/api/*` counts |
| CPU time per request | **10 ms** | 30 s default, up to 5 min | Time **waiting on `fetch` does not count**. Parsing big JSON, HTML or SSE does |
| Wall-clock duration | no limit while the client stays connected | same | A 30 s PSI wait or a 2-minute agent turn is fine if the browser keeps the connection open |
| `ctx.waitUntil` after response | up to 30 s | same | Not enough to finish an agent job after the client leaves |
| Subrequests per request | 50 external (1,000 to Cloudflare services) | 10,000 | Redirects count. Agent loops and Check site must budget them |
| Simultaneous open connections | 6 waiting for headers | 6 | Don't fan out many parallel fetches in one request |
| Memory | 128 MB | 128 MB | Don't buffer huge responses |
| Worker size | (compressed) limits apply; check page | | Keep dependencies lean |
| Startup time | 1 s | 1 s | Avoid heavy top-level work |

Durable Objects are available on the Free plan with the SQLite storage backend (about 100,000 requests/day and limited storage operations; check the pricing page). KV Free: about 100,000 reads and 1,000 writes per day; the write cap matters if we cache aggressively in KV, so prefer Supabase tables or the Cache API for frequently written caches.

Cache API note: `caches.default` works on custom domains. **Verify** whether it is honoured on `*.workers.dev` before relying on it there; if not, use KV or Supabase until a custom domain is set up.

## Slow PageSpeed Insights calls

A PSI run takes ~10-30 s. Waiting costs no CPU, so the simple approach works:

1. Browser calls `POST /api/check` and shows a progress state.
2. Worker runs the site fetch and the PSI call **in parallel** (`Promise.all`), awaits both, scores, returns JSON.
3. Subrequests: site fetch (+ redirects, max ~5) + PSI (1) + cache read/write (1-2) ≈ 10, well under 50.

CPU risks and mitigations:

- **PSI response size.** The full Lighthouse JSON is large. `JSON.parse` on it may approach 10 ms. Mitigations, in order:
  1. Ask PSI for a partial response with the `fields` parameter (file 02; verify it works).
  2. If `fields` doesn't help, stream-scan the body for the few keys we need instead of parsing the whole document.
  3. Measure with `wrangler tail` / Workers observability (CPU time is reported per invocation).
- **HTML parsing.** Use `HTMLRewriter` (streaming, native) and stop after the `<head>` for the viewport; read only the footer region for the copyright year; cap bytes.
- If the browser disconnects mid-check, the Worker's work is cancelled. That's acceptable: the user can retry, and a cached result is reused if the check had completed.

Alternative if limits bite: split into `POST /api/check` (starts, returns an id) and `GET /api/check/:id` (poll), with a Durable Object doing the work. More moving parts; only if measurement shows the simple path fails.

## Long agent jobs

An agent turn can involve several Claude calls (one per tool round) and take from seconds to minutes.

### Budget per turn

- Subrequests: each Claude call = 1; each `read_file`/`list_files` = 1; Supabase writes = 1 each. A cap of ~20 tool rounds keeps a turn under 50 subrequests. Batch Supabase writes (save messages once per round, not per event).
- CPU: forwarding stream bytes is cheap; **parsing** SSE events from Claude (what the SDK does) costs CPU proportional to output size. Long outputs (large `propose_change` file contents) are the expensive part.

### Phase 1 (simple, start here)

- One HTTP request per user message: `POST /api/agents/:name/chat` streams SSE back while the Worker runs the loop.
- Works within Free limits as long as each turn stays under 10 ms CPU and 50 subrequests, and the admin keeps the page open.
- Everything is saved to Supabase as it happens; on disconnect the admin sees the saved history and can say "continue".
- Measure CPU per turn early with realistic proposals. If turns regularly exceed the limit (error 1102), move to phase 2 or Workers Paid (owner's decision; README open question 4).

Ways to lower CPU per turn before changing architecture:

- Non-streaming Claude calls for tool rounds (one `JSON.parse` of the final message is usually cheaper than handling many SSE events), streaming only the final answer text; show "working…" status events between rounds.
- Lower `max_tokens` per call; ask agents to propose small, focused changes.
- Keep tool results short (truncate large files, return only requested line ranges).

### Phase 2 (if needed): Durable Object per session

- A Durable Object (one per agent session) runs the loop, stores the conversation in its SQLite storage, and keeps working with **alarms** after the browser disconnects, step by step (each alarm invocation = one Claude round, with its own CPU budget and subrequest count).
- The browser connects to the DO (SSE or WebSocket) to watch progress and reconnects at will.
- This also gives a natural per-session lock (two tabs can't run the same session at once).
- Check DO CPU limits and Free plan quotas on the pricing/limits pages before committing to this.

### Things that are not options

- `ctx.waitUntil` alone: capped at 30 s after the response.
- Cron Triggers for agent work: 10 ms CPU on Free and meant for schedules, not user jobs.
- Calling Claude from the browser: forbidden (the key must stay in the Worker).

## Deploy-time limits

Workers Builds Free: 3,000 build minutes/month, 1 concurrent build, 20-minute timeout. Each approved proposal = one build. Use build watch paths to skip builds for `docs/**`-only commits.
