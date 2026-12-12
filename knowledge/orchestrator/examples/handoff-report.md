# Example: expert report back to the orchestrator

**From:** osm-pagespeed-integrator
**Done:** `/api/search` with Overpass query builder, normalizer and tier sort; fixtures for 3 categories.
**Files:** src/worker/routes/search.ts, src/worker/lib/overpass.ts, tests/search.test.ts
**Needs review by:** security-engineer (User-Agent, rate limit), qa-engineer
**Decision for the user:** default search radius 3 km or 5 km?
