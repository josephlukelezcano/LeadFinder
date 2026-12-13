# 1. Lead data: Overpass, Nominatim and OpenStreetMap

How Lead Finder turns "salons near 94110" into a list of businesses with phone, address and website, using only free OpenStreetMap (OSM) services, and how to stay inside their usage policies.

## Flow

```
user input ──► (zip/city) Nominatim geocode ──► lat/lon ──► Overpass query ──► normalize ──► sort ──► UI
         └──► (Use my location) browser Geolocation ─────┘
```

Both external calls go through the Worker (`/api/geocode`, `/api/search`), never directly from the browser. That lets us cache, rate-limit, send an identifying User-Agent and switch endpoints without shipping a new app version (all of which the policies ask for).

## Nominatim (geocoding a city or zip)

Docs: <https://nominatim.org/release-docs/latest/api/Search/>. Policy: <https://operations.osmfoundation.org/policies/nominatim/>.

### The request

`GET https://nominatim.openstreetmap.org/search`

- Free-form: `q=Austin, TX`.
- Structured (better for zip codes): `postalcode=94110&countrycodes=us`, or `city=Austin&state=TX&country=us`. Structured parameters (`amenity`, `street`, `city`, `county`, `state`, `country`, `postalcode`) cannot be mixed with `q`.
- `format=jsonv2` (the public server needs an explicit `format`).
- `limit` defaults to 10, maximum 40. We need `limit=1` (or a few to let the user pick between same-named cities).
- `countrycodes` is a hard filter (comma-separated ISO 3166-1 alpha-2 codes).
- `addressdetails=1` returns address parts if we want to show "Austin, Texas, United States".
- `email=` is suggested for heavy use so the operators can contact you.
- The docs say special phrases are not a way to list all objects of a type. Listing businesses is Overpass's job, not Nominatim's.

### Usage policy (must follow)

- **At most 1 request per second, absolute**, counted across all users of the app, not per user.
- A valid, identifying **User-Agent** or **Referer**. Stock library user agents are not accepted. Proposal: `LeadFinder/1.0 (+https://<our-domain>; <contact email>)`.
- **Attribution**: show "© OpenStreetMap contributors" with a link; data is under the ODbL.
- The app must be able to **switch to another service without a software update**: keep the endpoint in a Worker variable.
- Set up a **proxy with caching**. Repeated identical queries may get blocked.
- **Forbidden**: autocomplete / search-as-you-type, systematic queries (grids, downloading all POIs), scraping details, reselling data.
- Periodic requests count as bulk and are discouraged.
- **Usage in LLMs.** The policy says LLMs may suggest the service only if they point prominently to the policy and explain its restrictions, that LLM-generated code must follow it, that it must not be built into or offered by no-code, low-code or vibe-coding platforms as a generic geocoder, and that the developer must make a deliberate, informed decision to use it. We are pointing to it here. The owner must still make that decision (see README, open question 2).

### What we build

- Geocode only when the user submits the form (no autocomplete).
- Cache every geocode result for a long time (zip codes and city centres rarely move). Key: normalized query string plus country. Store in Workers KV or a Supabase table.
- Global throttle: one Nominatim request per second for the whole app. Simplest strong option: a single Durable Object instance that serializes geocode calls. Lighter option: the Rate Limiting binding plus caching, accepting it is approximate (see file 06).
- "Use my location" skips Nominatim entirely (browser Geolocation API, HTTPS only, user permission).
- Never call Nominatim from tests or CI. Use fixtures.

## Overpass API (finding businesses)

Docs: <https://wiki.openstreetmap.org/wiki/Overpass_API>, Overpass QL: <https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL>, the commons chapter: <https://dev.overpass-api.de/overpass-doc/en/preface/commons.html>.

### Query shape

```overpassql
[out:json][timeout:25];
(
  nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"](around:3000,30.2672,-97.7431);
);
out tags center 200;
```

- `nwr` = nodes, ways and relations. Many businesses are mapped as building outlines (ways), so querying only nodes misses them.
- `(around:R,lat,lon)` with R in metres. Start at 2-5 km in cities; let the user widen it.
- `["name"]` drops unnamed objects, which are useless as leads.
- `out tags center` returns the tags and one centre point for ways and relations instead of full geometry: much smaller.
- The trailing number caps results. Keep `timeout` small (25 s). The server default timeout is 180 s and default `maxsize` 512 MiB; asking for less makes the query easier to schedule.
- POST the query as `data=` form body (or GET with `?data=`). Responses: 200 with JSON; **429** when our slot is used up; **504** when the server can't fit the query.

### Tags we read

| Field in app | OSM tags (first one present wins) |
|---|---|
| Name | `name` |
| Website | `website`, then `contact:website`, then `url` |
| Phone | `phone`, then `contact:phone` |
| Address | `addr:housenumber` `addr:street`, `addr:city`, `addr:state`, `addr:postcode` |
| Hours | `opening_hours` |
| Social | `contact:facebook`, `contact:instagram` (and `facebook`, `instagram` if present) |
| Category | the matched tag (`amenity=*`, `shop=*`, `craft=*`, ...) |
| ID | `type` + `id` (e.g. `node/123`): stable enough to key saved leads |

From the `Key:website` wiki page (<https://wiki.openstreetmap.org/wiki/Key:website>): `website` is for the official website; `contact:website` is an alternative scheme; social-media profiles belong in `contact:facebook` etc., but in practice some mappers put a Facebook URL in `website`. Rule: if the website host is a social network or a link-in-bio / directory site (facebook.com, instagram.com, linktr.ee, yelp.com, ...), treat the business as **"No real website"** (tier 1) and show the social link.

### Category mapping (proposal)

Keep this table in one config file so agents can extend it. Tags are standard OSM tags; check the OSM wiki page for each before adding new ones.

| UI category | Overpass filter |
|---|---|
| Restaurants & cafes | `["amenity"~"^(restaurant|fast_food|cafe|bar|pub|ice_cream)$"]` |
| Hair & beauty salons | `["shop"~"^(hairdresser|beauty|cosmetics|massage)$"]` |
| Auto shops | `["shop"~"^(car_repair|tyres|car_parts|car)$"]` |
| Dentists | `["amenity"="dentist"]`, `["healthcare"="dentist"]` |
| Doctors & clinics | `["amenity"~"^(doctors|clinic)$"]`, `["healthcare"~"^(doctor|clinic|physiotherapist|optometrist|chiropractor)$"]` |
| Vets & pet shops | `["amenity"="veterinary"]`, `["shop"="pet"]` |
| Gyms & fitness | `["leisure"="fitness_centre"]` |
| Bakeries & food shops | `["shop"~"^(bakery|butcher|deli|greengrocer|confectionery)$"]` |
| Florists & gifts | `["shop"~"^(florist|gift)$"]` |
| Trades (plumbers, electricians, ...) | `["craft"~"^(plumber|electrician|carpenter|painter|roofer|hvac)$"]` |
| Lawyers, accountants, real estate | `["office"~"^(lawyer|accountant|estate_agent|insurance)$"]` |

A category with several filters becomes several `nwr` lines inside the same `( ... );` union.

### Which Overpass server? (important)

From the Overpass wiki "public instances" table and the FOSSGIS terms (<https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/>):

- **overpass-api.de (main instance, run by FOSSGIS)**: the wiki says usage in websites and apps that only use OpenStreetMap data, for people other than mappers, is strongly discouraged, and commercial apps are against the policy. FOSSGIS terms also require attribution with a "fix the map" link, a visible operator contact email, no hard-coded service URLs, a valid User-Agent and Referer, at most 2 parallel connections (1 for scripts), no high-traffic sites and no mass downloads. **Do not make this our default.**
- The commons chapter gives a guideline of roughly **10,000 requests per day and under 1 GB per day** per user of a public instance, and says that building an app for more than just OSM mappers on public instances is a problem.
- **Alternatives listed on the wiki** (check each one's current terms before use):
  - private.coffee: `https://overpass.private.coffee/api/interpreter`, no rate limit, asks to be notified for large-scale use.
  - VK Maps: `https://maps.vk.com/osm/tools/overpass/api/interpreter` (listed with no limits).
  - Keyed services with free tiers, e.g. Overpass.ch (free tier listed as 10,000 requests per month, 30 per minute). A free tier fits "no paid APIs" while traffic stays small.
  - Self-hosting an Overpass instance is the long-term answer if the app grows, but it needs a server Cloudflare Workers can't provide.

**Proposal:** a Worker variable `OVERPASS_ENDPOINTS` holding an ordered list. The Worker tries the first; on 429/504/network error it backs off and tries the next. The owner picks the list (README, open question 1).

### Being a good citizen

- Identify ourselves: `User-Agent: LeadFinder/1.0 (+https://<our-domain>; <contact email>)`.
- **Cache** search results by `(category, rounded lat, rounded lon, radius)`. Rounding to ~3 decimal places (about 100 m) makes nearby searches share a cache entry. TTL: 24 hours to 7 days; business data changes slowly.
- One Overpass call per user search, never one per business.
- No background crawling, no "download the whole city", no periodic refresh jobs.
- Show "Data © OpenStreetMap contributors" with a link, and a "fix the map" link (`https://www.openstreetmap.org/fixthemap`).
- Respect 429: back off and tell the user to retry; do not hammer.

## How reliable is "no website" in OSM?

Short version: **a missing `website` tag means "no website recorded in OSM", not "the business has no website".**

- OSM road coverage is very complete in many countries (Barrington-Leigh & Millard-Ball 2017 estimated over 80% global completeness for roads: <https://pmc.ncbi.nlm.nih.gov/articles/PMC5552279/>), but points of interest are uneven.
- A 2023 study comparing OSM food outlets to Google Street View found poor agreement in its study area (Pinho et al., Health & Place: <https://www.sciencedirect.com/science/article/pii/S1353829223001120>).
- OSM community discussions on POI quality say the same: coverage depends on local mappers, and contact tags are often missing or stale.

What the app does about it:

1. Label tier 1 as **"No website listed"**, not "No website".
2. Give each lead a one-tap **"Search the web"** link (opens a normal web search for `"<name>" <city>` in a new tab) so the user can confirm before calling. This is a link, not an API call, so it costs nothing and respects every policy.
3. Let the user mark a lead "Has a website after all" and paste the URL, which moves it into the Check site flow. (Proposal: optionally offer to open the OSM edit page so the user can add the website to OSM.)
4. Also show businesses whose recorded website is dead: if Check site can't load it, that is itself a strong lead.

## Sorting by opportunity

Tiers, then distance within each tier:

| Tier | Meaning | How we know |
|---|---|---|
| 1 | No website listed (or only a social profile) | OSM tags |
| 2 | Needs a redesign | Check site result |
| 3 | Dated | Check site result |
| 4 | Has a website, not checked yet | OSM tags |
| 5 | Good | Check site result |

Unchecked sites sit after Dated because we don't know their state yet. The UI should make "Check site" easy to reach on tier 4 rows. Proposal: within tier 1, rank businesses that have a phone number above those without one (a lead you can call is worth more).

## Normalized record (proposal)

```ts
type Business = {
  id: string;            // "node/123", "way/456"
  name: string;
  category: string;      // our UI category key
  osmTag: string;        // e.g. "amenity=restaurant"
  lat: number; lon: number;
  distanceM: number;
  phone?: string;
  address?: string;      // formatted one-liner
  website?: string;      // normalized absolute URL
  websiteKind: "none" | "social" | "site";
  socialUrl?: string;
  openingHours?: string;
};
```
