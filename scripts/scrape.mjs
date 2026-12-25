// Scrapes Artificial Analysis model pages and writes data/models.json + data/history/<date>.json.
// Usage: node scripts/scrape.mjs   (Node 20+, no dependencies)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import tls from "node:tls";

// Trust the OS certificate store too (helps when running locally behind TLS inspection).
if (tls.setDefaultCACertificates && tls.getCACertificates) {
  try {
    tls.setDefaultCACertificates([...new Set([...tls.getCACertificates("bundled"), ...tls.getCACertificates("system")])]);
  } catch {}
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = path.join(root, "data", "models.json");
const historyDir = path.join(root, "data", "history");

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function parseModelPage(html, slug) {
  const t = html.replace(/\\"/g, '"');
  const rel = t.match(new RegExp(`"release":\\{"slug":"${reEsc(slug)}","name":"([^"]+)"`));
  if (!rel) throw new Error("model data not found on page (wrong slug?)");
  const name = rel[1];
  const re = new RegExp(`"name":"${reEsc(name)}(?: \\(([^"]+)\\))?","shortName"`, "g");
  const scores = {}, seen = new Set();
  let vendor = null, base = null, m;
  while ((m = re.exec(t))) {
    const seg = t.slice(m.index, m.index + 5000);
    const ii = seg.match(/"intelligenceIndex":(-?[0-9.]+|null)/);
    if (!vendor) {
      const ci = t.indexOf('"creator":{', m.index);
      if (ci > 0 && ci - m.index < 20000) { const cm = t.slice(ci, ci + 300).match(/"name":"([^"]+)"/); if (cm) vendor = cm[1]; }
    }
    const val = ii && ii[1] !== "null" ? Math.round(parseFloat(ii[1]) * 10) / 10 : null;
    if (!m[1]) { if (base === null && ii) base = val; continue; }
    const effort = m[1].split(",")[0].trim();
    if (seen.has(effort)) continue;
    seen.add(effort);
    if (val !== null) scores[effort] = val;
  }
  if (!seen.size && base !== null) scores.Default = base;
  return { name, vendor: vendor || "Unknown", scores };
}

async function fetchPage(slug, attempts = 3) {
  const url = `https://artificialanalysis.ai/models/${encodeURIComponent(slug)}`;
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (intel-compare scraper)" }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (String(err.message).startsWith("HTTP 404")) break;
      if (i < attempts) await new Promise(r => setTimeout(r, 2000 * i));
    }
  }
  throw lastErr;
}

const readJson = async (f, fallback) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return fallback; } };

const config = await readJson(path.join(root, "models.config.json"), null);
if (!config || !Array.isArray(config.models)) { console.error("models.config.json is missing or invalid"); process.exit(1); }
const previous = await readJson(dataFile, { models: [] });
const prevBySlug = new Map(previous.models.map(m => [m.slug, m]));

const now = new Date().toISOString();
const models = [];
let ok = 0;
for (const { slug, vendor, name, region = "intl" } of config.models) {
  const prev = prevBySlug.get(slug);
  try {
    const r = parseModelPage(await fetchPage(slug), slug);
    models.push({ slug, name: name || r.name, vendor: vendor || r.vendor, region, fetchedAt: now, status: Object.keys(r.scores).length ? "ok" : "nodata", scores: r.scores });
    ok++;
    console.log(`ok   ${slug}: ${JSON.stringify(r.scores)}`);
  } catch (err) {
    const error = String(err.cause?.message || err.message || err);
    models.push({ slug, name: name || prev?.name || slug, vendor: vendor || prev?.vendor || "Unknown", region, fetchedAt: prev?.fetchedAt || null, status: "error", error, scores: prev?.scores || {} });
    console.error(`FAIL ${slug}: ${error}`);
  }
}

if (!ok) { console.error("All models failed; nothing written."); process.exit(1); }

const out = { updatedAt: now, source: "https://artificialanalysis.ai/", models };
await mkdir(historyDir, { recursive: true });
await writeFile(dataFile, JSON.stringify(out, null, 2) + "\n");
await writeFile(path.join(historyDir, `${now.slice(0, 10)}.json`), JSON.stringify(out, null, 2) + "\n");
console.log(`Done: ${ok}/${config.models.length} succeeded.`);
