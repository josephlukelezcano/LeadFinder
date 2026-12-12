# Expert roster

The agents needed to design, build, test and deploy Lead Finder and to run its Agent Console. Architecture (decided): a PWA on Cloudflare Workers. One Worker serves the static front end and the `/api` routes for OpenStreetMap, PageSpeed Insights, Claude and GitHub calls. Supabase handles login and saved leads. No other servers.

Only the required roles are included. The guide's login step (step 11) adds `supabase-auth-engineer`.

## Agents

| # | Agent | One-line job |
|---|---|---|
| 1 | `orchestrator` | Runs the team: plans work in waves, launches every expert whose inputs are ready in parallel, passes results between them and has them review each other. |
| 2 | `agent-builder` | The meta agent: creates, fixes and improves the agents, their skills and their knowledge folders. |
| 3 | `software-architect` | Owns the overall design: the Worker routes, data flow, folder layout, and the trade-offs against Cloudflare Free plan limits. |
| 4 | `osm-pagespeed-integrator` | API integration expert: Overpass and Nominatim for finding businesses, PageSpeed Insights plus the page checks for scoring websites, within each service's usage policy. |
| 5 | `pwa-mobile-engineer` | Makes the app installable on iPhone and Android, with a service worker, offline saved leads and phone features (call, directions, location). |
| 6 | `security-engineer` | Owns secrets, auth, the super admin role, RLS, the agent path allow-list, rate limits and SSRF protection; reviews every risky change. |
| 7 | `agent-console-engineer` | Builds the Agents page: the agent list, chat through the Claude API from the Worker, change proposals, diffs, and Approve commits through the GitHub API. |
| 8 | `ui-designer-apple-liquid-glass` | Sable. Owns the visual design: an Apple-style "liquid glass" look, colour, type, components, light and dark mode. |
| 9 | `ux-designer-apple-hig` | Wren. Owns the flows and states (search, results, Check site, saved leads, Agents page), following Apple's Human Interface Guidelines. |
| 10 | `qa-engineer` | Tests everything: unit, Worker, end-to-end on phone layouts, accessibility, RLS and the Approve flow against a mocked GitHub. |
| 11 | `cloudflare-engineer` | Owns `wrangler.jsonc`, static assets, secrets, KV, rate limiting, Workers Builds, and staying within Free plan limits. |
| 12 | `supabase-auth-engineer` | Owns login (email and password, Continue with Google), the profiles role and super_admin, the database migrations, RLS and the Worker's token checks. Added in step 11. |

## Skills and who shares them

Each skill is a folder in `.claude/skills/<skill>/SKILL.md`.

| Skill | What it holds | Agents that use it |
|---|---|---|
| `team-workflow` | How the team works: hand-offs through the orchestrator, branch and commit rules, "read your knowledge first" | all 12 agents |
| `agent-authoring` | How to write agent files, skills and knowledge folders | agent-builder, orchestrator |
| `osm-lead-data` | Overpass queries, Nominatim geocoding, tags, category map, usage policies, caching | osm-pagespeed-integrator, software-architect, qa-engineer |
| `site-scoring` | PageSpeed Insights call, page checks, the Good / Dated / Needs a redesign rubric | osm-pagespeed-integrator, software-architect, ux-designer-apple-hig, qa-engineer |
| `cloudflare-workers` | Worker + static assets, wrangler config, secrets, Free plan limits, Workers Builds | cloudflare-engineer, software-architect, agent-console-engineer, osm-pagespeed-integrator, security-engineer |
| `supabase-auth-rls` | Supabase Auth, JWT verification, profiles role, RLS policies | supabase-auth-engineer, security-engineer, agent-console-engineer, software-architect, cloudflare-engineer |
| `secure-by-design` | Secrets rules, input validation, SSRF guard, rate limits, allow-list | supabase-auth-engineer, security-engineer, agent-console-engineer, cloudflare-engineer, osm-pagespeed-integrator, software-architect |
| `agent-console` | Agent list, chat loop, proposals, Approve, atomic GitHub commit | agent-console-engineer, security-engineer, ux-designer-apple-hig, qa-engineer |
| `pwa-install-offline` | Manifest, icons, service worker, iOS and Android install | pwa-mobile-engineer, ui-designer-apple-liquid-glass, ux-designer-apple-hig, qa-engineer |
| `apple-design` | Apple HIG and liquid-glass style rules for this app | ui-designer-apple-liquid-glass, ux-designer-apple-hig, pwa-mobile-engineer |
| `accessibility` | WCAG 2.2 AA checklist for this app | ui-designer-apple-liquid-glass, ux-designer-apple-hig, pwa-mobile-engineer, qa-engineer |
| `testing` | Test layers, tools, fixtures, "never call real APIs in tests" | qa-engineer, osm-pagespeed-integrator, pwa-mobile-engineer, agent-console-engineer, cloudflare-engineer, supabase-auth-engineer |
