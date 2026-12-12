// The Gate Durable Object (SQLite): per-user rate limits, the Nominatim 1-request-per-second rule, and a small cache.
import { DurableObject } from "cloudflare:workers";

export class Gate extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`create table if not exists hits (k text primary key, n integer, reset integer);
      create table if not exists cache (k text primary key, v text, exp integer);
      create table if not exists slot (k text primary key, next integer)`);
  }
  take(key, limit, windowSec) {
    const now = Date.now();
    const row = this.sql.exec("select n, reset from hits where k = ?", key).toArray()[0];
    if (!row || row.reset <= now) { this.sql.exec("insert or replace into hits values (?, 1, ?)", key, now + windowSec * 1000); return true; }
    if (row.n >= limit) return false;
    this.sql.exec("update hits set n = n + 1 where k = ?", key);
    return true;
  }
  /** Reserves the next free time slot; returns how many ms the caller must wait. */
  wait(key, gapMs) {
    const now = Date.now();
    const next = this.sql.exec("select next from slot where k = ?", key).toArray()[0]?.next ?? 0;
    const at = Math.max(now, next);
    this.sql.exec("insert or replace into slot values (?, ?)", key, at + gapMs);
    return at - now;
  }
  get(keys) {
    const now = Date.now(), out = {};
    for (const k of keys) { const r = this.sql.exec("select v, exp from cache where k = ?", k).toArray()[0]; if (r && r.exp > now) out[k] = JSON.parse(r.v); }
    return out;
  }
  put(key, value, ttlSec) {
    this.sql.exec("insert or replace into cache values (?, ?, ?)", key, JSON.stringify(value), Date.now() + ttlSec * 1000);
    if (Math.random() < 0.02) this.sql.exec("delete from cache where exp < ?", Date.now());
  }
}
