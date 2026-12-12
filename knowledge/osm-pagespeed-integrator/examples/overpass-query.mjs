// Build an Overpass QL query for a category and normalize the response.
// Run: node overpass-query.mjs
import assert from "node:assert/strict";

export const CATEGORIES = {
  restaurants: ['["amenity"~"^(restaurant|fast_food|cafe)$"]'],
  salons: ['["shop"~"^(hairdresser|beauty)$"]'],
  auto: ['["shop"~"^(car_repair|tyres)$"]'],
};

export function buildQuery(category, lat, lon, radiusM = 3000, limit = 200) {
  const filters = CATEGORIES[category];
  if (!filters) throw new Error(`unknown category ${category}`);
  const lines = filters.map((f) => `  nwr${f}["name"](around:${radiusM},${lat},${lon});`);
  return `[out:json][timeout:25];\n(\n${lines.join("\n")}\n);\nout tags center ${limit};`;
}

const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|linktr\.ee|yelp\.com)$/i;

export function normalize(el) {
  const t = el.tags ?? {};
  const website = t.website ?? t["contact:website"] ?? t.url;
  let websiteKind = "none";
  if (website) {
    try { websiteKind = SOCIAL.test(new URL(website).hostname) ? "social" : "site"; }
    catch { websiteKind = "site"; }
  }
  const addr = [[t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), t["addr:city"], t["addr:postcode"]]
    .filter(Boolean).join(", ");
  return {
    id: `${el.type}/${el.id}`,
    name: t.name,
    lat: el.lat ?? el.center?.lat,
    lon: el.lon ?? el.center?.lon,
    phone: t.phone ?? t["contact:phone"],
    address: addr || undefined,
    website: websiteKind === "site" ? website : undefined,
    socialUrl: websiteKind === "social" ? website : undefined,
    websiteKind,
  };
}

// --- self-check with a fixture shaped like a real Overpass response ---
const q = buildQuery("salons", 30.2672, -97.7431, 2000);
assert.match(q, /^\[out:json\]\[timeout:25\];/);
assert.match(q, /nwr\["shop"~"\^\(hairdresser\|beauty\)\$"\]\["name"\]\(around:2000,30.2672,-97.7431\);/);

const fixture = { elements: [
  { type: "node", id: 1, lat: 30.1, lon: -97.1, tags: { name: "Cut Above", phone: "+1 512 555 0101" } },
  { type: "way", id: 2, center: { lat: 30.2, lon: -97.2 }, tags: { name: "Glow", website: "https://www.facebook.com/glow" } },
  { type: "node", id: 3, lat: 30.3, lon: -97.3, tags: { name: "Shears", "contact:website": "https://shears.example",
    "addr:housenumber": "12", "addr:street": "Main St", "addr:city": "Austin" } },
]};
const out = fixture.elements.map(normalize);
assert.equal(out[0].websiteKind, "none");
assert.equal(out[1].websiteKind, "social");
assert.equal(out[1].lat, 30.2);
assert.equal(out[2].website, "https://shears.example");
assert.equal(out[2].address, "12 Main St, Austin");
console.log("overpass-query.mjs: all checks passed");
