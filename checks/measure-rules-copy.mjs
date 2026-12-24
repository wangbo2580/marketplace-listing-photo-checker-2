// Every number the rulebook carries for a platform must be stated on that
// platform's requirements page — copy and engine can never drift apart.
// Reads content/photo-requirements-<id>.json against
// lib/marketplace-rules.json (deterministic, no browser).
import { readFileSync } from "node:fs";

const MB = 1024 * 1024;
const book = JSON.parse(readFileSync("lib/marketplace-rules.json", "utf8"));

const flatten = (v) =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(flatten) : v && typeof v === "object" ? Object.values(v).flatMap(flatten) : [];
const pageText = (c) => flatten(c).join(" · ");

let allOk = true;
const check = (name, okFlag, value, detail) => {
  allOk = allOk && okFlag;
  console.log(`MEASURE ${JSON.stringify({ name, ok: !!okFlag, value, unit: "copy", detail })}`);
};
const fmtPx = (n) => (n >= 1000 ? n.toLocaleString("en-US") : String(n));

const CONTENT_SLUG = { "facebook": "facebook-marketplace" };
for (const p of book.platforms) {
  if (!["ebay", "etsy", "poshmark", "facebook"].includes(p.id)) continue;
  let file;
  try {
    file = readFileSync(`content/photo-requirements-${CONTENT_SLUG[p.id] ?? p.id}.json`, "utf8");
  } catch {
    check(`${p.id} page exists`, false, "missing", `content/photo-requirements-${p.id}.json`);
    continue;
  }
  const text = pageText(JSON.parse(file));

  for (const rule of p.tech) {
    const v = rule.params ?? {};
    if (rule.id === "min-pixels") {
      const n = Number(v.minLongestSide);
      check(`${p.id} states min ${fmtPx(n)}px`, text.includes(fmtPx(n)) || text.includes(String(n)), fmtPx(n), rule.label);
    }
    if (rule.id === "recommend-pixels") {
      const n = Number(v.recShortestSide ?? v.recLongestSide);
      check(`${p.id} states recommended ${fmtPx(n)}px`, text.includes(fmtPx(n)) || text.includes(String(n)), fmtPx(n), rule.label);
    }
    if (rule.id === "max-file-size") {
      const mb = (Number(v.maxBytes) / MB).toFixed(0);
      check(`${p.id} states ${mb} MB cap`, new RegExp(`${mb}\\s?MB`).test(text), `${mb} MB`, rule.label);
    }
    if (rule.id === "max-count") {
      const n = Number(v.maxPhotos);
      check(`${p.id} states ${n}-photo cap`, text.includes(String(n)), String(n), rule.label);
    }
    if (rule.id === "formats") {
      const first = String((v.allowed ?? [])[0] ?? "JPEG").toUpperCase();
      check(`${p.id} states ${first} format`, text.toUpperCase().includes(first), first, rule.label);
    }
    if (rule.id === "aspect-first" || rule.id === "aspect-cover") {
      const wanted = v.coverWidth ? [v.coverWidth, v.coverHeight].join(":") : v.orientations[0];
      check(`${p.id} states ${wanted} first photo`, text.toLowerCase().includes(wanted), wanted, rule.label);
    }
  }
  check(`${p.id} page verified-dated`, /verified/i.test(text) || /\b2026\b/.test(text), book.compiledOn, "rule dates shown");
}

process.exit(allOk ? 0 : 1);
