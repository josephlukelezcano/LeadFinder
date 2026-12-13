# 2. Website scoring: "Check site"

When a business has a website, **Check site** produces one label, **Good**, **Dated** or **Needs a redesign**, plus the reasons. It combines Google PageSpeed Insights (PSI) with three cheap checks the Worker does itself.

## Inputs

| Signal | Source | Cost |
|---|---|---|
| Performance, Accessibility, Best Practices, SEO scores (mobile run) | PSI API v5, `strategy=MOBILE` | 1 PSI call, ~10-30 s |
| Uses HTTPS | Worker fetches the site | 1-2 subrequests |
| Mobile viewport tag | Worker reads the HTML `<head>` | same fetch |
| Footer copyright year | Worker reads the HTML | same fetch |
| (optional) Desktop scores | PSI `strategy=DESKTOP` | 1 more PSI call |

"Mobile" in the request is covered by running PSI with the mobile strategy (Lighthouse emulates a mid-range phone on a throttled connection) and by the viewport check. A desktop run doubles the time and quota for little extra sales value, so it is optional (proposal: a "Desktop too" toggle, off by default).

## PageSpeed Insights API v5

Docs: <https://developers.google.com/speed/docs/insights/v5/get-started>, reference: <https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed>, scoring bands: <https://developers.google.com/speed/docs/insights/v5/about>.

### Request

```
GET https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed
    ?url=https%3A%2F%2Fexample.com%2F
    &strategy=MOBILE
    &category=PERFORMANCE
    &category=ACCESSIBILITY
    &category=BEST_PRACTICES
    &category=SEO
    &key=<PAGESPEED_API_KEY>
```

- `url` is the only required parameter.
- `category` is repeatable. **If omitted, only Performance runs**, so all four must be listed.
- `strategy`: `DESKTOP` (default) or `MOBILE`.
- Also accepted: `locale`, `utm_campaign`, `utm_source`, `captchaToken`.
- The same endpoint also answers at `https://www.googleapis.com/pagespeedonline/v5/runPagespeed`.
- **API key**: optional, but recommended for anything automated; without one, requests share a small anonymous quota. Create it in Google Cloud Console (no billing needed), restrict it to the PageSpeed Insights API, and store it as the Worker secret `PAGESPEED_API_KEY`. It never goes to the browser.
- **Quota** (per third-party write-ups of the Cloud console defaults; confirm in the console for our project): about 25,000 requests per day and 400 per 100 seconds. Plenty for this app.

### Response fields we use

```
lighthouseResult.categories.performance.score     // 0..1 or null
lighthouseResult.categories.accessibility.score
lighthouseResult.categories["best-practices"].score
lighthouseResult.categories.seo.score
lighthouseResult.runtimeError                      // present when Lighthouse couldn't load the page
lighthouseResult.finalUrl / finalDisplayedUrl      // after redirects
lighthouseResult.audits["is-on-https"].score       // 1 = all resources on HTTPS
lighthouseResult.audits["largest-contentful-paint"].displayValue   // optional detail for reasons
loadingExperience                                  // real-user CrUX data, often missing for small sites
```

- Scores are 0-1; multiply by 100. A score can be **null** (category failed). Treat null as "unknown", never as zero.
- Bands from the PSI docs: **0-49 poor (red), 50-89 needs improvement (orange), 90-100 good (green).**
- The get-started page says the real-world (CrUX) section is soon to be discontinued, and small local businesses rarely have CrUX data anyway. **Score only from `lighthouseResult`.**
- The full response is large (often several hundred KB or more). Parsing it uses Worker CPU (see file 07). Google APIs accept the standard `fields` system parameter for partial responses (the generated Google API clients expose it as `.Fields(...)`), e.g. `fields=lighthouseResult(finalUrl,runtimeError,categories(*(score)),audits(is-on-https(score)))`. **Verify** this trims PSI responses before relying on it; it would cut both transfer and parse cost.
- Do not rely on PSI for the viewport check: Lighthouse's old `viewport` audit lived in the PWA category, which recent Lighthouse versions removed. Lighthouse's `meta-viewport` accessibility audit is about zoom (`user-scalable=no`), not whether a viewport exists. Our own HTML check is simpler and reliable.

### Timing

A PSI run typically takes 10-30 seconds. Cloudflare does not count time spent waiting on `fetch` against the CPU limit, and there is no wall-clock limit while the client stays connected (file 07), so the Worker can simply `await` it. The UI must show progress ("Checking… this takes up to 30 s") and allow checking only a few sites at once (proposal: one PSI call in flight per user, queued in the browser).

## The Worker's own page checks

One `fetch` of the site from the Worker, with `redirect: "follow"`, a timeout (e.g. 10 s via `AbortSignal.timeout`), and an identifying User-Agent.

### HTTPS

1. Normalize the stored URL. If it has no scheme, try `https://` first.
2. `fetch("https://host/")`. If it succeeds with a 2xx/3xx after redirects, HTTPS = yes.
3. If HTTPS fails (TLS error, connection refused) but `http://` works, HTTPS = **no** (strong redesign signal: browsers label HTTP pages "Not secure").
4. Also record whether `http://` redirects to `https://`. Not redirecting is a minor reason ("HTTP version doesn't redirect to HTTPS").
5. PSI's `is-on-https` audit is a cross-check for mixed content.

### Mobile viewport tag

Use Cloudflare's streaming `HTMLRewriter` (cheap on CPU, no DOM) to look for:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

- Present with `width=device-width` → yes.
- Missing, or a fixed width like `width=1024` → **no** (page renders as a shrunken desktop page on phones). MDN reference: <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport>.
- Stop reading after `</head>` to save CPU.

### Footer copyright year

- Read the last part of the HTML (or the `<footer>` element if present) and match patterns like `©`, `&copy;`, `(c)`, `Copyright`, followed by a year or a range: `© 2009-2016`, `Copyright 2014`.
- Take the **largest** year found that is ≤ the current year.
- Age = current year − that year.
- Treat this as a **weak** signal: many sites print the year with JavaScript (always current), many never show one, and an old year sometimes only means nobody edited the footer. It can push a site toward Dated; on its own it must not make a site "Needs a redesign".
- Server-rendered HTML only. If the year is written by client-side JavaScript we will not see it; record "not found", not "old".
- Limit how much we read (e.g. first 1-2 MB). Very large pages: give up on the year, keep the other signals.

### Page didn't load

If both the Worker fetch and PSI fail (DNS error, timeout, 5xx, parked domain), the result is **Needs a redesign** with reason "Website didn't load". That business is a hot lead. Keep the raw error for the detail view.

## Proposed rubric

The rubric is a **pure function** (`scoreSite(signals) → { label, reasons[] }`) with thresholds in one config object, so it can be unit-tested and tuned without touching I/O code. Thresholds below are proposals grounded in the PSI bands; tune them after looking at real local-business sites.

```ts
type Signals = {
  loaded: boolean;
  https: boolean | null;
  httpRedirectsToHttps: boolean | null;
  viewport: boolean | null;
  copyrightYear: number | null;
  scores: { performance: number | null; accessibility: number | null;
            bestPractices: number | null; seo: number | null }; // 0-100
};
```

**Needs a redesign** if any of:

- the site did not load;
- no HTTPS;
- no mobile viewport tag;
- two or more PSI categories are poor (< 50);
- mobile performance < 25 (proposal: "very slow on phones" on its own is a redesign-level problem);
- one PSI category poor **and** copyright year 5+ years old.

Otherwise **Dated** if any of:

- one PSI category poor (< 50);
- two or more categories scoring 50-79 (80-89 is close enough to good to not count);
- copyright year 3+ years old;
- HTTP doesn't redirect to HTTPS.

Otherwise **Good**.

**Reasons**: every rule that fired becomes a plain-language reason, worst first, e.g.:

- "No mobile viewport tag: the site isn't built for phones"
- "Not on HTTPS: browsers show 'Not secure'"
- "Mobile performance 18/100 (poor)"
- "Accessibility 42/100 (poor)"
- "Copyright year 2015 (11 years ago)"

Also show the four scores with their band colour **and** a text label (never colour alone; see file 08).

**Unknowns**: a null score or a check that couldn't run is listed as "Couldn't measure X" and is neither counted for nor against the site. If PSI fails but the Worker's own checks succeed, label from the checks alone and say the scores are missing.

## Caching and storage

- Cache a check result by normalized URL for 7-30 days (Supabase table `site_checks` or KV). A re-check button bypasses the cache.
- Saved leads keep a copy of the last result so the list sorts without re-checking.

## API shape (proposal)

`POST /api/check` with `{ "url": "https://example.com" }` (auth required, rate limited per user):

```json
{
  "url": "https://example.com/",
  "finalUrl": "https://www.example.com/",
  "label": "dated",
  "reasons": ["Mobile performance 46/100 (poor)", "Copyright year 2021 (5 years ago)"],
  "scores": { "performance": 46, "accessibility": 81, "bestPractices": 92, "seo": 85 },
  "checks": { "loaded": true, "https": true, "httpRedirectsToHttps": true,
              "viewport": true, "copyrightYear": 2021 },
  "checkedAt": "2026-12-12T18:00:00Z",
  "psiStrategy": "mobile"
}
```

## Safety notes for the fetch

The Worker fetches arbitrary URLs taken from OSM or typed by users. Guardrails (details in file 06):

- Only `http:` and `https:` schemes; default ports only.
- Reject hostnames that are IP literals in private ranges or `localhost`.
- Cap response size and time; never execute or render the HTML.
- Do not forward cookies or our own headers.
