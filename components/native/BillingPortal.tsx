"use client";

// The self-serve control the pricing contract asks for: once /api/pay/plan
// answers and the visitor is signed in on a paid plan, the page carries a
// link to the billing portal (manage or cancel, no support ticket needed).
// Before that answer — signed out, free tier, payments not connected — the
// page renders nothing extra.

import { useEffect, useState } from "react";

export default function BillingPortal({ manageLabel }: { manageLabel: string }) {
  const [portal, setPortal] = useState(false);
  useEffect(() => {
    let dead = false;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (dead || !data || typeof data !== "object") return;
        const viewer = data as { tier?: string; signed_in?: boolean };
        if (viewer.signed_in && viewer.tier && viewer.tier !== "free") setPortal(true);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, []);
  if (!portal) return null;
  return (
    <p className="portalline">
      <a data-shipsite-billing-portal href="/api/pay/portal">
        {manageLabel}
      </a>
    </p>
  );
}
