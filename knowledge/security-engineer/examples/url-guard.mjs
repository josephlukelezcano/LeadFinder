// SSRF guard for Check site URLs (OWASP SSRF cheat sheet, case 2: any external domain). Run: node url-guard.mjs
import assert from "node:assert/strict";

const PRIVATE_V4 = [[10, 8], [127, 8], [169 << 8 | 254, 16], [172 << 8 | 16, 12], [192 << 8 | 168, 16], [0, 8], [100 << 8 | 64, 10]];
function v4Blocked(host) {
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if (!m) return false;
  const n = m.slice(1).map(Number).reduce((a, b) => a * 256 + b, 0);
  const nets = [["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["0.0.0.0", 8], ["100.64.0.0", 10]];
  return nets.some(([net, bits]) => {
    const base = net.split(".").map(Number).reduce((a, b) => a * 256 + b, 0);
    return Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits));
  });
}

export function checkUrl(raw) {
  let u; try { u = new URL(raw); } catch { return "invalid URL"; }
  if (!["http:", "https:"].includes(u.protocol)) return "scheme not allowed";
  if (u.port && !["80", "443"].includes(u.port)) return "port not allowed";
  if (u.username || u.password) return "credentials in URL";
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal")) return "local host";
  if (h.startsWith("[")) { const v6 = h.slice(1, -1); if (v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("::ffff:")) return "private IPv6"; }
  if (v4Blocked(h)) return "private IPv4";
  return null;
}

assert.equal(checkUrl("https://example.com/"), null);
assert.equal(checkUrl("http://shop.example:80/a"), null);
for (const bad of ["file:///etc/passwd", "http://127.0.0.1/", "http://169.254.169.254/latest", "http://10.1.2.3",
  "http://192.168.0.1", "http://172.20.0.1", "https://example.com:8443/", "http://localhost:8787", "http://[::1]/",
  "http://user:pw@example.com", "gopher://x", "not a url"]) assert.notEqual(checkUrl(bad), null, bad);
console.log("url-guard.mjs: all checks passed (apply to every redirect hop too)");
