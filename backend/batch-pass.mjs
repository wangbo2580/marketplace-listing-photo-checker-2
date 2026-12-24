import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";
import catalog from "../lib/review-plans.json" with { type: "json" };

const pass = catalog.batchPass;
const origin = "https://marketplacelistingphotochecker.com";
const storeId = "STO_6cPyZRaaJhNK5U79b8sD5e";
const duration = pass.hours * 3600000;
const price = Math.round(pass.priceUsd * 100);
const windowMs = 30 * 60000;

export const batchSchema = [
  "CREATE TABLE IF NOT EXISTS batch_orders (id TEXT PRIMARY KEY, owner TEXT NOT NULL, product TEXT NOT NULL, created INTEGER NOT NULL, pending_until INTEGER NOT NULL, status TEXT NOT NULL, provider_session TEXT UNIQUE, provider_order TEXT UNIQUE, paid_at INTEGER, expires INTEGER, revoked_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS batch_by_account ON batch_orders(owner, created DESC)",
  "CREATE UNIQUE INDEX IF NOT EXISTS one_pending_batch ON batch_orders(owner) WHERE status='pending'",
  "CREATE TABLE IF NOT EXISTS batch_events (kind TEXT NOT NULL, event_id TEXT NOT NULL, order_id TEXT NOT NULL, received INTEGER NOT NULL, PRIMARY KEY(kind,event_id))",
];

export function canSell(env) {
  return Boolean(catalog.salesOpen && pass.available && !pass.autoRenews && pass.hours === 168 &&
    price === 399 && /^PROD_[a-zA-Z0-9]+$/.test(pass.productId) &&
    env.SHIPSITE_ENVIRONMENT === "production" && env.NEXT_PUBLIC_SITE_URL === origin &&
    env.WAFFO_STORE_ID === storeId && env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY &&
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.DB);
}

export async function access(db, owner, now = Date.now()) {
  if (!owner) return { signedIn: false, active: false };
  const row = await db.prepare("SELECT id,status,expires,pending_until FROM batch_orders WHERE owner=? ORDER BY CASE WHEN status='paid' AND expires>? THEN 0 WHEN status='pending' AND pending_until>? THEN 1 ELSE 2 END,created DESC LIMIT 1")
    .bind(owner,now,now).first();
  const active = row?.status === "paid" && row.expires > now;
  const pending = row?.status === "pending" && row.pending_until > now;
  return {
    signedIn: true, active, pending, expires: active ? row.expires : null,
    status: active ? "active" : pending ? "pending" : row?.status === "revoked" ? "refunded" : row ? "expired" : "free",
    reference: row?.id ?? null,
  };
}

export function clientFor(env) {
  return new WaffoPancake({
    merchantId: env.PAYMENT_MERCHANT_ID,
    privateKey: env.PAYMENT_PRIVATE_KEY.replace(/\\n/g, "\n"),
    environment: "prod",
    fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(14000) }),
  });
}

// Verify the production credential against the one-time catalog, without
// generating a checkout. Coalesce concurrent probes in this Worker isolate.
let cached;
export async function offerReady(env) {
  if (!canSell(env)) return false;
  if (!cached || cached.until <= Date.now()) {
    cached = { until: Date.now() + 120000, probe: checkOffer(env) };
  }
  return cached.probe;
}

async function checkOffer(env) {
  try {
    const response = await clientFor(env).graphql.query({
      query: "query ($id: String!) { onetimeProduct(id: $id) { id prices { currency priceInfo { amount } } } }",
      variables: { id: pass.productId },
    });
    const item = response.data?.onetimeProduct;
    return !response.errors?.length && item?.id === pass.productId &&
      item.prices.some(p => p.currency === "USD" && cents(p.priceInfo?.amount) === price);
  } catch {
    return false;
  }
}

// An OAuth subject is required for recovery. Never link a pass by a buyer-entered email.
export async function startCheckout(db, owner, product, client, now = Date.now()) {
  const id = crypto.randomUUID();
  const insert = db.prepare("INSERT OR IGNORE INTO batch_orders (id,owner,product,created,pending_until,status) SELECT ?,?,?,?,?,'pending' WHERE NOT EXISTS (SELECT 1 FROM batch_orders WHERE owner=? AND status='paid' AND expires>?)")
    .bind(id,owner,product,now,now+windowMs,owner,now);
  await db.batch([
    db.prepare("UPDATE batch_orders SET status='expired' WHERE owner=? AND status='pending' AND pending_until<=?").bind(owner,now),
    insert,
  ]);
  const row = await db.prepare("SELECT id,product,created FROM batch_orders WHERE owner=? AND status='pending'").bind(owner).first();
  if (!row || row.product !== product || (await access(db,owner,now)).active) return null;
  // Reopening checkout reuses the original session, including when the first request timed out.
  const result = await client.checkout.authenticated.create({
    productId: product, currency: "USD", buyerIdentity: owner,
    orderMerchantExternalId: row.id,
    metadata: { batchOrder: row.id, batchProduct: product },
    expiresInSeconds: windowMs / 1000, allowPromotionCodes: false,
    successUrl: origin + "/api/pay/return",
  }, { idempotencyKey: row.id });
  const url = new URL(result.checkoutUrl);
  if (!result.sessionId || url.protocol !== "https:" || !url.hostname.endsWith(".waffo.ai") || url.username || url.password)
    throw new Error("Invalid provider response");
  const expires = Date.parse(result.expiresAt);
  if (!Number.isFinite(expires) || expires <= now) throw new Error("Expired provider response");
  const saved = await db.prepare("UPDATE batch_orders SET provider_session=?,pending_until=? WHERE id=? AND status='pending' AND (provider_session IS NULL OR provider_session=?)")
    .bind(result.sessionId,expires,row.id,result.sessionId).run();
  if (!saved.meta.changes) return null;
  return url.href;
}

function cents(value) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(value))) return null;
  return Math.round(Number(value) * 100);
}

export async function settleVerified(db, event, product, now = Date.now()) {
  if (event?.storeId !== storeId || event?.mode !== "prod") return 403;
  const {eventType: kind, eventId, data: d} = event;
  const paid = kind === "order.completed";
  if (!paid && !["refund.succeeded","chargeback.created","chargeback.lost","dispute.lost"].includes(kind)) return 200;
  if (!eventId || typeof d?.orderId !== "string" || !d.orderId) return 400;
  const ref = d.orderMerchantExternalId || d.orderMetadata?.batchOrder;
  const row = await db.prepare("SELECT * FROM batch_orders WHERE id=? OR provider_order=? LIMIT 1")
    .bind(ref || "",d.orderId).first();
  // Unrelated store events can never provision a pass.
  if (!row) return d.orderMetadata?.batchProduct === product ? 409 : 200;
  if ((row.provider_order && row.provider_order !== d.orderId) || (ref && ref !== row.id) ||
      (d.orderMetadata?.batchOrder && d.orderMetadata.batchOrder !== row.id) ||
      (d.productId && d.productId !== row.product) ||
      (d.orderMetadata?.batchProduct && d.orderMetadata.batchProduct !== row.product)) return 409;
  let update;
  if (paid) {
    const subtotal = cents(d.listPrice?.subtotal ?? d.subtotal);
    const tax = cents(d.listPrice?.taxAmount ?? d.taxAmount ?? "0");
    const total = cents(d.listPrice?.total ?? d.total ?? d.chargedAmount ?? d.amount);
    const charged = cents(d.chargedAmount ?? d.amount);
    const time = Date.parse(d.paymentDate || event.timestamp);
    if (row.product !== product || d.orderMetadata?.batchProduct !== product ||
        d.orderMetadata?.batchOrder !== row.id || d.currency !== "USD" ||
        (d.merchantProvidedBuyerIdentity && d.merchantProvidedBuyerIdentity !== row.owner) ||
        (d.orderStatus && d.orderStatus !== "completed") || !Number.isFinite(time) ||
        time < row.created - 300000 || time > now + 300000 || tax == null ||
        charged !== total || charged < price || (total !== price && (subtotal !== price || total !== price + tax))) return 422;
    update = db.prepare("UPDATE batch_orders SET provider_order=?,status='paid',paid_at=?,expires=? WHERE id=? AND status IN ('pending','expired') AND (provider_order IS NULL OR provider_order=?)")
      .bind(d.orderId,time,time+duration,row.id,d.orderId);
  } else {
    // A refund can arrive first. The subsequent paid event must not reopen access.
    update = db.prepare("UPDATE batch_orders SET provider_order=?,status='revoked',revoked_at=? WHERE id=? AND status!='revoked' AND (provider_order IS NULL OR provider_order=?)")
      .bind(d.orderId,now,row.id,d.orderId);
  }
  // D1 batch is atomic. A duplicate receipt never extends access or counts as a new purchase.
  const seen = await db.prepare("SELECT order_id FROM batch_events WHERE kind=? AND event_id=?").bind(kind,eventId).first();
  if (seen) return seen.order_id === row.id ? 200 : 409;
  const statements = [
    db.prepare("INSERT INTO batch_events(kind,event_id,order_id,received) VALUES(?,?,?,?)").bind(kind,eventId,row.id,now),
    update,
  ];
  const name = paid ? "checkout_completed" : "refund";
  const props = JSON.stringify({offer_id:"batch-pass",currency:"USD",amount_usd:pass.priceUsd});
  statements.push(db.prepare("INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at) SELECT ?,?,'/batch/',?,? WHERE changes()=1")
    .bind("evs_"+name+"_"+row.id,name,props,new Date(now).toISOString()));
  await db.batch(statements);
  return 200;
}

export async function batchWebhook(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || env.WAFFO_STORE_ID !== storeId) return 403;
  if (Number(request.headers.get("content-length")) > 262144) return 413;
  let event;
  try {
    event = verifyWebhook(await request.text(),request.headers.get("X-Waffo-Signature"),{environment:"prod"});
  } catch {
    return 401;
  }
  return settleVerified(env.DB,event,pass.productId);
}
