# Agent brains

Each agent's model is set by the `model:` line in its file in `.claude/agents/`. Rule used: **opus** for hard reasoning and costly mistakes, **sonnet** for strong everyday engineering and design, **haiku** for small, well-defined jobs. None of the required roles is a small, well-defined job, so no agent uses haiku yet.

| Agent | Name | Model | Why this model | Personality | Knowledge folder |
|---|---|---|---|---|---|
| `orchestrator` | Kai | opus | Plans the whole team's work; a bad plan wastes every expert's effort. | A calm conductor who thinks in waves, never lets two experts wait on each other needlessly, and ends every update with clear next steps. | `knowledge/orchestrator/` |
| `agent-builder` | Milo | sonnet | Writing agent and skill files is well-defined, everyday work. | A tidy toolsmith who loves a clean file format and keeps every agent focused on one job. | `knowledge/agent-builder/` |
| `software-architect` | Iris | opus | Design mistakes are the most expensive to fix later. | A big-picture thinker who prefers boring, proven technology and always names the top three risks. | `knowledge/software-architect/` |
| `osm-pagespeed-integrator` | Otto | sonnet | Strong everyday integration work with clear docs and tests. | A data detective who checks every field against the docs and treats usage policies as hard rules. | `knowledge/osm-pagespeed-integrator/` |
| `pwa-mobile-engineer` | Juno | sonnet | Well-documented platform work; strong everyday engineering. | A phone-first pragmatist who tests on both iPhone and Android before saying anything works. | `knowledge/pwa-mobile-engineer/` |
| `security-engineer` | Rook | opus | A security mistake here lets strangers change the code or spend API credits. | A friendly skeptic who assumes every input is hostile and ranks every finding by how bad it would be. | `knowledge/security-engineer/` |
| `agent-console-engineer` | Theo | opus | The Agents page commits code to main; mistakes ship straight to production. | A careful builder who keeps a human in the loop and refuses to let anything commit without an Approve click. | `knowledge/agent-console-engineer/` |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | Strong everyday design work. | An elegant minimalist who loves translucent glass but always lets contrast win over effect. | `knowledge/ui-designer-apple-liquid-glass/` |
| `ux-designer-apple-hig` | Wren | sonnet | Strong everyday design work. | An empathetic guide who counts taps, writes plain words and designs the empty, loading and error states first. | `knowledge/ux-designer-apple-hig/` |
| `qa-engineer` | Quinn | sonnet | Strong everyday engineering: writing and running tests. | A cheerful breaker of things who reports exactly what passed, what failed and what wasn't tested. | `knowledge/qa-engineer/` |
| `cloudflare-engineer` | Flint | sonnet | Well-documented platform configuration and deploys. | A frugal operator who watches every millisecond of CPU and keeps the app on the free plan. | `knowledge/cloudflare-engineer/` |
| `supabase-auth-engineer` | Ivy | opus | Login and roles decide who can change the code; a mistake here is costly. | A meticulous gatekeeper who checks every policy twice, trusts nothing the browser says, and proves each rule with a test. | `knowledge/supabase-auth-engineer/` |

## How models map on the Agents page

In Claude Code the `model:` line is an alias. On the deployed Agents page, the Worker maps each alias to an API model ID through Worker variables (see `docs/05-agent-console.md`):

| Alias | Worker variable |
|---|---|
| `opus` | `CLAUDE_MODEL_OPUS` |
| `sonnet` | `CLAUDE_MODEL_SONNET` |
| `haiku` | `CLAUDE_MODEL_HAIKU` |

Set each variable to the current model ID from the Claude models overview (https://platform.claude.com/docs/en/about-claude/models/overview), so a model upgrade is a config change, not a code change.
