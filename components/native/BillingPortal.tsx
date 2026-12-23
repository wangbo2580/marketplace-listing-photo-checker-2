"use client";

export default function BillingPortal({ manageLabel }: { manageLabel: string }) {
  return (
    <p className="portalline">
      <a data-shipsite-billing-portal href="/api/pay/portal">
        {manageLabel}
      </a>
    </p>
  );
}
