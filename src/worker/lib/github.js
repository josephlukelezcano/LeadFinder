// GitHub: read the repo for agents, and make one atomic commit on Approve. Token = fine-grained PAT, this repo only.
function api(env, path, init = {}, accept = "application/vnd.github+json") {
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, { ...init, headers: {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: accept, "X-GitHub-Api-Version": "2026-03-10",
    "User-Agent": "LeadFinder-Worker", "Content-Type": "application/json" } })
    .then(async (r) => {
      if (!r.ok) { const e = new Error(`GitHub ${r.status}`); e.status = r.status; throw e; }
      return accept.includes("raw") ? r.text() : r.json();
    });
}

export const headSha = async (env) => (await api(env, `/git/ref/heads/${env.GITHUB_BRANCH}`)).object.sha;

export async function listFiles(env, sha) {
  const t = await api(env, `/git/trees/${sha}?recursive=1`);
  return t.tree.filter((x) => x.type === "blob").map((x) => x.path);
}

export async function readFile(env, path, sha) {
  try { return await api(env, `/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${sha}`, {}, "application/vnd.github.raw+json"); }
  catch (e) { if (e.status === 404) return null; throw e; }
}

/**
 * One commit with all files on top of main (force: false). If main moved since `base`, that's fine only when
 * none of the proposal's files changed in between; otherwise the agent's version would overwrite newer work.
 */
export async function commitFiles(env, { message, files, base }) {
  const head = await headSha(env);
  if (base && head !== base) {
    const cmp = await api(env, `/compare/${base}...${head}`);
    const changed = new Set((cmp.files || []).map((f) => f.filename));
    if (cmp.status !== "ahead" || (cmp.files || []).length >= 300 || files.some((f) => changed.has(f.path))) {
      const e = new Error("main has changed since this proposal"); e.status = 422; throw e;
    }
  }
  const commit = await api(env, `/git/commits/${head}`);
  const tree = await api(env, `/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha,
    tree: files.map((f) => f.action === "delete"
      ? { path: f.path, mode: "100644", type: "blob", sha: null }
      : { path: f.path, mode: "100644", type: "blob", content: f.content }) }) });
  const created = await api(env, `/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: tree.sha, parents: [head] }) });
  await api(env, `/git/refs/heads/${env.GITHUB_BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: created.sha, force: false }) });
  return created.sha;
}
