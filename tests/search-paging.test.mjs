// Search paging: 50 at a time, best leads first, totals for the whole search. Overpass and the Gate are mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/worker/lib/osm.js";

const store = new Map();
const env = { OVERPASS_ENDPOINTS: "https://overpass.example/api", CONTACT: "https://x.example",
  GATE: { idFromName: () => "id", get: () => ({ get: async (keys) => Object.fromEntries(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k)])), put: async (k, v) => store.set(k, v) }) } };
// 120 businesses: every third one has no website.
const elements = Array.from({ length: 120 }, (_, i) => ({ type: "node", id: i, lat: 1, lon: 1,
  tags: { name: `Shop ${String(i).padStart(3, "0")}`, amenity: "cafe", ...(i % 3 ? { website: `https://s${i}.example` } : {}) } }));
let calls = 0;
globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ elements })); };

test("pages of 50, no-website first, one Overpass call", async () => {
  const q = { lat: 1, lon: 1, radius: 3000, category: "restaurants" };
  const p1 = await search(env, q);
  assert.equal(p1.leads.length, 50); assert.equal(p1.total, 120); assert.equal(p1.hasMore, true);
  assert.equal(p1.counts.none, 40);
  assert.ok(p1.leads.slice(0, 40).every((l) => l.label === "none"));
  const p3 = await search(env, { ...q, offset: 100 });
  assert.equal(p3.leads.length, 20); assert.equal(p3.hasMore, false);
  assert.equal(calls, 1, "later pages come from the cache");
});

test("an Overpass timeout is an error, not an empty result, and is not cached", async () => {
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify({ elements: [], remark: "runtime error: Query timed out in \"query\" at line 3 after 41 seconds." }));
  await assert.rejects(search(env, { lat: 2, lon: 2, radius: 3000, category: "dentists" }), (e) => e.status === 503);
  assert.equal(store.size, 0);
});
