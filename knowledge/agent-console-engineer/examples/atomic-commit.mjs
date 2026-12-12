// One atomic commit of several files with the GitHub Git Database API, tested against a mock.
// Run: node atomic-commit.mjs
import assert from "node:assert/strict";

export async function commitFiles({ fetch, repo, branch, token, message, files }) {
  const api = (path, init = {}) => fetch(`https://api.github.com/repos/${repo}${path}`, { ...init, headers: {
    Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2026-03-10", "User-Agent": "LeadFinder-Worker", "Content-Type": "application/json" } })
    .then(async (r) => { if (!r.ok) { const e = new Error(`GitHub ${r.status}`); e.status = r.status; throw e; } return r.json(); });

  const ref = await api(`/git/ref/heads/${branch}`);
  const head = ref.object.sha;
  const commit = await api(`/git/commits/${head}`);
  const tree = await api(`/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha,
    tree: files.map((f) => f.action === "delete"
      ? { path: f.path, mode: "100644", type: "blob", sha: null }
      : { path: f.path, mode: "100644", type: "blob", content: f.content }) }) });
  const created = await api(`/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: tree.sha, parents: [head] }) });
  await api(`/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: created.sha, force: false }) });
  return created.sha;
}

// --- mock GitHub ---
function mockGitHub({ moveRef = false } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const path = url.replace("https://api.github.com/repos/o/r", ""); const method = init.method ?? "GET";
    calls.push(`${method} ${path}`);
    assert.equal(init.headers.Authorization, "Bearer t");
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
    if (method === "GET" && path === "/git/ref/heads/main") return json({ object: { sha: "c1" } });
    if (method === "GET" && path === "/git/commits/c1") return json({ tree: { sha: "t1" } });
    if (method === "POST" && path === "/git/trees") { const b = JSON.parse(init.body); assert.equal(b.base_tree, "t1"); return json({ sha: "t2" }); }
    if (method === "POST" && path === "/git/commits") { const b = JSON.parse(init.body); assert.deepEqual(b.parents, ["c1"]); return json({ sha: "c2" }); }
    if (method === "PATCH" && path === "/git/refs/heads/main") { assert.equal(JSON.parse(init.body).force, false);
      return moveRef ? json({ message: "Update is not a fast forward" }, 422) : json({ object: { sha: "c2" } }); }
    return json({}, 404);
  };
  return { fetch, calls };
}

const files = [{ path: "src/app/a.ts", action: "update", content: "export const a = 1;\n" }, { path: "src/app/old.ts", action: "delete" }];
const ok = mockGitHub();
assert.equal(await commitFiles({ fetch: ok.fetch, repo: "o/r", branch: "main", token: "t", message: "m", files }), "c2");
assert.deepEqual(ok.calls, ["GET /git/ref/heads/main", "GET /git/commits/c1", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/main"]);

const moved = mockGitHub({ moveRef: true });
await assert.rejects(commitFiles({ fetch: moved.fetch, repo: "o/r", branch: "main", token: "t", message: "m", files }), (e) => e.status === 422);
console.log("atomic-commit.mjs: all checks passed (5 subrequests per approval; 422 = main moved, mark proposal stale)");
