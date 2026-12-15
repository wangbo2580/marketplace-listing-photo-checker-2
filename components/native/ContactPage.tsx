// Contact: the page a visitor reaches when a result looks wrong, a rule
// changed, or a charge needs a human. The form sits where the eye lands,
// beside what to include in a message and the desk photo as evidence; the
// honesty bounds follow; the page ends with the quiet way back to the
// checker.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy } from "./copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import ContactForm from "./ContactForm";

type Section = PageContent["sections"][number];


export default function ContactPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const sections = content.sections;
  const write = sections.find((s: Section) => s.id === "what-to-write");
  const rest = sections.filter((s: Section) => s !== write) as Section[];
  const primaryCta = (content.ctas ?? []).find((c) => c.primary);

  return (
    <>
      <div className="field-hero field-slim">
        <SiteHeader config={config} currentPath={route.path} t={t} />
      </div>
      <main id="main" className="below">
        <div className="wrap">
          <h1 className="doc-title">{content.h1}</h1>
          {content.heroText ? (
            <p className="doc-lede">{renderCopy(content.heroText, "contact-lede")}</p>
          ) : null}
          {primaryCta ? (
            <a className="btn-primary doccta-btn" href={primaryCta.href}>
              {primaryCta.label}
            </a>
          ) : null}
        </div>
        <div className="wrap contactgrid">
          <div className="formside">
            <ContactForm t={t} />
          </div>
          {write ? (
            <section className="writeside" id={write.id}>
              <h2 className="sec-title">{write.title}</h2>
              {write.body ? (
                <p className="sec-body">{renderCopy(write.body, "write-b")}</p>
              ) : null}
              <div className="ss-flow">
                {(write.items ?? []).map((item, j) => (
                  <div className="docitem" key={j}>
                    <h3>{item.title}</h3>
                    <p>{renderCopy(item.body, `write-i${j}`)}</p>
                  </div>
                ))}
              </div>
              <figure className="docmedia">
                <img
                  src="/images/contact-desk.jpg"
                  alt="Desk with an open notebook, pen and laptop for noting down listing details before writing a message"
                  width={867}
                  height={1300}
                  loading="lazy"
                />
                <figcaption>
                  The three details that make a message answerable, noted before
                  writing: which marketplace, the photo's pixel size, and what
                  the checker reported.
                </figcaption>
              </figure>
            </section>
          ) : null}
        </div>
        <div className="wrap">
          <div className="contactafter">
            {rest.map((s) => (
              <section className="sec" id={s.id} key={s.id}>
                <h2 className="sec-title">{s.title}</h2>
                {s.body ? <p className="sec-body prose">{renderCopy(s.body, `${s.id}-b`)}</p> : null}
              </section>
            ))}
            <p className="toolcta">
              <a href="/">{t.backToChecker}</a>
            </p>
          </div>
        </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
