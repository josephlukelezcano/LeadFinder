// Build a policy-compliant Nominatim request and throttle to 1 request/second.
// Run: node nominatim-request.mjs
import assert from "node:assert/strict";

export function nominatimRequest(endpoint, { postalcode, city, country }, contact) {
  const u = new URL("/search", endpoint);
  if (postalcode) u.searchParams.set("postalcode", postalcode);
  if (city) u.searchParams.set("city", city);
  u.searchParams.set("countrycodes", country);
  u.searchParams.set("format", "jsonv2");
  u.searchParams.set("limit", "1");
  return new Request(u, { headers: { "User-Agent": `LeadFinder/1.0 (+https://leadfinder.example; ${contact})` } });
}

// One request per second for the whole app (in production this lives in one Durable Object).
export class Throttle {
  constructor(minGapMs = 1000, now = () => Date.now()) { this.gap = minGapMs; this.now = now; this.next = 0; }
  delayFor() { const t = this.now(); const wait = Math.max(0, this.next - t); this.next = Math.max(t, this.next) + this.gap; return wait; }
}

const r = nominatimRequest("https://nominatim.openstreetmap.org", { postalcode: "78701", country: "us" }, "ops@leadfinder.example");
assert.equal(r.url, "https://nominatim.openstreetmap.org/search?postalcode=78701&countrycodes=us&format=jsonv2&limit=1");
assert.match(r.headers.get("User-Agent"), /^LeadFinder\/1\.0 /);

let clock = 0; const th = new Throttle(1000, () => clock);
assert.deepEqual([th.delayFor(), th.delayFor(), th.delayFor()], [0, 1000, 2000]);
clock = 5000; assert.equal(th.delayFor(), 0);
console.log("nominatim-request.mjs: all checks passed (no real request sent)");
