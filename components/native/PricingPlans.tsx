"use client";

import { useEffect, useState } from "react";
import { available, beginPurchase, readPlan } from "../../public/batch/purchase.js";
import plans from "@/lib/review-plans.json";

function PlanArt({ batch = false }: { batch?: boolean }) {
  return (
    <svg className="plan-art" viewBox="0 0 108 84" fill="none" stroke="#15594f" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {batch && <path d="M13 65V24q0-5 5-5h22l7 7h38q5 0 5 5v34z" fill="#8ed4bd" />}
      <g transform={batch ? "rotate(9 62 42) translate(8 -5)" : "rotate(-8 52 40)"}>
        <rect x="20" y="13" width="63" height="55" rx="6" fill="#fff" />
        <rect x="27" y="20" width="49" height="36" rx="2" fill="#dcf3ea" strokeWidth="1.5" />
        <circle cx="63" cy="30" r="4.5" stroke="none" fill="#e7a949" />
        <path d="M28 47l13-13 13 13 8-7 13 12v3H28z" stroke="none" fill="#4d9985" />
      </g>
      {batch ? (
        <g>
          <path d="M13 66l7-27q1-4 6-4h66q5 0 4 5l-7 28q-1 4-6 4H18q-6 0-5-6Z" fill="#bcead8" />
          <path d="M43 49h7l-8 10h7m6-10-1 10m6 0 1-10h4a3 3 0 0 1 0 6h-5" />
        </g>
      ) : (
        <g>
          <circle cx="80" cy="57" r="15" fill="#0e6b5b" stroke="#fff" strokeWidth="3" />
          <path d="m74 57 4 4 8-9" stroke="#fff" strokeWidth="2.8" />
        </g>
      )}
    </svg>
  );
}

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
    <section id="plans" aria-label="Compare photo tools">
      <div id="plans-area" className="price-options">
        <article className="price-option" data-plan="free">
          <header>
            <h2>Free</h2>
            <div className="plan-amount"><strong>$0</strong> No card required</div>
            <PlanArt />
          </header>
          <ul>
            <li>Unlimited file and size checks</li>
            <li>Cover previews and individual downloads</li>
            <li>{guestDaily} cloud check per day as a guest</li>
            <li>{monthly.free} cloud checks per month when signed in</li>
          </ul>
          <div className="price-actions">
            <a className="btn-primary price-free" href="/#checker">Check photos free</a>
            <small>File checks run on your device</small>
          </div>
        </article>
        <article className="price-option price-pass" data-plan="batch-pass">
          <header>
            <h2>Batch Pass <span>7 days</span></h2>
            <div className="plan-amount"><strong>&#36;{batchPass.priceUsd}</strong> USD one-time</div>
            <PlanArt batch />
          </header>
          <ul>
            <li>Group multiple products by SKU</li>
            <li>Export only changed photos in one ZIP</li>
            <li>Up to 40 photos and 80 MB per batch</li>
            <li>{batchPass.hours} hours of access, no automatic renewal</li>
          </ul>
          <div className="price-actions">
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
                <button type="submit" className="btn-primary" aria-describedby={status === "guest" ? "price-signin" : undefined} disabled={busy || status === "loading"}>
                  {busy ? "Opening checkout…" : "Buy 7-Day Pass — $3.99"}
                </button>
              </form>}
            {status === "active" ? <small>Your pass is active</small> :
              <a className="price-trial" href="/batch/">Try one SKU free</a>}
          </div>
        </article>
        {status === "guest" && <p className="price-signin" id="price-signin">Sign in with Google to buy a pass. Waffo checkout opens automatically.</p>}
      </div>
    </section>
  );
}
