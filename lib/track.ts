"use client";

// The site's own data lines. Every event is appended to
// window.__shipsiteEvents (the visit record QA reads) and sent to the
// Worker's event route with sendBeacon where available. Aggregate mode:
// no session id, nothing kept in the browser.

type EventRecord = { name: string; path: string; at: number };

declare global {
  interface Window {
    __shipsiteEvents?: EventRecord[];
  }
}

export function trackEvent(name: string, props: Record<string, unknown> = {}): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  try {
    (window.__shipsiteEvents ??= []).push({ name, path, at: Date.now() });
  } catch {
    /* the visit record is best-effort */
  }
  const body = JSON.stringify({ name, path, props });
  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {
    /* fall through to fetch */
  }
  void fetch("/api/_site/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

// The selling funnel, as owner-accounts.md specifies it: a per-browser ref,
// paywall_shown when a data-shipsite-paywall card becomes visible, and every
// data-shipsite-cta link decorated with sfr/offer/variant/moment query
// parameters the checkout route reads into its metadata.
type FunnelState = { version: string; ref: string; events: unknown[] };

declare global {
  interface Window {
    __shipsiteFunnel?: FunnelState;
  }
}

export function installShipsiteFunnel(track: (name: string, props: Record<string, unknown>) => void): FunnelState | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  const MOMENTS = ["wait", "limit", "result", "export", "return", "page"];
  const TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  const VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  const ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const state: FunnelState = { version: "selling-funnel.v1", ref, events: [] };
  window.__shipsiteFunnel = state;
  function tagsOf(el: Element): Record<string, string> {
    const out: Record<string, string> = {};
    const moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    const offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    const variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }
  function own(el: Element): Record<string, string> {
    const out = tagsOf(el);
    const wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) {
      const w = tagsOf(wall);
      for (const key in w) if (!(key in out)) out[key] = w[key];
    }
    return out;
  }
  function report(name: string, props: Record<string, unknown>) {
    const body = Object.assign({}, props, { ref });
    state.events.push({ name, props: body, at: new Date().toISOString() });
    try {
      track(name, body);
    } catch {
      /* the funnel is best-effort */
    }
  }
  function decorate(a: Element) {
    if (!a.getAttribute || !a.getAttribute("href")) return;
    try {
      const url = new URL(a.getAttribute("href") as string, location.href);
      if (url.origin !== location.origin) return;
      const t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      const next = url.pathname + url.search + url.hash;
      if (a.getAttribute("href") !== next) a.setAttribute("href", next);
    } catch {
      /* an unparseable href is left alone */
    }
  }
  function shown(el: Element): boolean {
    if (el.closest("[hidden]") || el.closest('[aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0;
  }
  const showing = new WeakSet<Element>();
  function scan() {
    document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => {
      const now = shown(el);
      if (now && !showing.has(el)) {
        showing.add(el);
        report("paywall_shown", tagsOf(el));
      } else if (!now && showing.has(el)) showing.delete(el);
    });
    document.querySelectorAll("a[data-shipsite-cta]").forEach(decorate);
  }
  scan();
  new MutationObserver(() => scan()).observe(document.body, { childList: true, subtree: true, attributes: true });
  window.addEventListener("load", () => scan());
  document.addEventListener("transitionend", () => scan());
  document.addEventListener("animationend", () => scan());
  return state;
}
