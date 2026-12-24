"use client";

// The Batch Pass call to action on the pricing page. The link is the site's
// checkout entry point (data-shipsite-checkout); a click starts the same
// same-site POST the batch tool uses, so the order is created only on the
// visitor's action and never by a plain link being followed or crawled.
export default function BatchPassCheckout({ priceUsd }: { priceUsd: number }) {
  async function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    const a = e.currentTarget;
    a.setAttribute("aria-busy", "true");
    try {
      const r = await fetch("/api/pay/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "plan=batch-pass",
        credentials: "same-origin",
      });
      const location = r.headers.get("Location");
      if (r.status === 303 && location) { window.location.assign(location); return; }
      // Not signed in, or checkout unavailable: the batch tool explains both and has the sign-in.
      window.location.assign("/batch/#return?checkout=" + (r.status === 401 ? "signin" : "unavailable"));
    } catch {
      window.location.assign("/batch/#return?checkout=unavailable");
    }
  }
  return (
    <a className="btn-primary" href="/api/pay/checkout?plan=batch-pass" data-shipsite-checkout data-product="batch-pass" onClick={onClick}>
      Buy Batch Pass · ${priceUsd.toFixed(2)}
    </a>
  );
}
