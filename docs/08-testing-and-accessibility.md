# 8. Testing and accessibility

## Testing strategy

| Layer | Tool (proposal) | What it covers |
|---|---|---|
| Unit | Vitest | Pure functions: scoring rubric, tiering/sort, tag normalization, social-URL detection, copyright-year extraction, path allow-list, URL guard, Overpass query builder |
| Worker | Vitest with `@cloudflare/vitest-pool-workers` (runs tests inside the Workers runtime) | Routes end to end with mocked upstreams: auth middleware, admin guard, rate-limit responses, SSE stream format, Approve flow against a fake GitHub |
| Database | SQL tests against a local Supabase (`supabase start`), or pgTAP | RLS: user A can't read/update/delete user B's leads; anon can't read anything; agent tables unreadable with the public key |
| End to end | Playwright (mobile emulation: an iPhone and a Pixel profile) | Search → results → Check site → save → view saved offline; install hint on iOS; admin-only console hidden for normal users |
| Accessibility | `@axe-core/playwright` in the e2e suite + manual checks | WCAG 2.2 AA issues on every main screen |
| PWA / quality of our own site | Lighthouse (CLI or CI) against a preview deploy | Installability, performance budget, accessibility score |

Docs: Workers testing <https://developers.cloudflare.com/workers/testing/vitest-integration/>, Playwright <https://playwright.dev/docs/intro>, axe-core <https://github.com/dequelabs/axe-core>.

### Rules

- **Never call real external services in tests or CI**: not Nominatim (its policy forbids that kind of automated use), not Overpass, not PSI, not Claude, not GitHub. Use recorded fixtures under `tests/fixtures/` (a real Overpass response for a small area, a real PSI response with and without errors, a Nominatim result, Claude stream transcripts, GitHub API responses).
- Contract tests: when a fixture is refreshed (by hand, rarely), the normalizer tests must still pass; this catches upstream format changes.
- Run unit + Worker tests in the Workers Builds build command (`npm ci && npm test && npm run build`) so a failing approved change doesn't deploy. Keep the suite fast (build minutes are limited).

### Must-have test cases

Scoring and sorting:

- Each rubric rule fires alone and produces its reason; null scores are "unknown"; site-didn't-load → Needs a redesign; boundary values 49/50/89/90.
- Copyright: `© 2015`, `&copy; 2012-2019` → 2019, `Copyright (c) 2020`, future year ignored, no year → null.
- Social-only website (facebook.com, instagram.com, linktr.ee) → tier 1.
- Sort: tier order, then distance; leads with phone first within tier 1 (if adopted).

Security:

- Allow-list: `../wrangler.jsonc`, `/etc/passwd`, `src/app/../../.github/x`, `src\\app\\x`, `%2e%2e/`, `.claude/agents/x.md`, `src/worker/security/allowlist.ts`, `SRC/app/x` (case), NUL byte, 21 files, oversize file → all rejected; `src/app/components/X.tsx` → allowed.
- Approve: non-admin JWT → 403; expired JWT → 401; non-pending proposal → 409; main moved and file changed → `stale`; ref update 422 → `stale`, nothing half-written; exactly one commit created.
- URL guard: `http://127.0.0.1`, `http://169.254.169.254`, `file:///`, `https://example.com:8443`, redirect to a private IP → rejected.
- Rate limits return 429 with `Retry-After`.
- No secret values appear in any response, SSE event or log line (grep test output for the fixture secret strings).

## Accessibility

Target: **WCAG 2.2 level AA** (<https://www.w3.org/TR/WCAG22/>). The app is used one-handed on phones, often outdoors, so these matter more than usual.

### Checklist

- **Labels**: every input (city/zip, category, radius) has a visible `<label>`. "Use my location" is a real `<button>`.
- **Labels on results are not colour-only**: "Needs a redesign / Dated / Good / No website listed" are always text (plus an icon if desired). Score chips show the number and band name, not just red/orange/green (WCAG 1.4.1).
- **Contrast**: text 4.5:1, large text and UI component boundaries 3:1 (1.4.3, 1.4.11). Check in light and dark mode and in sunlight-friendly themes.
- **Touch targets**: WCAG 2.2 AA requires at least 24×24 CSS px (2.5.8); aim for 44×44 for primary actions (Call, Check site, Save).
- **Focus**: visible focus ring (2.4.7), and focus not hidden behind sticky headers or bottom bars (2.4.11).
- **Headings and landmarks**: one `<h1>` per view, `<main>`, `<nav>`; result list is a list (`<ul>`/`<li>`) with each business name as a heading or the row's accessible name.
- **Live updates**: announce result counts ("24 businesses found") and Check site completion with a polite live region (`aria-live="polite"`, or `role="status"`). Agent chat streaming: announce when a reply finishes, not every token.
- **Progress**: Check site shows a text status ("Checking site… up to 30 seconds"), not only a spinner; spinners have an accessible name.
- **Errors**: inline, in text, linked to the field (`aria-describedby`); geolocation denied explains how to use the zip field instead.
- **Zoom and reflow**: works at 200% text size and 320 px width without horizontal scrolling (1.4.4, 1.4.10). Never `user-scalable=no` or `maximum-scale=1` in our viewport tag.
- **Motion**: respect `prefers-reduced-motion`.
- **Links that leave the app** (business website, web search, maps) say so ("opens in browser").
- **Phone numbers** are `tel:` links with the number as the link text.
- **Diff view** in the Agent Console: additions/removals marked with `+`/`-` or text, not only green/red.

### How to test

1. axe in every Playwright e2e test (fail the build on serious/critical violations).
2. Keyboard-only pass on desktop.
3. Screen reader pass: VoiceOver on iPhone (Safari and the installed app) and TalkBack on Android Chrome, for the main flow.
4. Lighthouse accessibility score on our own deploy as a regression signal (not a substitute for the above).
