// Builds dist/ (the app) and src/worker/generated/agents.json (the agent list for the Agents page).
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
cpSync("node_modules/leaflet/dist/leaflet.css", "dist/leaflet.css");
await build({ entryPoints: ["src/app/main.js"], bundle: true, minify: true, format: "esm", outfile: "dist/app.js" });

function parseAgent(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const fm = {}; let listKey = null;
  for (const line of m[1].split("\n")) {
    const item = line.match(/^\s+-\s+(.+)$/);
    if (item && listKey) { fm[listKey].push(item[1].trim()); continue; }
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    listKey = null;
    if (kv[2] === "") { fm[kv[1]] = []; listKey = kv[1]; }
    else if (kv[2].startsWith("[")) fm[kv[1]] = kv[2].slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
    else fm[kv[1]] = kv[2].trim();
  }
  const body = m[2];
  const pers = body.match(/## Name and personality\n+([\s\S]*?)(\n## |$)/);
  return { name: fm.name, description: fm.description, model: fm.model || "inherit",
    skills: Array.isArray(fm.skills) ? fm.skills : [], personality: pers ? pers[1].trim() : "", body };
}

const files = (dir) => existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile()).map((d) => join(d.parentPath ?? d.path, d.name)) : [];

const agents = [];
for (const f of readdirSync(".claude/agents").filter((f) => f.endsWith(".md")).sort()) {
  const a = parseAgent(readFileSync(join(".claude/agents", f), "utf8"));
  if (!a?.name) continue;
  const skillText = a.skills.map((s) => {
    const p = join(".claude/skills", s, "SKILL.md");
    return existsSync(p) ? `\n\n# Skill: ${s}\n${readFileSync(p, "utf8")}` : "";
  }).join("");
  const kdir = join("knowledge", a.name);
  const readme = existsSync(join(kdir, "README.md")) ? readFileSync(join(kdir, "README.md"), "utf8") : "";
  agents.push({ name: a.name, description: a.description, model: a.model, personality: a.personality, skills: a.skills,
    knowledge: files(kdir), system: `${a.body}${skillText}\n\n# Your knowledge folder (${kdir}/README.md)\n${readme}` });
}
mkdirSync("src/worker/generated", { recursive: true });
// Only write when changed, so `wrangler dev` (which watches src/) does not rebuild in a loop.
const out = "src/worker/generated/agents.json", json = JSON.stringify(agents);
if (!existsSync(out) || readFileSync(out, "utf8") !== json) writeFileSync(out, json);
console.log(`built dist/ and ${agents.length} agents`);
