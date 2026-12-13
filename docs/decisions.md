# Decisions

Answers to the open questions from the research (`docs/README.md`), plus the guide's standard choices. Agents follow these.

| # | Question | Decision |
|---|---|---|
| 1 | Which Overpass server? | Not overpass-api.de. Use `https://overpass.private.coffee/api/interpreter` first and `https://maps.vk.com/osm/tools/overpass/api/interpreter` as fallback, set in the `OVERPASS_ENDPOINTS` Worker var so they can change without a code change. |
| 2 | Nominatim public server? | Use it, strictly within its usage policy (1 request/second app-wide, no autocomplete, cached, identifying User-Agent, attribution). Confirmed by the owner in step 11. |
| 3 | Does lead search need an account? | Yes. Search and Check site need sign-in (any registered user), to protect the free quotas. Info pages need no account. |
| 4 | Cloudflare plan | Stay on the Workers Free plan. Measure CPU per request; revisit only if requests regularly hit the 10 ms limit. |
| 5 | Where does Approve commit? | Straight to `main`. Workers Builds redeploys on every push. |
| 6 | GitHub credential | A fine-grained personal access token: this repository only, Contents read and write, 90-day expiry, stored as the `GITHUB_TOKEN` Worker secret. |
| 7 | Login | Supabase email and password plus Continue with Google. Anyone can register; one `super_admin` (set by hand in SQL) is the only user of the Agents page. |
| 8 | Daily cap on agent chats | 50 agent chat turns per day in total (UTC), counted from `audit_log` by `public.agent_turns_left_today()`; the Worker answers 429 when it reaches 0. |
| 9 | Login implementation | Profiles table with a role column (default `user`), one `super_admin` set by hand. Migrations in `supabase/migrations/`, promotion script in `supabase/manual/promote-super-admin.sql`. Owned by `supabase-auth-engineer`. |
| 10 | Results map and size | At most 50 results per search (best leads first). A Leaflet map with free OpenStreetMap tiles (`tile.openstreetmap.org`), light use with attribution, per the OSM tile usage policy. No paid map API. |
| 11 | Geocoding scope and empty answers | Nominatim lookups are US only (`countrycodes=us`); a bare 5-digit zip uses `postalcode=`. An Overpass reply with a timeout `remark` counts as a failure (next endpoint, then 503), and empty results are never cached. Dentists and doctors also match `healthcare=*` tags. |

## 12. Faster search: box query, backup server after 6 s

Overpass answers a bounding box much faster than `around:`, so the Worker asks for the box and trims results to the circle itself. If the first map server hasn't answered in 6 seconds, the backup is asked too; the first good answer wins and the other request is cancelled. The app shows what it is doing while it waits.

## 13. Small businesses only

Chains are left out of results: anything OpenStreetMap tags with a brand (`brand`, `brand:wikidata`, `operator:wikidata`), and any name that appears 3 or more times in one search.
