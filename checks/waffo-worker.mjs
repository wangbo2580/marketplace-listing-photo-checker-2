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
assert.deepEqual(plan.plans.map(p => p.tier), ["free"]);
assert.equal(plan.plans[0].visual_checks_per_month, plans.monthly.free);
assert.deepEqual((await (await req("pay/status")).json()).products, {});
db.prepare("INSERT INTO shipsite_sessions VALUES (?,?,?,?,?)")
  .run("local", createHash("sha256").update("offline").digest("hex"), "test", "test@example.test", "2099-01-01");
db.exec("INSERT INTO accounts (google_sub,email,tier,created_at) VALUES ('test','test@example.test','free','2026-01-01')");
for (const id of ["pro", "studio", "pro-annual", "studio-annual", "batch-pass"]) {
  for (const options of [{}, { headers }]) {
    const res = await req("pay/checkout?plan=" + id, options);
    assert.equal(res.status, 409);
    assert.equal(res.headers.has("location"), false);
    assert.match(await res.text(), /unavailable for purchase/);
  }
  // A browser navigation is sent back to the plans, where the page shows a plain notice.
  for (const nav of [{ headers: { Accept: "text/html" } }, { headers: { "Sec-Fetch-Mode": "navigate" } }]) {
    const res = await req("pay/checkout?plan=" + id, nav);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/pricing/?checkout=unavailable&plan=" + id);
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
// Stale rows from historical migrations cannot re-enable a plan or raise limits.
db.exec("UPDATE accounts SET tier='studio'");
db.exec("INSERT OR IGNORE INTO plans(tier,name,visual_checks_per_month) VALUES ('studio','Studio',500)");
const signed = await (await req("pay/plan", { headers })).json();
assert.deepEqual(signed.plans, plan.plans);
assert.equal(signed.tier, "free");
assert.equal(signed.visual_checks.remaining, 0);
assert.equal((await check(headers)).status, 429);
for (const path of ["pay/portal", "pay/return"]) {
  const res = await req(path, { headers });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/pricing/");
}
assert.equal((await req("pay/cancel", { method: "POST", headers })).status, 409);
assert.equal((await req("alerts", { headers })).status, 404);
db.close();
console.log("Offline Worker checks passed: no new orders, guest and account limits, retired plan links and stale database rows.");
