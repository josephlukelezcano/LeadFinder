// Return a streaming SSE Response from a Worker while work continues. Run: node sse-stream.mjs
import assert from "node:assert/strict";

export function sseResponse(work) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(); const enc = new TextEncoder();
  const send = (event, data) => writer.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  (async () => { try { await work(send); await send("done", {}); } catch (e) { await send("error", { message: "failed" }); } finally { await writer.close(); } })();
  return new Response(readable, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
}

const res = sseResponse(async (send) => { await send("text", "Hello"); await send("tool", { name: "read_file" }); });
assert.equal(res.headers.get("Content-Type"), "text/event-stream");
const body = await res.text();
assert.equal(body.match(/^event: /gm).length, 3);
assert.match(body, /event: done/);
console.log("sse-stream.mjs: all checks passed");
