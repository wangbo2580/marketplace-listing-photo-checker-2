// Pricing: the page buyers know. The petrol field opens the page and
// carries the h1, the one lede and the three plan cards with every price
// in one look at 1440px; below come the comparison table, the market
// note, billing questions and the trust line. The billing toggle opens on
// the contract's default (monthly) and only switches which set of cards
// shows. Paid tiers carry a "Coming soon" note instead of a buy control:
// the payment platform is not connected yet, so there is nothing to buy
// today; the cards keep their prices for the day payments connect.

import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import { renderCopy } from "./copy";
import PricingPlans, { type PlanCardData } from "./PricingPlans";
import BillingPortal from "./BillingPortal";

type Section = PageContent["sections"][number];


type TableShape = {
  columns: string[];
  rows: { cells: string[] }[];
  caption?: string;
  lastCheckedAt?: string;
};

/** The five plan cards, composed from the pricing contract's figures and
 * the approved copy's own facts. The big figure is always what the buyer
 * pays today: $4 intro with $9 struck beside it; yearly as the monthly
 * equivalent with the saving and the billed-yearly note. */
function planCards(bodyFor: (title: string) => string): PlanCardData[] {
  return [
    {
      key: "free",
      billing: "both",
      name: "Free",
      big: "$0",
      per: "",
      features: [
        "Every technical check in your browser, no limit",
        "1 visual check a day without an account",
        "Sign in with Google for 30 visual checks a month",
        "Resized copy for any size or ratio failure",
      ],
      body: bodyFor("Free"),
      ctaLabel: "Check photos free",
      ctaHref: "/",
    },
    {
      key: "pro",
      billing: "monthly",
      name: "Pro – most popular",
      big: "$4",
      per: "first month",
      was: "$9",
      then: "then $9 a month",
      renew: "Renews at $9 a month until you cancel.",
      highlighted: true,
      features: [
        "150 visual checks a month",
        "Background, watermark and text-overlay review on every photo",
        "All technical checks in the browser, unlimited",
        "Resized copies for size or ratio failures",
        "Rule-change alerts for your selected platforms",
        "Cancel in your account settings, no ticket needed",
      ],
      body: bodyFor("Pro – most popular"),
      ctaLabel: "Start Pro",
      ctaHref: "/api/pay/checkout?plan=pro",
      product: "pro",
    },
    {
      key: "pro-annual",
      billing: "yearly",
      name: "Pro yearly",
      big: "$7.50",
      per: "a month",
      save: "17% under monthly",
      billedNote: "billed $90 yearly",
      renew: "Renews at $90 a year until you cancel.",
      features: [
        "150 visual checks a month, the same as monthly",
        "Background, watermark and text-overlay review on every photo",
        "All technical checks in the browser, unlimited",
        "Rule-change alerts for your selected platforms",
        "Cancel in your account settings, no ticket needed",
      ],
      body: bodyFor("Pro yearly"),
      ctaLabel: "Start Pro yearly",
      ctaHref: "/api/pay/checkout?plan=pro-annual",
      product: "pro-annual",
    },
    {
      key: "studio",
      billing: "monthly",
      name: "Studio",
      big: "$19",
      per: "a month",
      renew: "Renews at $19 a month until you cancel.",
      features: [
        "500 visual checks a month",
        "For batching whole closets or stores before listing",
        "All technical checks in the browser, unlimited",
        "Resized copies for size or ratio failures",
        "Priority rule-change alerts",
        "Cancel in your account settings, no ticket needed",
      ],
      body: bodyFor("Studio"),
      ctaLabel: "Start Studio",
      ctaHref: "/api/pay/checkout?plan=studio",
      product: "studio",
    },
    {
      key: "studio-annual",
      billing: "yearly",
      name: "Studio yearly",
      big: "$15.83",
      per: "a month",
      save: "about 17% under monthly",
      billedNote: "billed $190 yearly",
      renew: "Renews at $190 a year until you cancel.",
      features: [
        "500 visual checks a month, the same as monthly",
        "For batching whole closets or stores before listing",
        "All technical checks in the browser, unlimited",
        "Priority rule-change alerts",
        "Cancel in your account settings, no ticket needed",
      ],
      body: bodyFor("Studio yearly"),
      ctaLabel: "Start Studio yearly",
      ctaHref: "/api/pay/checkout?plan=studio-annual",
      product: "studio-annual",
    },
  ];
}

function renderBelow(s: Section, faq: PageContent["faq"]): ReactNode {
  switch (s.id) {
    case "comparison": {
      const tbl = s.table as TableShape | undefined;
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="tablewrap">
              {tbl ? (
                <table className="ktable">
                  {tbl.caption ? <caption className="visually-hidden-caption">{tbl.caption}</caption> : null}
                  <thead>
                    <tr>
                      {tbl.columns.map((h, j) => (
                        <th key={j} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tbl.rows.map((row, j) => (
                      <tr key={j}>
                        {row.cells.map((cell, k) =>
                          k === 0 ? (
                            <th key={k} scope="row">
                              {cell}
                            </th>
                          ) : (
                            <td key={k}>{cell}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          </div>
        </section>
      );
    }
    case "plans":
      return null; // the plan cards render in the field above, under this section's own anchor
    case "faq":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p> : null}
            <div className="faq faq-details">
              {(faq ?? []).map((f, j) => (
                <details key={j} {...(j === 0 ? { open: true } : {})}>
                  <summary>{f.question}</summary>
                  <p>{renderCopy(f.answer, `faq-${j}`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      );
    default:
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body prose">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
          </div>
        </section>
      );
  }
}

export default function PricingPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const plansSection = content.sections.find((s) => s.id === "plans");
  const bodyFor = (title: string) =>
    plansSection?.items?.find((i) => i.title === title)?.body ?? "";
  const quietCta = (content.ctas ?? []).find((c) => !c.primary);
  const plansBlocks = (
    <>
      <PricingPlans plans={planCards(bodyFor)} defaultBilling="monthly" />
      <BillingPortal manageLabel={t.managePlan} />
    </>
  );
  return (
    <>
      <div className="field-hero field-inner">
        <SiteHeader config={config} currentPath={route.path} t={t} />
        <main id="main">
          <div className="wrap pagehead">
            <h1 className="display-sm">{content.h1}</h1>
            {content.heroText ? (
              <p className="lede-p">{renderCopy(content.heroText, "lede")}</p>
            ) : null}
            {quietCta ? (
              <p className="quietcta">
                <a href={quietCta.href}>{quietCta.label}</a>
              </p>
            ) : null}
          </div>
          {plansSection ? (
            <div className="wrap" id={plansSection.id}>
              <div className="planshead">
                <h2 className="sec-title">{plansSection.title}</h2>
                {plansSection.body ? (
                  <p className="sec-body">{renderCopy(plansSection.body, "plans-b")}</p>
                ) : null}
              </div>
              {plansBlocks}
            </div>
          ) : (
            <div className="wrap">{plansBlocks}</div>
          )}
        </main>
      </div>
      <div className="below">
        {content.sections.map((s) => renderBelow(s, content.faq))}
      </div>
      <SiteFooter config={config} t={t} />
    </>
  );
}
