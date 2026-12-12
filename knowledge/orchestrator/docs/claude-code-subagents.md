# Claude Code subagents: what the orchestrator needs

Source: https://code.claude.com/docs/en/sub-agents
Retrieved: 2026-12-12

- Project subagents live in `.claude/agents/`. Identity comes from the `name` field.
- The body of an agent file becomes that agent's system prompt; it does not get the full Claude Code system prompt.
- `skills` preloads the full content of the listed skills at startup.
- `model` can be `opus`, `sonnet`, `haiku`, a full model ID, or `inherit`.
- Changes to agent files are picked up within a few seconds; the guide still recommends starting a new session before talking to new agents.
- Independent subagents can run at the same time: launch every expert whose inputs are ready in one go, then wait.
