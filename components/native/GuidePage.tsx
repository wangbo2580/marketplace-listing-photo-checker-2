import SquareCrop from "./tools/SquareCrop";
import PoshHeader from "./tools/PoshHeader";
// The seller's guide: "How to Check Your Marketplace Listing Photos".
// Same reader as the legal documents — the slim petrol field opens the
// page, the guide itself reads in the centred document column, and its
// questions close as details — with the frozen copy's own lede and the
// primary CTA to the checker under it. The guide hands the reader to
// the tool at the top of the home page; it never embeds the tool here.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { PLATFORMS } from "@/lib/rules";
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
    "common-rejections": "platform-answers",
    "doc-faq": "faq",
  },
  "/photo-requirements/facebook-marketplace/": {
    "direct-answer": "photo-size-targets",
    "thumbnail-crop": "aspect-ratio",
  },
  "/photo-requirements/ebay/": {
    "minimum-vs-recommended": "zoom",
    "quick-answers": "rules",
    "check-yours": "checking",
  },
  "/photo-requirements/etsy/": {
    requirements: "exports",
    "run-yours": "check-exports",
  },
  "/photo-requirements/": {
    ebay: "platform-summary-table",
    etsy: "display-choices",
    "what-we-check": "visual-options",
    "how-to-use": "verified",
    "run-yours": "platform-presets-directory",
    "doc-faq": "faq",
  },
};

const itemIds: Record<string, Record<string, Record<number, string>>> = {
  "/marketplace-photo-checker-vs-photoroom/": {
    "what-photoroom-does": { 3: "choose-what-to-pay-for" },
  },
  "/photo-requirements/ebay/": {
    "check-yours": { 0: "worked-example", 1: "review-options" },
    "quick-answers": { 5: "twenty-four-shots" },
  },
  "/photo-requirements/etsy/": {
    requirements: { 0: "pixels", 1: "thumbnail" },
  },
  "/photo-requirements/facebook-marketplace/": {
    "common-fails": { 1: "heic" },
  },
};

/** Routes whose guide shows the visible "On this page" jump list (owner, 2026-12-18:
 *  on /photo-requirements/facebook-marketplace/ visitors click the contents and cannot
 *  reach 照片尺寸目标 / 宽高比 / HEIC — the anchored headings existed but nothing linked
 *  to them). Entries come from the headingIds/itemIds maps, so a link is only shown
 *  when its anchor is really rendered. */
const TOC_ROUTES = new Set(["/photo-requirements/facebook-marketplace/"]);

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
  const faq = content.faq ?? [];
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((c) => c.primary) ?? ctas[0];
  const checkerHref = primaryCta?.href.startsWith("/?platform=") ? primaryCta.href : "/#checker";
  const secondaryCtas = ctas.filter((c) => c !== primaryCta);
  const toc = TOC_ROUTES.has(route.path)
    ? content.sections.flatMap((s) => {
        const entries: { href: string; label: string; sub?: boolean }[] = [
          { href: `#${headingIds[route.path]?.[s.id] ?? s.id}`, label: s.title },
        ];
        const subs = itemIds[route.path]?.[s.id] ?? {};
        for (const [idx, id] of Object.entries(subs)) {
          const label = s.items?.[Number(idx)]?.title;
          if (label) entries.push({ href: `#${id}`, label, sub: true });
        }
        return entries;
      })
    : [];
  return (
    <>
      <div className="field-hero field-slim">
        <SiteHeader config={config} currentPath={route.path} t={t} checkerHref={checkerHref} />
      </div>
      <main id="main" className="below">
        <div className="wrap">
          <article className="legal legaldoc">
            <h1 className="doc-title">{content.h1}</h1>
            {content.heroText ? (
              <p className="doc-lede">{renderCopy(content.heroText, "guide-lede")}</p>
            ) : null}
            {route.path === "/photo-requirements/" && (
              <nav aria-label="Choose a marketplace preset" style={{display:"flex",flexWrap:"wrap",gap:"8px",marginBlock:18}}>
                {PLATFORMS.map(p => <a key={p.id} href={"/?platform="+p.id+"#checker"} style={{padding:"10px 14px",border:"1px solid var(--accent)",borderRadius:8,fontWeight:600}}>{p.name}</a>)}
              </nav>
            )}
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
            {route.path === "/photo-requirements/facebook-marketplace/" && <SquareCrop />}
            {route.path === "/photo-requirements/poshmark/" && <PoshHeader />}
            {toc.length > 1 ? (
              <nav className="doc-toc" aria-label="On this page">
                <p className="doc-toc-label">On this page</p>
                <ol className="doc-toc-list">
                  {toc.map((e) => (
                    <li key={e.href} className={e.sub ? "doc-toc-sub" : undefined}>
                      <a href={e.href}>{e.label}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {(() => {
              const renderSection = (s: Section) => (
              <section className="docsec" id={s.id} key={s.id}>
                <h2 id={headingIds[route.path]?.[s.id]}>{s.title}</h2>
                {s.body && ((route.path === "/how-to-check-your-listing-photos/" && s.id === "run-it-again") ||
                  (route.path === "/photo-requirements/" && s.id === "facebook-marketplace")
                  ? s.body.split(/(?<=\.) (?=[A-Z])/).map((part, i) => <p key={i}>{renderCopy(part, `${s.id}-b${i}`)}</p>)
                  : <p>{renderCopy(s.body, `${s.id}-b`)}</p>)}
                {s.table ? (
                  <div className="ss-scroll">
                    <table className="ktable">
                      {s.table.caption ? <caption className="tbl-cap">{s.table.caption}</caption> : null}
                      <thead>
                        <tr>
                          {s.table.columns.map((h, j) => (
                            <th key={j} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.table.rows.map((row, j) => (
                          <tr key={j}>
                            {row.cells.map((cell, k) =>
                              k === 0 ? (
                                <th key={k} scope="row">
                                  {cell}
                                </th>
                              ) : (
                                <td key={k}>{renderCopy(cell, `${s.id}-t${j}-${k}`)}</td>
                              ),
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : route.path === "/how-to-check-your-listing-photos/" && s.items?.length ? (
                  <div className="ss-scroll">
                    <table className="ktable" aria-label={s.title}>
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
              </section>);
              if (route.path !== "/photo-requirements/") return content.sections.map(renderSection);
              const from = content.sections.findIndex((s) => s.id === "ebay");
              const to = content.sections.findIndex((s) => s.id === "depop");
              return (
                <>
                  {content.sections.slice(0, from).map(renderSection)}
                  <div id="platform-list">{content.sections.slice(from, to + 1).map(renderSection)}</div>
                  {content.sections.slice(to + 1).map(renderSection)}
                </>
              );
            })()}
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
            {route.path === "/photo-requirements/poshmark/" ? (
              <section className="docsec" id="related-guides">
                <h2>Other platforms, other rules</h2>
                <p>
                  Every marketplace writes its own photo rules. The{" "}
                  <a href="/photo-requirements/">complete list of platform photo requirements</a>{" "}
                  collects them all, and each platform page verifies its numbers with a dated source:{" "}
                  <a href="/photo-requirements/ebay/">eBay photo requirements</a>,{" "}
                  <a href="/photo-requirements/etsy/">Etsy photo requirements</a> and{" "}
                  <a href="/photo-requirements/facebook-marketplace/">Facebook Marketplace photo size</a>.
                </p>
              </section>
            ) : null}
            {route.path === "/photo-requirements/" && (
              <nav aria-label="Check photos by marketplace" className="docsec">
                <h2>Check a listing on your platform</h2>
                <ul>{PLATFORMS.map(p => <li key={p.id}>
                  <a href={"/?platform=" + p.id + "#checker"}>{p.name} photo checker</a>
                </li>)}</ul>
              </nav>
            )}
            <p className="toolcta">
              <a href={checkerHref}>{t.backToChecker}</a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter noteId={route.path === "/how-to-check-your-listing-photos/" ? "independence" : undefined} config={config} t={t} />
    </>
  );
}
