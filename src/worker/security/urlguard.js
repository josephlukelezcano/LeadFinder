// SSRF guard for Check site URLs. Applied to the first URL and every redirect hop.
function v4Blocked(host) {
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if (!m) return false;
  const n = m.slice(1).map(Number).reduce((a, b) => a * 256 + b, 0);
  const nets = [["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["0.0.0.0", 8], ["100.64.0.0", 10]];
  return nets.some(([net, bits]) => {
    const base = net.split(".").map(Number).reduce((a, b) => a * 256 + b, 0);
    return Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits));
  });
}

/** Returns null if the URL may be fetched, otherwise the reason. */
export function checkUrl(raw) {
  let u; try { u = new URL(raw); } catch { return "invalid URL"; }
  if (!["http:", "https:"].includes(u.protocol)) return "scheme not allowed";
  if (u.port && !["80", "443"].includes(u.port)) return "port not allowed";
  if (u.username || u.password) return "credentials in URL";
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || !h.includes(".") && !h.startsWith("[")) return "local host";
  if (h.startsWith("[")) return "IP addresses not allowed";
  if (v4Blocked(h)) return "private IPv4";
  return null;
}
