"use client";

// The self-serve control the pricing contract asks for: the pricing page
// always carries a way to manage or cancel a plan. Signed out, the portal
// answers with its own sign-in page; signed in, it is the visitor's billing
// portal. The link is unconditional so a signed-out visitor can still find it.

export default function BillingPortal({ manageLabel }: { manageLabel: string }) {
  return (
    <p className="portalline">
      <a data-shipsite-billing-portal href="/api/pay/portal">
        {manageLabel}
      </a>
    </p>
  );
}
