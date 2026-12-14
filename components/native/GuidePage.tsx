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

// Preserve the existing section links alongside the published fragment names.
const headingIds: Record<string, Record<string, string>> = {
  "/how-to-check-your-listing-photos/": {
    "three-steps": "steps",
    "worked-example": "mercari-example",
    "after-a-result": "review-options",
    "doc-faq": "faq",
  },
  "/marketplace-photo-checker-vs-photoroom/": {
    "the-short-answer": "verdict",
    "what-this-site-does": "side-by-side",
    "when-you-need-which": "when-to-use-which",
  },
  "/photo-requirements/facebook-marketplace/": {
    "recommended-sizes": "scope",
    "format-and-compression": "preview",
    "other-platforms": "reuse",
  },
  "/photo-requirements/ebay/": {
    "quick-answers": "ebay-requirements",
    "check-yours": "check-again",
  },
  "/photo-requirements/etsy/": {
    requirements: "exports",
    "run-yours": "check-exports",
  },
  "/photo-requirements/": {
    ebay: "platform-summary-table",
    etsy: "display-choices",
    "what-we-check": "visual-options",
  },
};

const itemIds: Record<string, Record<string, Record<number, string>>> = {
  "/marketplace-photo-checker-vs-photoroom/": {
    "what-photoroom-does": { 3: "choose-what-to-pay-for" },
  },
  "/photo-requirements/ebay/": {
    "check-yours": { 0: "worked-example", 1: "review-options" },
  },
  "/photo-requirements/etsy/": {
    requirements: { 0: "pixels", 1: "thumbnail" },
  },
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// "2026-12-02" -> "December 2, 2026", split by hand so no timezone can move the day.
function formatGuideDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : iso;
}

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
  const facebookGuide = route.path === "/photo-requirements/facebook-marketplace/";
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
            {route.lastModified ? (
              <p className="doc-updated">
                Last updated{" "}
                <time dateTime={route.lastModified}>
                  {formatGuideDate(route.lastModified)}
                </time>
              </p>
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
                <h2 id={headingIds[route.path]?.[s.id]}>{s.title}</h2>
                {s.body && ((facebookGuide && s.id === "other-platforms") || (route.path === "/how-to-check-your-listing-photos/" && s.id === "run-it-again") ||
                  (route.path === "/photo-requirements/" && s.id === "facebook-marketplace")
                  ? s.body.split(/(?<=\.) (?=[A-Z])/).map((part, i) => <p key={i}>{renderCopy(part, `${s.id}-b${i}`)}</p>)
                  : <p>{renderCopy(s.body, `${s.id}-b`)}</p>)}
                {(facebookGuide || route.path === "/how-to-check-your-listing-photos/") && s.items?.length ? (
                  <div className="ss-scroll">
                    <table className={facebookGuide ? undefined : "ktable"} aria-label={s.title}>
                      <tbody>{s.items.map((item, j) => (
                        <tr key={j}>
                          <th scope="row">{item.title}</th>
                          <td>{renderCopy(item.body, `${s.id}-i${j}`)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : (s.items ?? []).length > 0 ? (
                  <div className="docitems">
                    {(s.items ?? []).map((item, j) => (
                      <div className="docitem" key={j}>
                        <h3 id={itemIds[route.path]?.[s.id]?.[j]}>{item.title}</h3>
                        <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            ))}
            {faq.length > 0 ? (
              <section className="docsec" id="doc-faq">
                <h2 id={headingIds[route.path]?.["doc-faq"]}>Questions</h2>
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
            {!facebookGuide && (
              <p className="toolcta">
                <a href="/">{t.backToChecker}</a>
              </p>
            )}
          </article>
        </div>
      </main>
      <SiteFooter noteId={route.path === "/how-to-check-your-listing-photos/" ? "independence" : undefined} config={config} t={t} />
    </>
  );
}
