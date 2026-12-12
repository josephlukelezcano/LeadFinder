// Helpers for the Gate Durable Object (see gate-do.js).
import { HttpError } from "./auth.js";

export const gate = (env) => env.GATE.get(env.GATE.idFromName("global"));

export async function rateLimit(env, key, limit, windowSec) {
  if (!(await gate(env).take(key, limit, windowSec))) throw new HttpError(429, "Too many requests, please wait a bit");
}
