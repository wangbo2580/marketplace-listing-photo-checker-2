"use client";

import { useEffect, useState } from "react";
import { available, beginPurchase, readPlan } from "../../public/batch/purchase.js";
import plans from "@/lib/review-plans.json";

export default function PricingPlans() {
  const { guestDaily, monthly, batchPass } = plans;
  const [status,setStatus] = useState<"loading"|"guest"|"signed"|"active"|"error">("loading");
  const [busy,setBusy] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    let request = 0;
    const refresh = () => {
      const id = ++request;
      setBusy(false);
      readPlan().then(plan => {
        if (current && id === request) setStatus(plan.access?.active ? "active" : !available(plan) ? "error" :
          plan.access?.signedIn ? "signed" : "guest");
      }).catch(() => { if (current && id === request) setStatus("error"); });
    };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    refresh();
    window.addEventListener("pageshow",restore);
    window.addEventListener("focus",refresh);
    return () => {
      current = false;
      window.removeEventListener("pageshow",restore);
      window.removeEventListener("focus",refresh);
    };
  },[retry]);
  return (
    <section className="plans" id="plans-area" aria-label="Free and paid tools">
      <div className="tiers">
        <article className="tier reco" data-plan="free">
          <h3>Free · Available now</h3>
          <p className="priceline"><span className="price">$0</span> No card required</p>
          <ul>
            <li>Unlimited technical checks, cover previews and individual downloads</li>
            <li>{guestDaily} free cloud visual check per day as a guest</li>
            <li>{monthly.free} per month with a free account</li>
          </ul>
          <a className="btn-primary" href="/#checker">Check photos free</a>
        </article>
        <article className="tier" data-plan="batch-pass">
          <h3>Batch Pass · 7 days</h3>
          <p className="priceline"><span className="price">${batchPass.priceUsd}</span> USD one-time</p>
          <ul>
            <li>7 days ({batchPass.hours} hours) from payment confirmation. No automatic renewal.</li>
            <li>Group by SKU and download changed files in one ZIP</li>
            <li>No extra cloud visual checks</li>
          </ul>
          <div style={{ marginTop: "auto", display: "grid", gap: "0.65rem" }}>
            {status === "active" ? <a className="btn-primary" href="/batch/">Open my Batch Pass</a> :
              status === "error" ? <button className="btn-primary" type="button" onClick={() => {
                setStatus("loading"); setRetry(n => n+1);
              }}>Checkout unavailable · Retry</button> :
              <form method="post" action="/api/pay/checkout" onSubmit={event => {
                if (busy || status === "loading") { event.preventDefault(); return; }
                if (status === "guest") {
                  event.preventDefault();
                  beginPurchase(event.currentTarget);
                }
                setBusy(true);
              }}>
                <input type="hidden" name="plan" value="batch-pass" />
                <button type="submit" className="btn-primary" disabled={busy || status === "loading"}>
                  {busy ? "Opening checkout…" : "Buy 7-Day Pass — $3.99"}
                </button>
              </form>}
            {status === "guest" && <small>Sign in with Google, then continue automatically to Waffo.</small>}
            {status !== "active" && <a style={{textDecoration: "underline"}} href="/batch/">Try one SKU free</a>}
          </div>
        </article>
      </div>
    </section>
  );
}
