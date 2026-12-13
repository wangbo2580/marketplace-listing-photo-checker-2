import { Section as ReadingSection } from "../Layout";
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
import ResultsProof from "./ResultsProof";

type Section = PageContent["sections"][number];


type TableShape = {
  columns: string[];
  rows: { cells: string[] }[];
  caption?: string;
  lastCheckedAt?: string;
};

/** The five plan cards, composed from the pricing contract's figures and
 * the approved copy's own facts. The big figure is always what the buyer
 * pays today: $8 intro with $9 struck beside it; yearly as the monthly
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
        "Presets for eBay, Etsy, Mercari, Poshmark, Vinted, Depop and Facebook Marketplace",
        "Every finding is advisory — the marketplace makes the final call",
      ],
      body: bodyFor("Free"),
      ctaLabel: "Check photos free",
      ctaHref: "/",
    },
    {
      key: "review",
      billing: "monthly",
      name: "Review – most popular",
      big: "$8",
      per: "first month",
      was: "$10",
      then: "then $10 a month",
      highlighted: true,
      features: [
        "Spot distracting backgrounds, possible watermarks and text overlays",
        "Pay for a plan only if you need visual feedback",
      ],
      body: bodyFor("Review – most popular"),
      ctaLabel: "Start Review for $8",
      ctaHref: "/api/pay/checkout?plan=review",
      product: "review",
    },
    {
      key: "review-annual",
      billing: "yearly",
      name: "Review yearly",
      big: "$8",
      per: "a month",
      save: "20% under monthly",
      billedNote: "billed $96 yearly",
      features: [
        "Everything in Review monthly",
      ],
      body: bodyFor("Review yearly"),
      ctaLabel: "Start Review yearly",
      ctaHref: "/api/pay/checkout?plan=review-annual",
      product: "review-annual",
    },
    {
      key: "studio",
      billing: "monthly",
      name: "Studio",
      big: "$30",
      per: "a month",
      features: [
        "Review several angles in one run",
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
      big: "$24",
      per: "a month",
      save: "about 20% under monthly",
      billedNote: "billed $288 yearly",
      features: [
        "Everything in Studio monthly",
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
        <ReadingSection id={s.id} key={s.id} title={s.title}>
          {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
            <div className="ss-scroll">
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
        </ReadingSection>
      );
    }
    case "plans":
      return null; // the plan cards render in the field above, under this section's own anchor
    case "faq":
    default:
      return (
        <ReadingSection id={s.id} key={s.id} title={s.title}>
          {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
          {s.id === "faq" ? (faq ?? []).map((f, j) => (
            <details key={j}>
              <summary>{f.question}</summary>
              <p>{renderCopy(f.answer, `faq-${j}`)}</p>
            </details>
          )) : null}
        </ReadingSection>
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
      <main id="main">
      <div className="field-hero field-inner">
        <SiteHeader config={config} currentPath={route.path} t={t} skipTo="#plans" />
          <div className="wrap pagehead ss-flow">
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
              <div className="planshead ss-flow">
                <h2 className="sec-title">{plansSection.title}</h2>
                {plansSection.body ? (
                  <p>{renderCopy(plansSection.body, "plans-b")}</p>
                ) : null}
                {plansSection.note ? (
                  <p className="plans-note">{renderCopy(plansSection.note, "plans-note")}</p>
                ) : null}
                <ResultsProof />
              </div>
              {plansBlocks}
            </div>
          ) : (
            <div className="wrap">{plansBlocks}</div>
          )}
      </div>
      <div className="below">
        {content.sections.map((s) => renderBelow(s, content.faq))}
        <ReadingSection id="related-guide" title="Related guide">
          <p>
              New to listing-photo rules, or relisting a photo a marketplace rejected?{" "}
              <a href="/how-to-check-your-listing-photos/">How to check your marketplace listing photos</a>{" "}
              walks through the free check step by step.
          </p>
        </ReadingSection>
      </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
