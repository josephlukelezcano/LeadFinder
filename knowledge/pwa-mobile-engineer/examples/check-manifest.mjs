// Check a manifest against Chromium's install requirements (MDN). Run: node check-manifest.mjs [path]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export function manifestProblems(m) {
  const p = [];
  if (!m.name && !m.short_name) p.push("name or short_name required");
  if (!m.start_url) p.push("start_url required");
  if (!["fullscreen", "standalone", "minimal-ui", "window-controls-overlay"].includes(m.display) && !m.display_override) p.push("display must be fullscreen/standalone/minimal-ui/window-controls-overlay");
  const sizes = (m.icons ?? []).flatMap((i) => (i.sizes ?? "").split(" "));
  for (const s of ["192x192", "512x512"]) if (!sizes.includes(s)) p.push(`icon ${s} required`);
  if (m.prefer_related_applications === true) p.push("prefer_related_applications must be false or absent");
  if (!m.id) p.push("id recommended");
  return p;
}

const path = process.argv[2] ?? new URL("./manifest.webmanifest", import.meta.url);
assert.deepEqual(manifestProblems(JSON.parse(readFileSync(path, "utf8"))), []);
assert.ok(manifestProblems({ name: "x", display: "browser" }).length >= 3);
console.log("check-manifest.mjs: all checks passed");
