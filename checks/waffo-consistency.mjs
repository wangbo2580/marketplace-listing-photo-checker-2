// Run after the production build. EXPECT_VERSION also checks live, read-only public responses.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import site from "../lib/site-config.json" with { type: "json" };
import plans from "../lib/review-plans.json" with { type: "json" };

const version = process.env.EXPECT_VERSION;
const read = async path => {
  if (!version) return readFileSync("dist" + path + (path.endsWith("/") ? "index.html" : ""), "utf8");
  const response = await fetch("https://" + site.domain + path, {
    redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "User-Agent": "ListingPhotoReleaseCheck/1.0" },
  });
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get("x-shipsite-worker-version"), version, path);
  return response.text();
};
const old = /coming soon|visual checks arrive|visual checks without an account.{0,4}0 a day|paid cloud review|review or studio|(?:60|200) cloud (?:photo|visual)|sold on the paid|upgrade to pro|start studio|batch-review report|\/api\/pay\/checkout\?|data-shipsite-checkout|\$9\.99/i;
function audit(raw, path) {
  const hit = raw.match(old);
  assert.ok(!hit, path + " stale content " + hit?.[0]);
}
function contains(text, path, words) {
  for (const word of words) assert.ok(text.includes(word), path + " missing " + word);
}
assert.equal(site.publicSalesAllowed, false);
assert.equal(plans.salesOpen, false);
assert.deepEqual(plans.batchPass, { priceUsd: 3.99, hours: 168, available: false, autoRenews: false });
const guest = "Guests get " + plans.guestDaily + " free cloud visual check per day";
const free = "A free account gets " + plans.monthly.free + " per month";
for (const { path } of site.routes) {
  const raw = await read(path);
  audit(raw, path);
  if (!version) audit(await read(path + "index.txt"), path + " RSC");
  const html = raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const plain = part => part.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  const main = plain(html.split("<footer")[0]);
  contains(html, path, ['href="mailto:hello@marketplacelistingphotochecker.com"', ...["terms","privacy","refund","pricing","contact"].map(x => 'href="/' + x + '/"')]);
  contains(plain(html), path, [guest, free, "New purchases are closed"]);
  if (["/", "/photo-requirements/ebay/", "/how-to-check-your-listing-photos/", "/privacy/", "/terms/", "/refund/"].includes(path)) {
    contains(main, path, [guest, free, "New paid subscriptions are closed"]);
    if (path !== "/refund/") contains(main, path, ["Run visual check"]);
  }
  if (["/pricing/", "/terms/", "/refund/"].includes(path)) {
    contains(main, path, ["Batch Pass", "in development", "unavailable for purchase", "$3.99", "168 hours", "no automatic renewal", "existing subscribers only", "Manage plan"]);
  }
  if (["/pricing/", "/terms/"].includes(path)) {
    for (const tier of ["pro", "studio"]) {
      const price = plans.usd[tier];
      contains(main, path, ["$" + price.monthly + " per month", "$" + price.yearly + " per year", String(plans.monthly[tier])]);
      assert.ok(/renews? automatically/.test(main), path);
    }
  }
  if (path === "/pricing/") contains(html, path, ['href="/api/pay/portal"', 'data-plan="free"', 'data-plan="batch-pass"']);
  if (path === "/terms/") contains(main, path, ["User liability for breach of contract", "Account handling, suspension and closure", "How to challenge a decision"]);
}
for (const path of ["/llms.txt", "/llms-full.txt"]) audit(await read(path), path);
if (version) {
  const plan = JSON.parse(await read("/api/pay/plan"));
  assert.equal(plan.sales_open, false);
  assert.deepEqual(plan.batch_pass, plans.batchPass);
  assert.equal(plan.anonymous_daily_allowance, plans.guestDaily);
  for (const row of plan.plans) {
    const tier = row.tier.replace("-annual", "");
    assert.equal(row.visual_checks_per_month, plans.monthly[tier]);
    if (tier === "free") continue;
    assert.equal(row.availability, "existing_subscribers_only");
    assert.equal(row.monthly_usd, plans.usd[tier].monthly);
    assert.equal(row.annual_usd, plans.usd[tier].yearly);
  }
}
console.log(site.routes.length + " pages verified, including review pages, legal links, legacy terms and machine-readable copy.");
