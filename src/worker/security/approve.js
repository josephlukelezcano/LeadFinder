// Approve: re-check every path, then commit once to main. Agents cannot edit this folder.
import { checkFiles } from "./allowlist.js";
import { commitFiles } from "../lib/github.js";

export async function commitApproved(env, p) {
  const bad = checkFiles(p.files);
  if (bad) return { status: "failed", error: `Blocked by allow-list: ${bad}` };
  try {
    const sha = await commitFiles(env, { message: `${p.title}\n\nApproved on the Agents page (proposal #${p.id}, agent ${p.agent_name}).`,
      files: p.files, base: p.base_commit });
    return { status: "committed", commit_sha: sha };
  } catch (e) {
    if (e.status === 422 || e.status === 409) return { status: "stale", error: "main changed since this proposal. Ask the agent again." };
    return { status: "failed", error: String(e.message || e).slice(0, 300) };
  }
}
