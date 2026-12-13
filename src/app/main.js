// Lead Finder app: search, Check site, saved leads, login and the Agents page.
import { createClient } from "@supabase/supabase-js";
import { CATEGORIES } from "../shared/categories.js";
import { lineDiff } from "./diff.js";
import { icon, svg } from "./icons.js";
import { leadMap } from "./map.js";

const $ = (s) => document.querySelector(s);
const view = $("#view");
const show = (...kids) => { document.body.classList.remove("selecting"); view.replaceChildren(...kids.flat().filter((k) => k != null && k !== false && k !== "")); };
let sb, session = null, isAdmin = false, lastResults = [], lastMeta = null, lastPlace = null;

/** Build elements without innerHTML, so text from the internet is never run as HTML. */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== "") el.append(k instanceof Node ? k : String(k));
  return el;
}
const LABELS = { none: "No website listed", needs_redesign: "Needs a redesign", dated: "Dated", good: "Good", unchecked: "Not checked" };
const badge = (label) => h("span", { class: `badge ${label}` }, LABELS[label] || label);
const safeHref = (u) => { try { const x = new URL(/^https?:/i.test(u) ? u : `https://${u}`); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const hero = (title, sub) => h("div", { class: "hero" }, h("h1", {}, title), sub && h("p", {}, sub));
const empty = (ic, title, text) => h("div", { class: "card empty" }, h("div", { class: "big" }, icon(ic)), h("h2", {}, title), h("p", { class: "muted" }, text));
const fact = (ic, content) => h("li", {}, h("span", { class: "ic" }, icon(ic)), h("span", {}, content));
const shortHost = (u) => { try { return new URL(safeHref(u)).host.replace(/^www\./, ""); } catch { return u; } };

async function api(path, init = {}) {
  const r = await fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
let toastTimer;
function status(msg, kind = "") {
  const el = $("#status"); el.textContent = msg; el.className = kind;
  clearTimeout(toastTimer); if (msg && kind !== "error") toastTimer = setTimeout(() => { el.textContent = ""; }, 5000);
}

// ---------- Search ----------
function searchPage() {
  const q = h("input", { id: "q", placeholder: "City or zip code", autocomplete: "postal-code", value: lastPlace?.q || "", enterkeyhint: "search" });
  const cat = h("select", { id: "cat", "aria-label": "Category" }, Object.entries(CATEGORIES).map(([k, c]) => h("option", { value: k }, c.label)));
  const rad = h("select", { id: "rad", "aria-label": "Distance" }, [["1500", "1 mile"], ["3000", "2 miles"], ["5000", "3 miles"], ["8000", "5 miles"], ["16000", "10 miles"], ["32000", "20 miles"]].map(([v, t]) => h("option", { value: v, selected: v === "3000" }, t)));
  if (lastPlace) { cat.value = lastPlace.cat; rad.value = lastPlace.rad; }
  const list = h("div", { id: "results", "aria-live": "polite" });
  const go = h("button", { type: "submit", class: "wide" }, icon("search"), "Find businesses");
  async function run(loc) {
    try {
      go.disabled = true;
      const note = h("p", { class: "loading-note", role: "status" }, "Finding the place…");
      list.replaceChildren(note, h("div", { class: "skeleton" }), h("div", { class: "skeleton" }), h("div", { class: "skeleton" }));
      const slow = setTimeout(() => { note.textContent = "Still searching… the first search of an area can take up to 30 seconds. After that it's instant."; }, 8000);
      const place = loc || await api(`/api/geocode?q=${encodeURIComponent(q.value)}`);
      lastPlace = { ...place, q: q.value, cat: cat.value, rad: rad.value };
      note.textContent = "Searching OpenStreetMap for businesses…";
      const { leads, ...meta } = await api(searchUrl(0)).finally(() => clearTimeout(slow));
      lastResults = leads; lastMeta = meta; renderResults(list);
      status(`${meta.total} businesses found${place.name ? ` near ${place.name.split(",")[0]}` : ""}`);
    } catch (e) { list.replaceChildren(); status(e.message, "error"); }
    go.disabled = false;
  }
  const locate = () => navigator.geolocation.getCurrentPosition((p) => { q.value = ""; run({ lat: p.coords.latitude, lon: p.coords.longitude }); },
    () => status("Location is off. Type a city or zip instead.", "error"));
  const form = h("form", { class: "card search", onsubmit: (e) => { e.preventDefault(); run(); } },
    h("label", { for: "q" }, "Where"),
    h("div", { class: "row" }, h("div", { class: "field-icon" }, icon("pin"), q),
      h("button", { type: "button", class: "ghost", onclick: locate }, icon("locate"), "Near me")),
    h("label", { for: "cat" }, "What"),
    h("div", { class: "row" }, cat, rad), go);
  show(hero("Find your next client", "Local businesses with no website or a tired one, best leads first."), form, list);
  if (lastResults.length) renderResults(list);
}

const RADIUS_LABEL = { 1500: "1 mile", 3000: "2 miles", 5000: "3 miles", 8000: "5 miles", 16000: "10 miles", 32000: "20 miles" };
const searchUrl = (offset) => `/api/search?lat=${lastPlace.lat}&lon=${lastPlace.lon}&radius=${lastPlace.rad}&category=${lastPlace.cat}&offset=${offset}`;

function renderResults(list) {
  if (!lastResults.length) {
    const what = CATEGORIES[lastPlace?.cat]?.label.toLowerCase() || "businesses";
    const where = lastPlace?.name ? ` near ${lastPlace.name.split(",").slice(0, 2).join(",")}` : " near you";
    return list.replaceChildren(empty("search", "No businesses found", `No ${what} on OpenStreetMap within ${RADIUS_LABEL[lastPlace?.rad] || "the chosen distance"}${where}. Try a bigger distance or another category.`),
      h("p", { class: "muted small center" }, `Searched at ${(+lastPlace.lat).toFixed(3)}, ${(+lastPlace.lon).toFixed(3)} · map server: ${lastMeta?.source || "?"}`));
  }
  const n = (f) => lastResults.filter(f).length;
  const meta = { total: lastResults.length, hasMore: false, ...lastMeta,
    counts: lastMeta?.counts || { none: n((l) => l.label === "none"), needsWork: n((l) => ["needs_redesign", "dated"].includes(l.label)) } };
  const mapBox = h("div", { class: "card map", role: "region", "aria-label": "Map of results" });
  const cards = [];
  const cardList = h("div", {});
  const showing = h("p", { class: "muted small center" });
  const more = h("button", { class: "ghost wide" }, "Load 50 more");
  const footer = h("div", { class: "more" }, showing, more);
  const pick = (i) => { cards[i].scrollIntoView({ behavior: "smooth", block: "center" }); cards[i].classList.add("flash"); setTimeout(() => cards[i].classList.remove("flash"), 1200); };
  // Pick any number of businesses, then save or check them all at once.
  const chosen = new Map(); // lead id → { lead, card }
  const count = h("b", {});
  const saveAll = h("button", { type: "button" }, icon("bookmark"), "Save");
  const checkAll = h("button", { type: "button", class: "ghost" }, icon("pulse"), "Check");
  const clear = h("button", { type: "button", class: "ghost icon-only", "aria-label": "Clear selection", title: "Clear selection" }, "✕");
  const bar = h("div", { class: "select-bar card", role: "region", "aria-label": "Selected businesses", hidden: true }, count, saveAll, checkAll, clear);
  const refreshBar = () => {
    bar.hidden = !chosen.size; document.body.classList.toggle("selecting", chosen.size > 0);
    count.textContent = `${chosen.size} selected`;
    checkAll.disabled = ![...chosen.values()].some(({ lead }) => lead.website);
  };
  const onSelect = (l, on) => { on ? chosen.set(l.id, { lead: l, card: cards.find((c) => c?.lead === l) }) : chosen.delete(l.id); refreshBar(); };
  const setAll = (on) => cards.forEach((c) => { if (c.pickBox.checked !== on) { c.pickBox.checked = on; c.pickBox.dispatchEvent(new Event("change")); } });
  const selectAll = h("button", { type: "button", class: "link" }, "Select all");
  selectAll.addEventListener("click", () => setAll(!cards.every((c) => c.pickBox.checked)));
  clear.addEventListener("click", () => setAll(false));
  saveAll.addEventListener("click", async () => {
    saveAll.disabled = true;
    const items = [...chosen.values()];
    const { error } = await sb.from("saved_leads").upsert(items.map(({ lead: l }) => ({ osm_id: l.id, name: l.name, category: l.category, phone: l.phone,
      address: l.address, website: l.website, lat: l.lat, lon: l.lon, label: l.label, last_check: l.lastCheck || null })), { onConflict: "user_id,osm_id" });
    saveAll.disabled = false;
    if (error) return status(error.message, "error");
    items.forEach(({ card }) => { if (card?.saveBtn) { card.saveBtn.replaceChildren(icon("check"), "Saved"); card.saveBtn.disabled = true; } });
    status(`Saved ${items.length} lead${items.length === 1 ? "" : "s"}`);
    setAll(false);
  });
  checkAll.addEventListener("click", async () => {
    const todo = [...chosen.values()].filter(({ lead }) => lead.website);
    checkAll.disabled = true;
    let done = 0;
    for (const { card } of todo) { // one at a time: each check takes a while and counts toward the hourly limit
      checkAll.replaceChildren(h("span", { class: "spinner" }), `${++done} of ${todo.length}…`);
      try { await card.check(); } catch (e) { if (/limit|too many/i.test(e.message)) break; }
    }
    checkAll.replaceChildren(icon("pulse"), "Check"); refreshBar();
    status(`Checked ${done} site${done === 1 ? "" : "s"}`);
  });
  const addCards = (leads, start) => leads.forEach((l, k) => { const c = leadCard(l, null, onSelect); c.lead = l; c.style.animationDelay = `${Math.min(k, 10) * 40}ms`; cards[start + k] = c; cardList.append(c); });
  const updateFooter = () => { showing.textContent = `Showing ${lastResults.length} of ${lastMeta?.total ?? lastResults.length}`; more.hidden = !lastMeta?.hasMore; };
  more.addEventListener("click", async () => {
    more.disabled = true; more.replaceChildren(h("span", { class: "spinner" }), "Loading…");
    try {
      const { leads, ...m } = await api(searchUrl(lastResults.length));
      const start = lastResults.length;
      lastResults = lastResults.concat(leads); lastMeta = m;
      addCards(leads, start);
      leadMap(mapBox, lastPlace, lastResults, LABELS, pick);
    } catch (e) { status(e.message, "error"); }
    more.disabled = false; more.replaceChildren("Load 50 more"); updateFooter();
  });
  addCards(lastResults, 0);
  updateFooter();
  list.replaceChildren(
    h("div", { class: "summary" },
      h("div", { class: "card stat red" }, h("b", {}, meta.counts.none), h("span", {}, "No website")),
      h("div", { class: "card stat orange" }, h("b", {}, meta.counts.needsWork), h("span", {}, "Needs work")),
      h("div", { class: "card stat blue" }, h("b", {}, meta.total), h("span", {}, "Found"))),
    mapBox, h("div", { class: "row between list-tools" }, h("span", { class: "muted small" }, "Tick businesses to save or check several at once."), selectAll),
    cardList, footer, bar);
  leadMap(mapBox, lastPlace, lastResults, LABELS, pick);
}

function lookupUrl(l) {
  const where = l.address || lastPlace?.name?.split(",").slice(0, 2).join(" ") || "";
  return `https://www.google.com/search?q=${encodeURIComponent(`${l.name} ${where}`.trim())}`;
}

function leadCard(l, saved = null, onSelect = null) {
  const out = h("div", { class: "check" });
  const site = l.website && safeHref(l.website);
  const pickBox = onSelect && h("input", { type: "checkbox", class: "pick", "aria-label": `Select ${l.name}`,
    onchange: (e) => { card.classList.toggle("selected", e.target.checked); onSelect(l, e.target.checked); } });
  async function runCheck() {
    const b = card.querySelector(".check-btn"); b.disabled = true;
    out.replaceChildren(h("p", { class: "muted" }, h("span", { class: "spinner" }), "Checking the site on a phone… up to a minute."));
    try {
      const r = await api("/api/check", { method: "POST", body: JSON.stringify({ url: l.website }) });
      l.label = r.label; l.lastCheck = r; showCheck(out, r);
      card.className = `card lead ${r.label}${pickBox?.checked ? " selected" : ""}`; card.querySelector(".badge").replaceWith(badge(r.label));
      if (saved) await sb.from("saved_leads").update({ label: r.label, last_check: r, updated_at: new Date().toISOString() }).eq("id", saved.id);
    } catch (err) { out.replaceChildren(h("p", { class: "error" }, err.message)); b.disabled = false; throw err; }
    b.disabled = false;
  }
  const card = h("article", { class: `card lead ${l.label}` },
    h("div", { class: "row between" }, h("div", { class: "row title" }, pickBox, h("div", {}, h("h2", {}, l.name), l.category && h("span", { class: "kind" }, l.category.replace(/_/g, " ")))), badge(l.label)),
    h("ul", { class: "facts" },
      l.address && fact("pin", l.address),
      l.phone && fact("phone", h("a", { href: `tel:${l.phone.replace(/[^\d+]/g, "")}` }, l.phone)),
      site && fact("globe", h("a", { href: site, target: "_blank", rel: "noopener noreferrer" }, shortHost(l.website))),
      l.social && safeHref(l.social) && fact("link", h("a", { href: safeHref(l.social), target: "_blank", rel: "noopener noreferrer" }, `Social page · ${shortHost(l.social)}`)),
      // OpenStreetMap often just doesn't list the site: one tap to double-check before calling.
      !site && fact("search", h("a", { href: lookupUrl(l), target: "_blank", rel: "noopener noreferrer" }, "Double-check: search the web for their site"))),
    h("div", { class: "row actions" },
      site && h("button", { class: "ghost check-btn", onclick: () => runCheck().catch(() => {}) }, icon("pulse"), "Check site"),
      !saved && h("button", { class: "ghost save-btn", onclick: (e) => saveLead(l, e.currentTarget) }, icon("bookmark"), "Save"),
      saved && h("select", { "aria-label": "Status", style: "flex:0 1 160px", onchange: (e) => sb.from("saved_leads").update({ status: e.target.value }).eq("id", saved.id) },
        ["new", "contacted", "interested", "won", "lost"].map((s) => h("option", { value: s, selected: s === saved.status }, s[0].toUpperCase() + s.slice(1)))),
      saved && h("button", { class: "ghost danger", "aria-label": `Remove ${l.name}`, onclick: async () => { await sb.from("saved_leads").delete().eq("id", saved.id); card.remove(); } }, icon("trash"), "Remove")),
    out);
  if (l.lastCheck) showCheck(out, l.lastCheck);
  card.pickBox = pickBox;
  card.check = runCheck;
  card.saveBtn = card.querySelector(".save-btn");
  return card;
}

function meter(name, v) {
  const band = v == null ? "" : v < 50 ? "poor" : v < 90 ? "mid" : "good";
  return h("div", { class: `meter ${band}` }, h("div", { class: "top" }, h("span", {}, name), h("b", {}, v ?? "?")),
    h("div", { class: "bar" }, h("i", { style: `width:${v ?? 0}%` })));
}

function showCheck(out, r) {
  const s = r.scores || {};
  out.replaceChildren(h("h3", {}, LABELS[r.label]),
    r.reasons.length ? h("ul", {}, r.reasons.map((x) => h("li", {}, x))) : h("p", { class: "muted" }, "Looks modern. Probably not a lead."),
    h("div", { class: "meters" }, meter("Performance", s.performance), meter("Accessibility", s.accessibility), meter("SEO", s.seo), meter("Best practices", s.bestPractices)));
}

async function saveLead(l, btn) {
  const { error } = await sb.from("saved_leads").upsert({ osm_id: l.id, name: l.name, category: l.category, phone: l.phone, address: l.address,
    website: l.website, lat: l.lat, lon: l.lon, label: l.label, last_check: l.lastCheck || null }, { onConflict: "user_id,osm_id" });
  btn.replaceChildren(icon(error ? "info" : "check"), error ? "Error" : "Saved"); btn.disabled = !error;
  if (!error) status(`Saved ${l.name}`);
}

// ---------- Saved ----------
async function savedPage() {
  show(hero("Saved leads", "Track who you've contacted."), h("div", { class: "skeleton" }), h("div", { class: "skeleton" }));
  const { data, error } = await sb.from("saved_leads").select("*").order("created_at", { ascending: false });
  if (error) return status(error.message, "error");
  show(hero("Saved leads", data.length ? `${data.length} lead${data.length === 1 ? "" : "s"} saved. Set a status as you go.` : "Track who you've contacted."),
    data.length ? "" : empty("bookmark", "Nothing saved yet", "Tap Save on a business in Search and it shows up here."),
    ...data.map((r) => leadCard({ id: r.osm_id, name: r.name, category: r.category, phone: r.phone, address: r.address, website: r.website,
      label: r.label || (r.website ? "unchecked" : "none"), lastCheck: r.last_check }, r)));
}

// ---------- Login ----------
function loginPage() {
  const email = h("input", { type: "email", id: "email", autocomplete: "email", required: true, placeholder: "you@example.com" });
  const pw = h("input", { type: "password", id: "pw", autocomplete: "current-password", minlength: 8, placeholder: "At least 8 characters" });
  const act = async (fn) => { try { status("One moment…"); const { error } = await fn(); if (error) throw error; } catch (e) { status(e.message, "error"); } };
  show(h("div", { class: "auth" },
    h("img", { class: "logo", src: "/icons/icon-192.png", alt: "" }),
    hero("Lead Finder", "Find local businesses that need a website."),
    h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); act(() => sb.auth.signInWithPassword({ email: email.value, password: pw.value })); } },
      h("button", { type: "button", class: "google", onclick: () => act(() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin } })) },
        h("b", { style: "color:#4285f4" }, "G"), "Continue with Google"),
      h("div", { class: "divider" }, "or use email"),
      h("label", { for: "email" }, "Email"), email, h("label", { for: "pw" }, "Password"), pw,
      h("button", { type: "submit", class: "wide" }, "Log in"),
      h("div", { class: "links" },
        h("button", { type: "button", onclick: () => act(async () => { const r = await sb.auth.signUp({ email: email.value, password: pw.value,
          options: { emailRedirectTo: location.origin } }); if (!r.error) status("Check your email to confirm your account."); return r; }) }, "Create account"),
        h("button", { type: "button", onclick: () => act(async () => { const r = await sb.auth.resetPasswordForEmail(email.value, { redirectTo: location.origin });
          if (!r.error) status("Check your email for a reset link."); return r; }) }, "Forgot password?")))));
}

function newPasswordPage() {
  const pw = h("input", { type: "password", id: "npw", autocomplete: "new-password", minlength: 8, required: true });
  show(h("div", { class: "auth" }, hero("New password", "Choose a new password for your account."), h("form", { class: "card", onsubmit: async (e) => { e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: pw.value }); if (error) status(error.message, "error"); else { status("Password changed."); go("#/"); } } },
    h("label", { for: "npw" }, "New password"), pw, h("button", { type: "submit", class: "wide" }, "Save password"))));
}

// ---------- How it works ----------
function howPage() {
  const step = (n, title, text) => h("div", { class: "card step" }, h("span", { class: "num" }, n), h("div", {}, h("h2", {}, title), h("p", {}, text)));
  show(hero("How it works", "From a zip code to a call list in under a minute."),
    h("div", { class: "steps" },
      step(1, "Search your area", "Type a city or zip, or tap Near me, then pick a type of business."),
      step(2, "Best leads first", "Businesses with no website come first, then sites that need a redesign, then dated ones."),
      step(3, "Check a site", "Check site tests the phone version with Google PageSpeed (performance, accessibility, SEO, best practices) and looks at HTTPS, the mobile viewport and the copyright year."),
      step(4, "Save and follow up", "Save leads, call them straight from the app and track their status.")),
    h("div", { class: "card" }, h("h2", {}, "What the labels mean"), h("div", { class: "legend" }, ["none", "needs_redesign", "dated", "good"].map(badge))),
    h("div", { class: "card" }, h("h2", {}, "Install it"), h("p", { class: "muted" }, "iPhone: tap Share, then Add to Home Screen. Android: tap Install app in the browser menu.")),
    h("p", { class: "muted small", style: "text-align:center" }, "Map data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"),
      ". Missing or wrong? ", h("a", { href: "https://www.openstreetmap.org/fixthemap", target: "_blank", rel: "noopener" }, "Fix the map"), "."));
}

// ---------- Agents (super admin) ----------
const HUES = [212, 262, 330, 20, 150, 190, 280, 40, 0, 230, 170, 300];
const agentInfo = (a, i) => {
  const m = a.personality.match(/Your name is (\w+)\.\s*([^.]*\.)?/);
  return { first: m?.[1] || a.name, line: (m?.[2] || a.personality.split("\n")[0]).trim(), hue: HUES[i % HUES.length] };
};
const avatar = (info) => h("span", { class: "avatar", style: `background:linear-gradient(135deg,hsl(${info.hue} 85% 58%),hsl(${info.hue + 40} 80% 52%))` }, info.first[0]);

let chatState = { agent: null, info: null, sessionId: null, log: [] };
async function agentsPage() {
  show(hero("Agents", "Your AI team. Chat with an expert and approve their changes."), h("div", { class: "skeleton" }));
  const [{ agents }, { proposals }] = await Promise.all([api("/api/agents"), api("/api/proposals")]);
  const chatBox = h("section", { id: "chat" });
  show(hero("Agents", "Your AI team. Chat with an expert and approve their changes."),
    h("section", { class: "card" }, h("h2", {}, "Change proposals"), proposals.length ? h("ul", { class: "plain" }, proposals.map((p) =>
      h("li", {}, h("span", { class: `badge ${p.status}` }, p.status), h("a", { href: `#/proposal/${p.id}` }, `#${p.id} ${p.title}`), h("span", { class: "muted small" }, p.agent_name))))
      : h("p", { class: "muted" }, "None yet. Ask an agent for a change and it shows up here for you to approve.")),
    chatBox,
    h("p", { class: "section-title" }, `The team · ${agents.length}`),
    h("div", { class: "grid" }, agents.map((a, i) => { const info = agentInfo(a, i);
      return h("article", { class: "card agent" },
        h("div", { class: "who" }, avatar(info), h("div", {}, h("h2", {}, info.first), h("span", { class: "role" }, a.name.replace(/-/g, " ")))),
        h("p", { class: "about" }, info.line),
        h("div", { class: "chips" }, h("span", { class: "chip" }, a.model), h("span", { class: "chip" }, `${a.knowledge.length} knowledge files`)),
        h("button", { class: "ghost", onclick: () => { chatState = { agent: a.name, info, sessionId: null, log: [] }; renderChat(chatBox); chatBox.scrollIntoView({ behavior: "smooth" }); } },
          icon("sparkle"), `Chat with ${info.first}`)); })));
  if (chatState.agent) renderChat(chatBox);
}

function renderChat(box) {
  const { info } = chatState;
  const input = h("textarea", { rows: 2, placeholder: `Message ${info.first}…`, "aria-label": "Message" });
  const send = h("button", { type: "submit", "aria-label": "Send" }, icon("send"), "Send");
  const log = h("div", { class: "log" }, chatState.log.length ? chatState.log.map((m) => h("div", { class: `msg ${m.who}` }, m.text,
    m.proposalId && h("p", {}, h("a", { href: `#/proposal/${m.proposalId}`, style: "font-weight:700" }, `Review proposal #${m.proposalId} →`))))
    : h("p", { class: "muted small" }, `Ask ${info.first} a question or for a change. Changes wait for your Approve.`));
  box.replaceChildren(h("div", { class: "card" },
    h("div", { class: "chat-head" }, avatar(info), h("div", {}, h("h2", {}, `Chat with ${info.first}`), h("span", { class: "muted small" }, chatState.agent))),
    log,
    h("form", { class: "composer", onsubmit: async (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return;
      chatState.log.push({ who: "me", text }); send.disabled = true; send.replaceChildren(h("span", { class: "spinner" }), "Thinking");
      log.append(h("div", { class: "msg me" }, text)); input.value = "";
      try { const r = await api(`/api/agents/${chatState.agent}/chat`, { method: "POST", body: JSON.stringify({ message: text, sessionId: chatState.sessionId }) });
        chatState.sessionId = r.sessionId; chatState.log.push({ who: "agent", text: r.reply, proposalId: r.proposalId }); status(`${r.turnsLeft} agent turns left today`); }
      catch (err) { chatState.log.push({ who: "agent", text: `Error: ${err.message}` }); }
      renderChat(box); } }, input, send)));
  log.scrollTop = log.scrollHeight;
}

async function proposalPage(id) {
  show(hero(`Proposal #${id}`), h("div", { class: "skeleton" }));
  const p = await api(`/api/proposals/${id}`);
  const decide = async (what) => { try { const r = await api(`/api/proposals/${id}/${what}`, { method: "POST" });
    status(r.status === "committed" ? `Committed ${r.commit_sha.slice(0, 7)}. Cloudflare will redeploy in a minute or two.` : r.error || r.status, r.status === "committed" || r.status === "rejected" ? "" : "error"); proposalPage(id); }
    catch (e) { status(e.message, "error"); } };
  show(h("p", {}, h("a", { href: "#/agents" }, "← Agents")), hero(`#${p.id} ${p.title}`),
    h("div", { class: "card" }, h("div", { class: "row" }, badge(p.status), h("span", { class: "muted" }, `by ${p.agent_name} · ${p.files.length} file${p.files.length === 1 ? "" : "s"}`)),
      p.summary && h("p", {}, p.summary), p.error && h("p", { class: "error" }, p.error), p.commit_sha && h("p", { class: "mono" }, `Commit ${p.commit_sha}`)),
    ...p.files.map((f) => h("div", { class: "card" }, h("h2", { class: "mono" }, `${f.action}: ${f.path}`),
      h("pre", { class: "diff" }, lineDiff(f.old, f.action === "delete" ? "" : f.content).map((d) => h("div", { class: d.type === "+" ? "add" : d.type === "-" ? "del" : "" }, `${d.type} ${d.line}`))))),
    p.status === "pending" && h("div", { class: "row sticky glass" }, h("button", { onclick: () => decide("approve") }, icon("check"), "Approve and commit"),
      h("button", { class: "ghost danger", onclick: () => decide("reject") }, "Reject")));
}

// ---------- Navigation and router ----------
function renderNav(route) {
  // Logged out: only Log in and How it works (the other pages need an account).
  const items = (session
    ? [["#/", "search", "Search"], ["#/saved", "bookmark", "Saved"], isAdmin && ["#/agents", "users", "Agents"], ["#/how", "info", "How it works"], ["#/logout", "logout", "Log out"]]
    : [["#/", "login", "Log in"], ["#/how", "info", "How it works"]]).filter(Boolean);
  $("#nav").innerHTML = items.map(([href, ic, text]) => {
    const current = href === `#${route}` || (href === "#/agents" && route.startsWith("/proposal"));
    return `<a href="${href}"${current ? ' aria-current="page"' : ""}>${svg(ic)}<span>${text}</span></a>`;
  }).join("");
}

function go(hash) { location.hash = hash; }
async function render() {
  const r = location.hash.replace(/^#/, "") || "/";
  if (r === "/logout") { await sb.auth.signOut(); session = null; isAdmin = false; return go("#/"); }
  renderNav(r);
  window.scrollTo(0, 0);
  if ($("#status").className !== "error" || !session) status("");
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
  window.addEventListener("hashchange", render);
  render();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
}
start();
