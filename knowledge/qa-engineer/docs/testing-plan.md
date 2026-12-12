# Lead Finder testing plan

Source: docs/08-testing-and-accessibility.md (this repository)
Retrieved: 2026-12-12

- Unit: Vitest. Worker: `@cloudflare/vitest-pool-workers`. End to end: Playwright with `@axe-core/playwright`.
- Never call Nominatim, Overpass, PageSpeed, Claude or GitHub from tests; use fixtures.
- Must cover rubric boundaries, sorting, allow-list attacks, URL guard, role checks, RLS with two users plus the super admin, and Approve against a mocked GitHub.
