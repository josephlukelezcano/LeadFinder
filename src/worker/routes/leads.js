// /api/geocode, /api/search, /api/check (signed-in users, rate limited per user).
import { geocode, search } from "../lib/osm.js";
import { checkSite } from "../lib/check.js";
import { rateLimit } from "../security/gate.js";

export async function geocodeRoute(req, env, user, url) {
  await rateLimit(env, `geo:${user.id}`, 30, 3600);
  return geocode(env, url.searchParams.get("q"));
}

export async function searchRoute(req, env, user, url) {
  await rateLimit(env, `search:${user.id}`, 60, 3600);
  const p = Object.fromEntries(url.searchParams);
  return { leads: await search(env, p) };
}

export async function checkRoute(req, env, user) {
  await rateLimit(env, `check:${user.id}`, 30, 3600);
  const { url } = await req.json().catch(() => ({}));
  return checkSite(env, url);
}
