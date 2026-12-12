// Who is calling? Supabase checks the user's token; we never use the Supabase secret key.
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function sb(env, path, token, init = {}) {
  return fetch(`${env.SUPABASE_URL}${path}`, { ...init, headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) } });
}

/** Returns { id, email, token } or throws 401. */
export async function requireUser(request, env) {
  const m = (request.headers.get("Authorization") || "").match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/);
  if (!m) throw new HttpError(401, "Please log in");
  const r = await sb(env, "/auth/v1/user", m[1]);
  if (!r.ok) throw new HttpError(401, "Please log in again");
  const u = await r.json();
  return { id: u.id, email: u.email, token: m[1] };
}

/** Like requireUser, but the profile role must be super_admin (read with the user's own token, RLS applies). */
export async function requireSuperAdmin(request, env) {
  const user = await requireUser(request, env);
  const r = await sb(env, `/rest/v1/profiles?select=role&id=eq.${user.id}`, user.token);
  const rows = r.ok ? await r.json() : [];
  if (rows[0]?.role !== "super_admin") throw new HttpError(403, "Super admin only");
  return user;
}

/** PostgREST call as the user (RLS decides what they can touch). */
export async function db(env, user, path, init = {}) {
  const r = await sb(env, `/rest/v1/${path}`, user.token, { ...init, headers: { Prefer: "return=representation", ...(init.headers || {}) } });
  if (!r.ok) throw new HttpError(502, `Database error ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}
