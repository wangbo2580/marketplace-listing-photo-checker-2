// Offline regression test. No Cloudflare bindings, real sign-in, payment or model call.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash, generateKeyPairSync } from "node:crypto";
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
  for (const options of [{}, { headers }, { headers: { Accept: "text/html" } }]) {
    const res = await req("pay/checkout?plan=" + id, options);
    assert.equal(res.status, 409);
    assert.equal(res.headers.has("location"), false);
    assert.match(await res.text(), /checkout link is inactive/);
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
  assert.equal(res.headers.get("location"), path === "pay/return" ? "/batch/#return" : "/pricing/");
}
assert.equal((await req("pay/cancel", { method: "POST", headers })).status, 409);
assert.equal((await req("alerts", { headers })).status, 404);
// No external network. Exercise the handler after the provider signature boundary.
import {startCheckout, access, settleVerified, canSell} from "../backend/batch-pass.mjs";
const origin = "https://marketplacelistingphotochecker.com";
const storeId = "STO_6cPyZRaaJhNK5U79b8sD5e";
const product = plans.batchPass.productId;
const env = {DB,NEXT_PUBLIC_SITE_URL:origin,WAFFO_STORE_ID:storeId,SHIPSITE_ENVIRONMENT:"production",
  GOOGLE_CLIENT_ID:"offline",GOOGLE_CLIENT_SECRET:"offline",PAYMENT_MERCHANT_ID:"MER_"+"0".repeat(22),PAYMENT_PRIVATE_KEY:"offline"};
assert.equal(canSell(env),true);
assert.equal(canSell({...env,SHIPSITE_ENVIRONMENT:"preview"}),false);
assert.equal(canSell({...env,WAFFO_STORE_ID:"other"}),false);
const post = (path,extra,body) => worker.fetch(new Request(origin+"/api/"+path,
  {method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded",...extra},body}),env,{});
assert.equal((await post("pay/webhook",{},"{}")).status,401);
assert.equal((await post("pay/webhook",{"X-Waffo-Signature":"invalid"},"{}")).status,401);
assert.equal((await post("pay/checkout",{Origin:"https://example.test"},"plan=batch-pass")).status,403);
assert.equal((await post("batch/authorize",headers)).status,403);
const owner = createHash("sha256").update("prj_440e01ea-f02:test").digest("hex");
const now=Date.now();
const expected="https://pancake.waffo.ai/checkout/example#token=offline";
let input;
const client = {checkout:{authenticated:{create: async (data,options)=>{
  input=data;
  assert.equal(data.productId,product);
  assert.equal(data.orderMerchantExternalId,options.idempotencyKey);
  assert.equal(data.allowPromotionCodes,false);
  return {sessionId:"mock-"+options.idempotencyKey,checkoutUrl:expected,expiresAt:new Date(now+1800000).toISOString()};
}}}};
const checkout = id => startCheckout(DB,id,product,client,now);
assert.equal(await checkout(owner),expected);
const ref=input.orderMerchantExternalId;
assert.equal(await checkout(owner),expected);
assert.equal(input.orderMerchantExternalId,ref);
assert.equal((await access(DB,owner)).active,false);
const event={eventId:"e1",eventType:"order.completed",timestamp:new Date(now).toISOString(),storeId,mode:"prod",data:{
  currency:"USD",orderId:"order-1",orderMerchantExternalId:ref,orderMetadata:input.metadata,
  merchantProvidedBuyerIdentity:owner,chargedAmount:"3.99",orderStatus:"completed",paymentDate:new Date(now).toISOString(),
  listPrice:{subtotal:"3.99",taxAmount:"0.00",total:"3.99"}
}};
const settle=(changes={},data={})=>settleVerified(DB,{...event,...changes,data:{...event.data,...data}},product,now);
assert.equal(await settle({mode:"test"}),403);
assert.equal(await settle({storeId:"other"}),403);
for(const fields of [{currency:"CAD"},{chargedAmount:"0.01"},{productId:"another"},{merchantProvidedBuyerIdentity:"other"},{orderMetadata:{}},{orderStatus:"pending"}])
  assert.ok(await settle({},fields)>=400);
assert.equal((await access(DB,owner)).active,false);
assert.equal(await settle(),200);
assert.equal(await settle(),200);
assert.equal(await settle({eventId:"e2"}),200);
assert.equal((await post("batch/authorize",headers)).status,200);
assert.equal((await post("batch/authorize",{})).status,403);
assert.equal((await access(DB,"other")).active,false);
const expiry=now+168*3600000;
assert.equal((await access(DB,owner,expiry-1)).active,true);
assert.equal((await access(DB,owner,expiry)).active,false);
assert.equal(await checkout(owner),null);
const refund={eventId:"refund-1",eventType:"refund.succeeded"};
assert.equal(await settle(refund),200);
assert.equal(await settle(refund),200);
assert.equal(await settle({eventId:"e3"}),200);
assert.equal((await post("batch/authorize",headers)).status,403);
assert.equal(db.prepare("SELECT count(*) n FROM shipsite_events WHERE name='checkout_completed'").get().n,1);
await checkout("other");
const later={orderId:"order-2",orderMetadata:input.metadata,orderMerchantExternalId:input.orderMerchantExternalId,merchantProvidedBuyerIdentity:"other"};
assert.equal(await settle({...refund,eventId:"refund-2"},later),200);
assert.equal(await settle({eventId:"late"},later),200);
assert.equal((await access(DB,"other")).active,false);
assert.equal(db.prepare("SELECT count(*) n FROM shipsite_events WHERE name='checkout_completed'").get().n,1);
// Use the real SDK with a disposable key and an in-memory provider transport.
env.PAYMENT_PRIVATE_KEY=generateKeyPairSync("rsa",{modulusLength:2048}).privateKey.export({format:"pem",type:"pkcs8"});
let requestCount=0;
globalThis.fetch=async (url,opts)=>{
  const body=JSON.parse(opts.body);
  assert.ok(opts.headers["X-Signature"]);
  requestCount++;
  if(url.endsWith("/graphql")) {
    assert.equal(body.variables.id,product);
    return Response.json({data:{onetimeProduct:{id:product,prices:[{currency:"USD",priceInfo:{amount:"3.99"}}]}}});
  }
  assert.equal(body.productId,product);
  if(url.endsWith("/issue-session-token")){
    assert.equal(body.buyerIdentity,owner);
    return Response.json({data:{token:"offline"}});
  }
  assert.ok(url.endsWith("/checkout/create-session"));
  assert.equal(body.metadata.batchOrder,opts.headers["X-Idempotency-Key"]);
  assert.equal(body.metadata.batchProduct,product);
  return Response.json({data:{sessionId:"sdk",checkoutUrl:expected.split("#")[0],expiresAt:new Date(now+1800000).toISOString()}});
};
assert.equal((await post("pay/checkout",{},"plan=batch-pass")).status,401);
assert.equal((await post("pay/checkout",headers,"plan=studio")).status,409);
const redirect=await post("pay/checkout",headers,"plan=batch-pass");
assert.equal(redirect.status,303);
assert.equal(redirect.headers.get("location"),expected);
assert.match(redirect.headers.get("cache-control"),/no-store/);
assert.equal(requestCount,3);
db.close();
console.log("Offline checks passed: free quotas, stale links, account isolation, idempotency, 168h expiry, invalid receipts, refund and replay.");
