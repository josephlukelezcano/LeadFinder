// Approve flow against a mock GitHub: one atomic commit, stale when main moved, allow-list re-checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { commitApproved } from "../src/worker/security/approve.js";

const env = { GITHUB_REPO: "o/r", GITHUB_BRANCH: "main", GITHUB_TOKEN: "t" };
function mockGitHub(head = "c1", changed = []) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = url.replace("https://api.github.com/repos/o/r", ""), method = init.method ?? "GET";
    calls.push(`${method} ${path}`);
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
    if (path === "/git/ref/heads/main") return json({ object: { sha: head } });
    if (path === `/git/commits/${head}`) return json({ tree: { sha: "t1" } });
    if (path === `/compare/c1...${head}`) return json({ status: "ahead", files: changed.map((filename) => ({ filename })) });
    if (path === "/git/trees") return json({ sha: "t2" });
    if (path === "/git/commits") return json({ sha: "c2" });
    if (method === "PATCH") return json({ object: { sha: "c2" } });
    return json({}, 404);
  };
  return calls;
}
const proposal = { id: 1, title: "Change", agent_name: "qa-engineer", base_commit: "c1", files: [{ path: "src/app/a.js", action: "update", content: "x" }] };

test("approve commits once", async () => {
  const calls = mockGitHub();
  assert.deepEqual(await commitApproved(env, proposal), { status: "committed", commit_sha: "c2" });
  assert.deepEqual(calls, ["GET /git/ref/heads/main", "GET /git/commits/c1", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/main"]);
});

test("main moved but other files changed: still commits, on top of the new main", async () => {
  const calls = mockGitHub("c9", ["src/worker/routes/agents.js"]);
  assert.equal((await commitApproved(env, proposal)).status, "committed");
  assert.ok(calls.includes("GET /git/commits/c9"));
});

test("stale when main moved and changed the same file", async () => {
  mockGitHub("c9", ["src/app/a.js"]);
  assert.equal((await commitApproved(env, proposal)).status, "stale");
});

test("blocked paths never reach GitHub", async () => {
  const calls = mockGitHub();
  const r = await commitApproved(env, { ...proposal, files: [{ path: "wrangler.jsonc", action: "update", content: "x" }] });
  assert.equal(r.status, "failed"); assert.equal(calls.length, 0);
});
