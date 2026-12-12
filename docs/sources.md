# Sources

Gathered December 2026. Official documentation first; research papers and secondary sources are marked.

## OpenStreetMap: Overpass, Nominatim, tags

- Overpass API overview and public instances: <https://wiki.openstreetmap.org/wiki/Overpass_API>
- Overpass QL reference: <https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL>
- Overpass "commons" (fair use of public instances, rate limiting, 429/504): <https://dev.overpass-api.de/overpass-doc/en/preface/commons.html>
- FOSSGIS OSM server terms of use (overpass-api.de): <https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/>
- Nominatim usage policy: <https://operations.osmfoundation.org/policies/nominatim/>
- Nominatim Search API: <https://nominatim.org/release-docs/latest/api/Search/>
- Key:website: <https://wiki.openstreetmap.org/wiki/Key:website>
- Key:contact: <https://wiki.openstreetmap.org/wiki/Key:contact>
- Key:phone: <https://wiki.openstreetmap.org/wiki/Key:phone>
- Key:opening_hours: <https://wiki.openstreetmap.org/wiki/Key:opening_hours>
- OSM copyright and attribution: <https://www.openstreetmap.org/copyright>

## OSM data quality (research)

- Barrington-Leigh, C. & Millard-Ball, A. (2017). The world's user-generated road map is more than 80% complete. PLOS ONE. <https://pmc.ncbi.nlm.nih.gov/articles/PMC5552279/>
- Pinho, M. et al. (2023). Agreement between OpenStreetMap and Google Street View for food outlets. Health & Place. <https://www.sciencedirect.com/science/article/pii/S1353829223001120>
- OSM community forum discussions on POI completeness (secondary, anecdotal): <https://community.openstreetmap.org/>

## Website scoring

- PageSpeed Insights API, get started: <https://developers.google.com/speed/docs/insights/v5/get-started>
- runPagespeed reference: <https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed>
- About PageSpeed Insights (score bands): <https://developers.google.com/speed/docs/insights/v5/about>
- Lighthouse scoring: <https://developer.chrome.com/docs/lighthouse/performance/performance-scoring>
- Lighthouse audit usage across the web, audit IDs `is-on-https`, `meta-viewport` (secondary): <https://www.tunetheweb.com/blog/what-do-lighthouse-scores-look-like-across-the-web/>
- MDN viewport meta: <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport>
- Cloudflare HTMLRewriter: <https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/>
- PSI quota figures (25,000/day, 400 per 100 s) come from third-party guides and the Cloud console defaults; confirm in our Google Cloud project.

## PWA

- MDN, Making PWAs installable: <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable>
- MDN, Web app manifest: <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest>
- MDN, Service Worker API: <https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API>
- web.dev, install criteria: <https://web.dev/articles/install-criteria>
- WebKit, Web Push for Web Apps on iOS and iPadOS (16.4): <https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>

## Cloudflare

- Workers limits: <https://developers.cloudflare.com/workers/platform/limits/>
- Workers pricing: <https://developers.cloudflare.com/workers/platform/pricing/>
- Static assets: <https://developers.cloudflare.com/workers/static-assets/>
- Static assets routing / `run_worker_first`: <https://developers.cloudflare.com/workers/static-assets/routing/>
- Wrangler configuration: <https://developers.cloudflare.com/workers/wrangler/configuration/>
- Secrets: <https://developers.cloudflare.com/workers/configuration/secrets/>
- Workers Builds: <https://developers.cloudflare.com/workers/ci-cd/builds/> and configuration <https://developers.cloudflare.com/workers/ci-cd/builds/configuration/>
- Workers Builds limits: <https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/>
- Rate Limiting binding: <https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>
- Durable Objects: <https://developers.cloudflare.com/durable-objects/> and pricing <https://developers.cloudflare.com/durable-objects/platform/pricing/>
- Streams / TransformStream: <https://developers.cloudflare.com/workers/runtime-apis/streams/>
- Cache API: <https://developers.cloudflare.com/workers/runtime-apis/cache/>
- KV limits: <https://developers.cloudflare.com/kv/platform/limits/>
- Vitest integration: <https://developers.cloudflare.com/workers/testing/vitest-integration/>

## Supabase

- Password auth: <https://supabase.com/docs/guides/auth/passwords>
- JWTs and verification (JWKS endpoint `/auth/v1/.well-known/jwks.json`, `getClaims`): <https://supabase.com/docs/guides/auth/jwts>
- JWT signing keys: <https://supabase.com/docs/guides/auth/signing-keys>
- Row Level Security: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- API keys (publishable / secret, legacy anon / service_role): <https://supabase.com/docs/guides/api/api-keys>
- Custom SMTP: <https://supabase.com/docs/guides/auth/auth-smtp>

## Claude API

- Messages API: <https://platform.claude.com/docs/en/api/messages>
- Models overview: <https://platform.claude.com/docs/en/about-claude/models/overview>
- Tool use: <https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview>
- Streaming: <https://platform.claude.com/docs/en/build-with-claude/streaming>
- Adaptive thinking and effort: <https://platform.claude.com/docs/en/build-with-claude/extended-thinking>
- Prompt caching: <https://platform.claude.com/docs/en/build-with-claude/prompt-caching>
- TypeScript SDK: <https://github.com/anthropics/anthropic-sdk-typescript>
- Claude Code subagents (`.claude/agents` format): <https://code.claude.com/docs/en/sub-agents>

## GitHub

- Repository contents API: <https://docs.github.com/en/rest/repos/contents>
- Git database API (blobs, trees, commits, refs): <https://docs.github.com/en/rest/git>
- Managing personal access tokens (fine-grained): <https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens>
- Permissions required for fine-grained tokens: <https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens>
- API versions: <https://docs.github.com/en/rest/about-the-rest-api/api-versions>

## Testing and accessibility

- WCAG 2.2: <https://www.w3.org/TR/WCAG22/>
- Understanding target size (minimum), 2.5.8: <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html>
- Playwright: <https://playwright.dev/docs/intro>
- axe-core: <https://github.com/dequelabs/axe-core>
- Lighthouse: <https://developer.chrome.com/docs/lighthouse/overview>
