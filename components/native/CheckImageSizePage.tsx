// /check-image-size/: the tool-variant landing for "check image size". The
// same checker the home page embeds, preset first, in the same HeroTool
// frame; the approved copy follows below it in the guide document column.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import ListingChecker from "./tools/ListingChecker";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import { renderCopy } from "./copy";
import { formatGuideDate } from "./GuidePage";

export default function CheckImageSizePage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  return (
    <>
      <div className="field-hero">
        <SiteHeader config={config} currentPath={route.path} t={t} skipTo="#checker" withCta={false} hideCheckerLinks={route.path === "/"} />
        <div className="wrap">
          <h1 className="doc-title">{content.h1}</h1>
          {route.lastModified ? (
            <p className="doc-updated">
              Last updated{" "}
              <time dateTime={route.lastModified}>{formatGuideDate(route.lastModified)}</time>
            </p>
          ) : null}
          {content.heroText ? <p className="lede">{renderCopy(content.heroText, "lede")}</p> : null}
          <div id="checker" role="region" aria-label={t.ariaChecker}>
            <ListingChecker t={t} />
          </div>
        </div>
      </div>
      <main id="main" className="below">
        <div className="wrap">
          <article className="legal legaldoc">
            {content.sections.map((s) => (
              <section className="docsec" id={s.id} key={s.id}>
                <h2>{s.title}</h2>
                {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
                {s.items?.length ? (
                  <div className="docitems">
                    {s.items.map((item, j) => (
                      <div className="docitem" key={j}>
                        <h3>{item.title}</h3>
                        <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
                      </div>
                    ))}
                  </div>
                ) : s.table ? (
                  <div className="ss-scroll">
                    <table className="ktable">
                      {s.table.caption ? <caption className="tbl-cap">{s.table.caption}</caption> : null}
                      <thead>
                        <tr>
                          {s.table.columns.map((h, j) => (
                            <th key={j} scope="col">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.table.rows.map((row, j) => (
                          <tr key={j}>
                            {row.cells.map((cell, k) =>
                              k === 0 ? (
                                <th key={k} scope="row">{cell}</th>
                              ) : (
                                <td key={k}>{renderCopy(cell, `${s.id}-t${j}-${k}`)}</td>
                              ),
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            ))}
            {content.faq?.length ? (
              <section className="docsec" id="doc-faq">
                <h2>Questions</h2>
                <div className="faq faq-details">
                  {content.faq.map((f, j) => (
                    <details key={j} {...(j === 0 ? { open: true } : {})}>
                      <summary>{f.question}</summary>
                      <p>{renderCopy(f.answer, `faq-${j}`)}</p>
                    </details>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="docsec" id="related">
              <h2>Keep reading</h2>
              <p>
                <a href="/how-to-check-your-listing-photos/">How to Check Your Listing Photos Before You List</a>{" "}
                walks a whole set through the checker; the{" "}
                <a href="/photo-requirements/">marketplace photo requirements</a> list every platform rule by preset.
              </p>
            </section>
          </article>
        </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
