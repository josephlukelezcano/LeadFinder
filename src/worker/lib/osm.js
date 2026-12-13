// Geocoding (Nominatim) and business search (Overpass), within both usage policies.
import { CATEGORIES } from "../../shared/categories.js";
import { gate } from "../security/gate.js";
import { HttpError } from "../security/auth.js";

const ua = (env) => `LeadFinder/1.0 (+${env.CONTACT})`;
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|instagram\.com|linktr\.ee|yelp\.com|tiktok\.com|twitter\.com|x\.com|google\.com|business\.site)$/i;

export async function geocode(env, q) {
  q = String(q || "").trim().slice(0, 120);
  if (q.length < 2) throw new HttpError(400, "Enter a city or zip code");
  const key = `geo2:${q.toLowerCase()}`;
  const g = gate(env);
  const hit = (await g.get([key]))[key];
  if (hit) return hit;
  const waitMs = await g.wait("nominatim", 1100); // app-wide: at most 1 request per second
  if (waitMs > 10_000) throw new HttpError(429, "Busy, try again in a few seconds");
  if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
  // US only. A bare 5-digit zip is looked up as a postal code, so it can't match another country's code.
  const zip = q.match(/^(\d{5})(?:-\d{4})?$/);
  const url = `${env.NOMINATIM_ENDPOINT}/search?format=jsonv2&limit=1&countrycodes=us&` +
    (zip ? `postalcode=${zip[1]}` : `q=${encodeURIComponent(q)}`);
  const r = await fetch(url, { headers: { "User-Agent": ua(env), Referer: env.CONTACT } });
  if (!r.ok) throw new HttpError(502, "Place search failed, try again");
  const [first] = await r.json();
  if (!first) throw new HttpError(404, "Place not found");
  const out = { lat: +first.lat, lon: +first.lon, name: first.display_name };
  await g.put(key, out, 30 * 86400);
  return out;
}

/** A box around the circle: Overpass answers a box much faster than "around:". We trim to the circle afterwards. */
/** Near me: turns the phone's location into a zip code (or a town name if there is none). */
export async function reverse(env, lat, lon) {
  lat = Number(lat); lon = Number(lon);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) throw new HttpError(400, "Bad location");
  const key = `rev:${lat.toFixed(3)}:${lon.toFixed(3)}`;
  const g = gate(env);
  const hit = (await g.get([key]))[key];
  if (hit) return hit;
  const waitMs = await g.wait("nominatim", 1100); // shares the 1-request-per-second slot with geocode
  if (waitMs > 10_000) throw new HttpError(429, "Busy, try again in a few seconds");
  if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
  const r = await fetch(`${env.NOMINATIM_ENDPOINT}/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lon}`,
    { headers: { "User-Agent": ua(env), Referer: env.CONTACT } });
  if (!r.ok) throw new HttpError(502, "Couldn't look up your location, type a zip instead");
  const a = (await r.json()).address || {};
  const zip = String(a.postcode || "").match(/\d{5}/)?.[0];
  const town = a.city || a.town || a.village || a.hamlet;
  const q = zip || (town && a.state ? `${town}, ${a.state}` : town);
  if (!q || a.country_code !== "us") throw new HttpError(404, "Couldn't find a US zip code for your location, type one instead");
  const out = { q };
  await g.put(key, out, 30 * 86400);
  return out;
}

export function bbox(lat, lon, radius) {
  const dLat = radius / 111320, dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((v) => v.toFixed(5)).join(",");
}

/** "dentists,doctors" → ["dentists", "doctors"]: known names only, sorted, no repeats. */
export function parseCategories(category) {
  const list = [...new Set(String(category || "").split(",").map((c) => c.trim()).filter(Boolean))].sort();
  if (!list.length || list.some((c) => !CATEGORIES[c])) throw new HttpError(400, "Unknown category");
  return list;
}

export function buildQuery(category, lat, lon, radius) {
  const filters = parseCategories(category).flatMap((c) => CATEGORIES[c].filters);
  const box = bbox(Number(lat), Number(lon), radius);
  const lines = filters.map((f) => `  nwr${f}["name"](${box});`).join("\n");
  return `[out:json][timeout:60];\n(\n${lines}\n);\nout tags center 1000;`;
}

/** Distance in metres between two points. */
export function distance(lat1, lon1, lat2, lon2) {
  const R = 6371000, rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Asks the map servers in turn, but doesn't wait for a slow one: if the first hasn't answered
 * after HEDGE_MS, the next one is asked too. The first good answer wins; the others are cancelled.
 */
export const HEDGE_MS = 6000;
export function askOverpass(env, query, category, hedgeMs = HEDGE_MS) {
  const eps = env.OVERPASS_ENDPOINTS.split(",").map((e) => e.trim()).filter(Boolean);
  const ctrls = [], timers = [];
  let next = 0, failed = 0, done = false;
  return new Promise((resolve, reject) => {
    const finish = (fn, v) => {
      if (done) return;
      done = true; timers.forEach(clearTimeout); ctrls.forEach((c) => c.abort()); fn(v);
    };
    const start = () => {
      if (done || next >= eps.length) return;
      const ep = eps[next++], host = new URL(ep).host, ctrl = new AbortController();
      ctrls.push(ctrl);
      if (next < eps.length) timers.push(setTimeout(start, hedgeMs)); // slow? ask the next one too
      (async () => {
        const r = await fetch(ep, { method: "POST", body: new URLSearchParams({ data: query }), signal: ctrl.signal,
          headers: { "User-Agent": ua(env), Referer: env.CONTACT } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        // Overpass can answer 200 with a "remark" when it ran out of time or memory: that is a failure, not "no businesses".
        if (d.remark && /error|timed out|out of memory/i.test(d.remark)) throw new Error(d.remark);
        if (!Array.isArray(d.elements)) throw new Error("bad answer");
        return d;
      })().then((d) => {
        console.log(`overpass ${host}: ${d.elements.length} elements for ${category}`);
        finish(resolve, { data: d, host });
      }, (e) => {
        if (done) return;
        console.log(`overpass ${host}: ${e.message}`);
        if (++failed >= eps.length) finish(reject, new HttpError(503, "Map data servers are busy. Try again in a minute."));
        else start(); // failed fast: ask the next one now
      });
    };
    start();
  });
}

export function normalize(el) {
  const t = el.tags || {};
  const website = t.website || t["contact:website"] || t.url || t["contact:url"] || t["website:en"] || t["brand:website"] || "";
  let host = "";
  try { host = website ? new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`).hostname : ""; } catch {}
  const social = host && SOCIAL.test(host);
  const address = [[t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), t["addr:city"], t["addr:state"], t["addr:postcode"]]
    .filter(Boolean).join(", ");
  return { id: `${el.type}/${el.id}`, name: t.name, phone: t.phone || t["contact:phone"] || "", address,
    website: social ? "" : website, social: social ? website : (t["contact:facebook"] || t["contact:instagram"] || ""),
    lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
    chain: Boolean(t.brand || t["brand:wikidata"] || t["operator:wikidata"]), // franchises are tagged with a brand
    category: t.amenity || t.healthcare || t.shop || t.craft || t.office || t.leisure || "" };
}

/** Small businesses only: drop branded chains, and names that appear 3+ times in one search. */
export function smallOnly(leads) {
  const key = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
  const seen = {};
  for (const l of leads) seen[key(l.name)] = (seen[key(l.name)] || 0) + 1;
  return leads.filter((l) => !l.chain && seen[key(l.name)] < 3);
}

export const MAX_RESULTS = 50;
const RANK = { none: 0, needs_redesign: 1, dated: 2, unchecked: 3, good: 4 };
export function sortLeads(leads) {
  return leads.sort((a, b) => RANK[a.label] - RANK[b.label] || a.name.localeCompare(b.name));
}

/** Returns one page of 50 leads (best first) plus totals for the whole search. */
export async function search(env, { lat, lon, radius, category, offset }) {
  offset = Math.min(Math.max(Math.floor(Number(offset) || 0), 0), 1000);
  lat = Number(lat); lon = Number(lon); radius = Math.min(Math.max(Number(radius) || 3000, 500), 33000); // up to 20 miles
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new HttpError(400, "Bad location");
  const g = gate(env);
  category = parseCategories(category).join(",");
  const key = `osm5:${category}:${lat.toFixed(3)}:${lon.toFixed(3)}:${radius}`;
  let leads = (await g.get([key]))[key], source = "cache";
  if (!leads) {
    const query = buildQuery(category, lat.toFixed(5), lon.toFixed(5), radius);
    const { data, host } = await askOverpass(env, query, category);
    source = `${host}, ${data.elements.length} raw`;
    leads = data.elements.filter((e) => e.tags?.name).map(normalize)
      .filter((l) => l.lat != null && distance(lat, lon, l.lat, l.lon) <= radius); // box → circle
    if (leads.length) await g.put(key, leads, 86400); // don't remember empty answers
  }
  leads = smallOnly(leads);
  // Add saved Check site results (cached by URL) so sites that need a redesign sort first.
  const checks = await g.get(leads.filter((l) => l.website).map((l) => `check:${l.website}`));
  const labelled = leads.map((l) => ({ ...l, label: !l.website ? "none" : checks[`check:${l.website}`]?.label || "unchecked" }));
  const all = sortLeads(labelled);
  return {
    leads: all.slice(offset, offset + MAX_RESULTS), // best leads first, 50 at a time
    total: all.length, offset, hasMore: offset + MAX_RESULTS < all.length, source, // source: which map server answered (for troubleshooting)
    counts: { none: all.filter((l) => l.label === "none").length, needsWork: all.filter((l) => ["needs_redesign", "dated"].includes(l.label)).length },
  };
}
