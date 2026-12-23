import plans from "@/lib/review-plans.json";

export default function PricingPlans() {
  const { guestDaily, monthly, batchPass } = plans;
  return (
    <section className="plans" id="plans-area" aria-label="Access and planned pricing">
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
            onClick={event => event.preventDefault()}
          >
            Unavailable for purchase
          </a>
        </article>
      </div>
    </section>
  );
}
