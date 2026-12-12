# Overpass API

Source: https://wiki.openstreetmap.org/wiki/Overpass_API and https://dev.overpass-api.de/overpass-doc/en/preface/commons.html
Retrieved: 2026-12-12

- Query language Overpass QL; `[out:json][timeout:N]`; `nwr` = nodes, ways, relations; `(around:R,lat,lon)` in metres; `out tags center N` returns tags plus one centre point.
- Public instances rate-limit per IP with slots: 429 when out of slots, 504 when the server can't fit the query. Defaults: timeout 180 s, maxsize 512 MiB.
- Fair-use guideline: about 10,000 requests and under 1 GB per day; apps for people other than mappers shouldn't rely on public instances.
- The main instance (overpass-api.de) strongly discourages apps for non-mappers and forbids commercial apps. Alternatives on the wiki: overpass.private.coffee, maps.vk.com, keyed free tiers.
