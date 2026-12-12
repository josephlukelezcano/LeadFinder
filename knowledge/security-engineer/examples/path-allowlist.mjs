// Path allow-list for agent proposals (docs/06-security.md). Run: node path-allowlist.mjs
import assert from "node:assert/strict";

const ALLOW = ["src/app/**", "src/shared/**", "src/worker/routes/**", "src/worker/lib/**", "public/**", "tests/**", "docs/**"];
const DENY = ["src/worker/security/**", "src/worker/index.ts", "src/worker/lib/github.ts", "wrangler.*", "package.json",
  "package-lock.json", ".github/**", ".claude/**", "knowledge/**", "supabase/**", "scripts/**", ".dev.vars", ".env*", "**/*.pem", "**/*.key"];

const toRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  .replace(/\*\*\//g, "\u0001").replace(/\*\*/g, "\u0002").replace(/\*/g, "[^/]*")
  .replace(/\u0001/g, "(?:.*/)?").replace(/\u0002/g, ".*") + "$");
const A = ALLOW.map(toRe), D = DENY.map(toRe);

export function checkPath(p) {
  if (typeof p !== "string" || p.length === 0 || p.length > 300) return "bad path";
  if (p !== p.normalize("NFC")) return "not NFC";
  if (/[\u0000-\u001f%\\]/.test(p)) return "forbidden character";
  if (p.startsWith("/")) return "absolute path";
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return "bad segment";
  if (D.some((r) => r.test(p))) return "denied path";
  if (!A.some((r) => r.test(p))) return "not on allow-list";
  return null; // ok
}

assert.equal(checkPath("src/app/components/LeadRow.tsx"), null);
assert.equal(checkPath("docs/notes.md"), null);
for (const bad of ["../wrangler.jsonc", "/etc/passwd", "src/app/../../.github/x.yml", "src\\app\\x", "%2e%2e/x",
  ".claude/agents/x.md", "src/worker/security/allowlist.ts", "SRC/app/x", "src/app//x", "wrangler.jsonc",
  "src/app/x\u0000.ts", "src/worker/lib/github.ts", "public/cert.pem", "README.md"]) {
  assert.notEqual(checkPath(bad), null, bad);
}
console.log("path-allowlist.mjs: all checks passed");
