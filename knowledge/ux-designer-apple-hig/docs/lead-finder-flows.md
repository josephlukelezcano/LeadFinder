# Lead Finder flows from the research

Source: docs/README.md, docs/01-lead-data-overpass-nominatim.md, docs/02-website-scoring.md (this repository)
Retrieved: 2026-12-12

- Main flow: location (zip, city, or Use my location) + category, then a results list sorted by opportunity, then Call / Check site / Save.
- Tier 1 says "No website listed" with a "Search the web" link, because OSM data can be missing.
- Check site takes 10-30 s: show text progress and allow one check at a time.
- Agents page: list, chat, proposal diff, Approve or Reject. Super admin only.
