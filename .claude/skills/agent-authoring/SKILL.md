---
name: agent-authoring
description: How to write and fix Claude Code agent files, skills and knowledge folders for this team. Use when creating or changing anything in .claude/agents, .claude/skills or knowledge/.
---

# Agent authoring

Source: https://code.claude.com/docs/en/sub-agents and https://code.claude.com/docs/en/skills

## Agent file (`.claude/agents/<name>.md`)
- YAML frontmatter must start on line 1 with `---`.
- Required: `name` (lowercase, hyphens), `description` (when to delegate to this agent).
- Used here: `tools` (comma-separated), `model` (`opus`, `sonnet`, `haiku` or `inherit`), `skills` (YAML list of skill folder names; full skill content is preloaded).
- Unknown frontmatter fields are ignored. The body is the agent's system prompt.
- Every agent body ends with a "Before you answer" section pointing at `knowledge/<name>/`.

## Skill (`.claude/skills/<skill>/SKILL.md`)
- Frontmatter: `name` (same as folder) and `description` (what it is and when to use it).
- Body: short, concrete team rules. Shared by every agent that lists it.

## Knowledge folder (`knowledge/<agent>/`)
- `README.md`: what to read when.
- `docs/`: notes from official documentation, each starting with its source link and retrieval date.
- `examples/`: two or three small, correct examples; run them when possible and say whether they were run.

## Roster and brains
- Keep `docs/expert-roster.md` and `docs/agent-brains.md` in step with the files.
