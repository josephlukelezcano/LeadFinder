// Verify a Supabase access token (ES256) against the project's JWKS with WebCrypto only (works in Workers).
// Run: node verify-jwt.mjs   (generates a test key and tokens locally; no network)
import assert from "node:assert/strict";

const b64u = {
  enc: (buf) => Buffer.from(buf).toString("base64url"),
  dec: (s) => Uint8Array.from(Buffer.from(s, "base64url")),
};

export async function verifySupabaseJwt(token, jwks, { issuer, audience = "authenticated", now = Date.now() / 1000 }) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("malformed token");
  const header = JSON.parse(new TextDecoder().decode(b64u.dec(parts[0])));
  if (header.alg !== "ES256") throw new Error("unexpected alg");          // never accept "none" or HS256 here
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("unknown key id");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64u.dec(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error("bad signature");
  const claims = JSON.parse(new TextDecoder().decode(b64u.dec(parts[1])));
  if (claims.iss !== issuer) throw new Error("wrong issuer");
  if (claims.aud !== audience) throw new Error("wrong audience");
  if (typeof claims.exp !== "number" || claims.exp <= now) throw new Error("expired");
  return claims; // claims.sub = user id; then read profiles.role with the same token for admin routes
}

// ---- self-test with a locally generated key ----
const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const jwks = { keys: [{ ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1", alg: "ES256", use: "sig" }] };
const issuer = "https://example-ref.supabase.co/auth/v1";
async function sign(claims, kid = "k1", key = privateKey) {
  const h = b64u.enc(JSON.stringify({ alg: "ES256", typ: "JWT", kid }));
  const p = b64u.enc(JSON.stringify(claims));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u.enc(sig)}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { sub: "00000000-0000-0000-0000-00000000000a", iss: issuer, aud: "authenticated", exp: now + 3600 };

assert.equal((await verifySupabaseJwt(await sign(good), jwks, { issuer })).sub, good.sub);
await assert.rejects(verifySupabaseJwt(await sign({ ...good, exp: now - 1 }), jwks, { issuer }), /expired/);
await assert.rejects(verifySupabaseJwt(await sign({ ...good, iss: "https://evil" }), jwks, { issuer }), /issuer/);
await assert.rejects(verifySupabaseJwt(await sign({ ...good, aud: "anon" }), jwks, { issuer }), /audience/);
await assert.rejects(verifySupabaseJwt(await sign(good, "k2"), jwks, { issuer }), /key id/);
const other = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
await assert.rejects(verifySupabaseJwt(await sign(good, "k1", other.privateKey), jwks, { issuer }), /signature/);
const t = await sign(good); const [h, , s] = t.split(".");
await assert.rejects(verifySupabaseJwt(`${h}.${b64u.enc(JSON.stringify({ ...good, sub: "someone-else" }))}.${s}`, jwks, { issuer }), /signature/);
console.log("verify-jwt.mjs: all checks passed");
