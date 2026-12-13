// /api/geocode, /api/reverse, /api/search, /api/check (signed-in users, rate limited per user).
import { geocode, reverse, search } from "../lib/osm.js";
import { checkSite } from "../lib/check.js";
import { rateLimit } from "../security/gate.js";

export async function geocodeRoute(req, env, user, url) {
  await rateLimit(env, `geo:${user.id}`, 30, 3600);
  return geocode(env, url.searchParams.get("q"));
}

export async function reverseRoute(req, env, user, url) {
  await rateLimit(env, `geo:${user.id}`, 30, 3600); // same budget as typing a place
  return reverse(env, url.searchParams.get("lat"), url.searchParams.get("lon"));
}

export async function searchRoute(req, env, user, url) {
  await rateLimit(env, `search:${user.id}`, 60, 3600);
  const p = Object.fromEntries(url.searchParams);
  return search(env, p);
}

export async function checkRoute(req, env, user) {
  await rateLimit(env, `check:${user.id}`, 30, 3600);
  const { url } = await req.json().catch(() => ({}));
  return checkSite(env, url);
}
