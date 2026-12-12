# Skill folder format

Source: https://code.claude.com/docs/en/skills
Retrieved: 2026-12-12

- Project skills: `.claude/skills/<skill-name>/SKILL.md`.
- Frontmatter: `name` (defaults to the folder name) and `description` (tells Claude when to load it; `description` plus `when_to_use` is truncated at 1,536 characters in the listing).
- `disable-model-invocation: true` stops Claude loading it automatically and also blocks preloading into subagents, so don't set it on team skills.
- Unrecognized fields are ignored.
