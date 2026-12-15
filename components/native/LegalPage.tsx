// The three legal documents — privacy, terms, refund — share one reader:
// the petrol field opens the page with the document's name, the document
// itself reads in a centred 72-character column on white, and its
// questions close the page as details. Each page ends with the quiet way
// back to the checker (return_to_product).

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy } from "./copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

type Section = PageContent["sections"][number];


export default function LegalPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const anchors: Record<string, string> = route.path === "/privacy/"
    ? { sharing: "paid-allowances", cookies: "site" }
    : route.path === "/refund/" ? { refunds: "refund" } : {};
  const faq = content.faq ?? [];
  return (
    <>
      <div className="field-hero field-slim">
        <SiteHeader config={config} currentPath={route.path} t={t} />
      </div>
      <main id="main" className="below">
        <div className="wrap">
          <article className="legal legaldoc">
            <h1 className="doc-title">{content.h1}</h1>
            {content.heroText ? (
              <p className="doc-lede">{renderCopy(content.heroText, "legal-lede")}</p>
            ) : null}
            {content.sections.map((s: Section) => (
              <section className="docsec" id={s.id} key={s.id}>
                <h2 id={anchors[s.id]}>{s.title}</h2>
                {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
                {(s.items ?? []).length > 0 ? (
                  <div className="docitems">
                    {(s.items ?? []).map((item, j) => (
                      <div className="docitem" key={j}>
                        <h3 id={route.path === "/privacy/" && s.id === "what-we-collect" ? ["photos", "accounts"][j] : undefined}>{item.title}</h3>
                        <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            ))}
            {faq.length > 0 ? (
              <section className="docsec" id="doc-faq">
                <h2>Questions</h2>
                <div className="faq faq-details">
                  {faq.map((f, j) => (
                    <details key={j} {...(j === 0 ? { open: true } : {})}>
                      <summary>{f.question}</summary>
                      <p>{renderCopy(f.answer, `dfaq-${j}`)}</p>
                    </details>
                  ))}
                </div>
              </section>
            ) : null}
            <p className="toolcta">
              <a href="/">{t.backToChecker}</a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter noteId={route.path === "/refund/" ? "non-affiliation" : undefined} config={config} t={t} />
    </>
  );
}
