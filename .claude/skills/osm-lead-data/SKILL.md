---
name: osm-lead-data
description: How Lead Finder finds businesses with Overpass and geocodes with Nominatim, within both usage policies. Use for search, geocoding, OSM tags, categories, caching or sorting.
---

# OSM lead data

Full research: `docs/01-lead-data-overpass-nominatim.md`.

## Rules
- All Overpass and Nominatim calls go through the Worker (`/api/search`, `/api/geocode`), never from the browser.
- Identifying User-Agent on every call: `LeadFinder/1.0 (+<site URL>; <CONTACT_EMAIL>)`.
- Endpoints come from Worker vars `OVERPASS_ENDPOINTS` (ordered list) and `NOMINATIM_ENDPOINT`. Never hard-code them. Do not use overpass-api.de (its policy discourages public apps).
- Nominatim: at most 1 request per second for the whole app, only on form submit (no autocomplete), results cached in KV.
- Overpass: one query per search, `[out:json][timeout:25]`, `nwr[...]["name"](around:R,lat,lon)`, `out tags center 200;`. Cache by category + rounded lat/lon + radius. Back off on 429, try the next endpoint on 429/504.
- Website = `website`, then `contact:website`, then `url`. Social-only URLs (facebook, instagram, linktr.ee...) count as "No website listed".
- Label tier 1 as "No website listed", never "No website", and give a "Search the web" link.
- Sort: no website listed, needs a redesign, dated, unchecked, good; then distance.
- Show "© OpenStreetMap contributors" with a link wherever OSM data appears.
- Never call these services from tests or CI. Use fixtures.
