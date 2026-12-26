import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import "./pricing.css";
import { renderCopy } from "./copy";
import PricingPlans from "./PricingPlans";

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
  const section = (id: string) => content.sections.find(s => s.id === id);
  return (
    <>
      <main id="main" className="price-page">
        <div className="field-hero price-hero">
          <SiteHeader config={config} currentPath={route.path} t={t} skipTo="#plans" withCta={false} />
          <div className="price-intro">
            <h1>{content.h1}</h1>
            <p>{content.heroText}</p>
          </div>
        </div>
        <div className="price-content">
          <PricingPlans />
          <div className="price-policy">
            <span className="price-waffo">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="5" y="10" width="14" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
              </svg>
              Secure checkout by Waffo
            </span>
            <span>{renderCopy(section("plans")?.note, "policy")}</span>
          </div>
          <section className="price-help" aria-labelledby="faq">
            <div>
              <h2 id="faq">{section("faq")?.title}</h2>
              <p>New to the checker?</p>
              <a id="related-guide" href="/how-to-check-your-listing-photos/">Read the photo guide <span aria-hidden="true">→</span></a>
            </div>
            <div className="price-questions">
              {(content.faq ?? []).map(({question,answer}, i) => (
                <details className="price-question" key={question} id={question === section("how-this-compares")?.title ? "how-this-compares" : undefined}>
                  <summary>{question}</summary>
                  <p>{renderCopy(answer, "answer-" + i)}</p>
                </details>
              ))}
            </div>
          </section>
          <section className="price-support" id="trust-note">
            <h2>{section("trust-note")?.title}</h2>
            <p>{renderCopy(section("trust-note")?.body, "support")}</p>
          </section>
        </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
