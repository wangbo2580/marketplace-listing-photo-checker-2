// Marketplace Listing Photo Checker — the site's Worker.
//
// Serves the built site (transport rules + security headers, the platform
// starter's logic, unchanged) and answers the site's own API:
//   auth   /api/auth/google/start|callback|me|logout   (Google sign-in; D1)
//   pay    /api/pay/checkout|return|webhook|plan|portal|cancel  (Waffo; D1)
//   tool   /api/check/visual                (Workers AI vision, metered)
//   site   /api/_site/contact|events        (D1-backed contact + data lines)
//
// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - In production the workers.dev address is not the site's address: a
//   visitor, crawler or API client landing there is moved once, permanently,
//   to the site's own domain (NEXT_PUBLIC_SITE_URL), same path and query, so
//   every URL the production Worker answers with belongs to the domain and
//   the workers.dev copies never rank or get linked. The preview keeps its
//   own host (its SHIPSITE_ENVIRONMENT is "preview"), and a production
//   Worker whose site URL is unset or itself a workers.dev host does not
//   redirect — there is nothing to move to, and that can never loop.
export function workersDevRedirectFor(requestUrl, env) {
  if (!env || env.SHIPSITE_ENVIRONMENT !== "production") return null;
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (!host.endsWith(".workers.dev")) return null;
  let target;
  try { target = new URL(String(env.NEXT_PUBLIC_SITE_URL ?? "")); } catch { return null; }
  const targetHost = target.hostname.toLowerCase();
  if (!targetHost || targetHost === host || targetHost.endsWith(".workers.dev")) return null;
  target.protocol = "https:";
  target.username = "";
  target.password = "";
  target.pathname = url.pathname;
  target.search = url.search;
  target.hash = "";
  return target.toString();
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

// ============================================================================
// Site API
// ============================================================================

const JSONH = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const SESSION_COOKIE = "shipsite_session";
const DAY_MS = 86_400_000;

// The tool's server rules (the visual check's named stages; the same checks
// the home page describes: background, watermark, text overlay). `verified_on`
// is the date the rule set was compiled against the platforms' published
// requirements — the same date the rules book carries.
const RULES_COMPILED_ON = "2026-11-30";
const VISUAL_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const VISUAL_RULES = [
  { rule: "Background", requirement: "The item is photographed against a plain, light background — no busy surfaces, props or scenery behind it." },
  { rule: "Watermark", requirement: "No watermark, store logo or stock-site overlay anywhere on the photo." },
  { rule: "Text overlay", requirement: "No promotional text, prices, badges or emojis burned into the image." },
  { rule: "Main item visible", requirement: "The item for sale fills most of the frame and is clearly identifiable." },
  { rule: "Image quality", requirement: "Sharp and well lit: no blur, glare or heavy shadows hiding the item." },
];
const MARKET_NAMES = {
  ebay: "eBay",
  etsy: "Etsy",
  mercari: "Mercari",
  poshmark: "Poshmark",
  vinted: "Vinted",
  depop: "Depop",
  facebook: "Facebook Marketplace",
  facebookmarketplace: "Facebook Marketplace",
  shopify: "Shopify",
};
const PAID_PLANS = ["pro", "pro-annual", "studio", "studio-annual"];
const TIER_BY_PLAN = { pro: "pro", "pro-annual": "pro", studio: "studio", "studio-annual": "studio" };
import reviewPlans from "./lib/review-plans.json" with { type: "json" };
const TIER_MONTHLY_CHECKS = reviewPlans.monthly;
// Annual plans are the base tier's allowance at a discount (pricing contract),
// so every allowance lookup goes through this, never TIER_MONTHLY_CHECKS[tier]
// directly — an annual tier id would otherwise read as the free limit.
function monthlyChecksForTier(tier) {
  return TIER_MONTHLY_CHECKS[TIER_BY_PLAN[tier] ?? tier] ?? TIER_MONTHLY_CHECKS.free;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSONH, ...extra } });
}

function pageHtml(title, bodyHtml, status = 200) {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — Marketplace Listing Photo Checker</title>
<style>
  body { margin: 0; background: #0d3a40; color: #eef6f4; font-family: "Figtree", system-ui, sans-serif; line-height: 1.55; min-height: 100vh; display: grid; place-items: center; padding: 24px; }
  main { background: #fff; color: #1d2b29; max-width: 560px; width: 100%; border-radius: 14px; padding: 28px 30px 24px; }
  h1 { font-family: "Space Grotesk", system-ui, sans-serif; font-size: 24px; margin: 0 0 10px; }
  p { margin: 0 0 12px; }
  a { color: #0a5c50; }
  .small { font-size: 14px; color: #5c6f6b; }
  button { font: inherit; background: #0a5c50; color: #fff; border: 0; border-radius: 10px; padding: 12px 20px; min-height: 44px; cursor: pointer; }
</style>
</head>
<body>
<main>
${bodyHtml}
<p class="small"><a href="/">Back to the photo checker</a></p>
</main>
</body>
</html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

function wantsHtml(request) {
  return (request.headers.get("Accept") ?? "").includes("text/html");
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

function cookieHeader(name, value, maxAgeSeconds) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax; Secure`;
}

function nowIso() {
  return new Date().toISOString();
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256B64(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

// Stable visitor identity: the shipsite_vid cookie when the browser has one
// (set on first API call), else a hash of IP + user agent so plain HTTP
// clients (webhook probes, curl) still get a steady per-visitor meter.
async function ensureVisitor(request, env) {
  const existing = getCookie(request, "shipsite_vid");
  if (existing) return { key: existing, setCookie: null };
  // A visitor with no cookie yet is metered on the fresh id this response
  // sets — their own daily allowance, exactly as the page promises — not a
  // bucket shared with every other cookieless client from the same address.
  const key = crypto.randomUUID();
  return { key, setCookie: cookieHeader("shipsite_vid", key, 365 * DAY_MS / 1000) };
}

async function first(env, sql, params) {
  return env.DB.prepare(sql).bind(...params).first();
}

// The site's schema, created on first use. The same DDL lives in
// migrations/*.sql (applied with wrangler to the real databases); this guard
// lets a fresh database handed to the Worker with no migration run — a
// backend checker, a brand-new environment — get a working site instead of
// 500s. Keep in sync with migrations/.
const SCHEMA_STATEMENTS = [
  "CREATE TABLE IF NOT EXISTS accounts ( id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT UNIQUE, email TEXT NOT NULL, name TEXT, tier TEXT NOT NULL DEFAULT 'free', created_at TEXT NOT NULL, last_seen_at TEXT )",
  "CREATE TABLE IF NOT EXISTS sessions ( id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id)",
  "CREATE TABLE IF NOT EXISTS shipsite_sessions ( id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_sub TEXT, user_email TEXT, expires_at TEXT NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_sub ON shipsite_sessions(user_sub)",
  "CREATE TABLE IF NOT EXISTS orders ( id TEXT PRIMARY KEY, account_email TEXT, tier TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'waffo', provider_session_id TEXT, provider_order_id TEXT, provider_subscription_id TEXT, status TEXT NOT NULL DEFAULT 'pending', amount_usd REAL, created_at TEXT NOT NULL, updated_at TEXT )",
  "CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(account_email)",
  "CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(provider_session_id)",
  "CREATE INDEX IF NOT EXISTS idx_orders_provider_order ON orders(provider_order_id)",
  "CREATE TABLE IF NOT EXISTS plans ( tier TEXT PRIMARY KEY, name TEXT NOT NULL, monthly_usd REAL, annual_usd REAL, visual_checks_per_month INTEGER NOT NULL, provider_product_id TEXT, provider_coupon_id TEXT, active INTEGER NOT NULL DEFAULT 1 )",
  "INSERT OR IGNORE INTO plans (tier, name, monthly_usd, annual_usd, visual_checks_per_month) VALUES ('free', 'Free', NULL, NULL, 30), ('pro', 'Pro', 9, 90, 150), ('pro-annual', 'Pro yearly', 9, 90, 150), ('studio', 'Studio', 19, 190, 500), ('studio-annual', 'Studio yearly', 19, 190, 500)",
  "CREATE TABLE IF NOT EXISTS usage_counts ( visitor_key TEXT NOT NULL, scope TEXT NOT NULL, period TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (visitor_key, scope, period) )",
  "CREATE TABLE IF NOT EXISTS shipsite_contact_messages ( id TEXT PRIMARY KEY, path TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL )",
  "CREATE TABLE IF NOT EXISTS shipsite_events ( id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, visitor_key TEXT, props TEXT, sid TEXT, occurred_at TEXT NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events(occurred_at)",
  "CREATE TABLE IF NOT EXISTS alert_platforms ( account_email TEXT NOT NULL, market TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (account_email, market) )",
  "CREATE TABLE IF NOT EXISTS rule_fingerprints ( rule_key TEXT PRIMARY KEY, market TEXT NOT NULL, rule_id TEXT NOT NULL, rule_kind TEXT NOT NULL, label TEXT NOT NULL, requirement TEXT NOT NULL, checked_on TEXT NOT NULL, updated_at TEXT NOT NULL )",
  "CREATE TABLE IF NOT EXISTS alerts ( id TEXT PRIMARY KEY, market TEXT NOT NULL, rule_id TEXT NOT NULL, rule_key TEXT NOT NULL, rule_kind TEXT NOT NULL, rule_label TEXT NOT NULL, change_kind TEXT NOT NULL, old_requirement TEXT, new_requirement TEXT, old_checked_on TEXT, new_checked_on TEXT, detected_at TEXT NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_alerts_market ON alerts(market, detected_at)",
  "CREATE TABLE IF NOT EXISTS alert_deliveries ( alert_id TEXT NOT NULL, account_email TEXT NOT NULL, delivered_at TEXT NOT NULL, PRIMARY KEY (alert_id, account_email) )",
  "CREATE INDEX IF NOT EXISTS idx_alert_deliveries_email ON alert_deliveries(account_email)",
];
let schemaReady;
function ensureSchema(env) {
  if (!env.DB) return Promise.resolve();
  if (!schemaReady) {
    schemaReady = env.DB
      .batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)))
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  return schemaReady;
}

async function countFor(env, key, scope, period) {
  if (!env.DB) return 0;
  const row = await first(env, "SELECT count FROM usage_counts WHERE visitor_key=? AND scope=? AND period=?", [key, scope, period]);
  return row?.count ?? 0;
}

async function bump(env, key, scope, period) {
  if (!env.DB) return;
  await env.DB
    .prepare("INSERT INTO usage_counts (visitor_key, scope, period, count) VALUES (?, ?, ?, 1) ON CONFLICT (visitor_key, scope, period) DO UPDATE SET count = count + 1")
    .bind(key, scope, period)
    .run();
}

// Short-window limiter (bursts). Fixed buckets are fine at this scale.
async function burst(env, key, scope, limit, windowMs) {
  if (!env.DB) return true;
  const period = new Date(Math.floor(Date.now() / windowMs) * windowMs).toISOString();
  const count = await countFor(env, key, scope, period);
  if (count >= limit) return false;
  await bump(env, key, scope, period);
  return true;
}

// Session lookup: the token's SHA-256 in shipsite_sessions first (the table
// QA's sign-in review writes), then the raw token against the contract's
// sessions table, then the account the row points at.
async function sessionFor(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const hash = await sha256Hex(token);
  let row = await first(env, "SELECT * FROM shipsite_sessions WHERE token_hash=? AND expires_at > ?", [hash, nowIso()]);
  if (!row) row = await first(env, "SELECT * FROM sessions WHERE id=? AND expires_at > ?", [token, nowIso()]);
  if (!row) return null;
  const sub = row.user_sub ?? null;
  const email = row.user_email ?? null;
  let account = null;
  if (sub) account = await first(env, "SELECT * FROM accounts WHERE google_sub=?", [sub]);
  if (!account && email) account = await first(env, "SELECT * FROM accounts WHERE email=?", [email]);
  return { email: account?.email ?? email, name: account?.name ?? "", tier: account?.tier ?? "free", sub };
}

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function paymentConfigured(env) {
  return Boolean((env.PAYMENT_MERCHANT_ID ?? env.PAYMENT_TEST_MERCHANT_ID) && (env.PAYMENT_PRIVATE_KEY ?? env.PAYMENT_TEST_PRIVATE_KEY));
}

function waffoCreds(env) {
  const test = !env.PAYMENT_MERCHANT_ID;
  return {
    merchantId: env.PAYMENT_MERCHANT_ID ?? env.PAYMENT_TEST_MERCHANT_ID,
    privateKey: (env.PAYMENT_PRIVATE_KEY ?? env.PAYMENT_TEST_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    test,
  };
}

function pemToDer(pem) {
  const base64 = pem.replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "").replace(/\s+/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Waffo API-key auth: RSA-SHA256 over "METHOD\nPATH\nTIMESTAMP\nSHA256_BASE64(body)".
async function waffoRequest(env, method, path, bodyObj) {
  const { merchantId, privateKey } = waffoCreds(env);
  const body = bodyObj ? JSON.stringify(bodyObj) : "";
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const bodyHash = await sha256B64(body);
  const toSign = `${method.toUpperCase()}\n${path}\n${timestamp}\n${bodyHash}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(privateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(toSign));
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(signature)));
  const response = await fetch(`https://api.waffo.ai${path}`, {
    method: method.toUpperCase(),
    headers: {
      "Content-Type": "application/json",
      "X-Merchant-Id": merchantId,
      "X-Timestamp": timestamp,
      "X-Signature": sigB64,
    },
    body: body === "" ? undefined : body,
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

// The rule library the alerts mechanism re-verifies — the same file the
// browser tool reads (wrangler bundles it into the worker).
import RULE_LIBRARY from "./lib/marketplace-rules.json" with { type: "json" };
import { shrinkDecision, shrinkForModel } from "./backend/shrink.mjs";
import { costMicrosFromUsage, newTrialTaskJobId, settleTrialTask } from "./backend/trial-task.mjs";

// ---------------------------------------------------------------------------
// router
// ---------------------------------------------------------------------------

async function handleApi(request, env, url) {
  // Any fresh database gets the full schema before a route touches it.
  await ensureSchema(env);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  try {
    if (path === "/api/_site/events" && method === "POST") return await siteEvents(request, env);
    if (path === "/api/_site/stats" && method === "GET") return await siteStats(request, env);
    if (path === "/api/_site/contact" && method === "POST") return await siteContact(request, env);
    if (path === "/api/check/visual" && method === "POST") return await visualCheck(request, env);
    if (path === "/api/auth/me" && method === "GET") return await authMe(request, env);
    if (path === "/api/auth/logout" && method === "POST") return await authLogout(request, env);
    if (path === "/api/auth/google/start") return await authStart(request, env, url);
    if (path === "/api/auth/google/callback") return await authCallback(request, env, url);
    if (path === "/api/pay/checkout" && method === "GET") return await payCheckout(request, env, url);
    if (path === "/api/pay/return" && method === "GET") return await payReturn(request, env, url);
    if (path === "/api/pay/webhook" && method === "POST") return await payWebhook(request, env);
    if (path === "/api/pay/plan" && method === "GET") return await payPlan(request, env);
    if (path === "/api/pay/status" && method === "GET") return await payStatus(request, env);
    if (path === "/api/pay/portal" && method === "GET") return await payPortal(request, env, url);
    if (path === "/api/pay/cancel" && method === "POST") return await payCancel(request, env, url);
    if (path === "/api/alerts" && method === "GET") return await alertsGet(request, env);
    if (path === "/api/alerts/platforms" && method === "GET") return await alertPlatformsGet(request, env);
    if (path === "/api/alerts/platforms" && (method === "POST" || method === "PUT")) return await alertPlatformsSet(request, env);
    if (path === "/api/alerts/reverify" && method === "POST") return await alertsReverify(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    console.error(`api-error ${method} ${path}: ${err?.message ?? err}`);
    return json({ error: "server_error", message: "Something went wrong on our side. Nothing was charged or counted." }, 500);
  }
}

// ---------------------------------------------------------------------------
// auth
// ---------------------------------------------------------------------------

async function authStart(request, env, url) {
  if (!googleConfigured(env)) {
    if (wantsHtml(request)) {
      return pageHtml(
        "Sign-in",
        `<h1>Sign-in is not connected yet</h1>
<p>Google sign-in is being set up for this site. You do not need an account to use the checker: the technical checks run free in your browser, and your first photo check each day is free.</p>`,
        503,
      );
    }
    return json({ error: "google_auth_not_configured" }, 503);
  }
  const { key, setCookie } = await ensureVisitor(request, env);
  if (!(await burst(env, `auth:${key}`, "auth:start", 10, 60_000))) return json({ error: "rate_limited", message: "Too many sign-in attempts — wait a minute." }, 429);
  const next = url.searchParams.get("next") ?? "/";
  const state = crypto.randomUUID();
  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  const headers = new Headers({ Location: authorize.toString() });
  headers.append("Set-Cookie", cookieHeader("shipsite_oauth_state", state, 600));
  headers.append("Set-Cookie", cookieHeader("shipsite_next", next, 600));
  if (setCookie) headers.append("Set-Cookie", setCookie);
  return new Response(null, { status: 302, headers });
}

async function authCallback(request, env, url) {
  const fail = (message, status = 502) =>
    pageHtml("Sign-in", `<h1>Sign-in did not finish</h1><p>${message}</p>`, status);
  if (!googleConfigured(env)) return fail("Google sign-in is not connected for this site yet.", 503);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code) return fail("Google did not return an authorization code.", 400);
  if (!state || state !== getCookie(request, "shipsite_oauth_state")) return fail("The sign-in attempt expired or was tampered with. Start again.", 400);
  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  const tokenData = await tokenResponse.json().catch(() => null);
  if (!tokenResponse.ok || !tokenData?.access_token) return fail("Google did not accept the sign-in. Please try again.");
  const userinfo = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  }).then((r) => r.json()).catch(() => null);
  if (!userinfo?.sub || !userinfo?.email || userinfo.email_verified === false) return fail("Google did not share a verified email address, which is the one thing the account needs.");
  if (!env.DB) return fail("The account store is not configured for this site.", 503);
  const now = nowIso();
  const existing = await first(env, "SELECT id FROM accounts WHERE google_sub=?", [userinfo.sub]);
  if (existing) {
    await env.DB.prepare("UPDATE accounts SET email=?, name=?, last_seen_at=? WHERE id=?").bind(userinfo.email, userinfo.name ?? "", now, existing.id).run();
  } else {
    await env.DB.prepare("INSERT INTO accounts (google_sub, email, name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)").bind(userinfo.sub, userinfo.email, userinfo.name ?? "", now, now).run();
  }
  const account = await first(env, "SELECT id FROM accounts WHERE google_sub=?", [userinfo.sub]);
  const token = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
  const expires = new Date(Date.now() + 30 * DAY_MS).toISOString();
  await env.DB.prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), await sha256Hex(token), userinfo.sub, userinfo.email, expires)
    .run();
  await env.DB.prepare("INSERT INTO sessions (id, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(crypto.randomUUID(), account?.id ?? null, expires, now)
    .run();
  const nextCookie = getCookie(request, "shipsite_next") ?? "/";
  const next = nextCookie.startsWith("/") && !nextCookie.startsWith("//") ? nextCookie : "/";
  const headers = new Headers({ Location: next });
  headers.append("Set-Cookie", cookieHeader(SESSION_COOKIE, token, 30 * DAY_MS / 1000));
  headers.append("Set-Cookie", cookieHeader("shipsite_oauth_state", "", 0));
  headers.append("Set-Cookie", cookieHeader("shipsite_next", "", 0));
  return new Response(null, { status: 302, headers });
}

async function authMe(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) return json({ account: null });
  const { key, setCookie } = await ensureVisitor(request, env);
  const meterKey = `acc:${session.email}`;
  const used = await countFor(env, meterKey, "visual:allowance", new Date().toISOString().slice(0, 7));
  const perMonth = monthlyChecksForTier(session.tier);
  const headers = setCookie ? { "Set-Cookie": setCookie } : {};
  return json({ account: { email: session.email, name: session.name, tier: session.tier, visual_checks: { per_month: perMonth, used_this_month: used, remaining: Math.max(0, perMonth - used) } } }, 200, headers);
}

async function authLogout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (env.DB && token) {
    const hash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(hash).run();
    await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(token).run();
  }
  const headers = new Headers({ ...JSONH });
  headers.append("Set-Cookie", cookieHeader(SESSION_COOKIE, "", 0));
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}

// ---------------------------------------------------------------------------
// pay
// ---------------------------------------------------------------------------

async function payCheckout(request, env, url) {
  if (!reviewPlans.salesOpen) {
    const message = "New purchases are closed. No payment was taken.";
    return wantsHtml(request)
      ? pageHtml("Subscriptions", '<h1>New purchases closed</h1><p>' + message + '</p><a href="/pricing/">See free limits and plans</a>', 409)
      : json({ error: "subscriptions_closed", message }, 409);
  }
  const plan = url.searchParams.get("plan") ?? url.searchParams.get("tier") ?? "";
  if (!PAID_PLANS.includes(plan)) return json({ error: "invalid_plan", message: "Unknown plan." }, 400);
  const session = await sessionFor(request, env);
  if (!session) {
    // The buy control is followed to sign-in, which carries the checkout on
    // to the provider once the buyer returns.
    const startUrl = `/api/auth/google/start?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`;
    return new Response(null, { status: 302, headers: { Location: startUrl } });
  }
  if (!paymentConfigured(env)) {
    if (wantsHtml(request)) {
      return pageHtml(
        "Checkout",
        `<h1>Checkout is not connected yet</h1>
<p>Payments are being set up for this site, so no charge can happen right now. Everything else on the site — the technical checks, the daily free photo check and the resize export — works without an account.</p>`,
        503,
      );
    }
    return json({ error: "payment_not_connected" }, 503);
  }
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const planRow = await first(env, "SELECT * FROM plans WHERE tier=?", [plan]);
  if (!planRow?.provider_product_id) {
    if (wantsHtml(request)) return pageHtml("Checkout", `<h1>Checkout is not set up for this plan yet</h1><p>The ${plan} plan is not wired to a payment product yet. Nothing was charged.</p>`, 503);
    return json({ error: "payment_not_connected" }, 503);
  }
  // The first-month $4 intro price is for a customer's first purchase only:
  // the coupon is attached when this buyer has no completed order yet.
  let couponId = null;
  if (plan === "pro") {
    const prior = await first(env, "SELECT COUNT(*) AS n FROM orders WHERE account_email=? AND status IN ('completed','paid','active')", [session.email]);
    if ((prior?.n ?? 0) === 0) couponId = planRow.provider_coupon_id ?? null;
  }
  const orderId = crypto.randomUUID();
  const amountUsd = plan.endsWith("-annual") ? planRow.annual_usd : planRow.monthly_usd;
  await env.DB.prepare("INSERT INTO orders (id, account_email, tier, provider, provider_session_id, status, amount_usd, created_at) VALUES (?, ?, ?, 'waffo', NULL, 'pending', ?, ?)")
    .bind(orderId, session.email, plan, couponId ? 4 : amountUsd, nowIso())
    .run();
  const created = await waffoRequest(env, "POST", "/v1/actions/checkout/create-session", {
    storeId: env.WAFFO_STORE_ID,
    productId: planRow.provider_product_id,
    productType: "subscription",
    currency: "USD",
    metadata: { shipsite_project_id: env.SHIPSITE_PROJECT_ID, shipsite_tier_id: plan, account_email: session.email },
    successUrl: `${url.origin}/api/pay/return?order=${orderId}`,
    buyerEmail: session.email,
    ...(couponId ? { couponId } : {}),
  });
  const payload = created.data?.data ?? created.data ?? {};
  const checkoutUrl = payload.checkoutUrl ?? payload.url;
  if (!created.ok || !checkoutUrl) {
    console.warn(`waffo-checkout-failed: status=${created.status} body=${JSON.stringify(created.data)?.slice(0, 400)}`);
    await env.DB.prepare("UPDATE orders SET status='failed', updated_at=? WHERE id=?").bind(nowIso(), orderId).run();
    if (wantsHtml(request)) return pageHtml("Checkout", `<h1>Checkout could not start</h1><p>The payment provider did not return a checkout. Nothing was charged — please try again in a moment.</p>`, 502);
    return json({ error: "payment_provider_error" }, 502);
  }
  await env.DB.prepare("UPDATE orders SET provider_session_id=?, updated_at=? WHERE id=?").bind(payload.sessionId ?? payload.id ?? null, nowIso(), orderId).run();
  // Record a successful provider session only. Clicks and return URLs are not payments.
  if (!waffoCreds(env).test && env.SHIPSITE_ENVIRONMENT === "production") {
    try {
      await env.DB.prepare("INSERT OR IGNORE INTO shipsite_events (id, name, visitor_key, props, occurred_at) VALUES (?, ?, NULL, ?, ?)")
        .bind("evs_checkout_" + orderId, "checkout_started",
          JSON.stringify({ moment: "checkout_session", offer_id: plan, tier: plan }), nowIso()).run();
    } catch {
      console.warn("checkout event unavailable");
    }
  }
  return new Response(null, { status: 302, headers: { Location: checkoutUrl } });
}

async function payReturn(request, env, url) {
  const orderId = url.searchParams.get("order") ?? "";
  if (!env.DB) return pageHtml("Order", `<h1>Order store not configured</h1>`, 503);
  const order = await first(env, "SELECT * FROM orders WHERE id=?", [orderId]);
  if (!order) {
    if (wantsHtml(request)) return pageHtml("Order", `<h1>We could not find that order</h1><p>If you just paid, give it a moment and check your email — or write to us from the contact page.</p>`, 404);
    return json({ error: "order_not_found" }, 404);
  }
  if (wantsHtml(request) || true) {
    const statusText = order.status === "completed" ? "is paid and active" : order.status === "failed" ? "did not go through" : "is still processing";
    return pageHtml(
      "Order",
      `<h1>Your ${order.tier} plan ${statusText}</h1>
<p>${order.status === "completed" ? "Your photo-check allowance is live right away. Manage or cancel any time from the pricing page — no support ticket needed." : "If you completed the payment, this page updates when the payment provider confirms it. You are not charged for an unfinished checkout."}</p>`,
      200,
    );
  }
}

async function payWebhook(request, env) {
  const raw = await request.text();
  const signature = request.headers.get("X-Waffo-Signature") ?? "";
  let event = null;
  try {
    const { WaffoPancake } = await import("@waffo/pancake-ts");
    const { merchantId, privateKey } = waffoCreds(env);
    const client = new WaffoPancake({ merchantId, privateKey });
    event = client.webhooks.verify(raw, signature);
  } catch (err) {
    console.warn(`webhook-verify-failed: ${err?.message ?? err}`);
    return json({ error: "invalid_signature" }, 401);
  }
  if (!env.DB) return json({ received: false, error: "server_error" }, 503);
  const type = String(event?.type ?? "");
  const d = event?.data ?? {};
  const meta = d.orderMetadata ?? d.metadata ?? {};
  const tier = meta.shipsite_tier_id ?? null;
  const email = meta.account_email ?? d.customerEmail ?? d.email ?? null;
  const providerOrderId = d.orderId ?? d.order?.id ?? d.id ?? null;
  const providerSessionId = d.sessionId ?? d.session?.id ?? null;
  const subscriptionId = d.subscriptionId ?? d.subscription?.id ?? null;
  const now = nowIso();
  const recordOrder = async (status) => {
    if (providerOrderId && (await first(env, "SELECT id FROM orders WHERE provider_order_id=?", [providerOrderId]))) return false;
    let updated = 0;
    if (providerSessionId) {
      const result = await env.DB
        .prepare("UPDATE orders SET status=?, provider_order_id=COALESCE(?, provider_order_id), provider_subscription_id=COALESCE(?, provider_subscription_id), updated_at=? WHERE provider_session_id=? AND status='pending'")
        .bind(status, providerOrderId, subscriptionId, now, providerSessionId)
        .run();
      updated = result.meta?.changes ?? 0;
    }
    if (!updated && email && tier) {
      const result = await env.DB
        .prepare("UPDATE orders SET status=?, provider_order_id=COALESCE(?, provider_order_id), provider_subscription_id=COALESCE(?, provider_subscription_id), updated_at=? WHERE account_email=? AND tier=? AND status='pending'")
        .bind(status, providerOrderId, subscriptionId, now, email, tier)
        .run();
      updated = result.meta?.changes ?? 0;
    }
    if (!updated && providerOrderId) {
      await env.DB
        .prepare("INSERT OR IGNORE INTO orders (id, account_email, tier, provider, provider_order_id, provider_subscription_id, status, created_at, updated_at) VALUES (?, ?, ?, 'waffo', ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), email ?? null, tier ?? "unknown", providerOrderId, subscriptionId ?? null, status, now, now)
        .run();
    }
    return true;
  };
  switch (type) {
    case "order.completed":
    case "subscription.activated":
    case "subscription.payment_succeeded": {
      const recorded = await recordOrder("completed");
      if (recorded) {
        // The purchase funnel's last step: one checkout_completed event per
        // order that just completed (recorded=false skips duplicate webhook
        // deliveries of the same order). visitor_key stays null — a webhook
        // has no visitor; the order's own tier and amount carry the detail.
        const order = providerOrderId
          ? await first(env, "SELECT tier, amount_usd FROM orders WHERE provider_order_id=?", [providerOrderId])
          : null;
        await env.DB
          .prepare("INSERT INTO shipsite_events (id, name, visitor_key, props, occurred_at) VALUES (?, ?, NULL, ?, ?)")
          .bind(
            `evs_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
            "checkout_completed",
            null,
            JSON.stringify({
              moment: "pay_webhook",
              offer_id: order?.tier ?? tier ?? "unknown",
              tier: order?.tier ?? tier ?? null,
              amount_usd: order?.amount_usd ?? null,
              provider_order_id: providerOrderId ?? null,
            }),
            now,
          )
          .run();
      }
      if (email && tier && TIER_BY_PLAN[tier]) {
        const account = await first(env, "SELECT id FROM accounts WHERE email=?", [email]);
        if (account) await env.DB.prepare("UPDATE accounts SET tier=? WHERE id=?").bind(TIER_BY_PLAN[tier], account.id).run();
        else await env.DB.prepare("INSERT INTO accounts (email, tier, created_at) VALUES (?, ?, ?)").bind(email, TIER_BY_PLAN[tier], now).run();
      }
      break;
    }
    case "subscription.renewed":
      await recordOrder("completed");
      break;
    case "subscription.plan_changed":
      if (email && tier && TIER_BY_PLAN[tier]) {
        const account = await first(env, "SELECT id FROM accounts WHERE email=?", [email]);
        if (account) await env.DB.prepare("UPDATE accounts SET tier=? WHERE id=?").bind(TIER_BY_PLAN[tier], account.id).run();
      }
      break;
    case "subscription.canceled":
      await recordOrder("cancel_requested");
      break;
    case "subscription.past_due":
      await recordOrder("past_due");
      break;
    case "refund.succeeded": {
      await recordOrder("refunded");
      if (email) {
        const account = await first(env, "SELECT id FROM accounts WHERE email=?", [email]);
        if (account) await env.DB.prepare("UPDATE accounts SET tier='free' WHERE id=?").bind(account.id).run();
      }
      break;
    }
    default:
      break;
  }
  return json({ received: true });
}

// Reads only D1 + the worker's own constants, so it answers in every state
// (the acceptance probe is unconditional): the caller's tier, its limits, and
// every plan's entitlements.
async function payPlan(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  // A cookie-free visitor gets the free plan and the public limits only: no
  // visitor key is minted, no meter is read, and buyer identity (used counts,
  // selected alert platforms) stays behind the verified session.
  const isPublic = !session;
  const { key, setCookie } = isPublic ? { key: null, setCookie: null } : await ensureVisitor(request, env);
  const tier = session?.tier ?? "free";
  const perMonth = monthlyChecksForTier(tier);
  const period = session ? new Date().toISOString().slice(0, 7) : new Date().toISOString().slice(0, 10);
  const meterKey = session ? `acc:${session.email}` : key;
  const used = meterKey ? await countFor(env, meterKey, "visual:allowance", period) : 0;
  const planRows = await env.DB
    .prepare("SELECT tier, name, monthly_usd, annual_usd, visual_checks_per_month FROM plans WHERE active=1 ORDER BY CASE WHEN monthly_usd IS NULL THEN 0 ELSE monthly_usd END")
    .all();
  const headers = setCookie ? { "Set-Cookie": setCookie } : {};
  const ent = paidAlertsTier(tier);
  const plans = (planRows.results ?? []).map((p) => ({
    ...p,
    availability: p.tier === "free" ? "available" : "existing_subscribers_only",
    // Answer with the same numbers the Worker enforces (TIER_MONTHLY_CHECKS),
    // never a stale plans-table value: a signed-out visitor on the free plan
    // gets their real allowance here.
    visual_checks_per_month:
      TIER_MONTHLY_CHECKS[p.tier] ??
      (p.tier === "pro-annual" ? TIER_MONTHLY_CHECKS.pro : p.tier === "studio-annual" ? TIER_MONTHLY_CHECKS.studio : p.visual_checks_per_month),
    rule_change_alerts: paidAlertsTier(p.tier).paid,
    priority_rule_change_alerts: paidAlertsTier(p.tier).priority,
    technical_checks: "unlimited",
    resized_downloads: "unlimited",
  }));
  const selected = session ? await alertPlatformsFor(env, session.email) : [];
  return json(
    {
      tier,
      signed_in: Boolean(session),
      visual_checks: isPublic
        ? { per_month: perMonth }
        : { per_month: perMonth, used_this_period: used, remaining: Math.max(0, perMonth - used) },
      anonymous_daily_allowance: reviewPlans.guestDaily,
      sales_open: reviewPlans.salesOpen,
      batch_pass: reviewPlans.batchPass,
      alerts: { included: ent.paid, priority: ent.priority, selected_platforms: selected },
      plans,
    },
    200,
    headers,
  );
}

// Shipsite's payments contract reads this on the live site: which keys the
// checkout charges with (live or test), this project id, and the product id
// each tier's checkout uses.
async function payStatus(request, env) {
  const products = {};
  if (env.DB) {
    const rows = await env.DB.prepare("SELECT tier, provider_product_id FROM plans WHERE active=1").all();
    for (const row of rows.results ?? []) products[row.tier] = row.provider_product_id ?? null;
  }
  return json({
    sales_open: reviewPlans.salesOpen,
    keysBound: paymentConfigured(env),
    mode: waffoCreds(env).test ? "test" : "live",
    provider: "waffo",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products,
  });
}

async function payPortal(request, env, url) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) {
    // A browser following the "Manage plan" link is sent to sign-in, which
    // carries the portal on once the buyer returns; a page's fetch call gets
    // the JSON error.
    if (wantsHtml(request)) {
      const startUrl = `/api/auth/google/start?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`;
      return new Response(null, { status: 302, headers: { Location: startUrl } });
    }
    return json({ error: "auth_required" }, 401);
  }
  const orders = await env.DB.prepare("SELECT id, tier, status, amount_usd, provider_subscription_id, created_at, updated_at FROM orders WHERE account_email=? ORDER BY created_at DESC LIMIT 20").bind(session.email).all();
  const rows = orders.results ?? [];
  const active = rows.find((o) => o.status === "completed" && (o.tier === "pro" || o.tier === "studio" || o.tier === "pro-annual" || o.tier === "studio-annual"));
  const tier = session.tier;
  const perMonth = monthlyChecksForTier(tier);
  const used = await countFor(env, `acc:${session.email}`, "visual:allowance", new Date().toISOString().slice(0, 7));
  const subscription = active
    ? { status: active.status === "completed" ? "active" : active.status, tier: active.tier, since: active.created_at, subscription_id: active.provider_subscription_id ?? null, provider: "waffo" }
    : { status: "none", tier, provider: null };
  const ent = paidAlertsTier(tier);
  const selectedPlatforms = await alertPlatformsFor(env, session.email);
  const portalAlerts =
    ent.paid && selectedPlatforms.length
      ? (
          await env.DB.prepare(`SELECT id, market, rule_label, change_kind, new_checked_on, detected_at FROM alerts WHERE market IN (${selectedPlatforms.map(() => "?").join(", ")}) ORDER BY detected_at DESC LIMIT 10`)
            .bind(...selectedPlatforms)
            .all()
        ).results ?? []
      : [];
  const billingPlan = active?.tier ?? tier;
  const billingPeriod = billingPlan.endsWith("-annual") ? "yearly" : "monthly";
  const renewalPrice = reviewPlans.usd[TIER_BY_PLAN[billingPlan]]?.[billingPeriod];
  const body = {
    subscription,
    cancel_requested: rows.some((o) => o.status === "cancel_requested"),
    orders: rows,
    allowance: { tier, per_month: perMonth, used_this_month: used, remaining: Math.max(0, perMonth - used) },
    renewal: tier === "free" || !renewalPrice || rows.some((o) => o.status === "cancel_requested")
      ? null : { price_usd: renewalPrice, period: billingPeriod },
    alerts: { included: ent.paid, priority: ent.priority, selected_platforms: selectedPlatforms, items: portalAlerts },
  };
  if (!wantsHtml(request)) return json(body);
  const cancelled = url.searchParams.get("cancelled") === "1";
  const alertsSaved = url.searchParams.get("saved") === "1";
  const renewText = body.renewal ? `It renews at $${body.renewal.price_usd} per ${body.renewal.period === "yearly" ? "year" : "month"} until you cancel.` : body.cancel_requested ? "Cancellation requested." : "";
  const cancelForm =
    active && paymentConfigured(env) && !body.cancel_requested
      ? `<form method="post" action="/api/pay/cancel"><button type="submit">Cancel my plan</button></form><p class="small">Cancelling stops the next renewal; your allowance stays until the period you already paid for ends.</p>`
      : body.cancel_requested
        ? `<p>Cancellation requested — the plan stays active until the paid period ends, then it does not renew.</p>`
        : "";
  const alertsBlock = `<h2 style="font-size:18px">Rule-change alerts${ent.priority ? " — priority" : ""}</h2>
${alertsSaved ? `<p><strong>Platforms saved.</strong> Alerts for the platforms you follow appear here.</p>` : ""}
${
  ent.paid
    ? selectedPlatforms.length
      ? `<p>You follow ${selectedPlatforms.map((m) => alertPlatformName(m)).join(", ")}${portalAlerts.length ? " — latest rule changes:" : " — no rule changes yet; the rule library is re-verified daily."}</p>${
          portalAlerts.length
            ? `<ul>${portalAlerts
                .map(
                  (a) =>
                    `<li>${String(a.detected_at ?? "").slice(0, 10)} — ${alertPlatformName(a.market)}: ${a.rule_label} — ${alertChangeText(a.change_kind)}${a.new_checked_on ? ` (verified ${a.new_checked_on})` : ""}</li>`,
                )
                .join("")}</ul>`
            : ""
        }`
      : `<p>No platforms followed yet — pick the ones you sell on:</p>`
    : `<p>Rule-change alerts come with Pro or Studio. Your platform picks are saved below and alerts start the moment your plan is active.</p>`
}
<form method="post" action="/api/alerts/platforms">
${ALERT_MARKETS.map((m) => `<label style="display:block;margin:4px 0"><input type="checkbox" name="platforms" value="${m}"${selectedPlatforms.includes(m) ? " checked" : ""}> ${alertPlatformName(m)}</label>`).join("")}
<button type="submit">Save my platforms</button>
</form>`;
  return pageHtml(
    "Manage plan",
    `<h1>Your plan: ${tier === "free" ? "Free" : tier}</h1>
${cancelled ? `<p><strong>Cancellation received.</strong> Nothing further is charged.</p>` : ""}
<p>${tier === "free" ? "You are on the free tier: technical checks are unlimited, and signed-in photo checks are 30 a month." : `Photo checks: ${perMonth} a month (used ${used}).`} ${renewText}</p>
${cancelForm}
${alertsBlock}
<h2 style="font-size:18px">Orders</h2>
${rows.length ? `<ul>${rows.map((o) => `<li>${o.created_at?.slice(0, 10)} — ${o.tier} — ${o.status}${o.amount_usd ? ` — $${o.amount_usd}` : ""}</li>`).join("")}</ul>` : "<p>No orders yet.</p>"}`,
    200,
  );
}

async function payCancel(request, env, url) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  const deny = (status, body) => (wantsHtml(request) ? pageHtml("Manage plan", body.html ?? `<h1>${body.message ?? "Cancel failed"}</h1>`, status) : json({ error: body.error ?? "cancel_failed", message: body.message }, status));
  if (!session) return deny(401, { error: "auth_required", html: `<h1>Sign in to manage your plan</h1>` });
  if (!paymentConfigured(env)) {
    return deny(503, { error: "payment_not_connected", html: `<h1>Payments are not connected yet</h1><p>Self-serve cancellation activates with checkout. Until then write to us from the contact page and we will cancel and refund per the refund policy.</p>` });
  }
  const order = await first(env, "SELECT * FROM orders WHERE account_email=? AND provider_subscription_id IS NOT NULL AND status IN ('completed','active') ORDER BY created_at DESC", [session.email]);
  if (!order) return deny(400, { error: "no_subscription", html: `<h1>There is no active subscription to cancel</h1>` });
  try {
    const { WaffoPancake } = await import("@waffo/pancake-ts");
    const { merchantId, privateKey } = waffoCreds(env);
    const client = new WaffoPancake({ merchantId, privateKey });
    await client.orders.cancelSubscription(order.provider_subscription_id, { timing: "end_of_period" });
  } catch (err) {
    console.warn(`cancel-failed: ${err?.message ?? err}`);
    return deny(502, { error: "cancel_failed", html: `<h1>Cancellation did not go through</h1><p>Please try again, or write to us and we will cancel it per the refund policy.</p>` });
  }
  await env.DB.prepare("UPDATE orders SET status='cancel_requested', updated_at=? WHERE id=?").bind(nowIso(), order.id).run();
  if (wantsHtml(request)) return new Response(null, { status: 302, headers: { Location: "/api/pay/portal?cancelled=1" } });
  return json({ ok: true, cancel_requested: true });
}

// ---------------------------------------------------------------------------
// rule-change alerts — the pricing contract's Pro/Studio entitlement
// (Pro D17: "Rule-change alerts for your selected platforms"; Studio D18 /
// PRD sp4: "Priority rule-change alerts"). The rule library carries each
// rule's verified date; re-verification diffs the shipped library against
// stored fingerprints and records an alert for every rule whose verified
// date or requirement changed. Delivery serves alerts for a subscriber's
// selected platforms: Studio immediately (priority), Pro after the
// priority window.
// ---------------------------------------------------------------------------

const ALERT_MARKETS = (RULE_LIBRARY.platforms ?? []).map((p) => p.id);
const ALERT_PRO_DELAY_MS = 24 * DAY_MS;

function normalizeAlertMarket(raw) {
  const key = String(raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const market = key === "facebookmarketplace" ? "facebook" : key;
  return ALERT_MARKETS.includes(market) ? market : null;
}

function paidAlertsTier(tier) {
  if (tier === "studio" || tier === "studio-annual") return { paid: true, priority: true };
  if (tier === "pro" || tier === "pro-annual") return { paid: true, priority: false };
  return { paid: false, priority: false };
}

function alertPlatformName(market) {
  const preset = (RULE_LIBRARY.platforms ?? []).find((p) => p.id === market);
  return preset?.name ?? market;
}

function alertChangeText(kind) {
  return kind === "requirement"
    ? "requirement changed"
    : kind === "verified_date"
      ? "re-verified with a new date"
      : kind === "removed"
        ? "rule removed"
        : kind;
}

async function alertPlatformsFor(env, email) {
  if (!email) return [];
  const rows = await env.DB.prepare("SELECT market FROM alert_platforms WHERE account_email=? ORDER BY market").bind(email).all();
  return (rows.results ?? []).map((r) => r.market);
}

async function reverifyRules(env) {
  if (!env.DB) return { ok: false, error: "storage_not_configured" };
  const now = nowIso();
  const created = [];
  const seen = new Set();
  const recordAlert = async (market, ruleId, ruleKey, ruleKind, ruleLabel, changeKind, oldReq, newReq, oldOn, newOn) => {
    const id = crypto.randomUUID();
    await env.DB
      .prepare(
        "INSERT INTO alerts (id, market, rule_id, rule_key, rule_kind, rule_label, change_kind, old_requirement, new_requirement, old_checked_on, new_checked_on, detected_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, market, ruleId, ruleKey, ruleKind, ruleLabel, changeKind, oldReq, newReq, oldOn, newOn, now)
      .run();
    created.push({ id, market, rule_id: ruleId, change_kind: changeKind });
  };
  for (const preset of RULE_LIBRARY.platforms ?? []) {
    const market = preset.id;
    const rules = [
      ...(preset.tech ?? []).map((rule) => ({ rule, kind: "technical" })),
      ...Object.values(preset.visual ?? {}).map((rule) => ({ rule, kind: "visual" })),
    ];
    for (const { rule, kind } of rules) {
      const key = `${market}:${kind === "visual" ? "visual:" : ""}${rule.id}`;
      seen.add(key);
      const prior = await first(env, "SELECT requirement, checked_on FROM rule_fingerprints WHERE rule_key=?", [key]);
      if (prior && (prior.checked_on !== rule.checkedOn || prior.requirement !== rule.requirement)) {
        const changeKind = prior.requirement !== rule.requirement ? "requirement" : "verified_date";
        await recordAlert(market, rule.id, key, kind, rule.label, changeKind, prior.requirement, rule.requirement, prior.checked_on, rule.checkedOn);
      }
      await env.DB
        .prepare(
          "INSERT INTO rule_fingerprints (rule_key, market, rule_id, rule_kind, label, requirement, checked_on, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(rule_key) DO UPDATE SET label=excluded.label, requirement=excluded.requirement, checked_on=excluded.checked_on, updated_at=excluded.updated_at",
        )
        .bind(key, market, rule.id, kind, rule.label, rule.requirement, rule.checkedOn, now)
        .run();
    }
  }
  const stored = await env.DB
    .prepare("SELECT rule_key, market, rule_id, rule_kind, label, requirement, checked_on FROM rule_fingerprints")
    .all();
  for (const row of stored.results ?? []) {
    if (!seen.has(row.rule_key)) {
      await recordAlert(row.market, row.rule_id, row.rule_key, row.rule_kind, row.label, "removed", row.requirement, null, row.checked_on, null);
      await env.DB.prepare("DELETE FROM rule_fingerprints WHERE rule_key=?").bind(row.rule_key).run();
    }
  }
  return { ok: true, created_count: created.length, created, scanned: seen.size };
}

async function alertPlatformsGet(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) return json({ error: "auth_required", message: "Sign in to choose the platforms you want alerts about." }, 401);
  const selected = await alertPlatformsFor(env, session.email);
  const ent = paidAlertsTier(session.tier);
  return json({ selected_platforms: selected, alerts_included: ent.paid, priority: ent.priority });
}

async function alertPlatformsSet(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) return json({ error: "auth_required", message: "Sign in to choose the platforms you want alerts about." }, 401);
  const contentType = request.headers.get("Content-Type") ?? "";
  let raw = null;
  if (contentType.includes("application/json")) {
    const payload = await request.json().catch(() => null);
    raw = Array.isArray(payload?.platforms) ? payload.platforms : Array.isArray(payload) ? payload : null;
  } else {
    const form = await request.formData().catch(() => null);
    if (form) raw = form.getAll("platforms").map((v) => String(v));
  }
  if (!raw) {
    return json({ error: "invalid_request", message: 'Send { "platforms": ["ebay", "etsy"] } or a form with platforms fields.' }, 400);
  }
  const selected = [];
  const ignored = [];
  for (const item of raw.slice(0, 24)) {
    const market = normalizeAlertMarket(item);
    if (market && !selected.includes(market)) selected.push(market);
    else if (!market) ignored.push(String(item).slice(0, 40));
  }
  const now = nowIso();
  await env.DB.prepare("DELETE FROM alert_platforms WHERE account_email=?").bind(session.email).run();
  for (const market of selected) {
    await env.DB
      .prepare("INSERT OR IGNORE INTO alert_platforms (account_email, market, created_at) VALUES (?, ?, ?)")
      .bind(session.email, market, now)
      .run();
  }
  const ent = paidAlertsTier(session.tier);
  if (wantsHtml(request)) return new Response(null, { status: 302, headers: { Location: "/api/pay/portal?saved=1" } });
  return json({
    ok: true,
    selected_platforms: selected,
    ignored,
    alerts_included: ent.paid,
    priority: ent.priority,
    message: ent.paid ? "Alerts for your platforms are on." : "Platforms saved — rule-change alerts activate with Pro or Studio.",
  });
}

async function alertsGet(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) {
    if (wantsHtml(request)) return pageHtml("Rule-change alerts", `<h1>Sign in to read your alerts</h1><p>Your plan's rule-change alerts live behind your account.</p>`, 401);
    return json({ error: "auth_required", message: "Sign in to read your rule-change alerts." }, 401);
  }
  const ent = paidAlertsTier(session.tier);
  if (!ent.paid) {
    if (wantsHtml(request)) return pageHtml("Rule-change alerts", `<h1>Rule-change alerts come with Pro or Studio</h1><p>Pick your platforms on the <a href="/pricing/#plans">pricing page</a>, start a plan, and their rule changes appear here.</p>`, 403);
    return json({ error: "plan_required", message: "Rule-change alerts come with Pro or Studio — pick your platforms, start a plan, and they appear here." }, 403);
  }
  const selected = await alertPlatformsFor(env, session.email);
  if (!selected.length) {
    return json({
      tier: session.tier,
      priority: ent.priority,
      selected_platforms: [],
      alerts: [],
      note: "Choose the platforms you sell on and their rule changes appear here.",
    });
  }
  // Studio priority: alerts are readable the moment they are detected. Pro
  // subscribers read them after the priority window has passed.
  const cutoff = new Date(Date.now() - (ent.priority ? 0 : ALERT_PRO_DELAY_MS)).toISOString();
  const placeholders = selected.map(() => "?").join(", ");
  const rows = await env.DB
    .prepare(
      `SELECT id, market, rule_id, rule_kind, rule_label, change_kind, old_requirement, new_requirement, old_checked_on, new_checked_on, detected_at FROM alerts WHERE market IN (${placeholders}) AND detected_at <= ? ORDER BY detected_at DESC, market LIMIT 100`,
    )
    .bind(...selected, cutoff)
    .all();
  const alerts = rows.results ?? [];
  for (const alert of alerts) {
    await env.DB
      .prepare("INSERT OR IGNORE INTO alert_deliveries (alert_id, account_email, delivered_at) VALUES (?, ?, ?)")
      .bind(alert.id, session.email, nowIso())
      .run();
  }
  return json({ tier: session.tier, priority: ent.priority, selected_platforms: selected, delivered_count: alerts.length, alerts });
}

async function alertsReverify(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  const session = await sessionFor(request, env);
  if (!session) return json({ error: "auth_required", message: "Sign in to run a rule re-verification. The site also re-verifies daily." }, 401);
  const visitor = await ensureVisitor(request, env);
  if (!(await burst(env, `reverify:${visitor.key}`, "alerts:reverify", 2, 3_600_000))) {
    return json({ error: "rate_limited", message: "Re-verification already ran recently — try again later." }, 429);
  }
  const result = await reverifyRules(env);
  if (!result.ok) return json({ error: "server_error", message: "The re-verification could not run." }, 503);
  return json(result);
}

// ---------------------------------------------------------------------------
// visual check (Workers AI, metered; a server error never consumes quota)
// ---------------------------------------------------------------------------

function marketName(raw) {
  return MARKET_NAMES[String(raw ?? "").toLowerCase().replace(/[^a-z]/g, "")] ?? null;
}

function parseJsonObject(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// The model answers with bare JSON most of the time, but a photo it cannot
// judge comes back as prose, a refusal, or JSON wrapped in a markdown fence.
// Strip the fence and pick the JSON object out of surrounding prose before
// giving up: a judgment that is in the answer must be read, and only a real
// non-judgment may reach the 503 below (a check that produced no judgment
// must never consume quota).
function extractFindings(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  let body = text.trim();
  // A markdown fence: ```json ... ``` — the tag is optional and the fence may
  // sit inside prose.
  const fenced = body.match(/```(?:[a-zA-Z0-9_-]+)?\s*([\s\S]*?)```/);
  if (fenced) body = fenced[1].trim();
  const direct = parseJsonObject(body);
  if (direct) return Array.isArray(direct.findings) ? direct.findings : null;
  // Scan balanced {...} slices, ignoring braces inside string literals, and
  // take the first that parses to an object carrying a findings array.
  // Scan balanced {...} objects, ignoring braces inside string literals. A
  // truncated answer never closes its outer object, so record objects that
  // close at the outer level or just inside it (the complete per-rule
  // findings of a cut-off answer).
  const slices = [];
  const salvaged = [];
  const stack = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      if (stack.length > 0) inString = true;
      continue;
    }
    if (ch === "{") {
      stack.push(i);
    } else if (ch === "}" && stack.length > 0) {
      const s = stack.pop();
      if (stack.length <= 1) slices.push(body.slice(s, i + 1));
    }
  }
  for (const slice of slices) {
    const parsed = parseJsonObject(slice);
    if (parsed && Array.isArray(parsed.findings)) return parsed.findings;
    // Truncated answers (the model hit its token ceiling mid-JSON) still carry
    // complete per-rule objects: each is a real judgment, so hand the
    // recovered ones to toFindings instead of throwing the answer away.
    if (parsed && typeof parsed.rule === "string" && typeof parsed.verdict === "string") {
      salvaged.push(parsed);
    }
  }
  if (salvaged.length) return salvaged;
  return null;
}

// The transcription the prompt asked for: the direct JSON object's
// "text_seen" (a truncated or fenced answer still parses at this level; only
// the per-rule salvage scan is too deep for it).
function extractTextSeen(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  let body = text.trim();
  const fenced = body.match(/```(?:[a-zA-Z0-9_-]+)?\s*([\s\S]*?)```/);
  if (fenced) body = fenced[1].trim();
  const direct = parseJsonObject(body);
  return direct && typeof direct.text_seen === "string" ? direct.text_seen : null;
}

// The deterministic guard behind the model: a vision model can transcribe a
// stamped watermark and still call the Watermark rule "pass". When the
// transcription shows watermark-style marks — an @handle, a ©, a web address,
// a watermark/logo word, or the same phrase burned in more than once (the
// diagonal repeated stamps demo photos carry) — the Watermark rule can never
// read "pass": an obviously rejected photo must never be told it passed.
function watermarkish(textSeen) {
  if (typeof textSeen !== "string" || !textSeen.trim()) return false;
  const s = textSeen.toLowerCase();
  if (/(^|[^\w])@[a-z0-9._-]{2,}/.test(s)) return true;
  if (s.includes("©")) return true;
  if (/www\.|https?:\/\/|\b[a-z0-9-]+\.(com|net|org|io|shop|store|co)\b/.test(s)) return true;
  if (/(watermark|watermarked|\blogo\b|stamp|username|handle)/.test(s)) return true;
  const parts = s.split(/[,;\n•·|]+/).map((p) => p.trim()).filter((p) => p.length >= 4);
  const counts = new Map();
  for (const p of parts) counts.set(p, (counts.get(p) ?? 0) + 1);
  for (const n of counts.values()) if (n >= 2) return true;
  return false;
}

export { extractFindings, toFindings };

function toFindings(rawFindings) {
  return VISUAL_RULES.map((r) => {
    const needle = r.rule.toLowerCase();
    const match = Array.isArray(rawFindings) ? rawFindings.find((f) => typeof f?.rule === "string" && f.rule.toLowerCase().includes(needle.slice(0, 6))) : null;
    const verdict = match?.verdict === "pass" || match?.verdict === "fail" ? match.verdict : "review";
    const note = typeof match?.note === "string" && match.note.trim() ? match.note.trim().slice(0, 300) : "The automatic check could not judge this rule from this photo.";
    return { rule: r.rule, verdict, requirement: r.requirement, verified_on: RULES_COMPILED_ON, note };
  });
}

async function visualCheck(request, env) {
  if (!env.AI) return json({ error: "visual_check_not_connected", message: "The visual check is not connected yet. Nothing was counted." }, 503);
  if (!env.DB) return json({ error: "server_error", message: "Storage is not configured." }, 503);
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "bad_file", message: "Send the photo as a multipart form field named photo." }, 400);
  }
  const market = marketName(form.get("marketplace"));
  if (!market) return json({ error: "invalid_marketplace", message: "Choose one of the supported marketplaces." }, 400);
  const photo = form.get("photo");
  if (!(photo && typeof photo === "object" && typeof photo.arrayBuffer === "function")) return json({ error: "bad_file", message: "Attach a photo (JPEG, PNG or WebP)." }, 400);
  const type = photo.type || "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: "bad_file", message: "Only JPEG, PNG or WebP photos are supported." }, 400);
  if (photo.size > 10 * 1024 * 1024) return json({ error: "file_too_large", message: "Photos up to 10 MB are supported — larger photos were rejected." }, 413);
  const session = await sessionFor(request, env);
  const visitor = await ensureVisitor(request, env);
  const meterKey = session ? `acc:${session.email}` : visitor.key;
  const now = new Date();
  const dayPeriod = now.toISOString().slice(0, 10);
  const monthPeriod = now.toISOString().slice(0, 7);
  const tierLimit = session ? monthlyChecksForTier(session.tier) : reviewPlans.guestDaily;
  const period = session ? monthPeriod : dayPeriod;
  if (!(await burst(env, `visual:${meterKey}`, "visual:burst", 10, 60_000))) return json({ error: "rate_limited", message: "Too many checks in a minute — wait a moment." }, 429);
  const used = await countFor(env, meterKey, "visual:allowance", period);
  if (used >= tierLimit) {
    return json({
      error: "limit_reached",
      detail: session ? "Monthly visual-check limit reached. Resets on the 1st (UTC)." : "Daily visual-check limit reached. Resets tomorrow (UTC).",
      usage: { remaining_today: 0, tier: session?.tier ?? "anonymous", per_month: tierLimit },
    }, 429);
  }
  const siteUsed = await countFor(env, "site", "visual:site:day", dayPeriod);
  if (siteUsed >= 600) return json({ error: "site_rate_limited", message: "The checker is very busy right now — please try again in a little while." }, 429);
  const bytes = await photo.arrayBuffer();
  if (bytes.byteLength === 0) return json({ error: "bad_file", message: "That file is empty." }, 400);
  // Real phone photos arrive at 6 MB and 4000 × 3000 px — more than the model
  // call accepts, which used to fail the whole check with a 503 (QA measured
  // it: a 6.2 MB photo died in the tool's error card while a 640 KB sample
  // went through in ~7 s). Shrink here, before the model sees it: a photo too
  // big to decode inside a Worker is refused honestly, and anything else that
  // cannot be decoded still falls through to the model, where the unjudged
  // error state below applies. A refused check consumes nothing.
  if (shrinkDecision(bytes, type) === "refuse") {
    return json({ error: "photo_too_large", message: "This photo is too large for the checker to read here. Export a smaller JPG (up to about 5000 px on the long side) and run the check again." }, 400);
  }
  const shrunk = await shrinkForModel(bytes, type);
  const modelBytes = shrunk ? shrunk.bytes : bytes;
  const modelType = shrunk ? shrunk.type : type;
  // Trial-task settlement (server-only, one row per logical job): measurement
  // reads only what the server reserved and delivered — never the lane, the
  // page's copy, the price or the plan shown. Owner, sample, probe and test
  // runs still settle (the cost is real) but carry props.excluded=1 and never
  // claim the allowance hit.
  const userAgent = request.headers.get("user-agent") ?? "";
  const trialExcluded =
    form.get("sample") === "1" ||
    request.headers.get("x-shipsite-probe") === "1" ||
    /headless|playwright|puppeteer|curl\/|python-requests|Wget|QAProbe/i.test(userAgent) ||
    Boolean(env.SHIPSITE_OWNER_EMAIL && session?.email === env.SHIPSITE_OWNER_EMAIL);
  const trialJob = {
    stableJobId: newTrialTaskJobId(),
    projectId: env.SHIPSITE_PROJECT_ID ?? "prj_440e01ea-f02",
    visitorKey: meterKey,
    path: "/api/check/visual",
    occurredAt: now.toISOString(),
    tier: session ? session.tier : "anonymous",
    access: session && session.tier !== "free" ? "paid" : "free",
    allowance: tierLimit,
    reachedLimit: used === tierLimit - 1,
    excluded: trialExcluded,
  };
  const ruleText = VISUAL_RULES.map((r) => `- "${r.rule}": ${r.requirement}`).join("\n");
  const prompt = `You are checking one marketplace listing photo against ${market} photo rules.
Step 1 — transcribe: read every piece of text, lettering, logo or @handle visible anywhere on the photo — including diagonal, tilted, repeated and semi-transparent stamps burned into the image — and list each one in "text_seen", comma separated; write "none" only when there is no text or logo of any kind.
Step 2 — judge each rule. A store name, @handle, username, web address, signature or stamp burned into the photo IS a watermark: when "text_seen" shows one, the Watermark verdict must be "fail", never "pass". Burned-in promotional text, prices, badges or emojis make Text overlay "fail".
For each rule give the verdict "pass", "fail" or "review" — use "review" only when the photo is too unclear to judge — plus a note of at most 8 words about what you see; never repeat the rule's wording.
Rules:
${ruleText}
Respond with ONLY minified JSON, no prose before or after, exactly in this shape:
{"text_seen":"<every word/mark you see, or none>","findings":[{"rule":"<rule name>","verdict":"pass|fail|review","note":"<what you see, under 10 words>"}]}`;
  const aiUsage = [];
  let text = null;
  for (let attempt = 0; attempt < 2 && !text; attempt++) {
    try {
      const result = await env.AI.run(VISUAL_MODEL, {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: attempt === 0 ? prompt : `${prompt}\nRemember: reply with ONLY the JSON object.` },
              // The model's API takes the object form { url }; the bare string form fails with 3043.
              { type: "image_url", image_url: { url: `data:${modelType};base64,${toBase64(modelBytes)}` } },
            ],
          },
        ],
        max_tokens: 900,
      });
      if (result?.usage && typeof result.usage === "object") aiUsage.push(result.usage);
      // The platform returns a string for prose answers and an already-parsed
      // object when the model emitted valid JSON — accept both.
      const raw = result?.response;
      text = typeof raw === "string" ? raw : raw && typeof raw === "object" ? JSON.stringify(raw) : null;
      if (!text) console.warn("visual-ai-shape: no response");
    } catch {
      console.warn("visual-ai-error");
      break;
    }
  }
  const findings = text ? toFindings(extractFindings(text)) : null;
  // No silent all-PASS: when the model's own transcription shows watermark
  // marks, a "pass" on the Watermark rule is overwritten with "fail" and a
  // note quoting what is stamped on the photo.
  const textSeen = text ? extractTextSeen(text) : null;
  if (findings && watermarkish(textSeen)) {
    const wm = findings.find((f) => f.rule === "Watermark");
    if (wm && wm.verdict === "pass") {
      wm.verdict = "fail";
      wm.note = `Stamped on the photo: ${String(textSeen).trim().replace(/\s+/g, " ").slice(0, 120)}`;
    }
  }
  // A photo the model could not judge is a failed check, never a result: no
  // parseable findings, or every rule falling back to "review", means no
  // judgment was made. The check fails with 503 and consumes nothing — the
  // visitor's allowance and the site counter stay untouched, so the visitor
  // keeps their free check for a photo the model can judge.
  const unjudged = !findings || findings.every((f) => f.verdict === "review");
  if (unjudged) {
    console.warn("visual-ai-unjudged");
    await settleTrialTask(env, { ...trialJob, outcome: "error", reachedLimit: false, costMicros: costMicrosFromUsage(aiUsage) });
    return json(
      {
        error: "visual_check_unjudged",
        message: "The automatic check could not judge this photo. Nothing was counted — please try again or use another photo.",
        usage: { remaining_today: Math.max(0, tierLimit - used), tier: session ? session.tier : "anonymous", per_month: tierLimit },
      },
      503,
    );
  }
  await bump(env, meterKey, "visual:allowance", period);
  await bump(env, "site", "visual:site:day", dayPeriod);
  await settleTrialTask(env, { ...trialJob, outcome: "ok", costMicros: costMicrosFromUsage(aiUsage) });
  const usage = { remaining_today: Math.max(0, tierLimit - used - 1), tier: session ? session.tier : "anonymous", per_month: tierLimit };
  const headers = visitor.setCookie ? { "Set-Cookie": visitor.setCookie } : {};
  return json({ findings, usage }, 200, headers);
}

// ---------------------------------------------------------------------------
// contact + events (D1)
// ---------------------------------------------------------------------------

function contactPathFromReferer(referer) {
  if (!referer) return "";
  try {
    const url = new URL(referer);
    return (url.pathname || "") + (url.search || "");
  } catch {
    return "";
  }
}

// The owner-inbox contract needs shipsite_contact_messages in its exact shape
// (id TEXT "msg_"+16 hex, path, payload JSON, created_at). Databases created
// before that contract hold the older flat shape (name/email/message columns),
// where the contract INSERT fails. Migrate whatever shape is live: create the
// contract table, convert the old rows, drop the old table, rename. Runs once
// per isolate; safe to call on every insert.
let contactContractReady;
function ensureContactContract(env) {
  if (!contactContractReady) {
    contactContractReady = (async () => {
      const info = await env.DB.prepare("PRAGMA table_info(shipsite_contact_messages)").all().catch(() => ({ results: [] }));
      const cols = (info.results ?? []).map((c) => c.name);
      if (!cols.length) return; // table does not exist; ensureSchema creates it
      if (cols.includes("payload")) return; // already the contract shape
      await env.DB.batch([
        env.DB.prepare("CREATE TABLE IF NOT EXISTS shipsite_contact_messages_new ( id TEXT PRIMARY KEY, path TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL )"),
        env.DB.prepare("INSERT INTO shipsite_contact_messages_new (id, path, payload, created_at) SELECT 'msg_' || lower(hex(randomblob(8))), '', json_object('name', COALESCE(name,''), 'email', COALESCE(email,''), 'message', COALESCE(message,''), 'migrated', 1), created_at FROM shipsite_contact_messages"),
        env.DB.prepare("DROP TABLE shipsite_contact_messages"),
        env.DB.prepare("ALTER TABLE shipsite_contact_messages_new RENAME TO shipsite_contact_messages"),
      ]);
    })().catch((error) => {
      contactContractReady = null;
      throw error;
    });
  }
  return contactContractReady;
}

async function siteContact(request, env) {
  if (!env.DB) return json({ error: "server_error", message: "The message store is not configured." }, 503);
  const visitor = await ensureVisitor(request, env);
  if (!(await burst(env, `contact:${visitor.key}`, "contact:burst5m", 3, 5 * 60_000))) {
    return json({ error: "rate_limited", message: "A few messages already arrived from here — please wait a few minutes." }, 429);
  }
  if (!(await burst(env, `contact:${visitor.key}`, "contact:hour", 10, 3_600_000))) {
    return json({ error: "rate_limited", message: "Too many messages this hour." }, 429);
  }
  let payload = null;
  const contentType = request.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    payload = await request.json().catch(() => null);
  } else {
    const form = await request.formData().catch(() => null);
    if (form) payload = { name: form.get("name"), email: form.get("email"), message: form.get("message") };
  }
  if (!payload || typeof payload !== "object") return json({ error: "invalid_request", message: "Send the form as JSON or form data." }, 400);
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 200) : "";
  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) return json({ error: "invalid_email", message: "Add a valid email address so we can reply." }, 400);
  if (!message || message.length > 20_000) return json({ error: "invalid_message", message: "Write your message (up to 20,000 characters)." }, 400);
  await ensureContactContract(env);
  const path = typeof payload.path === "string" && payload.path ? payload.path.slice(0, 300) : contactPathFromReferer(request.headers.get("referer"));
  const row = {
    id: "msg_" + Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, "0")).join(""),
    path,
    payload: JSON.stringify({ name, email, message }),
    created_at: nowIso(),
  };
  const result = await env.DB
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
    .bind(row.id, row.path, row.payload, row.created_at)
    .run();
  if (!result.success) return json({ error: "server_error", message: "The message could not be stored — please try again." }, 503);
  const headers = visitor.setCookie ? { "Set-Cookie": visitor.setCookie } : {};
  return json({ ok: true, stored: true, message: "Thanks — your message is with us. We reply by email." }, 200, headers);
}

// Real, non-identifying proof for the pricing page: how many photo checks
// returned a pass or fail in the last 7 days (probe rows excluded).
async function siteStats(request, env) {
  const headers = { "Cache-Control": "no-store" };
  const unavailable = () => json({ ok: false }, 503, headers);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !env.DB) return unavailable();
  try {
    const now = Date.now();
    // Events could not be persisted under the old schema. Do not publish a
    // partial week as if it were a complete measurement window.
    const covered = await env.DB.prepare(`SELECT 1 AS ok FROM d1_migrations
      WHERE name='0003_events_contract.sql' AND julianday(applied_at) <= julianday(?)`)
      .bind(new Date(now - 7 * 86400000).toISOString()).first();
    if (!covered?.ok) return unavailable();
    const row = await env.DB.prepare(`SELECT COUNT(DISTINCT json_extract(props,'$.attempt_id')) AS n
      FROM shipsite_events WHERE name = 'task_complete' AND occurred_at BETWEEN ? AND ?
      AND json_extract(props,'$.tool') IN ('technical-check','visual-check')
      AND length(json_extract(props,'$.attempt_id')) > 0
      AND coalesce(json_extract(props,'$.probe'),0) = 0
      AND coalesce(json_extract(props,'$.excluded'),0) = 0
      AND coalesce(json_extract(props,'$.test'),0) = 0`)
      .bind(new Date(now - 7 * 86400000).toISOString(), new Date(now).toISOString()).first();
    return Number.isSafeInteger(row?.n) ? json({ ok: true, results7d: row.n }, 200, headers) : unavailable();
  } catch { return unavailable(); }
}

async function siteEvents(request, env) {  if (!env.DB) return json({ ok: false }, 503);
  const visitor = await ensureVisitor(request, env);
  if (!(await burst(env, `events:${visitor.key}`, "events:minute", 60, 60_000))) return json({ error: "rate_limited" }, 429);
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object" || typeof payload.name !== "string" || !payload.name || payload.name.length > 100) {
    return json({ error: "invalid_event" }, 400);
  }
  let props = null;
  if (payload.props && typeof payload.props === "object") {
    try {
      props = JSON.stringify(payload.props).slice(0, 2000);
    } catch {
      props = null;
    }
  }
  // The owner-inbox contract: only the Worker writes the purchase funnel's
  // events and the trial-task settlement (evs_ rows); a browser may never
  // claim one, so these names are 400.
  if (/^(checkout|checkout_started|checkout_completed|purchase|refund|trial_task)$/.test(payload.name)) {
    return json({ error: "restricted_event" }, 400);
  }
  const path = typeof payload.path === "string" && payload.path.length > 0 && payload.path.length <= 300 ? payload.path : null;
  const sid = typeof payload.sid === "string" && /^[0-9a-f]{16}$/.test(payload.sid) ? payload.sid : null;
  const id = `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await env.DB
    .prepare("INSERT INTO shipsite_events (id, name, path, visitor_key, props, sid, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, payload.name, path, visitor.key, props, sid, nowIso())
    .run();
  const headers = visitor.setCookie ? { "Set-Cookie": visitor.setCookie } : {};
  return json({ ok: true }, 200, headers);
}

// ---------------------------------------------------------------------------
// fetch
// ---------------------------------------------------------------------------

function applyBaseHeaders(request, env, headers) {
  const preview = env.SHIPSITE_ENVIRONMENT === "preview";
  headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://*.waffo.ai`);
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  if (!preview) headers.set("X-Frame-Options", "DENY");
  else headers.delete("X-Frame-Options");
  headers.set("Referrer-Policy", referrerPolicyFor(request.url));
  headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
  if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
  // Previews (any host that is not the production domain) stay out of search.
  if (preview) headers.set("X-Robots-Tag", "noindex, nofollow");
}

export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) {
      const redirectHeaders = new Headers({ Location: secureUrl, "Cache-Control": "public, max-age=3600" });
      if (env.SHIPSITE_ENVIRONMENT === "preview") redirectHeaders.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(null, { status: httpsRedirectStatus(request.method), headers: redirectHeaders });
    }
    // Production's workers.dev host hands every URL to the domain (after the
    // http→https hop above, so a plain-http request still reaches https at
    // the same host first and the transport rule holds on every host).
    const domainUrl = workersDevRedirectFor(request.url, env);
    if (domainUrl) {
      const redirectHeaders = new Headers({ Location: domainUrl, "Cache-Control": "public, max-age=3600" });
      return new Response(null, { status: httpsRedirectStatus(request.method), headers: redirectHeaders });
    }
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const api = await handleApi(request, env, url);
      const apiHeaders = new Headers(api.headers);
      applyBaseHeaders(request, env, apiHeaders);
      return new Response(api.body, { status: api.status, statusText: api.statusText, headers: apiHeaders });
    }
    // Custom routes end here; only a static public page can answer from the
    // canonical host instead of its www twin (preview, API, auth and payment
    // paths never redirect — see publicHostRedirect).
    const publicHostUrl = publicHostRedirect(request, env);
    if (publicHostUrl) {
      const redirectHeaders = new Headers({ Location: publicHostUrl, "Cache-Control": "public, max-age=3600" });
      return new Response(null, { status: httpsRedirectStatus(request.method), headers: redirectHeaders });
    }

    const assetsResponse = await env.ASSETS.fetch(request);
    // Production keeps the exact hashed public CSS alive through a deploy's
    // propagation window (see retainedStyle); preview passes straight through.
    const response = await retainedStyle(request, assetsResponse, env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(url.pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    applyBaseHeaders(request, env, headers);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(url.pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },

  // Daily re-verification of the rule library: a rule whose verified date or
  // requirement changed creates an alert record for subscribers' delivery.
  async scheduled(controller, env, ctx) {
    // The events contract's retention: browser-written event rows (evt_) older
    // than 90 days are deleted; purchase-funnel rows (evs_) stay.
    if (env.DB) {
      ctx.waitUntil(
        env.DB.prepare("DELETE FROM shipsite_events WHERE id LIKE 'evt%' AND occurred_at < ?")
          .bind(new Date(Date.now() - 90 * 86_400_000).toISOString())
          .run()
          .catch(() => {}),
      );
    }

    ctx.waitUntil(reverifyRules(env));
  },
};
