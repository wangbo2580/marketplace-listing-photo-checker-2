// The seller's guides: the photo-requirements directory, the Etsy, eBay and
// Facebook Marketplace pages, the how-to walkthrough and the Photoroom
// comparison. One document reader: the slim petrol field opens the page,
// the guide reads in the centred document column, its tables keep their
// verified captions (a rule row the record has not confirmed says so beside
// its name), numbered steps and captioned media render straight from the
// copy's own steps and image fields, and the questions close as details.
// Every page ends back at the checker on the home page.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy } from "./copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

type Section = PageContent["sections"][number];

type GuideRow = { cells: string[]; status?: string; observedAt?: string };
type GuideTable = { columns: string[]; rows: GuideRow[]; caption?: string };
type GuideImage = {
  src: string;
  alt: string;
  caption?: string;
  credit?: string;
  sourceUrl?: string;
  width?: number;
  height?: number;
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

/** A rule row the record has not confirmed reads "Not yet verified" beside
 *  its name; confirmed rows leave the date to the caption, which states it
 *  once for the whole table. */
function rowStamp(row: GuideRow): string | null {
  if (!row.status && !row.observedAt) return null;
  return row.status === "working" && row.observedAt ? null : "Not yet verified";
}

function MediaFigure({ image }: { image: GuideImage }) {
  return (
    <figure className="docmedia">
      <img
        src={image.src}
        alt={image.alt}
        width={image.width ?? 1200}
        height={image.height ?? 800}
        loading="lazy"
      />
      <figcaption>
        {image.caption ?? image.alt}
        {image.credit && image.sourceUrl ? (
          <>
            {" "}
            <a href={image.sourceUrl} target="_blank" rel="noreferrer noopener">
              {image.credit}
            </a>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

function GuideTable({ tbl }: { tbl: GuideTable }) {
  return (
    <div className="ss-scroll">
      <table className="ktable">
        {tbl.caption ? <caption className="tbl-cap">{tbl.caption}</caption> : null}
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
          {tbl.rows.map((row, j) => {
            const stamp = rowStamp(row);
            return (
              <tr key={j}>
                {row.cells.map((cell, k) =>
                  k === 0 ? (
                    <th key={k} scope="row">
                      {cell}
                      {stamp ? <span className="stampchip">{stamp}</span> : null}
                    </th>
                  ) : (
                    <td key={k}>{cell}</td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SectionBody({ s }: { s: Section }) {
  const steps = s.steps ?? [];
  const items = s.items ?? [];
  const tbl = s.table as unknown as GuideTable | undefined;
  return (
    <>
      {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
      {tbl ? <GuideTable tbl={tbl} /> : null}
      {steps.length > 0 ? (
        <>
          <ol className="steps">
            {steps.map((st, j) => (
              <li key={j}>
                <strong>{st.title}</strong>
                {st.body ? <p>{renderCopy(st.body, `${s.id}-s${j}`)}</p> : null}
              </li>
            ))}
          </ol>
          {s.image ? <MediaFigure image={s.image as unknown as GuideImage} /> : null}
        </>
      ) : null}
      {items.length > 0 ? (
        <div className="docitems">
          {items.map((item, j) => (
            <div className="docitem" key={j}>
              <h3>{item.title}</h3>
              <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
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
  const faq = content.faq ?? [];
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((c) => c.primary) ?? ctas[0];
  const secondaryCtas = ctas.filter((c) => c !== primaryCta);
  const faqSection = content.sections.find((s) => s.id === "faq");
  const bodySections = content.sections.filter((s) => s !== faqSection);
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
              <>
                <a className="btn-primary doccta-btn" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
                {secondaryCtas.map((c, i) => (
                  <a className="doccta-alt" href={c.href} key={`${c.href}-${i}`}>
                    {c.label}
                  </a>
                ))}
              </>
            ) : null}
            {bodySections.map((s: Section) => (
              <section className="docsec" id={s.id} key={s.id}>
                <h2>{s.title}</h2>
                <SectionBody s={s} />
              </section>
            ))}
            {faq.length > 0 || faqSection ? (
              faqSection ? (
                <section className="docsec" id={faqSection.id}>
                  <h2>{faqSection.title}</h2>
                  {faqSection.body ? (
                    <p>{renderCopy(faqSection.body, "faq-b")}</p>
                  ) : null}
                  <div className="faq faq-details">
                    {faq.map((f, j) => (
                      <details key={j} {...(j === 0 ? { open: true } : {})}>
                        <summary>{f.question}</summary>
                        <p>{renderCopy(f.answer, `gfaq-${j}`)}</p>
                      </details>
                    ))}
                  </div>
                </section>
              ) : (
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
              )
            ) : null}
            <p className="toolcta">
              <a href="/">{t.backToChecker}</a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter noteId={route.path === "/how-to-check-your-listing-photos/" ? "independence" : undefined} config={config} t={t} />
    </>
  );
}
