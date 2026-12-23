// Offline regression test. No Cloudflare bindings, real sign-in, payment or model call.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import worker from "../worker.mjs";
import plans from "../lib/review-plans.json" with { type: "json" };

const db = new DatabaseSync(":memory:");
const DB = {
  prepare(sql) {
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      first() { return db.prepare(sql).get(...this.args); },
      all() { return { results: db.prepare(sql).all(...this.args) }; },
      run() { return { meta: db.prepare(sql).run(...this.args) }; },
    };
  },
  async batch(items) { return items.map(item => item.run()); },
};
let calls = 0;
const AI = {
  async run() {
    calls++;
    return { response: { text_seen: "none", findings: [
      { rule: "Background", verdict: "pass", note: "Plain background" },
    ] } };
  },
};
globalThis.fetch = () => { throw new Error("No external network in this test"); };
const req = (path, opts) => worker.fetch(new Request("https://example.test/api/" + path, opts), { DB, AI }, {});
const headers = { Cookie: "shipsite_session=offline" };
const plan = await (await req("pay/plan")).json();
assert.equal(plan.sales_open, false);
assert.equal(plan.batch_pass.available, false);
assert.equal(plan.anonymous_daily_allowance, 1);
assert.equal(plan.visual_checks.per_month, 30);
assert.equal(plan.plans.length, 5);
for (const p of plan.plans) {
  const key = p.tier.replace("-annual", "");
  assert.equal(p.visual_checks_per_month, plans.monthly[key]);
  if (key === "free") continue;
  assert.equal(p.availability, "existing_subscribers_only");
  assert.equal(p.monthly_usd, plans.usd[key].monthly);
  assert.equal(p.annual_usd, plans.usd[key].yearly);
}
db.prepare("INSERT INTO shipsite_sessions VALUES (?,?,?,?,?)")
  .run("local", createHash("sha256").update("offline").digest("hex"), "test", "test@example.test", "2099-01-01");
db.exec("INSERT INTO accounts (google_sub,email,tier,created_at) VALUES ('test','test@example.test','free','2026-01-01')");
for (const id of ["pro", "studio", "pro-annual", "studio-annual", "batch-pass"]) {
  for (const options of [{}, { headers }, { headers: { Accept: "text/html" } }]) {
    const res = await req("pay/checkout?plan=" + id, options);
    assert.equal(res.status, 409);
    assert.equal(res.headers.has("location"), false);
    assert.match(await res.text(), /New purchases are closed/);
  }
}
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 0);
const check = (headers) => {
  const body = new FormData();
  body.set("marketplace", "eBay");
  body.set("photo", new Blob([readFileSync("public/images/samples/sample-watermark.jpg")], { type: "image/jpeg" }), "item.jpg");
  return req("check/visual", { method: "POST", headers, body });
};
const visual = await check();
const guest = await visual.json();
assert.equal(visual.status, 200, JSON.stringify(guest));
assert.equal(guest.usage.remaining_today, 0);
const second = await check({ Cookie: visual.headers.get("set-cookie").split(";")[0] });
assert.equal(second.status, 429);
assert.match((await second.json()).detail, /^Daily/);
assert.equal((await (await check(headers)).json()).usage.remaining_today, 29);
db.exec("UPDATE usage_counts SET count=30 WHERE visitor_key='acc:test@example.test' AND scope='visual:allowance'");
const limit = await check(headers);
assert.equal(limit.status, 429);
assert.match((await limit.json()).detail, /^Monthly/);
assert.equal(calls, 2);
for (const [tier, count, price] of [["pro",150,9],["pro-annual",150,90],["studio",500,19],["studio-annual",500,190]]) {
  db.prepare("UPDATE accounts SET tier=?").run(tier.split("-")[0]);
  db.exec("DELETE FROM orders");
  db.prepare("INSERT INTO orders (id,account_email,tier,status,created_at) VALUES ('old','test@example.test',?,'completed','2026-01-01')").run(tier);
  const portal = await (await req("pay/portal", { headers })).json();
  assert.equal(portal.allowance.per_month, count);
  assert.equal(portal.renewal.price_usd, price);
  assert.equal(portal.renewal.period, tier.includes("annual") ? "yearly" : "monthly");
}
db.close();
console.log("Offline Worker checks passed: no new orders, guest and account limits, four legacy billing periods.");
