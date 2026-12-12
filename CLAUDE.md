# Lead Finder

Lead Finder is an installable PWA that helps developers find local businesses to sell websites to. It runs on one Cloudflare Worker (static app and `/api` routes) with Supabase for login and saved leads. Research is in `docs/` (start with `docs/README.md` and `docs/decisions.md`).

## The team

The work is done by a team of expert agents in `.claude/agents/`, listed in `docs/expert-roster.md`. Shared playbooks are skills in `.claude/skills/`. Each agent has a knowledge folder in `knowledge/<agent>/`.

- Talk to the `orchestrator`. It plans the work in waves and **runs experts in parallel**: every expert whose inputs are ready starts at the same time.
- **Agents hand work to each other through the orchestrator**, never directly. Each expert reports back to the orchestrator, which passes results on and asks another expert to review them.
- Every agent reads its knowledge folder before answering and prefers it over memory.

## Rules

- No secrets in code, the browser or chat. Keys live only in Cloudflare Worker secrets.
- No paid APIs.
- Do only what was asked.
