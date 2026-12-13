import test from "node:test";
import assert from "node:assert/strict";
import { askOverpass, distance, bbox } from "../src/worker/lib/osm.js";

const env = { OVERPASS_ENDPOINTS: "https://slow.example/api,https://fast.example/api", CONTACT: "https://x.example" };
const ok = (n) => new Response(JSON.stringify({ elements: Array.from({ length: n }, (_, i) => ({ type: "node", id: i })) }));

test("a slow first server doesn't hold us up: the backup is asked and the slow one cancelled", async () => {
  let aborted = false;
  globalThis.fetch = (url, opts) => url.includes("slow")
    ? new Promise((_, rej) => opts.signal.addEventListener("abort", () => { aborted = true; rej(new Error("aborted")); }))
    : Promise.resolve(ok(3));
  const t = Date.now();
  const { data, host } = await askOverpass(env, "q", "dentists", 50);
  assert.equal(host, "fast.example");
  assert.equal(data.elements.length, 3);
  assert.ok(aborted);
  assert.ok(Date.now() - t < 1000);
});

test("a failing first server moves on to the next straight away", async () => {
  globalThis.fetch = (url) => Promise.resolve(url.includes("slow") ? new Response("busy", { status: 429 }) : ok(1));
  const { host } = await askOverpass(env, "q", "dentists", 60_000);
  assert.equal(host, "fast.example");
});

test("all servers failing is a 503", async () => {
  globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ elements: [], remark: "runtime error: timed out" })));
  await assert.rejects(askOverpass(env, "q", "dentists", 60_000), (e) => e.status === 503);
});

test("box covers the circle and distance is right", () => {
  const [s, w, n, e] = bbox(26.93, -80.1, 8000).split(",").map(Number);
  assert.ok(Math.abs(distance(26.93, -80.1, n, -80.1) - 8000) < 20);
  assert.ok(Math.abs(distance(26.93, -80.1, 26.93, e) - 8000) < 20);
  assert.ok(s < 26.93 && w < -80.1);
});
