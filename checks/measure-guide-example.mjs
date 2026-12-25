// Recomputes the how-to guide's worked example ("A real photo, failed and
// then fixed") from the shipped rulebook, independently of lib/rules.ts:
// the guide's verdicts must be exactly what the marketplace-rules.json
// numbers produce for the photo facts the guide states. Guards against the
// 2026-12-04 defect (guide showed "Resolution: fail" for a photo the
// shipped preset passes).
import { readFileSync } from "node:fs";

const MB = 1024 * 1024;
const guide = JSON.parse(readFileSync("content/how-to-check-your-listing-photos.json", "utf8"));
const book = JSON.parse(readFileSync("lib/marketplace-rules.json", "utf8"));

const we = (guide.sections || []).find((s) => s.id === "worked-example");
const text = we ? we.items.map((i) => `${i.title} ${i.body}`).join(" ") : "";
const ebay = book.platforms.find((p) => p.id === "ebay");
const num = (id, key) => {
  const r = ebay.tech.find((t) => t.id === id);
  return r ? Number(r.params[key]) : NaN;
};
const MIN = num("min-pixels", "minLongestSide");
const REC = num("recommend-pixels", "recLongestSide");
const MAXB = num("max-file-size", "maxBytes");
const MAXN = num("max-count", "maxPhotos");
const FMTS = ((ebay.tech.find((t) => t.id === "formats")?.params.allowed) ?? []).map((s) => String(s).toLowerCase());

// Independent verdict engine (mirrors the rule semantics, not the code).
const verdict = (rule, photo) => {
  const l = Math.max(photo.width, photo.height);
  switch (rule) {
    case "min-pixels": return l < MIN ? "fail" : "pass";
    case "recommend-pixels": return l < REC ? "advice" : "pass";
    case "formats": return FMTS.includes(photo.format.toLowerCase()) ? "pass" : "fail";
    case "max-file-size": return photo.bytes > MAXB ? "fail" : "pass";
    case "max-count": return photo.n > MAXN ? "fail" : "pass";
    default: return null;
  }
};

const before = { width: 1200, height: 900, bytes: Math.round(1.4 * MB), format: "JPEG", n: 26 };
const after = { width: 4000, height: 3000, bytes: Math.round(4.5 * MB), format: "JPEG", n: 24 };

// What the guide text itself claims, parsed from its own words:
const claims = {
  beforeCount: /Photo count: fail/.test(text) ? "fail" : null,
  beforeZoom: /Zoom size came back with advice/.test(text) ? "advice" : null,
  beforeMin: /500-pixel minimum passed/.test(text) ? "pass" : null,
  beforeFormat: /so did File format \(JPEG\) and File size/.test(text) ? "pass" : null,
  beforeSize: /1\.4 MB of up to 12 MB/.test(text) ? "pass" : null,
  afterCount: /Photo count passed/.test(text) ? "pass" : null,
  afterZoom: /Zoom size line green at 4,000 × 3,000/.test(text) ? "pass" : null,
};

let allOk = true;
const check = (name, okFlag, value, detail) => {
  allOk = allOk && okFlag;
  console.log(`MEASURE ${JSON.stringify({ name, ok: !!okFlag, value, unit: "verdict", detail })}`);
};

const fmtPx = (n) => (n >= 1000 ? n.toLocaleString("en-US") : String(n));

// The claimed facts must be stated with the rulebook's own numbers.
check("guide states eBay min 500px", text.includes(String(MIN)), MIN, "rulebook min-pixels");
check("guide states eBay zoom 1,600px", text.includes(fmtPx(REC)) || text.includes(String(REC)), REC, "rulebook recommend-pixels");
check("guide states eBay cap 12MB", new RegExp(`12\\s?MB`).test(text), "12 MB", "rulebook max-file-size");
check("guide states eBay 24-photo cap", text.includes(String(MAXN)), MAXN, "rulebook max-count");

// The engine, on the claimed inputs, must return the claimed verdicts.
check("count 26 > 24 fails", verdict("max-count", before) === claims.beforeCount, `${verdict("max-count", before)} vs guide "${claims.beforeCount}"`, `26 photos, cap ${MAXN}`);
check("1200×900 zoom = advice", verdict("recommend-pixels", before) === claims.beforeZoom, `${verdict("recommend-pixels", before)} vs guide "${claims.beforeZoom}"`, `1200 < ${fmtPx(REC)}`);
check("1200×900 min passes", verdict("min-pixels", before) === claims.beforeMin, `${verdict("min-pixels", before)} vs guide "${claims.beforeMin}"`, `1200 ≥ ${MIN}`);
check("1200×900 JPEG passes", verdict("formats", before) === claims.beforeFormat, `${verdict("formats", before)} vs guide "${claims.beforeFormat}"`, FMTS.join("/"));
check("1.4MB under 12MB passes", verdict("max-file-size", before) === claims.beforeSize, `${verdict("max-file-size", before)} vs guide "${claims.beforeSize}"`, `${(before.bytes / MB).toFixed(1)} MB of ${(MAXB / MB).toFixed(0)} MB`);
check("count 24 passes", verdict("max-count", after) === claims.afterCount, `${verdict("max-count", after)} vs guide "${claims.afterCount}"`, `24 photos`);
check("4000×3000 zoom passes", verdict("recommend-pixels", after) === claims.afterZoom, `${verdict("recommend-pixels", after)} vs guide "${claims.afterZoom}"`, `4000 ≥ ${fmtPx(REC)}`);

process.exit(allOk ? 0 : 1);
