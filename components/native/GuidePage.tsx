// The seller's guide: "How to Check Your Marketplace Listing Photos".
// Same reader as the legal documents — the slim petrol field opens the
// page, the guide itself reads in the centred document column, and its
// questions close as details — with the frozen copy's own lede and the
// primary CTA to the checker under it. The guide hands the reader to
// the tool at the top of the home page; it never embeds the tool here.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy } from "./copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

type Section = PageContent["sections"][number];

export default function GuidePage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const faq = content.faq ?? [];
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((c) => c.primary) ?? ctas[0];
  const secondaryCtas = ctas.filter((c) => c !== primaryCta);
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
              <p className="doc-lede">{renderCopy(content.heroText, "guide-lede")}</p>
            ) : null}
            {primaryCta ? (
              <a className="btn-primary doccta-btn" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            ) : null}
            {secondaryCtas.map((c, i) => (
              <a className="doccta-alt" href={c.href} key={`${c.href}-${i}`}>
                {c.label}
              </a>
            ))}
            {content.sections.map((s: Section) => (
              <section className="docsec" id={s.id} key={s.id}>
                <h2>{s.title}</h2>
                {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
                {(s.items ?? []).length > 0 ? (
                  <div className="docitems">
                    {(s.items ?? []).map((item, j) => (
                      <div className="docitem" key={j}>
                        <h3>{item.title}</h3>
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
                      <p>{renderCopy(f.answer, `gfaq-${j}`)}</p>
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
      <SiteFooter config={config} t={t} />
    </>
  );
}
