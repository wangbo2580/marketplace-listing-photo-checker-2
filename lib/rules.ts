// The marketplace rule book and the checking engine.
//
// lib/marketplace-rules.json is the single source of truth for every rule:
// the requirement text a visitor reads, the numbers the checker applies,
// the platform page it comes from and the date the text was verified. The
// Worker imports the same file for the visual check's prompt, so the site
// and the server can never drift apart on what a rule says.
//
// Nothing here touches the DOM except readPhoto/resizePhotoWithPng, which decode
// images a visitor has already chosen. checkListing is pure: same photos in,
// same rows out — the checks scripts recompute it offline.

import rulesJson from "./marketplace-rules.json";

export type Severity = "must" | "should" | "advice";
export type Verdict = "pass" | "fail" | "review" | "advice";

export type RuleSpec = {
  id: string;
  label: string;
  requirement: string;
  severity: Severity;
  params: Record<string, number | string | string[] | boolean>;
  source: string;
  sourceUrl?: string;
  checkedOn?: string;
  own?: boolean;
};

export type VisualSection = { background: RuleSpec; watermark: RuleSpec; textOverlay: RuleSpec };

export type PlatformPreset = {
  id: string;
  name: string;
  tech: RuleSpec[];
  visual: VisualSection;
  /** A preset whose platform prefers square product photos (Shopify): the
   * one-click resize then fits the photo into a square canvas. */
  square?: boolean;
};

type RuleBook = {
  version: string;
  compiledOn: string;
  platforms: PlatformPreset[];
  guidance: RuleSpec[];
};

const book = rulesJson as unknown as RuleBook;

export const RULEBOOK_VERSION = book.version;
export const RULEBOOK_COMPILED_ON = book.compiledOn;
export const PLATFORMS: PlatformPreset[] = book.platforms;
export const GUIDANCE: RuleSpec[] = book.guidance;

export function presetFor(id: string): PlatformPreset {
  return PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[0];
}

export type EbayUploader = "unknown" | "us" | "export";

export function forUploader(preset: PlatformPreset, uploader: EbayUploader): PlatformPreset {
  if (preset.id !== "ebay") return preset;
  return { ...preset, tech: preset.tech.map((rule) => {
    if (rule.id !== "max-file-size") return rule;
    if (uploader === "export") return {
      ...rule, requirement: "Export guide: up to 7 MB per photo",
      source: "eBay export guide", sourceUrl: "https://export.ebay.com/en/first-steps/manage-listings/photo-tips/",
      params: { ...rule.params, maxBytes: rule.params.exportBytes }
    };
    if (uploader === "us") return { ...rule, requirement: "US photo uploader: up to 12 MB per photo" };
    return { ...rule, params: { ...rule.params, checkUploader: true } };
  }) };
}

/* ---------- photo metadata ---------- */

export type PhotoMeta = {
  id: string;
  name: string;
  bytes: number;
  mime: string;
  format: string;
  width: number | null;
  height: number | null;
  readable: boolean;
  url: string;
};

const FORMAT_BY_EXT: Record<string, string> = {
  jpg: "JPEG",
  jpeg: "JPEG",
  jpe: "JPEG",
  png: "PNG",
  gif: "GIF",
  webp: "WebP",
  bmp: "BMP",
  heic: "HEIC",
  heif: "HEIF",
  tif: "TIFF",
  tiff: "TIFF",
  avif: "AVIF",
};

export function formatOf(name: string, mime: string): string {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (FORMAT_BY_EXT[ext]) return FORMAT_BY_EXT[ext];
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/") && FORMAT_BY_EXT[m.slice(6)]) return FORMAT_BY_EXT[m.slice(6)];
  if (ext) return ext.toUpperCase();
  return "Unknown";
}

let seq = 0;

const DECODE_BUDGET_MS = 4000;
const DECODE_LATE_BUDGET_MS = 8000;

/** Settle a promise within ms, or resolve null. A promise that misses its
 * budget keeps running in the background — it is simply not waited on. */
function settleWithin<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    let done = false;
    const finish = (v: T | null) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(v);
      }
    };
    const timer = setTimeout(() => finish(null), ms);
    p.then((v) => finish(v)).catch(() => finish(null));
  });
}

/** Decode a chosen file into the metadata the checks read. Files the
 * browser can't decode (HEIC on some browsers) stay in the set with
 * readable: false — they still count toward the listing rules. */
export async function readPhoto(file: File): Promise<PhotoMeta> {
  seq += 1;
  const url = URL.createObjectURL(file);
  const meta: PhotoMeta = {
    id: `p${seq}-${file.name}`,
    name: file.name,
    bytes: file.size,
    mime: file.type || "",
    format: formatOf(file.name, file.type),
    width: null,
    height: null,
    readable: false,
    url,
  };
  // A decode can stall and never settle in a fresh or headless browser
  // context. Race every step against a budget and fall through to the next
  // step on a stall, so ingestion always lands metadata (or an honest
  // readable:false) within seconds and the tool's buttons are never left
  // greyed out waiting on a promise.
  try {
    const bmp = await settleWithin(
      createImageBitmap(file, { imageOrientation: "from-image" }),
      DECODE_BUDGET_MS,
    );
    if (bmp) {
      meta.width = bmp.width;
      meta.height = bmp.height;
      meta.readable = true;
      bmp.close();
      return meta;
    }
  } catch {
    // fall through to the <img> decode
  }
  try {
    const img = document.createElement("img");
    img.src = url;
    await settleWithin(img.decode(), DECODE_BUDGET_MS + 3000);
    if (img.naturalWidth > 0) {
      meta.width = img.naturalWidth;
      meta.height = img.naturalHeight;
      meta.readable = true;
      return meta;
    }
  } catch {
    // fall through to the last, patient try below
  }
  // One last, patient try: a stalled decode often lands late. Past this the
  // photo stays in the set unreadable and the report explains it.
  try {
    const bmp = await settleWithin(createImageBitmap(file), DECODE_LATE_BUDGET_MS);
    if (bmp) {
      meta.width = bmp.width;
      meta.height = bmp.height;
      meta.readable = true;
      bmp.close();
    }
  } catch {
    // stays unreadable; the report explains it
  }
  return meta;
}

/* ---------- the checks ---------- */

export type RuleRow = {
  key: string;
  photoId?: string;
  photoName?: string;
  rule: RuleSpec;
  verdict: Verdict;
  counting: string;
};

const MB = 1024 * 1024;

export function mbOf(bytes: number): string {
  const v = bytes / MB;
  return v >= 10 ? `${Math.round(v)} MB` : `${(Math.round(v * 10) / 10).toFixed(1)} MB`;
}

function dims(meta: PhotoMeta): string {
  return `${meta.width ?? "?"} × ${meta.height ?? "?"} px`;
}

function longest(meta: PhotoMeta): number | null {
  return meta.width != null && meta.height != null ? Math.max(meta.width, meta.height) : null;
}

function orientation(meta: PhotoMeta): "landscape" | "portrait" | "square" | "unknown" {
  if (meta.width == null || meta.height == null) return "unknown";
  if (meta.width > meta.height) return "landscape";
  if (meta.width < meta.height) return "portrait";
  return "square";
}

function rowFor(rule: RuleSpec, m: PhotoMeta, verdict: Verdict, counting: string): RuleRow {
  return { key: `${rule.id}:${m.id}`, photoId: m.id, photoName: m.name, rule, verdict, counting };
}

function listingRow(rule: RuleSpec, verdict: Verdict, counting: string): RuleRow {
  return { key: rule.id, rule, verdict, counting };
}

/** Every published rule of the preset plus the site's own guidance floor. */
export function rulesFor(preset: PlatformPreset): RuleSpec[] {
  return [...preset.tech, ...GUIDANCE];
}

/** The pixel size a resized copy should reach for this preset: the
 * platform's own minimum when it publishes one (eBay 500), its
 * recommendation when it prefers one, otherwise the site's
 * guidance floor (800). */
export function resizeTargetFor(preset: PlatformPreset, photo?: PhotoMeta): number {
  for (const id of ["recommend-pixels", "min-pixels", "advice-min-pixels"]) {
    const rule = preset.tech.find((r) => r.id === id) ?? GUIDANCE.find((r) => r.id === id);
    const value = rule?.params;
    if (value?.recShortestSide && photo?.width && photo.height) {
      const factor = Number(value.recShortestSide) / Math.min(photo.width, photo.height);
      return Math.min(Math.max(photo.width, photo.height), Math.ceil(factor * Math.max(photo.width, photo.height)));
    }
    const key = id === "recommend-pixels" ? "recLongestSide" : "minLongestSide";
    const n = typeof value === "object" && value !== null && key in value ? Number((value as Record<string, number>)[key]) : NaN;
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 800;
}

/** The largest file this marketplace accepts, from its max-file-size rule
 * (hard limits only). Null when the book publishes no cap, so the
 * encoder then picks quality on image grounds alone. */
export function resizeCapFor(preset: PlatformPreset): number | null {
  const rule = preset.tech.find((r) => r.id === "max-file-size");
  if (rule?.severity !== "must") return null;
  const params = rule?.params;
  const n = params && "maxBytes" in params ? Number(params.maxBytes) : NaN;
  return Number.isFinite(n) && n > 0 ? n - (params?.exclusive ? 1 : 0) : null;
}

export type ListingReport = { rows: RuleRow[]; resizeTargetIds: string[] };

/** Run the preset's technical rules over the whole photo set: one row per
 * photo per rule, plus the listing-level rows. A bad photo fails its own
 * rows and never blocks the others. */
export function checkListing(preset: PlatformPreset, photos: PhotoMeta[]): ListingReport {
  const rows: RuleRow[] = [];
  const resizeTargetIds: string[] = [];
  const noteResize = (m: PhotoMeta) => {
    if (!resizeTargetIds.includes(m.id)) resizeTargetIds.push(m.id);
  };

  for (const rule of rulesFor(preset)) {
    const p = rule.params as Record<string, number | string | string[] | boolean>;
    switch (rule.id) {
      case "min-pixels": {
        const min = Number(p.minLongestSide);
        for (const m of photos) {
          const l = longest(m);
          if (l == null) rows.push(rowFor(rule, m, "review", dims(m)));
          else if (l < min) {
            rows.push(rowFor(rule, m, "fail", `${dims(m)} — choose a larger original or retake the photo.`));
          } else rows.push(rowFor(rule, m, "pass", `${dims(m)}`));
        }
        break;
      }
      case "recommend-pixels": {
        const rec = Number(p.recShortestSide ?? p.recLongestSide);
        const square = p.square === true;
        for (const m of photos) {
          const l = longest(m);
          if (l == null) rows.push(rowFor(rule, m, "review", dims(m)));
          else if ((p.recShortestSide ? Math.min(m.width!, m.height!) : l) < rec || (square && orientation(m) !== "square")) {
            rows.push(rowFor(rule, m, "advice", `${dims(m)}${square && orientation(m) !== "square" ? " — not square" : ""} — use a larger original for more detail.`));
            if (square && orientation(m) !== "square") noteResize(m);
          } else rows.push(rowFor(rule, m, "pass", `${dims(m)}`));
        }
        break;
      }
      case "advice-min-pixels": {
        const min = Number(p.minLongestSide);
        for (const m of photos) {
          const l = longest(m);
          if (l == null) continue;
          if (l < min) {
            rows.push(rowFor(rule, m, "advice", `${dims(m)} — choose a larger original or retake the photo.`));
          } else rows.push(rowFor(rule, m, "pass", `${dims(m)}`));
        }
        break;
      }
      case "max-pixels": {
        const maxSide = Number(p.maxLongestSide);
        const maxMp = Number(p.maxMegapixels);
        for (const m of photos) {
          if (m.width == null || m.height == null) { rows.push(rowFor(rule, m, "review", "Cannot read dimensions")); continue; }
          const mp = (m.width * m.height) / 1e6;
          const over = mp > maxMp;
          if (!over && Math.max(m.width, m.height) > maxSide) {
            rows.push(rowFor(rule, m, "review", "Over 5000 px on one side. Confirm your upload path."));
            continue;
          }
          rows.push(rowFor(rule, m, over ? "fail" : "pass", `${dims(m)} — ${Math.round(mp * 10) / 10} MP`));
        }
        break;
      }
      case "formats": {
        const allowed = ((p.allowed as string[]) ?? []).map((s) => s.toLowerCase());
        for (const m of photos) {
          if (!m.readable || m.format === "Unknown") {
            rows.push(rowFor(rule, m, "review", "Unable to verify this file. Try a readable original."));
            continue;
          }
          const ok = allowed.includes(m.format.toLowerCase());
          rows.push(rowFor(rule, m, ok ? "pass" : "fail", `File format: ${m.format}`));
        }
        break;
      }
      case "max-file-size": {
        const max = Number(p.maxBytes);
        for (const m of photos) {
          const exceeded = p.exclusive ? m.bytes >= max : m.bytes > max;
          const unknown = p.checkUploader && m.bytes > Number(p.exportBytes) && !exceeded;
          const verdict = unknown ? "review" : exceeded ? (rule.severity === "must" ? "fail" : "advice") : "pass";
          rows.push(rowFor(rule, m, verdict, mbOf(m.bytes) + (unknown ? " — select your eBay uploader" : "")));
          if (verdict === "fail") noteResize(m);
        }
        break;
      }
      case "max-count": {
        const max = Number(p.maxPhotos);
        const n = photos.length;
        rows.push(
          listingRow(rule, n > max ? "fail" : "pass", `Counting ${n} photo${n === 1 ? "" : "s"} in the set — up to ${max} allowed`),
        );
        break;
      }
      case "aspect-first": {
        const first = photos[0];
        if (!first) break;
        const o = orientation(first);
        const wanted = (p.orientations as string[]) ?? ["landscape", "square"];
        if (o === "unknown") rows.push(rowFor(rule, first, "review", `First photo is ${dims(first)}`));
        else {
          const small = Math.min(first.width!, first.height!) < Number(p.firstMin);
          const verdict: Verdict = wanted.includes(o) && !small ? "pass" : "advice";
          rows.push(rowFor(rule, first, verdict, `First photo is ${first.width} × ${first.height} (${o})` + (small ? " — below 635 px, which may affect search placement" : "")));
        }
        break;
      }
      case "aspect-cover": {
        const first = photos[0];
        if (!first) break;
        const o = orientation(first);
        if (o === "unknown") rows.push(rowFor(rule, first, "review", `First photo is ${dims(first)}`));
        else {
          const fits = first.width! * Number(p.coverHeight) === first.height! * Number(p.coverWidth);
          rows.push(rowFor(rule, first, fits ? "pass" : "advice", dims(first) + (fits ? " — matches 3:4" : " — edges may be cropped in portrait view")));
        }
        break;
      }
      default:
        break;
    }
  }
  return { rows, resizeTargetIds };
}

export type RowTally = { pass: number; fail: number; review: number; advice: number };

export function tallyRows(rows: RuleRow[]): RowTally {
  const t: RowTally = { pass: 0, fail: 0, review: 0, advice: 0 };
  for (const r of rows) t[r.verdict] += 1;
  return t;
}

/* ---------- the resized export ---------- */

export type ResizeResult = { url: string; name: string; width: number; height: number; bytes: number; mime: string };

/** Draw a compliant copy of the photo in the browser: the longest side
 * scaled to the preset's target, aspect kept. Returns the drawn canvas. */
async function renderResized(
  meta: PhotoMeta,
  target: number,
  square = false,
): Promise<{ canvas: HTMLCanvasElement; w: number; h: number }> {
  if (meta.width == null || meta.height == null) throw new Error("unreadable");
  const l = Math.max(meta.width, meta.height);
  const scale = Math.min(1, target / l);
  const w = Math.max(1, Math.round((meta.width as number) * scale));
  const h = Math.max(1, Math.round((meta.height as number) * scale));
  const img = document.createElement("img");
  img.src = meta.url;
  // A decode can stall and never settle in a fresh or headless context; race
  // it against the same budget ingestion uses so a stall lands as an explicit
  // error (the tool's error message) instead of a busy state that never ends.
  await settleWithin(img.decode(), DECODE_BUDGET_MS + 3000);
  if (img.naturalWidth === 0) throw new Error("decode-stalled");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-canvas");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (square) {
    // A square copy (Shopify's 2048 x 2048 recommendation): the photo keeps
    // its aspect ratio, longest side = target, centred on a white square
    // canvas — nothing is cropped away.
    canvas.width = target;
    canvas.height = target;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(img, Math.round((target - w) / 2), Math.round((target - h) / 2), w, h);
    return { canvas, w: target, h: target };
  }
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, w, h };
}

function encodeResizedSync(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  mime: "image/png" | "image/jpeg",
  base: string,
  target: number,
  quality?: number,
): ResizeResult {
  // Encode synchronously. canvas.toBlob delivers through a callback that can
  // silently never fire in fresh/headless browser contexts, which used to
  // leave the resize stuck with no result and no download; toDataURL returns
  // the encoded image on the spot and the href holds the encoded file itself
  // (a sync data URL, MIME included), so the download anchors exist, are
  // recognisable as PNG/JPEG, and work the moment the result renders.
  const marker = `data:${mime};base64,`;
  const dataUrl = canvas.toDataURL(mime, mime === "image/jpeg" ? (quality ?? 0.92) : undefined);
  if (!dataUrl.startsWith(marker)) throw new Error("no-data-url");
  const base64 = dataUrl.slice(marker.length);
  const pad = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return {
    url: dataUrl,
    name: `${base}-${target}px.${mime === "image/png" ? "png" : "jpg"}`,
    width: w,
    height: h,
    bytes: Math.max(0, Math.floor((base64.length * 3) / 4) - pad),
    mime,
  };
}

/** JPEG qualities tried in order until the file meets the marketplace's size
 * cap; 0.3 is the floor before pixels are given up. */
const JPEG_QUALITIES = [0.92, 0.85, 0.78, 0.7, 0.62, 0.55, 0.48, 0.42, 0.36, 0.3];

function drawShrunk(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return canvas;
}

/** The JPEG copy at the best quality that fits the preset's size cap: quality
 * steps down first (a re-encode of the same pixels), then — only when even the
 * floor quality is still over the cap — the pixels step down in 15% moves.
 * Reports what it actually made, so the result row never claims a resize or a
 * size that did not happen. */
function encodeJpegWithinCap(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  base: string,
  target: number,
  capBytes: number | null,
): ResizeResult {
  let current = canvas;
  let cw = w;
  let ch = h;
  let best: ResizeResult | null = null;
  for (let round = 0; round < 8; round++) {
    for (const quality of JPEG_QUALITIES) {
      const out = encodeResizedSync(current, cw, ch, "image/jpeg", base, target, quality);
      if (capBytes == null || out.bytes <= capBytes) return out;
      if (!best || out.bytes < best.bytes) best = out;
    }
    const nextW = Math.round(cw * 0.85);
    const nextH = Math.round(ch * 0.85);
    if (nextW === cw || nextH === ch || Math.max(nextW, nextH) < 400) break;
    const shrunk = drawShrunk(current, nextW, nextH);
    if (!shrunk) break;
    current = shrunk;
    cw = nextW;
    ch = nextH;
  }
  return best as ResizeResult;
}

/** The resize in one pass: the copy in the input's own format (PNG kept as
 * PNG, others JPEG at a quality that meets the marketplace's size cap) and the
 * always-PNG copy at the target dimensions, both encoded synchronously from
 * the same canvas so both download anchors exist the moment the result
 * renders. Throws when the pipeline genuinely cannot deliver either file. */
export async function resizePhotoWithPng(
  meta: PhotoMeta,
  target: number,
  capBytes?: number | null,
  square = false,
): Promise<{ result: ResizeResult; png: ResizeResult }> {
  const { canvas, w, h } = await renderResized(meta, target, square);
  const base = meta.name.replace(/\.[^.]+$/, "") || "photo";
  const png = encodeResizedSync(canvas, w, h, "image/png", base, target);
  const result =
    meta.format === "PNG" ? png : encodeJpegWithinCap(canvas, w, h, base, target, capBytes ?? null);
  return { result, png };
}
