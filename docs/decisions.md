# Decisions

Answers to the open questions from the research (`docs/README.md`), plus the guide's standard choices. Agents follow these.

| # | Question | Decision |
|---|---|---|
| 1 | Which Overpass server? | Not overpass-api.de. Use `https://overpass.private.coffee/api/interpreter` first and `https://maps.vk.com/osm/tools/overpass/api/interpreter` as fallback, set in the `OVERPASS_ENDPOINTS` Worker var so they can change without a code change. |
| 2 | Nominatim public server? | Use it, strictly within its usage policy (1 request/second app-wide, no autocomplete, cached, identifying User-Agent, attribution). The owner has to confirm this choice personally, as the policy asks. |
| 3 | Does lead search need an account? | Yes. Search and Check site need sign-in (any registered user), to protect the free quotas. Info pages need no account. |
| 4 | Cloudflare plan | Stay on the Workers Free plan. Measure CPU per request; revisit only if requests regularly hit the 10 ms limit. |
| 5 | Where does Approve commit? | Straight to `main`. Workers Builds redeploys on every push. |
| 6 | GitHub credential | A fine-grained personal access token: this repository only, Contents read and write, 90-day expiry, stored as the `GITHUB_TOKEN` Worker secret. |
| 7 | Login | Supabase email and password plus Continue with Google. Anyone can register; one `super_admin` (set by hand in SQL) is the only user of the Agents page. |
