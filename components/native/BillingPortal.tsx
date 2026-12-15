"use client";

// The self-serve control the pricing contract asks for: a visible link to
// the billing portal, where a buyer can update the payment method or
// cancel the plan. Rendered for every visitor — the portal itself asks a
// signed-out visitor to sign in first, and a buyer who cannot find where
// to cancel is the buyer who disputes the charge with their bank.

export default function BillingPortal({ manageLabel }: { manageLabel: string }) {
  return (
    <p className="portalline">
      <a data-shipsite-billing-portal href="/api/pay/portal">
        {manageLabel}
      </a>
    </p>
  );
}
