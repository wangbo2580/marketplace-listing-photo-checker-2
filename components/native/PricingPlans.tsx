"use client";

// The plan cards under the billing toggle. All five plans (monthly and
// yearly alike) are rendered into the HTML; the toggle only switches which
// set is visible. Paid tiers carry a "Coming soon" note instead of a buy
// control: the site launches free first and the payment platform is not
// connected yet, so there is nothing to buy today. When payments connect,
// these cards take the checkout anchor back.
// Figures come from the pricing
// contract via the page (the big figure is always what the buyer pays
// today; the struck regular price and "then $X/mo" stand beside it).

import { useState } from "react";

export type PlanCardData = {
  key: string;
  /** Which billing view shows the card: "both" is always visible. */
  billing: "monthly" | "yearly" | "both";
  name: string;
  /** The big figure: what the buyer pays today (intro price or monthly equivalent). */
  big: string;
  /** The period under/next to the big figure. */
  per: string;
  /** The regular price, struck through beside an intro price. */
  was?: string;
  /** The renewal line beside the buy button: price and period. */
  renew?: string;
  /** "then $X/mo" under an intro price. */
  then?: string;
  /** Saving line for yearly plans. */
  save?: string;
  /** "billed $Y yearly" beside the monthly equivalent. */
  billedNote?: string;
  features: string[];
  /** Approved copy body from content/pricing.json plans.items. */
  body: string;
  ctaLabel: string;
  ctaHref: string;
  /** Tier id: marks a paid plan — it renders "Coming soon", not a buy control. */
  product?: string;
  highlighted?: boolean;
};

export default function PricingPlans({
  plans,
  defaultBilling,
}: {
  plans: PlanCardData[];
  defaultBilling: "monthly" | "yearly";
}) {
  const [billing, setBilling] = useState<"monthly" | "yearly">(defaultBilling);
  const visible = (b: PlanCardData["billing"]) => b === "both" || b === billing;
  return (
    <section className="plans" id="plans-area" role="region" aria-label="Plans">
      <div className="billingtoggle" role="group" aria-label="Billing period">
        <button
          type="button"
          className="billbtn"
          aria-pressed={billing === "monthly"}
          onClick={() => setBilling("monthly")}
        >
          Monthly
        </button>
        <button
          type="button"
          className="billbtn"
          aria-pressed={billing === "yearly"}
          onClick={() => setBilling("yearly")}
        >
          Yearly
        </button>
      </div>
      <div className="yearsummary ss-flow" hidden={billing === "yearly"}>
        {plans
          .filter((p) => p.billing === "yearly")
          .map((p) => (
            <p key={p.key}>
              <strong>{p.name}:</strong> {p.body}
            </p>
          ))}
      </div>
      <div className="tiers">
        {plans.map((p) => (
          <article
            key={p.key}
            className={p.highlighted ? "tier reco" : "tier"}
            hidden={!visible(p.billing)}
            data-plan={p.key}
          >
            <h3>{p.name}</h3>
            <p className="priceline">
              <span className="price">{p.big}</span>
              {p.per ? <span className="per">{p.per}</span> : null}
            </p>
            {p.was ? (
              <p className="was">
                <s>{p.was}</s> regular
              </p>
            ) : null}
            {p.then ? <p className="then">{p.then}</p> : null}
            {p.save || p.billedNote ? (
              <p className="yearnote">
                {[p.save, p.billedNote].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <ul>
              {p.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
            {p.body ? <p className="planbody">{p.body}</p> : null}
            {p.product ? (
              <>
                <p className="ctacopy">{p.ctaLabel}</p>
                <p className="rennote">
                  {p.name === "Studio"
                    ? "Coming soon — Studio opens once Pro is live."
                    : "Coming soon — Pro checkout opens with accounts."}
                </p>
              </>
            ) : (
              <a className="btn-primary" href={p.ctaHref}>
                {p.ctaLabel}
              </a>
            )}
            {p.renew ? <p className="rennote">{p.renew}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
}
