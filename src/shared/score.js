// Check site rubric (docs/02-website-scoring.md). Used by the Worker and the tests.
export const T = { poor: 50, good: 90, dated: 80, veryPoorPerf: 25, oldYears: 5, datedYears: 3 };
const NAMES = { performance: "Mobile performance", accessibility: "Accessibility", bestPractices: "Best practices", seo: "SEO" };

export function scoreSite(s, now = new Date().getFullYear()) {
  const redesign = [], dated = [];
  if (!s.loaded) return { label: "needs_redesign", reasons: ["Website didn't load"] };
  if (s.https === false) redesign.push("Not on HTTPS: browsers show 'Not secure'");
  if (s.viewport === false) redesign.push("No mobile viewport tag: the site isn't built for phones");
  const entries = Object.entries(s.scores ?? {}).filter(([, v]) => v != null);
  const poor = entries.filter(([, v]) => v < T.poor);
  const mid = entries.filter(([, v]) => v >= T.poor && v < T.dated); // 80-89 is close enough to good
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
