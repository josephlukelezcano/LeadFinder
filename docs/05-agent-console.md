# 5. Agent Console

A page inside the deployed app (the **Agents page**), usable only by the account whose `profiles.role` is `super_admin`, where they can:

1. see every agent defined in `.claude/agents/` (name, model, personality, skills and knowledge folder);
2. chat with any agent;
3. review code changes an agent proposes, and **Approve** or **Reject** them.

Approve commits the change to GitHub through the Worker; Workers Builds then redeploys the app. Nothing reaches the repository without that click.

```
Admin (browser) ──POST /api/agents/:name/chat──► Worker ──► Claude Messages API (streaming)
      ▲                    SSE stream                │ tool calls: list_files / read_file ──► GitHub (read)
      │                                              │ tool call: propose_change ──► Supabase change_proposals (pending)
      │
      └──POST /api/proposals/:id/approve──► Worker ── validate ──► GitHub Git Database API (one commit on main)
                                                                         │
                                                         Workers Builds builds & deploys
```

## 1. Listing agents

### Agent file format

Claude Code subagents are Markdown files with YAML frontmatter in `.claude/agents/` (docs: <https://code.claude.com/docs/en/sub-agents>). Standard fields include `name`, `description`, `tools` and `model`; the body is the agent's system prompt. We add one field for the console:

```markdown
---
name: pwa-mobile-engineer
description: Builds the installable mobile PWA shell. Use for any change under src/app or public.
model: sonnet
tools: Read, Edit, Write, Glob, Grep, Bash
skills: [pwa-install, accessibility-checks]
personality: Pip. Calm, pragmatic, explains trade-offs in one sentence, hates layout shift.
---
You are the PWA engineer for Lead Finder...

## Before you answer
Read every file in knowledge/pwa-mobile-engineer/ first and prefer it over memory.
```

- `personality` is our own field. **Verify** that Claude Code ignores unknown frontmatter keys (it is expected to); if not, move personality into a `## Personality` section of the body and parse that instead.
- `model` in Claude Code is an alias (`opus`, `sonnet`, `haiku`, `inherit`) or a full model ID.
- `skills` wires the agent to shared playbooks in `.claude/skills/<skill>/SKILL.md` (docs: <https://code.claude.com/docs/en/skills>).
- The recipe gives every agent a first name and personality in its file, a table in `docs/agent-brains.md` (agent, name, model, why, personality, knowledge folder), and a knowledge folder `knowledge/<agent>/` with `docs/` (notes from official docs, each with source link and retrieval date) and `examples/` (small examples that were actually run).

### How the Worker gets the list

Proposal: generate it at build time.

- `scripts/build-agents.ts` (run in the Workers Builds build command) parses every `.claude/agents/*.md` and writes `src/worker/generated/agents.json` with `{ name, description, model, personality, skills, systemPrompt, knowledge: [paths] }`.
- On the Agents page each agent answers with **its own instructions, its skills, its knowledge folder and its own model**, as in Claude Code. The Worker builds the system prompt from: platform rules + agent body + the `SKILL.md` text of each listed skill + the agent's `knowledge/<agent>/README.md` (the "what to read when" index). The rest of the knowledge folder is read on demand with the `read_file` tool, which keeps prompts small. If knowledge folders stay small, bundling them whole is an option; watch the Worker size limit and cache the stable prompt with `cache_control`.
- The Worker **imports** that JSON (it is bundled into the Worker, not placed in public `dist/`, so prompts are only served through the admin-only API).
- Because agent files change only through commits, and every commit redeploys, the list is always in step with the repo.
- `GET /api/agents` returns name, description, model and personality (not the full prompt unless the admin opens a detail view).

### Model mapping

Map the frontmatter alias to an API model ID through Worker variables, so a model upgrade is a config change, not a code change:

| Frontmatter `model` | Worker var | Value |
|---|---|---|
| `opus` | `CLAUDE_MODEL_OPUS` | current Opus model ID |
| `sonnet` | `CLAUDE_MODEL_SONNET` | current Sonnet model ID |
| `haiku` | `CLAUDE_MODEL_HAIKU` | current Haiku model ID |
| `inherit` / missing | `CLAUDE_MODEL_DEFAULT` | same as Opus |
| full ID | used as given (if on an allow-list of known IDs) | |

Get the current IDs from the Claude models overview (<https://platform.claude.com/docs/en/about-claude/models/overview>) or the Models API (`GET /v1/models`), and set them in `wrangler.jsonc` vars. Use exact IDs from the docs; don't invent date suffixes.

## 2. Chatting with an agent

### Claude API basics (from the official docs and SDK)

- Endpoint: `POST https://api.anthropic.com/v1/messages`. Use the official TypeScript SDK `@anthropic-ai/sdk` from the Worker (it uses `fetch`; add the `nodejs_compat` flag only if the SDK version needs it).
- Key: `ANTHROPIC_API_KEY` Worker secret. Never in the browser.
- Request: `model`, `max_tokens`, `system` (agent prompt + platform rules), `messages`, `tools`.
- **Streaming** (`client.messages.stream(...)` then `await stream.finalMessage()`) is recommended for long outputs; it avoids request timeouts and lets us forward text as it arrives.
- **Thinking**: current Opus/Sonnet models use adaptive thinking (`thinking: { type: "adaptive" }`); the old `budget_tokens` form is rejected on them. Depth is controlled by `output_config: { effort: "low" | "medium" | "high" | ... }`. Set effort explicitly (defaults differ by model).
- **Tool choice**: on current models, forcing a tool (`tool_choice: {type: "any"}` or `{type: "tool"}`) returns an error. Use `auto` and steer with the prompt; mark tools `strict: true` so inputs match the schema.
- **Refusals**: a response can end with `stop_reason: "refusal"`. The docs recommend opting into server-side fallbacks on current Opus/Sonnet models (beta header `server-side-fallback-2026-07-01` with `fallbacks: "default"`). Always check `stop_reason` before acting on content.
- **Replay content unchanged**: append the assistant's full `response.content` (including thinking blocks) to the history, not just the text. Store blocks as JSON in the database exactly as returned.
- **Prompt caching**: put the stable part (platform rules + agent prompt + tool definitions) first and mark it with `cache_control: { type: "ephemeral" }` to cut cost on long conversations.
- Docs: Messages API <https://platform.claude.com/docs/en/api/messages>, tool use <https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview>, streaming <https://platform.claude.com/docs/en/build-with-claude/streaming>.

### Manual tool loop (why not the SDK's tool runner)

The SDK's tool runner executes tools automatically. The docs recommend a **manual loop** when you need human-in-the-loop approval or conditional execution, which is exactly our case:

```ts
// Sketch only: the real code lives in src/worker/lib/claude.ts
while (true) {
  const stream = client.messages.stream({ model, max_tokens: 16000, system, tools, messages,
    thinking: { type: "adaptive" }, output_config: { effort: "medium" } });
  stream.on("text", (t) => sse.send("text", t));          // forward to browser
  const msg = await stream.finalMessage();
  messages.push({ role: "assistant", content: msg.content }); // unchanged, incl. thinking
  await saveMessage(sessionId, "assistant", msg.content);

  if (msg.stop_reason === "end_turn") break;
  if (msg.stop_reason === "pause_turn") continue;
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") { sse.send("error", …); break; }

  // stop_reason === "tool_use": run each tool, return ALL results in ONE user message
  const results = [];
  for (const block of msg.content) if (block.type === "tool_use") {
    results.push({ type: "tool_result", tool_use_id: block.id, ...(await runTool(block)) });
  }
  messages.push({ role: "user", content: results });
  await saveMessage(sessionId, "user", results);
  if (++steps > MAX_STEPS) { sse.send("error", "step limit"); break; }
}
```

### Tools the agents get

| Tool | What it does | Notes |
|---|---|---|
| `list_files` | List repo paths under a directory | GitHub `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1` once per session, cached |
| `read_file` | Read one file at the current `main` commit | GitHub `GET /repos/{owner}/{repo}/contents/{path}?ref=<sha>`; size cap (e.g. 200 KB) |
| `propose_change` | Save a change proposal for human review | **Never commits.** Validates paths against the allow-list, saves to `change_proposals`, returns the proposal id |

`propose_change` input schema (proposal):

```json
{
  "title": "Show distance in miles for US users",
  "summary": "Why and what changed, in plain language",
  "files": [
    { "path": "src/app/components/LeadRow.tsx", "action": "update", "content": "<full new file>" },
    { "path": "src/app/lib/units.ts", "action": "create", "content": "..." },
    { "path": "src/app/old.ts", "action": "delete" }
  ]
}
```

- Full file contents (not patches) keep the commit step simple and the review diff exact.
- When the tool rejects a path, the `tool_result` says which paths are not allowed, so the agent can revise.
- The tool result tells the agent: "Proposal #42 saved. It will be committed only if the admin approves it." The agent then tells the admin what it proposed.
- No tool runs shell commands, reads secrets, calls arbitrary URLs or talks to other agents. Agents can't approve their own proposals: approval is a separate HTTP route that only the admin's browser calls.

### Streaming to the browser

- `POST /api/agents/:name/chat` with `{ sessionId?, message }` returns `Content-Type: text/event-stream`.
- The Worker creates a `TransformStream`, returns `new Response(readable, { headers })` immediately, and writes events as the loop runs. Events: `text`, `tool` (name + short summary, e.g. "Reading src/app/App.tsx"), `proposal` (id + title), `done`, `error`.
- The browser must send the `Authorization` header, so use `fetch()` and read `response.body` with a reader, not `EventSource` (which can't send headers or POST).
- Every message is saved to Supabase as it happens. If the connection drops, reloading the session shows everything saved so far (see file 07 for long-job handling).

## 3. Proposals and Approve

### Tables (proposal)

```sql
create table public.agent_sessions (
  id          uuid primary key default gen_random_uuid(),
  agent_name  text not null,
  title       text,
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now()
);

create table public.agent_messages (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.agent_sessions(id) on delete cascade,
  role        text not null check (role in ('user','assistant')),
  content     jsonb not null,            -- content blocks exactly as sent/received
  created_at  timestamptz not null default now()
);

create table public.change_proposals (
  id            bigint generated always as identity primary key,
  session_id    uuid references public.agent_sessions(id),
  agent_name    text not null,
  title         text not null,
  summary       text,
  files         jsonb not null,          -- [{path, action, content, base_blob_sha}]
  base_commit   text not null,           -- main HEAD when proposed
  status        text not null default 'pending'
                check (status in ('pending','approved','rejected','committed','failed','stale')),
  commit_sha    text,
  error         text,
  decided_by    uuid references auth.users(id),
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor       text not null,             -- user id or 'agent:<name>' or 'system'
  action      text not null,             -- 'chat', 'propose', 'approve', 'reject', 'commit', 'denied'
  detail      jsonb,
  created_at  timestamptz not null default now()
);

alter table public.agent_sessions   enable row level security;
alter table public.agent_messages   enable row level security;
alter table public.change_proposals enable row level security;
alter table public.audit_log        enable row level security;

-- Only the super admin, through the Worker forwarding their JWT (no secret key anywhere).
create policy "sa: sessions"  on public.agent_sessions   for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy "sa: messages"  on public.agent_messages   for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy "sa: proposals" on public.change_proposals for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- Audit log is append-only: insert and read, never update or delete.
create policy "sa: audit insert" on public.audit_log for insert to authenticated
  with check (public.is_super_admin());
create policy "sa: audit read"   on public.audit_log for select to authenticated
  using (public.is_super_admin());
```

### Review screen

- Show title, summary, agent, time, and a per-file **diff** (old content from `base_commit` vs proposed content), rendered in the browser with a small diff library.
- Show path checks (all green, or which rule failed) and whether `main` moved since the proposal.
- Buttons: **Approve and deploy**, **Reject**. Optional: a text box "Reason / feedback" that is sent back to the agent's session.

### What Approve does (Worker, in order)

1. Verify the JWT and confirm `profiles.role = 'super_admin'` for `sub` (file 04). Rate-limit.
2. Load the proposal; it must be `pending`.
3. **Re-validate every path** against the allow-list (never trust what was checked at propose time) and re-check size/file-count limits.
4. Check for conflicts: read current `main` HEAD. If it differs from `base_commit`, compare each touched file's current blob SHA with `base_blob_sha`; if any changed, mark `stale` and ask the admin to have the agent redo it.
5. Create **one commit** with the Git Database API (below). Update the ref **without force**, so a concurrent push makes it fail instead of overwriting.
6. Save `commit_sha`, set `committed`, write `audit_log`, and post a short note into the agent session ("Committed as abc1234; deploying").
7. Workers Builds sees the push to `main` and deploys. The console can link to the commit on GitHub; build status is visible in the Cloudflare dashboard.

### GitHub REST API

Docs: contents <https://docs.github.com/en/rest/repos/contents>, Git database (trees, commits, refs) <https://docs.github.com/en/rest/git>, fine-grained token permissions <https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens>.

Headers on every call:

```
Authorization: Bearer <GITHUB_TOKEN>
Accept: application/vnd.github+json
X-GitHub-Api-Version: 2026-03-10        // current version per the docs; check before use
User-Agent: LeadFinder-Worker           // GitHub requires a User-Agent
```

**Single file** (simplest): `PUT /repos/{owner}/{repo}/contents/{path}` with `{ message, content: <base64>, sha: <current blob sha, required when updating>, branch: "main" }`. `DELETE` on the same path needs `message` and `sha`. Each call is its own commit, and GitHub warns that parallel requests to this endpoint conflict, so call it serially.

**Several files in one commit** (recommended, so a proposal is atomic and triggers one deploy):

1. `GET /repos/{owner}/{repo}/git/ref/heads/main` → `object.sha` (HEAD commit).
2. `GET /repos/{owner}/{repo}/git/commits/{headSha}` → `tree.sha`.
3. `POST /repos/{owner}/{repo}/git/trees` with `{ base_tree: <tree sha>, tree: [ { path, mode: "100644", type: "blob", content: "<utf-8 text>" }, { path: "<deleted file>", mode: "100644", type: "blob", sha: null } ] }`.
4. `POST /repos/{owner}/{repo}/git/commits` with `{ message, tree: <new tree sha>, parents: [headSha] }`.
5. `PATCH /repos/{owner}/{repo}/git/refs/heads/main` with `{ sha: <new commit sha>, force: false }`. A 422 here means `main` moved: mark the proposal stale.

That is 5 subrequests per approval, far below the Free plan's 50 per request. Text content only; reject binary files in proposals (images can be added by hand).

Commit message format (proposal):

```
<proposal title>

<summary>

Proposed-by-agent: <agent name>
Proposal-id: <id>
Approved-by: <admin user id>
```

### Fine-grained personal access token

From GitHub's token docs (<https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens>):

- Create under Settings > Developer settings > Personal access tokens > Fine-grained tokens.
- **Repository access: "Only select repositories" → `josephlukelezcano/LeadFinder` only.** (Every token also has read-only access to all public repositories; that can't be removed.)
- **Permissions: Contents → Read and write.** Metadata → Read is added automatically. Nothing else: no Actions, Workflows, Administration, Secrets, Pull requests.
- **Expiration**: set one (e.g. 90 days) and put a calendar reminder to rotate it. Rotation = create new token, `wrangler secret put GITHUB_TOKEN`, revoke the old one.
- If the repo were owned by an organization that requires approval, the token stays pending (read-only) until an owner approves it.
- Optional hardening: protect `main` with a ruleset that only the token owner can bypass, or (later) switch to a GitHub App, which gets short-lived installation tokens.

## Safety summary

Detailed in file 06. In short: super_admin-only routes and tables, the Claude/GitHub keys only in the Worker, path allow-list checked twice, one atomic non-force commit per approval, every action audited, and a human reads the diff before anything ships.
