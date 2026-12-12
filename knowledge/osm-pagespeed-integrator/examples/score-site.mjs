// The Check site rubric as a pure function (docs/02-website-scoring.md).
// Run: node score-site.mjs
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

export const T = { poor: 50, good: 90, veryPoorPerf: 25, oldYears: 5, datedYears: 3 };
const NAMES = { performance: "Mobile performance", accessibility: "Accessibility", bestPractices: "Best practices", seo: "SEO" };

export function scoreSite(s, now = new Date().getFullYear()) {
  const redesign = [], dated = [];
  if (!s.loaded) return { label: "needs_redesign", reasons: ["Website didn't load"] };
  if (s.https === false) redesign.push("Not on HTTPS: browsers show 'Not secure'");
  if (s.viewport === false) redesign.push("No mobile viewport tag: the site isn't built for phones");
  const entries = Object.entries(s.scores ?? {}).filter(([, v]) => v != null);
  const poor = entries.filter(([, v]) => v < T.poor);
  const mid = entries.filter(([, v]) => v >= T.poor && v < T.good);
  const age = s.copyrightYear && s.copyrightYear <= now ? now - s.copyrightYear : null;
  for (const [k, v] of poor) (poor.length >= 2 ? redesign : dated).push(`${NAMES[k]} ${v}/100 (poor)`);
  if (s.scores?.performance != null && s.scores.performance < T.veryPoorPerf && poor.length < 2)
    redesign.push(`${NAMES.performance} ${s.scores.performance}/100 (very slow on phones)`);
  if (poor.length === 1 && age >= T.oldYears) redesign.push(`Copyright year ${s.copyrightYear} (${age} years ago)`);
  else if (age >= T.datedYears) dated.push(`Copyright year ${s.copyrightYear} (${age} years ago)`);
  if (mid.length >= 2) dated.push(...mid.map(([k, v]) => `${NAMES[k]} ${v}/100 (needs improvement)`));
  if (s.https && s.httpRedirectsToHttps === false) dated.push("HTTP version doesn't redirect to HTTPS");
  // Null scores were filtered out above: unknowns count neither for nor against the site.
  if (redesign.length) return { label: "needs_redesign", reasons: [...redesign, ...dated] };
  if (dated.length) return { label: "dated", reasons: dated };
  return { label: "good", reasons: [] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = { loaded: true, https: true, httpRedirectsToHttps: true, viewport: true, copyrightYear: 2026,
    scores: { performance: 95, accessibility: 95, bestPractices: 95, seo: 95 } };
  assert.equal(scoreSite(base, 2026).label, "good");
  assert.equal(scoreSite({ loaded: false }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, viewport: false }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, https: false }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, performance: 49 } }, 2026).label, "dated");
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, performance: 50 } }, 2026).label, "good");
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, performance: 40, seo: 30 } }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, scores: { ...base.scores, performance: 20 } }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, copyrightYear: 2023 }, 2026).label, "dated");
  assert.equal(scoreSite({ ...base, copyrightYear: 2020, scores: { ...base.scores, seo: 40 } }, 2026).label, "needs_redesign");
  assert.equal(scoreSite({ ...base, scores: { performance: null, accessibility: 95, bestPractices: 95, seo: 95 } }, 2026).label, "good");
  console.log("score-site.mjs: all checks passed");
}
