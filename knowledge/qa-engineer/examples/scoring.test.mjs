// node:test suite for the rubric boundaries. Run: node --test scoring.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreSite } from "../../osm-pagespeed-integrator/examples/score-site.mjs";

const base = { loaded: true, https: true, httpRedirectsToHttps: true, viewport: true, copyrightYear: 2026,
  scores: { performance: 95, accessibility: 95, bestPractices: 95, seo: 95 } };
const withScore = (k, v) => ({ ...base, scores: { ...base.scores, [k]: v } });

test("49 is poor, 50 is not", () => {
  assert.equal(scoreSite(withScore("seo", 49), 2026).label, "dated");
  assert.equal(scoreSite(withScore("seo", 50), 2026).label, "good");
});
test("two needs-improvement scores make it dated; 90 is good", () => {
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, seo: 89, accessibility: 89 } }, 2026).label, "dated");
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, seo: 90, accessibility: 90 } }, 2026).label, "good");
});
test("every label comes with reasons", () => {
  const r = scoreSite({ ...base, viewport: false }, 2026);
  assert.equal(r.label, "needs_redesign");
  assert.ok(r.reasons.some((x) => x.includes("viewport")));
});
test("future copyright year is ignored", () => {
  assert.equal(scoreSite({ ...base, copyrightYear: 2030 }, 2026).label, "good");
});
