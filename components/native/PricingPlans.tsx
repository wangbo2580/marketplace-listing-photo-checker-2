"use client";

import { useEffect, useState } from "react";
import plans from "@/lib/review-plans.json";

const UNAVAILABLE_NOTICE = "Batch Pass is in development and is not for sale yet. No payment is required.";

export default function PricingPlans() {
  const { guestDaily, monthly, batchPass } = plans;
  // The Worker sends a browser navigation to /pricing/?checkout=unavailable&plan=…
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setNotice(query.get("checkout") === "unavailable" && query.get("plan") === "batch-pass");
  }, []);
  return (
    <section className="plans" id="plans-area" aria-label="Access and planned pricing">
      {notice ? (
        <p className="plans-note" role="status" data-checkout-notice>
          {UNAVAILABLE_NOTICE}
        </p>
      ) : null}
      <div className="tiers">
        <article className="tier reco" data-plan="free">
          <h3>Free · Available now</h3>
          <p className="priceline"><span className="price">$0</span> No card required</p>
          <ul>
            <li>Technical checks, cover previews and individual downloads are free on your device</li>
            <li>{guestDaily} free cloud visual check per day as a guest</li>
            <li>{monthly.free} per month with a free account</li>
          </ul>
          <a className="btn-primary" href="/#checker">Check photos free</a>
        </article>
        <article className="tier" data-plan="batch-pass">
          <h3>Batch Pass · In development</h3>
          <p className="priceline"><span className="price">${batchPass.priceUsd}</span> USD one-time</p>
          <ul>
            <li>Planned for 7 days ({batchPass.hours} hours) from payment confirmation. No automatic renewal.</li>
            <li>Planned tools would group products by SKU and export only changed files</li>
            <li>No extra cloud visual checks</li>
          </ul>
          {/* Sales are paused (review-plans.json salesOpen false): the checkout
              entry point stays in its pending state and buys nothing. */}
          <a
            className="btn-primary"
            href="/api/pay/checkout?plan=batch-pass"
            data-shipsite-checkout
            data-product="batch-pass"
            data-soon="true"
            aria-disabled="true"
          >
            Unavailable for purchase
          </a>
        </article>
      </div>
    </section>
  );
}
