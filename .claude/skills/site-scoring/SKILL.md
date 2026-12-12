---
name: site-scoring
description: How Check site scores a business website with PageSpeed Insights plus HTTPS, viewport and copyright-year checks into Good, Dated or Needs a redesign. Use for anything touching /api/check or the rubric.
---

# Site scoring

Full research: `docs/02-website-scoring.md`.

## Rules
- PSI v5 `runPagespeed`, `strategy=MOBILE`, all four categories listed (`PERFORMANCE`, `ACCESSIBILITY`, `BEST_PRACTICES`, `SEO`). Key from the `PAGESPEED_API_KEY` Worker secret.
- Score from `lighthouseResult` only. Null score = unknown, never zero. Bands: 0-49 poor, 50-89 needs improvement, 90-100 good.
- The Worker's own fetch checks HTTPS, the viewport meta tag (`HTMLRewriter`) and the largest footer copyright year. Copyright year is a weak signal.
- The rubric is a pure function `scoreSite(signals)` with thresholds in one config object. Every rule that fires adds a plain-language reason.
- Needs a redesign: site didn't load, no HTTPS, no viewport, 2+ poor categories, mobile performance < 25, or 1 poor category plus copyright 5+ years old.
- Dated: 1 poor category, 2+ needs-improvement, copyright 3+ years old, or HTTP doesn't redirect to HTTPS.
- Otherwise Good. Cache results 7-30 days by URL.
