# Claude Messages API for the Agents page

Source: https://platform.claude.com/docs/en/api/messages and https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
Retrieved: 2026-12-12

- `POST /v1/messages` with `model`, `max_tokens`, `system`, `messages`, `tools`. Use the official `@anthropic-ai/sdk` from the Worker.
- Streaming (`client.messages.stream(...)`, `finalMessage()`) for long outputs.
- Current Opus/Sonnet: `thinking: {type: "adaptive"}`; `budget_tokens` is rejected. Set `output_config.effort` explicitly.
- Forced `tool_choice` (`any`/`tool`) is rejected on current models: use `auto` and `strict: true` tools.
- Check `stop_reason` (`end_turn`, `tool_use`, `pause_turn`, `max_tokens`, `refusal`) before acting. Append the assistant `content` unchanged. Return all tool results in one user message.
- The docs recommend a manual loop (not the tool runner) when a human must approve actions.
