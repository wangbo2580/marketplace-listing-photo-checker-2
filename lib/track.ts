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
