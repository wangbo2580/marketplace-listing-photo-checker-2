import { Section as ReadingSection } from "../Layout";
// Pricing: the page buyers know. The petrol field opens the page and
// carries the h1, the one lede and the plan cards with every price in one
// look at 1440px; below come the comparison table, billing questions and
// the trust line. The billing toggle opens on the contract's default
// (monthly) and only switches which set of cards shows; both sets stay in
// the HTML. Paid tiers take the checkout anchor straight to that plan's
// own checkout at the contract's prices ($9/$90 Pro, $19/$190 Studio);
// the Free card returns to the checker.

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
 * pays today: intro with renewal below it; yearly as the monthly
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
        "Unlimited on-device technical checks — size, ratio, format, duplicates",
        "Presets for eBay, Etsy and Facebook Marketplace",
        "No account, no daily count",
      ],
      body: bodyFor("Free"),
      ctaLabel: "Check photos free",
      ctaHref: "/",
    },
    {
      key: "pro",
      billing: "monthly",
      name: "Pro",
      big: "$9",
      per: "a month",
      highlighted: true,
      features: [
        "60 cloud photo reviews a month",
        "Per-photo fix notes against your marketplace's rules",
        "Unlimited on-device technical checks",
      ],
      body: bodyFor("Pro"),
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
      save: "save 17%",
      billedNote: "billed $90 yearly",
      features: [
        "Everything in Pro monthly",
        "60 cloud photo reviews a month",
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
      features: [
        "200 cloud photo reviews a month",
        "The same per-photo fix notes as Pro",
        "Unlimited on-device technical checks",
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
      save: "save 17%",
      billedNote: "billed $190 yearly",
      features: [
        "Everything in Studio monthly",
        "200 cloud photo reviews a month",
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
              </div>
              {plansBlocks}
            </div>
          ) : (
            <div className="wrap">{plansBlocks}</div>
          )}
      </div>
      <div className="below">
        {content.sections.map((s) => renderBelow(s, content.faq))}
      </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
