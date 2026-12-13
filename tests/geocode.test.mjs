// Geocoding: US only, and a bare zip is a postal-code lookup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { geocode } from "../src/worker/lib/osm.js";

const env = { NOMINATIM_ENDPOINT: "https://nominatim.example", CONTACT: "https://x.example",
  GATE: { idFromName: () => "id", get: () => ({ get: async () => ({}), put: async () => {}, wait: async () => 0 }) } };

test("zip codes are looked up as US postal codes", async () => {
  let url;
  globalThis.fetch = async (u) => { url = u; return new Response(JSON.stringify([{ lat: "26.9", lon: "-80.1", display_name: "Jupiter, Florida" }])); };
  const r = await geocode(env, "33458");
  assert.match(url, /countrycodes=us/); assert.match(url, /postalcode=33458/); assert.doesNotMatch(url, /[?&]q=/);
  assert.equal(r.name, "Jupiter, Florida");
  await geocode(env, "Jupiter, FL");
  assert.match(url, /countrycodes=us&q=Jupiter%2C%20FL/);
});
