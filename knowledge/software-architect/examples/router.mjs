// Minimal Worker router shape: /api/* handled by the Worker, everything else to static assets.
// Run: node router.mjs  (uses Node's built-in Request/Response)
import assert from "node:assert/strict";

const routes = { "GET /api/health": async () => Response.json({ ok: true }) };

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const handler = routes[`${request.method} ${url.pathname}`];
    if (!handler) return Response.json({ error: { code: "not_found", message: "No such route" } }, { status: 404 });
    return handler(request, env);
  },
};

export default worker;
const env = { ASSETS: { fetch: async () => new Response("<html>app</html>") } };
assert.deepEqual(await (await worker.fetch(new Request("https://x/api/health"), env)).json(), { ok: true });
assert.equal((await worker.fetch(new Request("https://x/api/nope"), env)).status, 404);
assert.equal(await (await worker.fetch(new Request("https://x/saved"), env)).text(), "<html>app</html>");
console.log("router.mjs: all checks passed");
