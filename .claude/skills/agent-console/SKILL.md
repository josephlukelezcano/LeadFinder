---
name: agent-console
description: How the Lead Finder Agents page works: agent list, chat through the Claude API from the Worker, proposals, diff review, and Approve committing to GitHub. Use for anything under the Agent Console.
---

# Agent Console

Full research: `docs/05-agent-console.md`.

## Rules
- Only `super_admin` can use it (Worker check plus RLS).
- Agent list is generated at build time from `.claude/agents/*.md` into a JSON file bundled with the Worker.
- Each agent answers with its own prompt, its skills, its knowledge folder and its own model (alias mapped to Worker vars).
- Claude API only from the Worker, streamed to the browser as SSE (`fetch` + reader, not `EventSource`). Manual tool loop; replay assistant content unchanged; check `stop_reason` before running tools.
- Tools: `list_files`, `read_file`, `propose_change`. `propose_change` only saves a proposal. Nothing is committed without the admin clicking Approve.
- Approve: re-check role and allow-list, check for conflicts, then one atomic commit to `main` with the Git Database API (tree, commit, ref update without force). Workers Builds redeploys.
