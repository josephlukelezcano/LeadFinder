# Nominatim search and usage policy

Source: https://operations.osmfoundation.org/policies/nominatim/ and https://nominatim.org/release-docs/latest/api/Search/
Retrieved: 2026-12-12

- Max 1 request per second for the whole app. Identifying User-Agent or Referer (stock library UAs refused). Attribution required (ODbL).
- Must be able to switch service without a software update; use a caching proxy.
- Forbidden: autocomplete, systematic/grid queries, bulk POI downloads, scraping, reselling.
- LLM clause: LLM-generated code must follow the policy, and the developer must make a deliberate, informed decision to use the service.
- `/search` takes `q` or structured params (`city`, `state`, `country`, `postalcode`, ...), not both. `format=jsonv2`, `limit` max 40, `countrycodes` hard filter.
