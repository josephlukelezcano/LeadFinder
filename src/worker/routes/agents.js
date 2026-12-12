// Agents page API (super admin only): list agents, chat, review and approve proposals.
import agents from "../generated/agents.json";
import { runTurn } from "../lib/claude.js";
import { readFile } from "../lib/github.js";
import { HttpError, db } from "../security/auth.js";
import { commitApproved } from "../security/approve.js";

const audit = (env, user, action, detail) => db(env, user, "audit_log", { method: "POST", body: JSON.stringify({ actor: user.id, action, detail }) });

export function listAgents() {
  return { agents: agents.map(({ name, description, model, personality, skills, knowledge }) => ({ name, description, model, personality, skills, knowledge })) };
}

export async function chat(req, env, user, name) {
  const agent = agents.find((a) => a.name === name);
  if (!agent) throw new HttpError(404, "No such agent");
  const body = await req.json().catch(() => ({}));
  const text = String(body.message || "").trim().slice(0, 8000);
  if (!text) throw new HttpError(400, "Type a message");
  const left = await db(env, user, "rpc/agent_turns_left_today", { method: "POST", body: "{}" });
  if (!(left > 0)) throw new HttpError(429, "Daily limit of 50 agent turns reached");
  await audit(env, user, "chat", { agent: name });

  let sessionId = body.sessionId, history = [];
  if (sessionId) {
    const rows = await db(env, user, `agent_messages?select=role,content&session_id=eq.${encodeURIComponent(sessionId)}&order=id`);
    history = rows.map((r) => ({ role: r.role, content: r.content }));
  } else {
    [{ id: sessionId }] = await db(env, user, "agent_sessions", { method: "POST", body: JSON.stringify({ agent_name: name, title: text.slice(0, 80) }) });
  }
  const saveProposal = async (p) => {
    const [row] = await db(env, user, "change_proposals", { method: "POST", body: JSON.stringify({ ...p, session_id: sessionId, agent_name: name }) });
    await audit(env, user, "propose", { id: row.id, agent: name, paths: p.files.map((f) => f.path) });
    return row.id;
  };
  const out = await runTurn(env, { agent, history, text, saveProposal });
  const fresh = out.messages.slice(history.length).map((m) => ({ session_id: sessionId, role: m.role, content: m.content }));
  await db(env, user, "agent_messages", { method: "POST", body: JSON.stringify(fresh), headers: { Prefer: "return=minimal" } });
  return { sessionId, reply: out.reply, proposalId: out.proposalId, turnsLeft: left - 1 };
}

export async function listProposals(req, env, user) {
  return { proposals: await db(env, user, "change_proposals?select=id,agent_name,title,status,created_at,commit_sha&order=id.desc&limit=50") };
}

export async function getProposal(req, env, user, id) {
  const [p] = await db(env, user, `change_proposals?id=eq.${Number(id)}`);
  if (!p) throw new HttpError(404, "No such proposal");
  // Old content for the diff, read at the commit the agent saw.
  p.files = await Promise.all(p.files.map(async (f) => ({ ...f, old: (await readFile(env, f.path, p.base_commit)) ?? "" })));
  return p;
}

export async function decide(req, env, user, id, approve) {
  const [p] = await db(env, user, `change_proposals?id=eq.${Number(id)}`);
  if (!p) throw new HttpError(404, "No such proposal");
  if (p.status !== "pending") throw new HttpError(409, `Already ${p.status}`);
  const stamp = { decided_by: user.id, decided_at: new Date().toISOString() };
  const patch = (fields) => db(env, user, `change_proposals?id=eq.${p.id}`, { method: "PATCH", body: JSON.stringify({ ...stamp, ...fields }) });
  if (!approve) { await patch({ status: "rejected" }); await audit(env, user, "reject", { id: p.id }); return { status: "rejected" }; }
  const result = await commitApproved(env, p);
  await patch(result);
  await audit(env, user, result.status === "committed" ? "commit" : "approve", { id: p.id, ...result });
  return result;
}
