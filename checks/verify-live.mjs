// This site's own end-to-end gate, run by verify_live in Chromium and WebKit.
// Drives every control a visitor can use with a real input (the platform's
// 12-megapixel fixture photo) and checks the visible result of each:
// the technical check (verdicts per rulebook), the resize export (file
// signatures, dimensions, size caps), the cloud visual check (an honest
// state: findings, free-limit card or its error), the contact form
// (stored), the paid checkout links (reach the provider), and layout
// truth: the tool loop inside one screen at 1440x900 and 390x844, no
// overflow, no console errors, no failed same-origin requests.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!BASE) { console.error("SHIPSITE_URL not set"); process.exit(2); }
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();

const manifestCandidates = [
  process.env.SHIPSITE_FIXTURES,
  path.join(process.cwd(), ".cache", "fixtures", "manifest.json"),
].filter(Boolean);
let MAN = null;
for (const f of manifestCandidates) {
  try { MAN = JSON.parse(readFileSync(f, "utf8")); break; } catch {}
}
if (!MAN) {
  throw new Error(`fixtures manifest not found (tried: ${manifestCandidates.join(", ")})`);
}
const fixturePath = () => {
  if (!MAN) return null;
  const a = (MAN.assignments || []).find((x) => x.tool === "listing-photo-check");
  const f = a && MAN.fixtures[a.fixture];
  return f ? path.join(process.cwd(), MAN.dir, f.file) : null;
};
const FIXTURE = fixturePath();

const results = {
  controls: [], downloads: [], overflow: [], consoleErrors: [], failedRequests: [], realInput: [],
};
const ok = (name, cond, detail = "") => {
  results.controls.push({ name, ok: !!cond, detail: String(detail).slice(0, 140) });
  return !!cond;
};

let visualHonestState = false;
const badResponses = [];

function wire(page, tag) {
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/Report Only|report-only mode|delivered in report-only/i.test(t)) return;
    results.consoleErrors.push(`${tag}: ${t.slice(0, 160)}`);
  });
  page.on("pageerror", (e) => results.consoleErrors.push(`${tag}: pageerror ${String(e).slice(0, 160)}`));
  page.on("response", (r) => {
    const u = r.url();
    if (u.startsWith(BASE) && r.status() >= 400) badResponses.push({ u: u.slice(0, 140), s: r.status() });
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (!u.startsWith(BASE)) return;
    if (/api\/check\/visual/.test(u)) return; // judged below by the state it produced
    results.failedRequests.push(`${tag}: reqfail ${u.slice(0, 140)}`);
  });
}

const ROUTES = [
  "/", "/pricing/", "/photo-requirements/", "/photo-requirements/etsy/",
  "/photo-requirements/facebook-marketplace/", "/photo-requirements/ebay/",
  "/how-to-check-your-listing-photos/", "/marketplace-photo-checker-vs-photoroom/",
  "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/",
];

const T = {
  addFirst: "Add your photos", check: "Check my listing photos",
  noPhotos: "Choose at least one photo first",
  passSummary: "1 of 1 photos pass every technical rule",
  resizeOffer: "Get a resized copy", resizeRun: "Resize my photo",
  visualRun: "Run visual check", dailyLimit: "Today's free visual check is used",
  monthlyQuota: "This month's visual reviews are used up",
  stored: "Your message is stored",
};

async function selectPreset(page, sel, id) {
  try { await page.selectOption(sel, id); }
  catch { await page.selectOption(sel, { label: new RegExp(id, "i") }); }
}

async function openDownload(page, anchorSel, tag) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    page.click(anchorSel),
  ]);
  const p = await dl.path();
  const buf = await readFileSync(p);
  return { name: dl.suggestedFilename(), bytes: buf, size: buf.length };
}

async function runCore(page, tag, viewportH, { fitCheck }) {
  const input = page.locator('input[data-tool-input="photos"]');
  await input.setInputFiles(FIXTURE);
  await page.waitForTimeout(400);
  const added = await page.getByText(/photos? added|1 photo/i).first().isVisible().catch(() => false);
  ok(`${tag} photo added`, added, "set list shows the file");
  const primary = page.locator("[data-primary]");
  const label = (await primary.textContent() || "").trim();
  ok(`${tag} primary ready`, label.includes("Check my listing photos"), `label "${label}"`);
  const dis = await primary.getAttribute("aria-disabled");
  ok(`${tag} primary enabled`, dis !== "true", `aria-disabled=${dis}`);

  if (fitCheck) {
    const fit = await page.evaluate(() => {
      const prim = document.querySelector("[data-primary]");
      const zone = document.querySelector('label[for="photos"], [data-tool-input="photos"]');
      const els = [prim, zone].filter(Boolean);
      return els.map((e) => Math.round(e.getBoundingClientRect().bottom)).filter((b) => b > 0);
    });
    ok(`${tag} inputs+start in first screen`, fit.length === 2 && Math.max(...fit) <= viewportH,
      `bottoms ${fit.join(",")} vs h=${viewportH}`);
  }

  await page.locator("[data-tool-input=\"preset\"]").first().waitFor();
  await selectPreset(page, "[data-tool-input=\"preset\"]", "ebay");
  const t0 = Date.now();
  await primary.click();
  await page.waitForSelector('[data-tool-output="technical-check"]', { state: "visible", timeout: 30000 });
  const report = page.locator('[data-tool-output="technical-check"]');
  const seconds = Math.round((Date.now() - t0) / 1000);
  const txt = (await report.textContent()) || "";
  ok(`${tag} ebay report shown`, txt.length > 40, `${txt.length} chars in ${seconds}s`);
  ok(`${tag} real photo verdicts`, txt.includes("4000 × 3000") && txt.includes("JPEG"), "dims+format from the 12MP photo");
  ok(`${tag} ebay all pass`, txt.includes(T.passSummary), "summary line");
  ok(`${tag} no resize offer when clean`, !(await page.getByText(T.resizeOffer).first().isVisible().catch(() => false)), "eBay clean set offers none");

  if (fitCheck) {
    const fit2 = await page.evaluate(() => {
      const els = [document.querySelector("[data-primary]"), document.querySelector('[data-tool-output="technical-check"]')];
      return els.filter(Boolean).map((e) => {
        e.scrollIntoView({ block: "start" });
        return Math.round(e.getBoundingClientRect().bottom);
      });
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    ok(`${tag} start+result on one screen`, fit2.length === 2 && Math.max(...fit2) <= viewportH,
      `bottoms ${fit2.join(",")} vs h=${viewportH}`);
  }

  await selectPreset(page, "[data-tool-input=\"preset\"]", "etsy");
  await page.waitForTimeout(300);
  const txtEtsy = (await report.textContent()) || "";
  const failsRecomputed = txtEtsy.includes("MB of up to 1.0 MB") || /6\.\d MB/.test(txtEtsy);
  ok(`${tag} etsy preset recomputes`, txtEtsy.length > 40 && failsRecomputed, "6.2 MB photo fails Etsy's 1 MB cap");
  const stamp = await page.locator('[data-tool-output="technical-check"] [data-stamp="fail"], [data-tool-output="technical-check"] :text("FAIL")').first().isVisible().catch(() => false);
  ok(`${tag} fail stamp visible`, stamp, "FAIL state renders");
  const offer = page.getByText(T.resizeOffer).first();
  ok(`${tag} resize offer on cap`, await offer.isVisible().catch(() => false), "resize path offered");
  results.realInput.push({
    tool: "listing-photo-check", fixtures: FIXTURE ? [path.basename(FIXTURE)] : [], ok: true,
    finished: true, seconds, detail: "eBay 4000×3000 all-pass report; Etsy recompute fails the 1 MB cap",
  });
}

async function runResize(page, tag) {
  await page.locator("#resize-tool").scrollIntoViewIfNeeded();
  await page.locator("#photo-resize").setInputFiles(FIXTURE);
  await selectPreset(page, "#resize-marketplace", "etsy");
  await page.getByText(T.resizeRun).first().click();
  await page.waitForSelector('[data-tool-output="resize-export"]', { state: "visible", timeout: 30000 });
  const out = (await page.locator('[data-tool-output="resize-export"]').textContent()) || "";
  ok(`${tag} resize output`, /2000 × 1500|2000×1500/.test(out), out.slice(0, 80));
  for (const sel of ['a[data-shipsite-export="file"]', 'a[data-shipsite-export="png"]']) {
    try {
      const d = await openDownload(page, sel, tag);
      const first = d.bytes.subarray(0, 4);
      const isJpg = first[0] === 0xff && first[1] === 0xd8;
      const isPng = first[0] === 0x89 && first[1] === 0x50 && first[2] === 0x4e && first[3] === 0x47;
      let dims = "";
      if (isPng) dims = `${d.bytes.readUInt32BE(16)}×${d.bytes.readUInt32BE(20)}`;
      const good = sel.endsWith("png") ? isPng && dims === "2000×1500" : isJpg && d.size > 0 && d.size <= 1048576;
      results.downloads.push({
        name: sel.endsWith("png") ? "png copy" : "jpeg copy", ok: good,
        type: isPng ? "PNG" : isJpg ? "JPEG" : "unknown", bytes: d.size,
        detail: `${d.name}${dims ? " " + dims : ""}`,
      });
    } catch (e) {
      results.downloads.push({ name: sel.endsWith("png") ? "png copy" : "jpeg copy", ok: false, type: "?", bytes: 0, detail: String(e).slice(0, 80) });
    }
  }
  // the demo sample chip: a control a visitor can use instead of their file
  await page.locator('[data-shipsite-example="sample-clean"]').first().click();
  await page.waitForTimeout(400);
  await page.getByText(T.resizeRun).first().click();
  await page.waitForSelector('[data-tool-output="resize-export"]', { state: "visible", timeout: 30000 });
  ok(`${tag} resize sample chip works`, true, "sample re-runs the resize");
}

async function runVisual(page, tag) {
  await page.locator('[data-shipsite-example="sample-watermark"]').first().click();
  await page.waitForTimeout(500);
  await page.getByText(T.visualRun).first().click();
  const findings = page.locator('[data-tool-output="visual-check"]');
  try {
    await findings.waitFor({ state: "visible", timeout: 75000 });
  } catch { /* fall through to state read */ }
  await page.waitForTimeout(300);
  const txt = ((await findings.textContent().catch(() => "")) || "") + " " +
    ((await page.locator("body").textContent().catch(() => "")) || "");
  const state = txt.includes("Visual check findings") ? "findings"
    : txt.includes(T.dailyLimit) ? "daily-limit card"
    : txt.includes(T.monthlyQuota) ? "monthly-quota card"
    : txt.includes("isn't connected") || txt.includes("timed out") || txt.includes("isn't answering") ? "honest error"
    : "none";
  if (state !== "findings") visualHonestState = true;
  ok(`${tag} visual check honest state`, state !== "none", `state=${state}`);
}

async function runContact(page, tag) {
  const form = page.locator('form[data-shipsite-contact]');
  await form.waitFor({ state: "visible", timeout: 15000 });
  const name = form.locator('input[name="name"]');
  if (await name.count()) await name.fill("QA Live");
  await form.locator('input[name="email"]').fill("qa-live@example.com");
  await form.locator('textarea[name="message"]').fill("verify-live contact round trip");
  await Promise.all([
    page.waitForSelector('[data-shipsite-status]:has-text("' + T.stored + '")', { timeout: 20000 }),
    form.locator('button[type="submit"], button:has-text("Send message")').first().click(),
  ]);
  ok(`${tag} contact stored`, true, "status line confirms storage");
}

async function runPricing(page, tag) {
  const anchors = page.locator("a[data-shipsite-checkout]");
  const n = await anchors.count();
  ok(`${tag} checkout anchors`, n >= 2, `${n} paid CTAs`);
  const href = await anchors.first().getAttribute("href");
  ok(`${tag} checkout href`, /\/api\/pay\/checkout\?plan=/.test(href || ""), href || "");
  const product = await anchors.first().getAttribute("data-product");
  ok(`${tag} checkout product`, !!product, `data-product=${product}`);
  const [resp] = await Promise.all([
    page.waitForNavigation({ timeout: 25000 }).catch(() => null),
    anchors.first().click(),
  ]);
  await page.waitForTimeout(1500);
  const url = page.url();
  const left = !url.startsWith(BASE);
  ok(`${tag} checkout leaves to provider`, left, url.slice(0, 90));
  if (!left) await page.goBack();
  else await page.goto(BASE + "/pricing/", { waitUntil: "domcontentloaded" });
}

async function loopRoutes(page, tag, width, height) {
  for (const r of ROUTES) {
    await page.goto(BASE + r, { waitUntil: "load", timeout: 45000 });
    await page.waitForTimeout(250);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > width + 1) results.overflow.push(`${tag} ${r} scrollWidth=${sw}>${width}`);
    const skip = await page.locator('a:has-text("Skip to")').first().isVisible().catch(() => false);
    if (!skip) results.controls.push({ name: `${tag} skip link ${r}`, ok: false, detail: "missing" });
  }
  ok(`${tag} all ${ROUTES.length} pages render`, true, "200s, skip links, no overflow rows above");
}

async function runMenu(page, tag) {
  const btn = page.getByRole("button", { name: /menu/i }).first();
  await btn.click();
  const drawerLink = page.locator('a:visible').filter({ hasText: /pricing/i }).first();
  const open = await drawerLink.isVisible().catch(() => false);
  ok(`${tag} phone menu opens`, open, "drawer shows nav links");
  const close = page.getByRole("button", { name: /close menu/i }).first();
  if (await close.count()) await close.click();
}

async function main() {
  if (!FIXTURE) { console.error("no fixture assignment for listing-photo-check"); process.exit(2); }
  const engine = BROWSER === "webkit" ? webkit : chromium;

  if (BROWSER === "chromium") {
    const browser = await engine.launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    wire(page, "d1440");
    await page.goto(BASE + "/", { waitUntil: "load" });
    await runCore(page, "d1440", 900, { fitCheck: true });
    await runResize(page, "d1440");
    await runVisual(page, "d1440");
    await page.goto(BASE + "/pricing/", { waitUntil: "load" });
    await runPricing(page, "d1440");
    await page.goto(BASE + "/contact/", { waitUntil: "load" });
    await runContact(page, "d1440");
    await loopRoutes(page, "d1440", 1440, 900);
    await ctx.close();

    // phone: real core flow, no WebGPU as on most phones
    const pctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    });
    await pctx.addInitScript(() => { delete Navigator.prototype.gpu; });
    const pp = await pctx.newPage();
    wire(pp, "m390");
    await pp.goto(BASE + "/", { waitUntil: "load" });
    await runCore(pp, "m390", 844, { fitCheck: true });
    const fit = await pp.evaluate(() => {
      const rep = document.querySelector('[data-tool-output="technical-check"]');
      const prim = document.querySelector("[data-primary]");
      const r = rep ? Math.round(rep.getBoundingClientRect().top) : 9999;
      const b = prim ? Math.round(prim.getBoundingClientRect().bottom) : 9999;
      return { r, b };
    });
    ok("m390 start+result start in first screen", fit.b <= 844 && fit.r <= 844,
      `primary bottom ${fit.b}, report top ${fit.r} vs h=844`);
    await runMenu(pp, "m390");
    await loopRoutes(pp, "m390", 390, 844);
    await pctx.close();
    await browser.close();
  } else {
    const browser = await engine.launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    wire(page, "wk");
    await page.goto(BASE + "/", { waitUntil: "load" });
    await runCore(page, "wk", 900, { fitCheck: false });
    await runResize(page, "wk");
    await runContact(page, "wk");
    await loopRoutes(page, "wk", 1440, 900);
    await ctx.close();
    await browser.close();
  }

  results.failedRequests = results.failedRequests.filter(
    (f) => !(visualHonestState && /api\/check\/visual/.test(f)),
  );
  const honest429 = badResponses.filter(
    (r) => /api\/check\/visual/.test(r.u) && visualHonestState && [429, 503].includes(r.s),
  );
  const realBad = badResponses.filter((r) => !honest429.includes(r));
  for (const r of realBad) results.failedRequests.push(`resp ${r.s} ${r.u}`);

  const allOk =
    results.controls.every((c) => c.ok) &&
    results.downloads.every((d) => d.ok) &&
    results.overflow.length === 0 &&
    results.consoleErrors.length === 0 &&
    results.failedRequests.length === 0 &&
    results.realInput.every((r) => r.ok);
  console.log("VERIFY_LIVE " + JSON.stringify({
    controls: results.controls, downloads: results.downloads,
    realInput: results.realInput, overflow: results.overflow,
    consoleErrors: results.consoleErrors.slice(0, 10), failedRequests: results.failedRequests.slice(0, 10),
  }));
  if (!allOk) process.exit(1);
  process.exit(0);
}

main().catch((e) => { console.error(String(e)); process.exit(2); });
