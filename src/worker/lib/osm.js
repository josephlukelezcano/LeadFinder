// Geocoding (Nominatim) and business search (Overpass), within both usage policies.
import { CATEGORIES } from "../../shared/categories.js";
import { gate } from "../security/gate.js";
import { HttpError } from "../security/auth.js";

const ua = (env) => `LeadFinder/1.0 (+${env.CONTACT})`;
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|instagram\.com|linktr\.ee|yelp\.com|tiktok\.com|twitter\.com|x\.com|google\.com|business\.site|wixsite\.com)$/i;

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

export function buildQuery(category, lat, lon, radius) {
  const c = CATEGORIES[category];
  if (!c) throw new HttpError(400, "Unknown category");
  const lines = c.filters.map((f) => `  nwr${f}["name"](around:${radius},${lat},${lon});`).join("\n");
  return `[out:json][timeout:40];\n(\n${lines}\n);\nout tags center 200;`;
}

export function normalize(el) {
  const t = el.tags || {};
  const website = t.website || t["contact:website"] || t.url || "";
  let host = "";
  try { host = website ? new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`).hostname : ""; } catch {}
  const social = host && SOCIAL.test(host);
  const address = [[t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), t["addr:city"], t["addr:state"], t["addr:postcode"]]
    .filter(Boolean).join(", ");
  return { id: `${el.type}/${el.id}`, name: t.name, phone: t.phone || t["contact:phone"] || "", address,
    website: social ? "" : website, social: social ? website : (t["contact:facebook"] || t["contact:instagram"] || ""),
    lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
    category: t.amenity || t.healthcare || t.shop || t.craft || t.office || t.leisure || "" };
}

export const MAX_RESULTS = 50;
const RANK = { none: 0, needs_redesign: 1, dated: 2, unchecked: 3, good: 4 };
export function sortLeads(leads) {
  return leads.sort((a, b) => RANK[a.label] - RANK[b.label] || a.name.localeCompare(b.name));
}

/** Returns one page of 50 leads (best first) plus totals for the whole search. */
export async function search(env, { lat, lon, radius, category, offset }) {
  offset = Math.min(Math.max(Math.floor(Number(offset) || 0), 0), 1000);
  lat = Number(lat); lon = Number(lon); radius = Math.min(Math.max(Number(radius) || 3000, 500), 10000);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new HttpError(400, "Bad location");
  const g = gate(env);
  const key = `osm2:${category}:${lat.toFixed(3)}:${lon.toFixed(3)}:${radius}`;
  let leads = (await g.get([key]))[key], source = "cache";
  if (!leads) {
    const query = buildQuery(category, lat.toFixed(5), lon.toFixed(5), radius);
    let data;
    for (const ep of env.OVERPASS_ENDPOINTS.split(",")) {
      const host = new URL(ep.trim()).host;
      try {
        const r = await fetch(ep.trim(), { method: "POST", body: new URLSearchParams({ data: query }),
          headers: { "User-Agent": ua(env), Referer: env.CONTACT } });
        if (!r.ok) { console.log(`overpass ${host}: HTTP ${r.status}`); continue; }
        const d = await r.json();
        // Overpass can answer 200 with a "remark" when it ran out of time or memory: that is a failure, not "no businesses".
        if (d.remark && /error|timed out|out of memory/i.test(d.remark)) { console.log(`overpass ${host}: ${d.remark}`); continue; }
        console.log(`overpass ${host}: ${d.elements?.length ?? 0} elements for ${category}`);
        data = d; source = `${host}, ${d.elements?.length ?? 0} raw`; break;
      } catch (e) { console.log(`overpass ${host}: ${e.message}`); }
    }
    if (!data) throw new HttpError(503, "Map data servers are busy. Try again in a minute.");
    leads = data.elements.filter((e) => e.tags?.name).map(normalize);
    if (leads.length) await g.put(key, leads, 86400); // don't remember empty answers
  }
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
