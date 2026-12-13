// Lead Finder Worker: /api routes here; everything else is the static app in dist/.
import { HttpError, requireSuperAdmin, requireUser } from "./security/auth.js";
import { checkRoute, geocodeRoute, reverseRoute, searchRoute } from "./routes/leads.js";
import { chat, decide, getProposal, listAgents, listProposals } from "./routes/agents.js";
export { Gate } from "./security/gate-do.js";

const json = (data, status = 200) => new Response(JSON.stringify(data), { status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

async function route(req, env, url) {
  const p = url.pathname, m = req.method;
  if (p === "/api/health") return { ok: true };
  if (p === "/api/config") return { supabaseUrl: env.SUPABASE_URL, supabaseKey: env.SUPABASE_PUBLISHABLE_KEY };
  if (m === "POST" && req.headers.get("Origin") && req.headers.get("Origin") !== url.origin) throw new HttpError(403, "Bad origin");

  if (m === "GET" && p === "/api/geocode") return geocodeRoute(req, env, await requireUser(req, env), url);
  if (m === "GET" && p === "/api/reverse") return reverseRoute(req, env, await requireUser(req, env), url);
  if (m === "GET" && p === "/api/search") return searchRoute(req, env, await requireUser(req, env), url);
  if (m === "POST" && p === "/api/check") return checkRoute(req, env, await requireUser(req, env));

  if (p.startsWith("/api/agents") || p.startsWith("/api/proposals")) {
    const admin = await requireSuperAdmin(req, env);
    let r;
    if (m === "GET" && p === "/api/agents") return listAgents();
    if (m === "POST" && (r = p.match(/^\/api\/agents\/([\w-]+)\/chat$/))) return chat(req, env, admin, r[1]);
    if (m === "GET" && p === "/api/proposals") return listProposals(req, env, admin);
    if (m === "GET" && (r = p.match(/^\/api\/proposals\/(\d+)$/))) return getProposal(req, env, admin, r[1]);
    if (m === "POST" && (r = p.match(/^\/api\/proposals\/(\d+)\/(approve|reject)$/))) return decide(req, env, admin, r[1], r[2] === "approve");
  }
  throw new HttpError(404, "Not found");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try { return json(await route(req, env, url)); }
    catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  },
};
