// Agents page chat: one agent turn with a manual tool loop. The Claude key lives only in the Worker secret.
import Anthropic from "@anthropic-ai/sdk";
import { checkFiles } from "../security/allowlist.js";
import { headSha, listFiles, readFile } from "./github.js";

const PLATFORM_RULES = `You are working on the Lead Finder repository through its Agents page.
- You can read the repo with list_files and read_file.
- To change code, call propose_change once with the complete new content of every file. The owner reviews a diff and must click Approve; nothing is committed without that.
- You may only change paths under src/app, src/shared, src/worker/routes, src/worker/lib (not github.js), public, tests and docs.
- Never put secrets in code. No paid APIs. Do only what was asked. Keep answers short and plain.`;

const TOOLS = [
  { name: "list_files", description: "List file paths in the repository, optionally only those under a folder.",
    input_schema: { type: "object", properties: { prefix: { type: "string", description: "Folder, e.g. src/app/" } }, additionalProperties: false } },
  { name: "read_file", description: "Read one file of the repository at the current main commit.",
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
  { name: "propose_change", description: "Propose a change for the owner to review. Give the full new content of each file (or action delete).",
    input_schema: { type: "object", required: ["title", "summary", "files"], additionalProperties: false, properties: {
      title: { type: "string", description: "Short commit message" }, summary: { type: "string" },
      files: { type: "array", items: { type: "object", required: ["path", "action"], additionalProperties: false, properties: {
        path: { type: "string" }, action: { type: "string", enum: ["create", "update", "delete"] }, content: { type: "string" } } } } } } },
];

let modelCache = null;
/** Map a Claude Code model alias (opus/sonnet/haiku/inherit) to a model ID: env override, else newest from the Models API. */
export async function resolveModel(client, env, alias) {
  if (!["opus", "sonnet", "haiku"].includes(alias)) {
    if (alias && alias.startsWith("claude-")) return alias;
    alias = "opus";
  }
  const pinned = env[`CLAUDE_MODEL_${alias.toUpperCase()}`];
  if (pinned) return pinned;
  if (!modelCache) { modelCache = []; for await (const m of client.models.list({ limit: 100 })) modelCache.push(m); }
  const match = modelCache.filter((m) => m.id.includes(alias)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (!match) throw new Error(`No ${alias} model available`);
  return match.id;
}

/**
 * Runs one turn. `history` is the stored message list (content blocks unchanged). Calls `saveProposal(p)` when the
 * agent proposes a change. Returns { messages, reply, proposalId }.
 */
export async function runTurn(env, { agent, history, text, saveProposal }) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const model = await resolveModel(client, env, agent.model);
  const messages = [...history, { role: "user", content: [{ type: "text", text }] }];
  const sha = await headSha(env);
  let fileList = null, proposalId = null;

  async function runTool(b) {
    const i = b.input || {};
    if (b.name === "list_files") {
      fileList ??= await listFiles(env, sha);
      return fileList.filter((p) => !i.prefix || p.startsWith(i.prefix)).slice(0, 500).join("\n") || "(no files)";
    }
    if (b.name === "read_file") {
      if (typeof i.path !== "string" || /(^|\/)\.\.?(\/|$)|^\.dev\.vars|^\.env/.test(i.path)) return { error: "path not allowed" };
      const t = await readFile(env, i.path, sha);
      return t == null ? { error: "file not found" } : t.slice(0, 200_000);
    }
    if (b.name === "propose_change") {
      if (proposalId) return { error: "only one proposal per turn" };
      const bad = checkFiles(i.files);
      if (bad) return { error: `rejected: ${bad}` };
      proposalId = await saveProposal({ title: String(i.title).slice(0, 120), summary: String(i.summary || "").slice(0, 2000), files: i.files, base_commit: sha });
      return `Proposal #${proposalId} saved. The owner will review it and click Approve or Reject.`;
    }
    return { error: "unknown tool" };
  }

  const useFallbacks = /opus|sonnet/.test(model);
  for (let step = 0; step < 12; step++) {
    const params = { model, max_tokens: 32000, system: [{ type: "text", text: `${PLATFORM_RULES}\n\n${agent.system}`, cache_control: { type: "ephemeral" } }],
      tools: TOOLS, messages, thinking: { type: "adaptive" }, output_config: { effort: "medium" } };
    const stream = useFallbacks
      ? client.beta.messages.stream({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      : client.messages.stream(params);
    const msg = await stream.finalMessage();
    messages.push({ role: "assistant", content: msg.content });
    if (msg.stop_reason === "pause_turn") continue;
    if (msg.stop_reason !== "tool_use") {
      const reply = msg.content.filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
      const note = msg.stop_reason === "refusal" ? "(The model declined this request.)" : msg.stop_reason === "max_tokens" ? "(Reply cut off.)" : "";
      return { messages, reply: [reply, note].filter(Boolean).join("\n") || "(no reply)", proposalId };
    }
    const results = [];
    for (const b of msg.content) if (b.type === "tool_use") {
      let out; try { out = await runTool(b); } catch (e) { out = { error: String(e.message || e) }; }
      results.push({ type: "tool_result", tool_use_id: b.id, content: typeof out === "string" ? out : JSON.stringify(out), is_error: typeof out !== "string" });
    }
    messages.push({ role: "user", content: results });
  }
  return { messages, reply: "(Stopped after too many steps.)", proposalId };
}

