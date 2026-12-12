# Subagent file format

Source: https://code.claude.com/docs/en/sub-agents
Retrieved: 2026-12-12

- Frontmatter must begin on line 1 with `---`. Required: `name`, `description`. A file without them, or with YAML that doesn't parse, is skipped.
- `name`: unique, max 256 characters, no `:`, must not start with `-`. The filename doesn't have to match.
- `tools`: comma-separated string (`Read, Grep, Bash`) or YAML list. Omit to inherit all tools.
- `model`: `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`.
- `skills`: skills to preload; their full content is injected at startup.
- Other fields exist (`permissionMode`, `maxTurns`, `memory`, `effort`, `color`, ...). Unknown fields are ignored without an error.
- The body becomes the system prompt.
