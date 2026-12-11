"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/track";

// Payment-conversion tracking (strat-2026-12-11-1c3e04ff, with
// strat-2026-12-11-5857c873 / 685b2767). Two funnel lines the pricing
// decision needs, both fired through lib/track's trackEvent so they land in
// the same visit record and /api/_site/events table as the tool's events:
//  - checkout_started: any anchor marked data-shipsite-checkout that the
//    visitor presses, with `offer` = the `plan` query param of its href
//    when it has one;
//  - checkout_completed: once per page load, when the visitor comes back
//    from a successful payment (payment_status=success in the query, or a
//    /pay/success or /checkout/success path), with `plan` when the return
//    URL carries it.
// One document-level listener is installed at most per page, and everything
// runs inside try/catch: analytics must never break the page.
export default function CheckoutEvents() {
  useEffect(() => {
    const fire = (name: string, props: Record<string, unknown> = {}) => {
      try {
        trackEvent(name, props);
      } catch {
        /* best-effort */
      }
    };

    const w = window as any;
    if (!w.__shipsiteCheckoutEvents) {
      w.__shipsiteCheckoutEvents = true;
      try {
        document.addEventListener(
          "click",
          (event) => {
            try {
              const target = event.target as Element | null;
              const control = target?.closest?.("a[data-shipsite-checkout]");
              if (!control) return;
              let plan: string | null = null;
              const href = control.getAttribute("href");
              if (href) {
                try {
                  plan = new URL(href, window.location.href).searchParams.get("plan");
                } catch {
                  plan = null;
                }
              }
              fire("checkout_started", plan ? { offer: plan } : {});
            } catch {
              /* the click keeps working */
            }
          },
          true,
        );
      } catch {
        /* the page keeps working */
      }
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const path = window.location.pathname;
      const paid =
        params.get("payment_status") === "success" || /\/(?:pay|checkout)\/success\/?$/.test(path);
      if (paid) {
        const plan = params.get("plan");
        fire("checkout_completed", plan ? { plan } : {});
      }
    } catch {
      /* best-effort */
    }
  }, []);

  return null;
}
