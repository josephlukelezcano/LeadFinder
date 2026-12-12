---
name: testing
description: How Lead Finder is tested: unit, Worker, end-to-end, accessibility, RLS and security tests, with fixtures instead of real APIs. Use when writing or running tests.
---

# Testing

Full research: `docs/08-testing-and-accessibility.md`.

## Rules
- Vitest for unit tests; `@cloudflare/vitest-pool-workers` for Worker routes; Playwright (iPhone and Pixel profiles) with `@axe-core/playwright` for end-to-end.
- Never call Nominatim, Overpass, PageSpeed, Claude or GitHub from tests or CI. Use fixtures in `tests/fixtures/`.
- Must cover: the scoring rubric boundaries, sorting, the path allow-list attacks, the URL guard, auth and role checks, RLS with two users plus the super admin, and the Approve flow against a mocked GitHub.
- Tests run in the Workers Builds build command, so a failing change does not deploy.
