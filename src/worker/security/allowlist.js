// Paths agents may change (docs/06-security.md). Checked when a change is proposed AND again on Approve.
const ALLOW = ["src/app/**", "src/shared/**", "src/worker/routes/**", "src/worker/lib/**", "public/**", "tests/**", "docs/**"];
const DENY = ["src/worker/security/**", "src/worker/index.js", "src/worker/lib/github.js", "src/worker/generated/**",
  "wrangler.*", "package.json", "package-lock.json", ".github/**", ".claude/**", "knowledge/**", "supabase/**",
  "scripts/**", ".dev.vars", ".env*", "**/*.pem", "**/*.key"];

const toRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  .replace(/\*\*\//g, "\u0001").replace(/\*\*/g, "\u0002").replace(/\*/g, "[^/]*")
  .replace(/\u0001/g, "(?:.*/)?").replace(/\u0002/g, ".*") + "$");
const A = ALLOW.map(toRe), D = DENY.map(toRe);

/** Returns null if the path is allowed, otherwise the reason. */
export function checkPath(p) {
  if (typeof p !== "string" || p.length === 0 || p.length > 300) return "bad path";
  if (p !== p.normalize("NFC")) return "not NFC";
  if (/[\u0000-\u001f%\\]/.test(p)) return "forbidden character";
  if (p.startsWith("/")) return "absolute path";
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return "bad segment";
  if (D.some((r) => r.test(p))) return "denied path";
  if (!A.some((r) => r.test(p))) return "not on allow-list";
  return null;
}

/** Validates a whole proposal's file list. Returns null or the first problem. */
export function checkFiles(files) {
  if (!Array.isArray(files) || files.length === 0 || files.length > 20) return "1 to 20 files";
  const seen = new Set();
  for (const f of files) {
    const bad = checkPath(f?.path);
    if (bad) return `${f?.path}: ${bad}`;
    if (seen.has(f.path)) return `${f.path}: listed twice`;
    seen.add(f.path);
    if (!["create", "update", "delete"].includes(f.action)) return `${f.path}: bad action`;
    if (f.action !== "delete" && (typeof f.content !== "string" || f.content.length > 200_000)) return `${f.path}: content missing or too big`;
  }
  return null;
}
