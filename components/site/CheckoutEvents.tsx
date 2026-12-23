"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/track";

// Session creation and payment are Worker events. Only record intent here.
export default function CheckoutEvents() {
  useEffect(() => {
    const selector = "[data-shipsite-checkout][data-product]";
    const seen = new Set<string>();
    const send = (name: string, el: Element) => {
      if (el.closest("[data-example-output], [hidden]")) return;
      const offer_id = el.getAttribute("data-product");
      const moment = el.getAttribute("data-shipsite-moment") || "page";
      const variant = el.getAttribute("data-shipsite-variant") || "standard";
      const key = [name, moment, variant, offer_id].join("/");
      if (seen.has(key)) return;
      seen.add(key);
      trackEvent(name, { offer_id, moment, variant, version: "v2-ab" });
    };
    const visible = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting && e.intersectionRatio > 0) send("paywall_shown", e.target);
    }, { threshold: [0, 0.01] });
    const watch = () => document.querySelectorAll(selector).forEach(el => visible.observe(el));
    const updates = new MutationObserver(watch);
    updates.observe(document.body, { childList: true, subtree: true });
    watch();
    const click = (event: MouseEvent) => {
      const el = event.target instanceof Element && event.target.closest(selector);
      if (el) send("cta_click", el);
    };
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("click", click, true);
      visible.disconnect();
      updates.disconnect();
    };
  }, []);
  return null;
}
