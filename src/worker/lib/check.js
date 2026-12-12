// Check site: PageSpeed Insights (mobile) + HTTPS, viewport tag and footer copyright year, scored by the rubric.
import { scoreSite } from "../../shared/score.js";
import { checkUrl } from "../security/urlguard.js";
import { gate } from "../security/gate.js";
import { HttpError } from "../security/auth.js";

const MAX_BYTES = 1_500_000;

export function inspectHtml(html, now = new Date().getFullYear()) {
  const viewport = /<meta[^>]+name=["']?viewport["']?[^>]*>/i.test(html);
  let year = null;
  for (const m of html.matchAll(/(?:©|&copy;|&#169;|copyright)\s*(?:\d{4}\s*(?:-|–|&ndash;)\s*)?(\d{4})/gi)) {
    const y = +m[1]; if (y >= 1995 && y <= now && (!year || y > year)) year = y;
  }
  return { viewport, copyrightYear: year };
}

async function fetchPage(url) {
  for (let hop = 0; hop < 5; hop++) {
    const bad = checkUrl(url);
    if (bad) throw new HttpError(400, `Can't check this address (${bad})`);
    const r = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; LeadFinder/1.0)" },
      signal: AbortSignal.timeout(10_000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get("Location")) { url = new URL(r.headers.get("Location"), url).href; continue; }
    if (!r.ok) return { finalUrl: url, html: null };
    const reader = r.body.getReader(); const chunks = []; let size = 0;
    while (size < MAX_BYTES) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; }
    reader.cancel().catch(() => {});
    return { finalUrl: url, html: new TextDecoder().decode(await new Blob(chunks).arrayBuffer()) };
  }
  return { finalUrl: url, html: null };
}

async function pageSpeed(env, url) {
  const p = new URLSearchParams({ url, strategy: "MOBILE" });
  for (const c of ["PERFORMANCE", "ACCESSIBILITY", "SEO", "BEST_PRACTICES"]) p.append("category", c);
  if (env.PAGESPEED_API_KEY) p.set("key", env.PAGESPEED_API_KEY);
  try {
    const r = await fetch(`https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?${p}`, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) return {};
    const c = (await r.json()).lighthouseResult?.categories || {};
    const pct = (x) => (x?.score == null ? null : Math.round(x.score * 100));
    return { performance: pct(c.performance), accessibility: pct(c.accessibility), seo: pct(c.seo), bestPractices: pct(c["best-practices"]) };
  } catch { return {}; }
}

export async function checkSite(env, raw) {
  let url = String(raw || "").trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  const bad = checkUrl(url);
  if (bad) throw new HttpError(400, `Can't check this address (${bad})`);
  const [page, scores] = await Promise.all([
    fetchPage(url).catch((e) => { if (e instanceof HttpError) throw e; return { finalUrl: url, html: null }; }),
    pageSpeed(env, url),
  ]);
  const facts = { loaded: page.html != null, https: page.finalUrl.startsWith("https:"), scores, ...(page.html ? inspectHtml(page.html) : {}) };
  const result = { url, ...facts, ...scoreSite(facts), checkedAt: new Date().toISOString() };
  await gate(env).put(`check:${raw}`, result, 7 * 86400);
  return result;
}
