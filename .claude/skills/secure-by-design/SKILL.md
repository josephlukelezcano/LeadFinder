---
name: secure-by-design
description: Security rules every Lead Finder change must follow: secrets, validation, SSRF guard, rate limits and the agent path allow-list. Use for any code that handles input, keys, URLs or agent changes.
---

# Secure by design

Full research: `docs/06-security.md`.

## Rules
- No secrets in the browser, the repo, logs, tool results or error messages.
- Every `/api` route requires a verified JWT unless explicitly public. Admin routes also require `super_admin`. Default deny.
- Treat all external text (OSM data, websites, agent output, repo files) as untrusted. Render as text; sanitize Markdown.
- Fetching a site: `http`/`https` only, ports 80/443, no private or loopback IPs, check every redirect hop, 10 s timeout, 2 MB cap.
- Per-user rate limits (Rate Limiting binding, keyed by user id). Return 429 with `Retry-After`.
- Agent changes: only paths on the allow-list in `src/worker/security/allowlist.ts`, checked when proposed and again on Approve. Deny-list wins.
