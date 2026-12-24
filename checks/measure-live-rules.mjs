// The deployed requirements pages must still state the rulebook's verified
// facts, and the deployed home must carry the tool's verb. This is the
// copy↔rulebook drift check against the live origin, not the build tree.
const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL not set");
  process.exit(2);
}

import { readFileSync } from "node:fs";
const book = JSON.parse(readFileSync("lib/marketplace-rules.json", "utf8"));
const MB = 1024 * 1024;
const fmtPx = (n) => (n >= 1000 ? n.toLocaleString("en-US") : String(n));

const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

let allOk = true;
const check = (name, okFlag, value, detail) => {
  allOk = allOk && okFlag;
  console.log(`MEASURE ${JSON.stringify({ name, ok: !!okFlag, value, unit: "live", detail })}`);
};

async function liveText(route) {
  const res = await fetch(`${BASE}${route}`, { redirect: "follow" });
  if (!res.ok) return { status: res.status, text: "" };
  return { status: res.status, text: strip(await res.text()) };
}

for (const p of book.platforms) {
  if (!["ebay", "etsy", "poshmark", "facebook"].includes(p.id)) continue;
  const slug = p.id === "facebook" ? "facebook-marketplace" : p.id;
  const { status, text } = await liveText(`/photo-requirements/${slug}/`);
  check(`${p.id} live page 200`, status === 200, status, `/photo-requirements/${slug}/`);
  if (status !== 200) continue;
  for (const rule of p.tech) {
    const v = rule.params ?? {};
    if (rule.id === "min-pixels" || rule.id === "advice-min-pixels") {
      const n = fmtPx(Number(v.minLongestSide));
      check(`${p.id} live states min px`, text.includes(n) || text.includes(String(v.minLongestSide)), n, rule.label);
    }
    if (rule.id === "recommend-pixels") {
      const n = fmtPx(Number(v.recShortestSide ?? v.recLongestSide));
      check(`${p.id} live states rec px`, text.includes(n) || text.includes(String(v.recShortestSide ?? v.recLongestSide)), n, rule.label);
    }
    if (rule.id === "max-file-size") {
      const mb = (Number(v.maxBytes) / MB).toFixed(0);
      check(`${p.id} live states MB cap`, new RegExp(`${mb}\\s?MB`).test(text), `${mb} MB`, rule.label);
    }
    if (rule.id === "max-count") {
      check(`${p.id} live states photo cap`, text.includes(String(v.maxPhotos)), String(v.maxPhotos), rule.label);
    }
  }
  check(`${p.id} live shows verified date`, /verif/i.test(text), book.compiledOn, "verified wording present");
}

const home = await liveText("/");
check("home live 200", home.status === 200, home.status, "/");
check("home live carries the checker verb", /Check my listing photos/.test(home.text) || /Check photos/.test(home.text), "Check my listing photos", "primary button copy");
check("home live names the tool", /Marketplace Listing Photo Checker/i.test(home.text), "h1", "h1");

const pricing = await liveText("/pricing/");
check("pricing live 200", pricing.status === 200, pricing.status, "/pricing/");
check("pricing live carries contract price", /\$9/.test(pricing.text), "$9", "Pro monthly");

process.exit(allOk ? 0 : 1);
