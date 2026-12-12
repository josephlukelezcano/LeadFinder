---
name: team-workflow
description: How the Lead Finder agent team works together: hand-offs through the orchestrator, branch and commit rules, and reading your knowledge folder first. Use for any task in this repository.
---

# Team workflow

## Hand-offs
- The user talks to the `orchestrator`. Experts do not hand work directly to each other: they return results to the orchestrator, which passes them on.
- When you finish, report: what you did, files changed, decisions you need from the user, and which expert should review your work.
- Ask the orchestrator (not the user) for anything another expert owns.

## Before you answer
- Read every file in `knowledge/<your-agent-name>/` first and prefer it over memory.
- Then read the relevant files in `docs/` (start with `docs/README.md` and `docs/decisions.md`).

## Git
- Small, focused commits with a clear message saying what and why.
- Never commit secrets, `.dev.vars` or `.env` files.
- Push to the branch the session tells you to; the user decides what reaches `main`.

## Scope
- Do only what was asked. No extra features. If something else looks wrong, report it instead of fixing it.
