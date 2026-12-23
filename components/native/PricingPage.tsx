import { Section as ReadingSection } from "../Layout";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import { renderCopy } from "./copy";
import PricingPlans from "./PricingPlans";
import BillingPortal from "./BillingPortal";

type Section = PageContent["sections"][number];


type TableShape = {
  columns: string[];
  rows: { cells: string[] }[];
  caption?: string;
  lastCheckedAt?: string;
};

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
      return null; // the cards render above the legacy billing table
    case "faq":
    default:
      return (
        <ReadingSection id={s.id} key={s.id} title={s.title}>
          {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
          {s.id === "faq" ? (
            <div className="faq">
              {(faq ?? []).map((f, j) => (
                <details key={j}>
                  <summary>{f.question}</summary>
                  <p>{renderCopy(f.answer, `faq-${j}`)}</p>
                </details>
              ))}
            </div>
          ) : null}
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
  const quietCta = (content.ctas ?? []).find((c) => !c.primary);
  const plansBlocks = (
    <>
      <PricingPlans />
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
              </div>
              {plansBlocks}
              {plansSection.note ? (
                <p className="plans-note">{renderCopy(plansSection.note, "plans-note")}</p>
              ) : null}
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
