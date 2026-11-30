#!/usr/bin/env node
// One-time payment setup in the owner's Waffo account (TEST environment):
// four subscription products (Pro/Studio x monthly/yearly), the "Pro first
// month $4" coupon, and the preview webhook endpoint. The store already
// exists — its id is recorded in wrangler.toml (WAFFO_STORE_ID).
// Run:
//   PAYMENT_TEST_MERCHANT_ID=... PAYMENT_TEST_PRIVATE_KEY=... \
//   WEBHOOK_URL=https://<preview-worker>.workers.dev/api/pay/webhook \
//   SITE_URL=https://<preview-worker>.workers.dev node scripts/setup-payments.mjs
import { WaffoPancake } from "@waffo/pancake-ts";
import { execSync } from "node:child_process";

const merchantId = process.env.PAYMENT_TEST_MERCHANT_ID ?? process.env.PAYMENT_MERCHANT_ID ?? "";
const privateKey = (process.env.PAYMENT_TEST_PRIVATE_KEY ?? process.env.PAYMENT_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
const project = process.env.SHIPSITE_PROJECT_ID ?? "prj_440e01ea-f02";
const webhookUrl = process.env.WEBHOOK_URL ?? "";
const siteUrl = process.env.SITE_URL ?? "https://example.com";
const storeId = process.env.WAFFO_STORE_ID ?? "";
const existingCouponId = process.env.COUPON_ID ?? "";
if (!merchantId || !privateKey) {
  console.error("Missing Waffo test credentials (PAYMENT_TEST_MERCHANT_ID / PAYMENT_TEST_PRIVATE_KEY)");
  process.exit(1);
}
if (!storeId) {
  console.error("Missing WAFFO_STORE_ID — it is recorded in wrangler.toml");
  process.exit(1);
}

const client = new WaffoPancake({ merchantId, privateKey });

// The SDK creates entities fine but its response parser can throw on some
// success bodies; the body (with the new id) is embedded in the error
// message. Accept the id from either place.
function idFrom(source, key) {
  const text = typeof source === "string" ? source : JSON.stringify(source ?? "");
  const start = text.indexOf("{");
  if (start < 0) return null;
  try {
    const parsed = JSON.parse(text.slice(start));
    const candidates = [parsed?.data, parsed?.[key], parsed, ...Object.values(parsed ?? [])];
    for (const c of candidates) if (c && typeof c === "object" && typeof c.id === "string") return c;
  } catch {
    // fall through
  }
  return null;
}
async function createViaSdk(label, key, call) {
  try {
    const body = idFrom(await call(), key);
    if (!body?.id) throw new Error("no id in response");
    console.log(`${label}=${body.id}`);
    return body.id;
  } catch (err) {
    const body = idFrom(err?.message ?? err, key);
    if (body?.id) {
      console.log(`${label}=${body.id} (id read from response body)`);
      return body.id;
    }
    console.error(`${label} FAILED: ${String(err?.message ?? err).slice(0, 400)}`);
    process.exit(1);
  }
}

const TIERS = [
  { tier: "pro", billingPeriod: "monthly", amount: "9.00" },
  { tier: "pro-annual", billingPeriod: "yearly", amount: "90.00" },
  { tier: "studio", billingPeriod: "monthly", amount: "19.00" },
  { tier: "studio-annual", billingPeriod: "yearly", amount: "190.00" },
];
const productIds = {};
for (const t of TIERS) {
  productIds[t.tier] = await createViaSdk(`PRODUCT ${t.tier}`, "product", () =>
    client.subscriptionProducts.create({
      storeId,
      name: `Listing Checker ${t.tier} (${t.billingPeriod})`,
      description: `Marketplace Listing Photo Checker — ${t.tier} plan, billed ${t.billingPeriod}`,
      billingPeriod: t.billingPeriod,
      prices: { USD: { amount: t.amount, taxIncluded: false, taxCategory: "saas" } },
      successUrl: siteUrl + "/pricing/",
      metadata: { shipsite_project_id: project, shipsite_tier_id: t.tier },
    }),
  );
}

// The first-month intro price, the platform's own way: a once-only $5-off
// coupon on the Pro monthly product. The Worker passes couponId at checkout
// only when our orders table shows this buyer has never completed a purchase,
// so a buyer who cancels does not get the intro price again.
let couponId = existingCouponId;
if (couponId) {
  console.log(`COUPON=${couponId} (reused via COUPON_ID env)`);
} else {
  couponId = await createViaSdk("COUPON", "coupon", () =>
    client.coupons.create({
      storeId,
      name: "Pro first month $4",
      discount: { type: "fixed_amount", amountOff: { USD: "5.00" } },
      duration: "once",
      productIds: [productIds.pro],
    }),
  );
}

const EVENTS = [
  "order.completed",
  "subscription.activated",
  "subscription.payment_succeeded",
  "subscription.renewed",
  "subscription.plan_changed",
  "subscription.canceled",
  "subscription.past_due",
  "refund.succeeded",
  "refund.failed",
];
let webhookNote = "skipped (no WEBHOOK_URL)";
if (webhookUrl) {
  try {
    const raw = await client.webhooks.add({ storeId, channel: "http", url: webhookUrl, events: EVENTS, testMode: true });
    const hook = idFrom(raw, "webhook");
    webhookNote = "registered" + (hook?.id ? ` (${hook.id})` : "");
  } catch (err) {
    const body = idFrom(err?.message ?? err, "webhook");
    webhookNote = body?.id ? `registered (${body.id})` : `verify by hand: ${String(err?.message ?? err).slice(0, 200)}`;
  }
}
console.log("WEBHOOK=" + webhookNote);

const sql = [
  `UPDATE plans SET provider_product_id='${productIds.pro}' WHERE tier='pro';`,
  `UPDATE plans SET provider_product_id='${productIds["pro-annual"]}' WHERE tier='pro-annual';`,
  `UPDATE plans SET provider_product_id='${productIds.studio}' WHERE tier='studio';`,
  `UPDATE plans SET provider_product_id='${productIds["studio-annual"]}' WHERE tier='studio-annual';`,
  couponId ? `UPDATE plans SET provider_coupon_id='${couponId}' WHERE tier='pro';` : "",
]
  .filter(Boolean)
  .join(" ");
execSync(`npx wrangler d1 execute DB --env preview --remote --command ${JSON.stringify(sql)}`, { stdio: "inherit" });
console.log("D1 plans rows updated with provider ids.");
console.log("Store: " + storeId);
console.log("Products: " + JSON.stringify(productIds));
console.log("Coupon: " + couponId);
