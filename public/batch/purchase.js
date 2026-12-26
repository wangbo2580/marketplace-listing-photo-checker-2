// The marker only remembers an explicit click for one OAuth return. The
// Worker always authorizes the actual POST using the authenticated session.
const cookie = "__Host-batch-intent";
const flags = "; Path=/; SameSite=Lax; Secure";

export function available(plan) {
  return !!(plan?.sales_open && plan.batch_pass?.available &&
    plan.batch_pass.priceUsd === 3.99 && plan.batch_pass.hours === 168 &&
    plan.batch_pass.autoRenews === false);
}

export async function readPlan() {
  const response = await fetch("/api/pay/plan", {cache:"no-store",signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error("Cannot check access");
  return response.json();
}

// Keep the native navigation inside the click. No asynchronous popup is
// required, even when the customer has selected files in another tab.
export function beginPurchase(form) {
  const nonce = crypto.randomUUID();
  document.cookie = cookie + "=" + nonce + "; Max-Age=600" + flags;
  const auth = new URL("/api/auth/google/start", location.origin);
  auth.searchParams.set("next", "/batch/checkout/#" + nonce);
  if (form.target === "_blank") window.open(auth.href,"_blank","noopener");
  else location.assign(auth.href);
}

export function consumeIntent() {
  const nonce = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);
  if (!/^[a-f0-9-]{36}$/.test(nonce) ||
      !document.cookie.split(/;\s*/).includes(cookie+"="+nonce)) return false;
  document.cookie = cookie + "=; Max-Age=0" + flags;
  return true;
}
