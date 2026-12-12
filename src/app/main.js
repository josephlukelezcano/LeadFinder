// Lead Finder app: search, Check site, saved leads, login and the Agents page.
import { createClient } from "@supabase/supabase-js";
import { CATEGORIES } from "../shared/categories.js";
import { lineDiff } from "./diff.js";

const $ = (s) => document.querySelector(s);
const view = $("#view");
const show = (...kids) => view.replaceChildren(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
let sb, session = null, isAdmin = false, lastResults = [], lastPlace = null;

/** Build elements without innerHTML, so text from the internet is never run as HTML. */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
const LABELS = { none: "No website", needs_redesign: "Needs a redesign", dated: "Dated", good: "Good", unchecked: "Not checked" };
const badge = (label) => h("span", { class: `badge ${label}` }, LABELS[label] || label);
const safeHref = (u) => { try { const x = new URL(/^https?:/i.test(u) ? u : `https://${u}`); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

async function api(path, init = {}) {
  const r = await fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
function status(msg, kind = "") { const el = $("#status"); el.textContent = msg; el.className = kind; }

// ---------- Search ----------
function searchPage() {
  const q = h("input", { id: "q", placeholder: "City or zip code", autocomplete: "postal-code", value: lastPlace?.q || "" });
  const cat = h("select", { id: "cat", "aria-label": "Category" }, Object.entries(CATEGORIES).map(([k, c]) => h("option", { value: k }, c.label)));
  const rad = h("select", { id: "rad", "aria-label": "Distance" }, [["1500", "1 mile"], ["3000", "2 miles"], ["5000", "3 miles"], ["8000", "5 miles"]].map(([v, t]) => h("option", { value: v, selected: v === "3000" }, t)));
  if (lastPlace) { cat.value = lastPlace.cat; rad.value = lastPlace.rad; }
  const list = h("div", { id: "results", "aria-live": "polite" });
  async function run(loc) {
    try {
      status("Searching…");
      const place = loc || await api(`/api/geocode?q=${encodeURIComponent(q.value)}`);
      lastPlace = { ...place, q: q.value, cat: cat.value, rad: rad.value };
      const { leads } = await api(`/api/search?lat=${place.lat}&lon=${place.lon}&radius=${rad.value}&category=${cat.value}`);
      lastResults = leads; renderResults(list);
      status(`${leads.length} businesses found${place.name ? ` near ${place.name.split(",")[0]}` : ""}. No website first.`);
    } catch (e) { status(e.message, "error"); }
  }
  const locate = () => navigator.geolocation.getCurrentPosition((p) => run({ lat: p.coords.latitude, lon: p.coords.longitude }),
    () => status("Location is off. Type a city or zip instead.", "error"));
  const form = h("form", { class: "card search", onsubmit: (e) => { e.preventDefault(); run(); } },
    h("label", { for: "q" }, "Where"), h("div", { class: "row" }, q, h("button", { type: "button", class: "ghost", onclick: locate }, "Use my location")),
    h("div", { class: "row" }, cat, rad), h("button", { type: "submit" }, "Find businesses"));
  show(h("h1", {}, "Find leads"), form, list);
  if (lastResults.length) renderResults(list);
}

function renderResults(list) {
  list.replaceChildren(...lastResults.map((l) => leadCard(l)));
}

function leadCard(l, saved = null) {
  const out = h("div", { class: "check" });
  const site = l.website && safeHref(l.website);
  const card = h("article", { class: "card lead" },
    h("div", { class: "row between" }, h("h2", {}, l.name), badge(l.label)),
    l.category && h("p", { class: "muted" }, l.category.replace(/_/g, " ")),
    l.address && h("p", {}, l.address),
    l.phone && h("p", {}, h("a", { href: `tel:${l.phone.replace(/[^\d+]/g, "")}` }, l.phone)),
    site && h("p", {}, h("a", { href: site, target: "_blank", rel: "noopener noreferrer" }, l.website)),
    l.social && safeHref(l.social) && h("p", { class: "muted" }, "Social: ", h("a", { href: safeHref(l.social), target: "_blank", rel: "noopener noreferrer" }, l.social)),
    h("div", { class: "row" },
      site && h("button", { class: "ghost", onclick: async (e) => {
        e.target.disabled = true; out.replaceChildren(h("p", { class: "muted" }, "Checking… this takes up to a minute."));
        try { const r = await api("/api/check", { method: "POST", body: JSON.stringify({ url: l.website }) }); l.label = r.label; l.lastCheck = r; showCheck(out, r); card.querySelector(".badge").replaceWith(badge(r.label));
          if (saved) await sb.from("saved_leads").update({ label: r.label, last_check: r, updated_at: new Date().toISOString() }).eq("id", saved.id); }
        catch (err) { out.replaceChildren(h("p", { class: "error" }, err.message)); }
        e.target.disabled = false; } }, "Check site"),
      !saved && h("button", { class: "ghost", onclick: (e) => saveLead(l, e.target) }, "Save"),
      saved && h("select", { "aria-label": "Status", onchange: (e) => sb.from("saved_leads").update({ status: e.target.value }).eq("id", saved.id) },
        ["new", "contacted", "interested", "won", "lost"].map((s) => h("option", { value: s, selected: s === saved.status }, s))),
      saved && h("button", { class: "ghost danger", onclick: async () => { await sb.from("saved_leads").delete().eq("id", saved.id); card.remove(); } }, "Remove")),
    out);
  if (l.lastCheck) showCheck(out, l.lastCheck);
  return card;
}

function showCheck(out, r) {
  const s = r.scores || {};
  out.replaceChildren(h("p", {}, h("strong", {}, LABELS[r.label])),
    r.reasons.length ? h("ul", {}, r.reasons.map((x) => h("li", {}, x))) : h("p", {}, "Looks modern. Probably not a lead."),
    h("p", { class: "muted" }, `Performance ${s.performance ?? "?"} · Accessibility ${s.accessibility ?? "?"} · SEO ${s.seo ?? "?"} · Best practices ${s.bestPractices ?? "?"}`));
}

async function saveLead(l, btn) {
  const { error } = await sb.from("saved_leads").upsert({ osm_id: l.id, name: l.name, category: l.category, phone: l.phone, address: l.address,
    website: l.website, lat: l.lat, lon: l.lon, label: l.label, last_check: l.lastCheck || null }, { onConflict: "user_id,osm_id" });
  btn.textContent = error ? "Error" : "Saved ✓"; btn.disabled = !error;
}

// ---------- Saved ----------
async function savedPage() {
  show(h("h1", {}, "Saved leads"), h("p", { class: "muted" }, "Loading…"));
  const { data, error } = await sb.from("saved_leads").select("*").order("created_at", { ascending: false });
  if (error) return status(error.message, "error");
  show(h("h1", {}, "Saved leads"), data.length ? "" : h("p", { class: "muted" }, "Nothing saved yet."),
    ...data.map((r) => leadCard({ id: r.osm_id, name: r.name, category: r.category, phone: r.phone, address: r.address, website: r.website,
      label: r.label || (r.website ? "unchecked" : "none"), lastCheck: r.last_check }, r)));
}

// ---------- Login ----------
function loginPage() {
  const email = h("input", { type: "email", id: "email", autocomplete: "email", required: true });
  const pw = h("input", { type: "password", id: "pw", autocomplete: "current-password", minlength: 8 });
  const act = async (fn) => { try { status("…"); const { error } = await fn(); if (error) throw error; } catch (e) { status(e.message, "error"); } };
  show(h("h1", {}, "Log in"),
    h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); act(() => sb.auth.signInWithPassword({ email: email.value, password: pw.value })); } },
      h("label", { for: "email" }, "Email"), email, h("label", { for: "pw" }, "Password"), pw,
      h("button", { type: "submit" }, "Log in"),
      h("button", { type: "button", class: "ghost", onclick: () => act(async () => { const r = await sb.auth.signUp({ email: email.value, password: pw.value,
        options: { emailRedirectTo: location.origin } }); if (!r.error) status("Check your email to confirm your account."); return r; }) }, "Create account"),
      h("button", { type: "button", class: "ghost", onclick: () => act(async () => { const r = await sb.auth.resetPasswordForEmail(email.value, { redirectTo: location.origin });
        if (!r.error) status("Check your email for a reset link."); return r; }) }, "Forgot password"),
      h("hr"), h("button", { type: "button", class: "ghost", onclick: () => act(() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin } })) }, "Continue with Google")));
}

function newPasswordPage() {
  const pw = h("input", { type: "password", id: "npw", autocomplete: "new-password", minlength: 8, required: true });
  show(h("h1", {}, "Choose a new password"), h("form", { class: "card", onsubmit: async (e) => { e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: pw.value }); if (error) status(error.message, "error"); else { status("Password changed."); go("#/"); } } },
    h("label", { for: "npw" }, "New password"), pw, h("button", { type: "submit" }, "Save password")));
}

// ---------- How it works ----------
function howPage() {
  show(h("h1", {}, "How it works"), h("div", { class: "card" },
    h("p", {}, "Lead Finder finds local businesses from OpenStreetMap and puts the best website leads first: businesses with no website, then sites that need a redesign, then dated ones."),
    h("p", {}, "Check site runs Google PageSpeed Insights on the phone version of a site (performance, accessibility, SEO, best practices) and looks at HTTPS, the mobile viewport tag and the footer copyright year."),
    h("p", {}, "Map data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"),
      ". Missing or wrong? ", h("a", { href: "https://www.openstreetmap.org/fixthemap", target: "_blank", rel: "noopener" }, "Fix the map"), "."),
    h("p", {}, "Install it: on iPhone tap Share, then Add to Home Screen. On Android tap Install app in the browser menu.")));
}

// ---------- Agents (super admin) ----------
let chatState = { agent: null, sessionId: null, log: [] };
async function agentsPage() {
  show(h("h1", {}, "Agents"), h("p", { class: "muted" }, "Loading…"));
  const [{ agents }, { proposals }] = await Promise.all([api("/api/agents"), api("/api/proposals")]);
  const chatBox = h("section", { id: "chat" });
  const props = h("section", { class: "card" }, h("h2", {}, "Change proposals"), proposals.length ? h("ul", { class: "plain" }, proposals.map((p) =>
    h("li", {}, h("a", { href: `#/proposal/${p.id}` }, `#${p.id} ${p.title}`), " ", h("span", { class: `badge ${p.status}` }, p.status), ` · ${p.agent_name}`))) : h("p", { class: "muted" }, "None yet."));
  show(h("h1", {}, "Agents"), props, h("div", { class: "grid" }, agents.map((a) =>
    h("article", { class: "card agent" }, h("h2", {}, a.name), h("p", { class: "muted" }, `Model: ${a.model} · ${a.knowledge.length} knowledge files`),
      h("p", {}, a.personality.split("\n")[0]), h("p", { class: "small" }, a.description),
      h("button", { onclick: () => { chatState = { agent: a.name, sessionId: null, log: [] }; renderChat(chatBox); chatBox.scrollIntoView(); } }, `Chat with ${a.name}`)))), chatBox);
  if (chatState.agent) renderChat(chatBox);
}

function renderChat(box) {
  const input = h("textarea", { rows: 3, placeholder: `Ask ${chatState.agent}…`, "aria-label": "Message" });
  const send = h("button", { type: "submit" }, "Send");
  box.replaceChildren(h("div", { class: "card" }, h("h2", {}, `Chat: ${chatState.agent}`),
    h("div", { class: "log" }, chatState.log.map((m) => h("div", { class: `msg ${m.who}` }, m.text,
      m.proposalId && h("p", {}, h("a", { href: `#/proposal/${m.proposalId}` }, `Review proposal #${m.proposalId}`))))),
    h("form", { onsubmit: async (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return;
      chatState.log.push({ who: "me", text }); send.disabled = true; send.textContent = "Thinking…";
      try { const r = await api(`/api/agents/${chatState.agent}/chat`, { method: "POST", body: JSON.stringify({ message: text, sessionId: chatState.sessionId }) });
        chatState.sessionId = r.sessionId; chatState.log.push({ who: "agent", text: r.reply, proposalId: r.proposalId }); status(`${r.turnsLeft} agent turns left today.`); }
      catch (err) { chatState.log.push({ who: "agent", text: `Error: ${err.message}` }); }
      renderChat(box); } }, input, send)));
}

async function proposalPage(id) {
  show(h("h1", {}, `Proposal #${id}`), h("p", { class: "muted" }, "Loading…"));
  const p = await api(`/api/proposals/${id}`);
  const decide = async (what) => { try { const r = await api(`/api/proposals/${id}/${what}`, { method: "POST" });
    status(r.status === "committed" ? `Committed ${r.commit_sha.slice(0, 7)}. Cloudflare will redeploy in a minute or two.` : r.error || r.status, r.status === "committed" || r.status === "rejected" ? "" : "error"); proposalPage(id); }
    catch (e) { status(e.message, "error"); } };
  show(h("h1", {}, `#${p.id} ${p.title}`), h("p", {}, badge(p.status), ` by ${p.agent_name}`), p.summary && h("p", {}, p.summary),
    p.error && h("p", { class: "error" }, p.error), p.commit_sha && h("p", {}, `Commit ${p.commit_sha}`),
    ...p.files.map((f) => h("div", { class: "card" }, h("h2", { class: "mono" }, `${f.action}: ${f.path}`),
      h("pre", { class: "diff" }, lineDiff(f.old, f.action === "delete" ? "" : f.content).map((d) => h("div", { class: d.type === "+" ? "add" : d.type === "-" ? "del" : "" }, `${d.type} ${d.line}`))))),
    p.status === "pending" && h("div", { class: "row sticky" }, h("button", { onclick: () => decide("approve") }, "Approve and commit"), h("button", { class: "ghost danger", onclick: () => decide("reject") }, "Reject")));
}

// ---------- Router ----------
function go(hash) { location.hash = hash; }
async function render() {
  status("");
  const r = location.hash.replace(/^#/, "") || "/";
  $("#nav-agents").hidden = !isAdmin;
  $("#nav-logout").hidden = !session;
  document.querySelectorAll("nav a").forEach((a) => a.setAttribute("aria-current", a.getAttribute("href") === `#${r}` ? "page" : "false"));
  try {
    if (r === "/how") return howPage();
    if (!session) return loginPage();
    if (r === "/new-password") return newPasswordPage();
    if (r === "/saved") return await savedPage();
    if (r === "/agents" && isAdmin) return await agentsPage();
    const pm = r.match(/^\/proposal\/(\d+)$/);
    if (pm && isAdmin) return await proposalPage(pm[1]);
    return searchPage();
  } catch (e) { status(e.message, "error"); }
}

async function start() {
  const cfg = await fetch("/api/config").then((r) => r.json());
  sb = createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { flowType: "pkce" } });
  const refreshRole = async () => {
    isAdmin = false;
    if (session) { const { data } = await sb.from("profiles").select("role").eq("id", session.user.id).maybeSingle(); isAdmin = data?.role === "super_admin"; }
  };
  ({ data: { session } } = await sb.auth.getSession());
  await refreshRole();
  sb.auth.onAuthStateChange(async (event, s) => {
    const changed = (s?.access_token && !session) || (!s && session);
    session = s;
    if (event === "PASSWORD_RECOVERY") return go("#/new-password");
    if (changed) { await refreshRole(); render(); }
  });
  $("#nav-logout").addEventListener("click", async (e) => { e.preventDefault(); await sb.auth.signOut(); go("#/"); });
  window.addEventListener("hashchange", render);
  render();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
}
start();
