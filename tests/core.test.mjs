// Unit tests with fixtures only (no real APIs). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreSite } from "../src/shared/score.js";
import { checkPath, checkFiles } from "../src/worker/security/allowlist.js";
import { checkUrl } from "../src/worker/security/urlguard.js";
import { buildQuery, normalize, sortLeads } from "../src/worker/lib/osm.js";
import { inspectHtml } from "../src/worker/lib/check.js";
import { lineDiff } from "../src/app/diff.js";

test("rubric labels", () => {
  const base = { loaded: true, https: true, httpRedirectsToHttps: true, viewport: true, copyrightYear: 2026,
    scores: { performance: 95, accessibility: 95, bestPractices: 95, seo: 95 } };
  assert.equal(scoreSite(base, 2026).label, "good");
  assert.equal(scoreSite({ loaded: false }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, viewport: false }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, copyrightYear: 2022 }, 2026).label, "dated");
});

test("agent path allow-list", () => {
  for (const ok of ["src/app/main.js", "docs/x.md", "public/styles.css", "tests/a.test.mjs", "src/worker/lib/osm.js"]) assert.equal(checkPath(ok), null, ok);
  for (const bad of ["src/worker/index.js", "src/worker/lib/github.js", "src/worker/security/allowlist.js", "wrangler.jsonc", ".claude/agents/x.md",
    "../x", "src/app/../../wrangler.jsonc", "/etc/passwd", "package.json", ".dev.vars", "src/worker/generated/agents.json", "README.md", "public/k.pem"])
    assert.notEqual(checkPath(bad), null, bad);
  assert.equal(checkFiles([{ path: "src/app/a.js", action: "update", content: "x" }]), null);
  assert.notEqual(checkFiles([{ path: "src/app/a.js", action: "update" }]), null);
  assert.notEqual(checkFiles([]), null);
});

test("SSRF guard", () => {
  assert.equal(checkUrl("https://example.com/"), null);
  for (const bad of ["http://127.0.0.1", "http://169.254.169.254/", "http://localhost:8787", "file:///etc/passwd", "http://10.0.0.1", "http://[::1]/", "http://intranet/"])
    assert.notEqual(checkUrl(bad), null, bad);
});

test("Overpass query and lead normalizing", () => {
  const q = buildQuery("pets", 40.1, -75.2, 3000);
  // 3000 m box around 40.1,-75.2
  assert.match(q, /nwr\["amenity"="veterinary"\]\["name"\]\(40\.0730\d,-75\.235\d+,40\.1269\d,-75\.164\d+\);/);
  assert.match(q, /out tags center 1000;/);
  assert.throws(() => buildQuery("nope", 0, 0, 1000));
  const l = normalize({ type: "way", id: 5, center: { lat: 1, lon: 2 }, tags: { name: "Joe's", website: "https://facebook.com/joes", "addr:housenumber": "12", "addr:street": "Main St", "addr:city": "Town", phone: "+1 555" } });
  assert.deepEqual([l.id, l.website, l.social, l.address, l.lat], ["way/5", "", "https://facebook.com/joes", "12 Main St, Town", 1]);
  const sorted = sortLeads([{ name: "B", label: "good" }, { name: "A", label: "dated" }, { name: "C", label: "none" }, { name: "D", label: "needs_redesign" }]);
  assert.deepEqual(sorted.map((x) => x.label), ["none", "needs_redesign", "dated", "good"]);
});

test("HTML checks: viewport and copyright year", () => {
  assert.deepEqual(inspectHtml('<meta name="viewport" content="width=device-width"><footer>© 2015-2019 Shop</footer>', 2026), { viewport: true, copyrightYear: 2019 });
  assert.deepEqual(inspectHtml("<p>Copyright 2021</p>", 2026), { viewport: false, copyrightYear: 2021 });
  assert.deepEqual(inspectHtml("<p>hello</p>", 2026), { viewport: false, copyrightYear: null });
});

test("line diff", () => {
  assert.deepEqual(lineDiff("a\nb\nc", "a\nB\nc").map((d) => d.type + d.line), [" a", "-b", "+B", " c"]);
  assert.deepEqual(lineDiff("", "x").map((d) => d.type), ["+"]);
});

test("dentists include healthcare=dentist", () => {
  const q = buildQuery("dentists", 26.9, -80.1, 8000);
  assert.match(q, /nwr\["amenity"="dentist"\]/); assert.match(q, /nwr\["healthcare"="dentist"\]/);
});

test("80-89 scores are close enough to good: not Dated", async () => {
  const { scoreSite } = await import("../src/shared/score.js");
  const base = { loaded: true, https: true, viewport: true, httpRedirectsToHttps: true };
  assert.equal(scoreSite({ ...base, scores: { performance: 84, accessibility: 89, seo: 92, bestPractices: 100 } }).label, "good");
  assert.equal(scoreSite({ ...base, scores: { performance: 60, accessibility: 75, seo: 92, bestPractices: 100 } }).label, "dated");
});

test("more website tags are read, and Wix sites count as websites", async () => {
  const { normalize } = await import("../src/worker/lib/osm.js");
  assert.equal(normalize({ type: "node", id: 1, tags: { name: "A", "contact:url": "https://a.com" } }).website, "https://a.com");
  assert.equal(normalize({ type: "node", id: 2, tags: { name: "B", website: "https://b.wixsite.com/b" } }).website, "https://b.wixsite.com/b");
});

test("small businesses only: branded chains and repeated names are dropped", async () => {
  const { smallOnly } = await import("../src/worker/lib/osm.js");
  const leads = [{ name: "Joe's Dental" }, { name: "Aspen Dental", chain: true },
    { name: "Smile Co" }, { name: "Smile Co." }, { name: "SMILE CO" }, { name: "Two Shops" }, { name: "Two Shops" }];
  assert.deepEqual(smallOnly(leads).map((l) => l.name), ["Joe's Dental", "Two Shops", "Two Shops"]);
});

test("several categories in one search", async () => {
  const { buildQuery, parseCategories } = await import("../src/worker/lib/osm.js");
  assert.deepEqual(parseCategories("doctors,dentists,doctors"), ["dentists", "doctors"]);
  const q = buildQuery("dentists,gyms", 26.9, -80.1, 3000);
  assert.match(q, /"dentist"/); assert.match(q, /fitness_centre/);
  assert.throws(() => buildQuery("dentists,nope", 0, 0, 1000));
  assert.throws(() => parseCategories(""));
});
