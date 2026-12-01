// Home: the approved first-screen comp (petrol field, headline left, tool
// card right), then the sections below the fold rendered from
// content/home.json in array order.

import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import ListingChecker from "./tools/ListingChecker";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { UiStrings } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";
import { renderCopy } from "./copy";

type Section = PageContent["sections"][number];


function Plate({
  src,
  alt,
  caption,
}: {
  src: string;
  alt: string;
  caption: string;
}) {
  return (
    <figure className="plate">
      <img src={src} alt={alt} loading="lazy" />
      <figcaption>{caption}</figcaption>
    </figure>
  );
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
            <div className="howgrid">
              <ol className="steps">
                {(s.steps ?? []).map((st, j) => (
                  <li key={j}>
                    <strong>{st.title}</strong>
                    <span>{renderCopy(st.body, `${s.id}-s${j}`)}</span>
                  </li>
                ))}
              </ol>
              <Plate
                src="/images/packing-bench.jpg"
                alt="Person packing a parcel on a bench"
                caption="Shooting the set: most listing photos start on a kitchen table."
              />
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
            <div className="checkgrid">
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
              <Plate
                src="/images/phone-photo-studio.jpg"
                alt="Phone photographing a product on a table"
                caption="Phone photos are what the checker reads: dimensions, ratio and format."
              />
            </div>
          </div>
        </section>
      );
    case "supported-platforms":
      return (
        <section className="sec" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="presetgrid">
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
                {s.table?.lastCheckedAt ? (
                  <p className="tbl-checked">
                    {"Rules last checked "}
                    <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>.
                  </p>
                ) : null}
              </div>
              <Plate
                src="/images/closet-rack.jpg"
                alt="Woman browsing a closet rack of clothes"
                caption="The same photo set can serve several marketplaces — only the rules change."
              />
            </div>
          </div>
        </section>
      );
    case "why-check-first":
      return (
        <section className="sec tone" id={s.id} key={s.id}>
          <div className="wrap">
            <h2 className="sec-title">{s.title}</h2>
            {s.body ? (
              <p className="sec-body">{renderCopy(s.body, `${s.id}-b`)}</p>
            ) : null}
            <div className="checkgrid">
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
              <Plate
                src="/images/hero-seller-photo.png"
                alt="Seller packing an order"
                caption="A listing that passes the photo screen first ships sooner."
              />
            </div>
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
            <dl className="faq">
              {(content.faq ?? []).map((f, j) => (
                <div key={j}>
                  <dt>{f.question}</dt>
                  <dd>{renderCopy(f.answer, `faq-${j}`)}</dd>
                </div>
              ))}
            </dl>
            <p className="toolcta">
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
      <div className="field-hero">
        <SiteHeader config={config} currentPath={route.path} t={t} />
        <main id="main">
          <div className="wrap">
            <section className="first" role="region" aria-label={t.ariaChecker}>
              <div className="introcol">
                <h1 className="display">{content.h1}</h1>
              </div>
              <div className="toolcol" id="checker">
                <ListingChecker t={t} />
              </div>
              <div className="ledeblock">
                <p className="lede">{renderCopy(content.heroText, "lede")}</p>
                {proCta ? (
                  <p className="quietcta">
                    <a href={proCta.href}>{proCta.label}</a>
                  </p>
                ) : null}
              </div>
            </section>
          </div>
        </main>
      </div>
      <div className="below">
        {content.sections.map((s) => renderSection(s, content, t))}
      </div>
      <SiteFooter config={config} t={t} />
    </>
  );
}
