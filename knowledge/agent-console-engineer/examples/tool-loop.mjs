// Manual Claude tool loop where propose_change only saves a proposal (no commit), with a mocked client.
// Run: node tool-loop.mjs
import assert from "node:assert/strict";

export async function runTurn({ client, model, system, tools, messages, runTool, maxSteps = 20 }) {
  for (let step = 0; step < maxSteps; step++) {
    const msg = await client.messages.create({ model, max_tokens: 16000, system, tools, messages,
      thinking: { type: "adaptive" }, output_config: { effort: "medium" } });
    messages.push({ role: "assistant", content: msg.content }); // replay unchanged
    if (msg.stop_reason === "end_turn") return { ok: true, messages };
    if (msg.stop_reason === "pause_turn") continue;
    if (msg.stop_reason !== "tool_use") return { ok: false, reason: msg.stop_reason, messages };
    const results = [];
    for (const b of msg.content) if (b.type === "tool_use") results.push({ type: "tool_result", tool_use_id: b.id, ...(await runTool(b)) });
    messages.push({ role: "user", content: results }); // all results in ONE user message
  }
  return { ok: false, reason: "step_limit", messages };
}

// --- mock: model reads a file, proposes a change, then finishes ---
const script = [
  { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "read_file", input: { path: "src/app/a.ts" } }] },
  { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t2", name: "propose_change",
    input: { title: "Rename", summary: "s", files: [{ path: "src/app/a.ts", action: "update", content: "x" }] } }] },
  { stop_reason: "end_turn", content: [{ type: "text", text: "Proposal #1 is waiting for your approval." }] },
];
const client = { messages: { create: async () => script.shift() } };
const proposals = []; let commits = 0;
const runTool = async (b) => {
  if (b.name === "read_file") return { content: "export const a = 0;" };
  if (b.name === "propose_change") { proposals.push(b.input); return { content: `Proposal #${proposals.length} saved. It will be committed only if the admin approves it.` }; }
  return { content: "unknown tool", is_error: true };
};
const r = await runTurn({ client, model: "MODEL_FROM_WORKER_VAR", system: "s", tools: [], messages: [{ role: "user", content: "rename a" }], runTool });
assert.equal(r.ok, true); assert.equal(proposals.length, 1); assert.equal(commits, 0);
assert.equal(r.messages.filter((m) => m.role === "user").length, 3);
console.log("tool-loop.mjs: all checks passed (proposal saved, nothing committed)");
