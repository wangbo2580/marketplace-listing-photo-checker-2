import { HeroTool } from "../Layout";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import ListingChecker from "./tools/ListingChecker";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { UiStrings } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";
import { renderCopy } from "./copy";
import { PLATFORMS, RULEBOOK_COMPILED_ON } from "@/lib/rules";

type Section = PageContent["sections"][number];


const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The status stamp for a supported-platforms row: derived from the rule
 *  book's own checkedOn dates, so the table states the same verified dates
 *  the checker's report stamps carry (never a static "re-verified" text). */
function verifiedStamp(recordKey?: string): string {
  const id = (recordKey ?? "").replace(/-preset$/, "");
  const preset = PLATFORMS.find((p) => p.id === id);
  const dates = preset
    ? [
        ...preset.tech,
        preset.visual.background,
        preset.visual.watermark,
        preset.visual.textOverlay,
      ]
        .map((r) => r.checkedOn)
        .filter((d): d is string => typeof d === "string")
        .sort()
    : [];
  const iso = dates.length ? dates[dates.length - 1] : RULEBOOK_COMPILED_ON;
  const [y, m, d] = iso.split("-").map(Number);
  return `Verified ${d} ${MONTHS[m - 1] ?? m} ${y}`;
}

function renderSection(
  s: Section,
  content: PageContent,
  t: UiStrings,
): ReactNode {
  switch (s.id) {
    case "how-it-works":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="ss-scroll">
              <table className="ktable" aria-label={s.title}>
                <tbody>
                  {(s.steps ?? []).map((st, j) => (
                    <tr key={j}>
                      <th scope="row">{j + 1}. {st.title}</th>
                      <td>{renderCopy(st.body, `${s.id}-s${j}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      );
    case "what-gets-checked":
      return (
        <section className="sec tone" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="checkcards">
              {(s.items ?? []).map((item, j) => (
                <article id={j === 1 ? "visual-review" : undefined} className="checkcard" key={j}>
                  <h3>{item.title}</h3>
                  {item.body ? (
                    <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      );
    case "supported-platforms":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title" id="platform-presets">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="tablewrap">
              {s.table ? (
                <table className="ktable">
                  <caption className="tbl-cap">{s.table.caption}</caption>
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
                          ) : k === 2 && row.recordKey ? (
                            <td key={k}>{verifiedStamp(row.recordKey)}</td>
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
          </div>
        </section>
      );
    case "worked-example":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="tablewrap">
              {s.table ? (
                <table className="ktable">
                  <caption className="tbl-cap">{s.table.caption}</caption>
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
                            <td key={k}>{cell}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          </div>
        </section>
      );
    case "check-photos-now":
      return (
        <section className="sec tone" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <p className="toolcta">
              <a href="#checker">{t.checkNow}</a>
            </p>
          </div>
        </section>
      );
    case "why-check-first":
      return (
        <section className="sec tone" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title" id="first-impression">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <details className="faq" style={{gridTemplateColumns:"minmax(0,1fr)",maxWidth:"min(72ch, 100%)"}}>
              <summary>Listing photo risks by rule</summary>
            <div className="ss-scroll" tabIndex={0} role="region" aria-label="Listing photo risks" style={{minWidth:0}}>
              <table className="ktable" aria-label={s.title}>
                <tbody>
                  {s.items?.map((item, j) => (
                    <tr key={j}>
                      <th scope="row">{item.title}</th>
                      <td>{renderCopy(item.body, `${s.id}-i${j}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </details>
            <a href="/how-to-check-your-listing-photos/">How to Check Your Listing Photos Before You List</a>
          </div>
        </section>
      );
    case "faq-home":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="faq">
              {(content.faq ?? []).map((f, j) => (
                <details key={j}>
                  <summary>{f.question}</summary>
                  <p>{renderCopy(f.answer, `faq-${j}`)}</p>
                </details>
              ))}
            </div>
            <p id="check-again" className="toolcta">
              <a href="#checker">{t.checkNow}</a>
            </p>
          </div>
        </section>
      );
    default:
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            {(s.items ?? []).length > 0 ? (
              <div className="checkcards">
                {(s.items ?? []).map((item, j) => (
                  <article className="checkcard" key={j}>
                    <h3>{item.title}</h3>
                    {item.body ? (
                      <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      );
  }
}

export default function HomePage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const proCta = (content.ctas ?? []).find((c) => !c.primary);
  return (
    <>
      <main id="main">
      <div className="field-hero">
        <SiteHeader config={config} currentPath={route.path} t={t} skipTo="#checker" withCta={false} hideCheckerLinks={route.path === "/"} />
        <HeroTool title={content.h1} intro={
              <div className="ledeblock">
                <p className="lede">{renderCopy(content.heroText, "lede")}</p>
                {proCta ? (
                  <p className="quietcta">
                    <a href={proCta.href}>{proCta.label}</a>
                  </p>
                ) : null}
              </div>
        }>
          <div id="checker" role="region" aria-label={t.ariaChecker}>
            <span id="check-now" aria-hidden="true" />
            <ListingChecker t={t} />
          </div>
        </HeroTool>
      </div>
      <div className="below">
        <div className="wrap" style={{ paddingBlock: "1.25rem" }}>
          <strong>Preparing several products?</strong>{" "}
          <a href="/batch/" style={{ textDecoration: "underline" }}>Group photos by SKU and download a ZIP</a>.
          One SKU is free. Multiple SKUs cost $3.99 for 7 days, with no automatic renewal.
        </div>
        {content.sections.map((s) => renderSection(s, content, t))}
      </div>
      </main>
      <SiteFooter config={config} t={t} />
    </>
  );
}
