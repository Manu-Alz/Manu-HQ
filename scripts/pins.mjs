// Baja los pins públicos de Pinterest (RSS del perfil y de cada tablero) y arma pins.json
// Uso: node scripts/pins.mjs [usuario]
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const USER = process.argv[2] || "solinvitto";
const UA = { "User-Agent": "Mozilla/5.0 (compatible; ManuHQ/1.0)" };
const get = async (u) => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(u + " " + r.status); return r.text(); };
const dec = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function parse(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const link = (b.match(/<link>([^<]+)<\/link>/) || [])[1];
    const d = dec((b.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || "");
    const img = (d.match(/<img[^>]+src="([^"]+)"/) || [])[1];
    const t = dec((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "").trim();
    const date = (b.match(/<pubDate>([^<]+)<\/pubDate>/) || [])[1];
    if (link && img) out.push({ u: link.trim(), i: img.replace(/\/\d+x\//, "/{w}x/"), t, d: date ? new Date(date).toISOString().slice(0, 10) : "" });
  }
  return out;
}

const prev = existsSync("pins.json") ? JSON.parse(readFileSync("pins.json", "utf8")) : null;
const html = await get(`https://www.pinterest.com/${USER}/`);
const slugs = [...new Set([...html.matchAll(new RegExp(`"url":"/${USER}/([a-z0-9_-]+)/"`, "gi"))].map((m) => m[1]))];
const names = {};
for (const m of html.matchAll(new RegExp(`"url":"/${USER}/([a-z0-9_-]+)/","name":"([^"]+)"`, "gi"))) names[m[1]] = JSON.parse(`"${m[2]}"`);
if (!slugs.length && prev) { console.log("No encontré tableros; dejo el archivo como estaba"); process.exit(0); }

const seen = new Map();   // url -> pin
const boards = [];
for (const slug of slugs) {
  try {
    const items = parse(await get(`https://www.pinterest.com/${USER}/${slug}.rss`));
    for (const p of items) {
      const cur = seen.get(p.u);
      if (cur) cur.b.push(slug); else seen.set(p.u, { ...p, b: [slug] });
    }
    boards.push({ id: slug, n: names[slug] || slug.replace(/[-_]/g, " ") });
    console.log(slug, items.length);
  } catch (e) { console.log("falló", slug, e.message); }
}
// los recientes del perfil que no estén en ningún tablero listado
try { for (const p of parse(await get(`https://www.pinterest.com/${USER}/feed.rss`))) if (!seen.has(p.u)) seen.set(p.u, { ...p, b: [] }); } catch {}

const pins = [...seen.values()].sort((a, b) => (b.d || "").localeCompare(a.d || ""));
if (!pins.length) { console.log("Sin pins; no toco el archivo"); process.exit(0); }
writeFileSync("pins.json", JSON.stringify({ user: USER, at: new Date().toISOString().slice(0, 10), boards, pins }));
console.log("Total", pins.length, "pins,", boards.length, "tableros");
