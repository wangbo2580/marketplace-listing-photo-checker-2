// /marketplace-photo-checker-vs-photoroom/: the comparison page that lets
// the visitor run the verdict themselves. This site's checker opens the
// page (preset, one photo, a pass or fail per rule), and the answers
// follow below it. The two tables under the tool come from the checker's
// own rule book (lib/marketplace-rules.json): the same sample photo the
// tool offers, run through the same eBay preset at render time, and the
// preset's rules with the source and the date each was read. Nothing is
// claimed for Photoroom's output here: it is not measured on this site.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import ListingChecker from "./tools/ListingChecker";
import { renderCopy } from "./copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import {
  checkListing,
  presetFor,
  RULEBOOK_COMPILED_ON,
  type PhotoMeta,
  type RuleSpec,
  type Verdict,
} from "@/lib/rules";

type Section = PageContent["sections"][number];

const SAMPLE = "/images/samples/sample-small.jpg";
// The shipped sample's own facts (320 × 213 JPEG, 18,514 bytes), read from
// the file in public/. The verdicts beside them are computed from these
// numbers with the checker's engine, exactly as the tool does it.
const SAMPLE_META: PhotoMeta = {
  id: "sample-small",
  name: "sample-small.jpg",
  bytes: 18514,
  mime: "image/jpeg",
  format: "JPEG",
  width: 320,
  height: 213,
  readable: true,
  url: SAMPLE,
};

const SAMPLE_PRESET = "ebay";

const VERDICT_LABEL: Record<Verdict, string> = {
  pass: "Pass",
  fail: "Fail",
  review: "Review",
  advice: "Advice",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "2026-12-02" -> "December 2, 2026", split by hand so no timezone can move the day.
function formatDate(iso?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? "").trim());
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : iso ?? "";
}

function Source({ rule }: { rule: RuleSpec }) {
  return rule.sourceUrl ? (
    <a href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
      {rule.source}
    </a>
  ) : (
    rule.source
  );
}

/** The sample photo through the checker's engine: one row per rule it applies. */
function SampleResult() {
  const preset = presetFor(SAMPLE_PRESET);
  const { rows } = checkListing(preset, [SAMPLE_META]);
  return (
    <figure className="docfig">
      <div className="ss-scroll">
        <table className="ktable" data-tool-output="sample-result">
          <caption className="tbl-cap">
            {SAMPLE_META.name} ({SAMPLE_META.width} × {SAMPLE_META.height} px JPEG) on the {preset.name} preset
          </caption>
          <thead>
            <tr>
              <th scope="col">Rule</th>
              <th scope="col">This checker</th>
              <th scope="col">What it measured</th>
              <th scope="col">Photoroom</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.rule.label}</th>
                <td>
                  <span className={`stamp ${row.verdict}`}>{VERDICT_LABEL[row.verdict]}</span>
                </td>
                <td>{row.counting}</td>
                <td>Not measured here</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** The preset's technical rules as published: requirement, source, date read. */
function RuleBookTable() {
  const preset = presetFor(SAMPLE_PRESET);
  return (
    <div className="ss-scroll">
      <table className="ktable">
        <caption className="tbl-cap">
          The {preset.name} preset in this checker (rule book compiled {formatDate(RULEBOOK_COMPILED_ON)})
        </caption>
        <thead>
          <tr>
            <th scope="col">Rule</th>
            <th scope="col">Requirement</th>
            <th scope="col">Weight</th>
            <th scope="col">Source</th>
            <th scope="col">Checked</th>
            <th scope="col">Photoroom output</th>
          </tr>
        </thead>
        <tbody>
          {preset.tech.map((rule) => (
            <tr key={rule.id}>
              <th scope="row">{rule.label}</th>
              <td>{rule.requirement}</td>
              <td>{rule.severity === "must" ? "Must" : rule.severity === "should" ? "Should" : "Advice"}</td>
              <td>
                <Source rule={rule} />
              </td>
              <td>{formatDate(rule.checkedOn)}</td>
              <td>Not measured here</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ComparisonPage({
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
  void primaryCta;
  const secondaryCtas = ctas.filter((c) => c !== primaryCta);
  const renderSection = (s: Section) => (
    <section className="docsec" id={s.id} key={s.id}>
      <h2>{s.title}</h2>
      {s.body ? <p>{renderCopy(s.body, `${s.id}-b`)}</p> : null}
      {s.id === "same-photo" ? <SampleResult /> : null}
      {s.id === "rule-by-rule" ? <RuleBookTable /> : null}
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
      ) : s.items?.length ? (
        <div className="docitems">
          {s.items.map((item, j) => (
            <div className="docitem" key={j}>
              <h3>{item.title}</h3>
              <p>{renderCopy(item.body, `${s.id}-i${j}`)}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
  return (
    <>
      <div className="field-hero">
        <SiteHeader config={config} currentPath={route.path} t={t} skipTo="#checker" withCta={false} />
        <div className="wrap">
          <h1 className="doc-title">{content.h1}</h1>
          <div id="checker" role="region" aria-label={t.ariaChecker}>
            <ListingChecker t={t} />
          </div>
        </div>
      </div>
      <main id="main" className="below">
        <div className="wrap">
          <article className="legal legaldoc">
            {content.heroText ? <p className="legal-lead">{renderCopy(content.heroText, "lede")}</p> : null}
            {route.lastModified ? (
              <p className="doc-updated">
                Last updated{" "}
                <time dateTime={route.lastModified}>{formatDate(route.lastModified)}</time>
              </p>
            ) : null}
            {secondaryCtas.length ? (
              <p className="toolcta">
                {secondaryCtas.map((c, i) => (
                  <a className="doccta-alt" href={c.href} key={`${c.href}-${i}`}>
                    {c.label}
                  </a>
                ))}
              </p>
            ) : null}
            {content.sections.map(renderSection)}
            {faq.length > 0 ? (
              <section className="docsec" id="doc-faq">
                <h2>Questions</h2>
                <div className="faq faq-details">
                  {faq.map((f, j) => (
                    <details key={j} {...(j === 0 ? { open: true } : {})}>
                      <summary>{f.question}</summary>
                      <p>{renderCopy(f.answer, `faq-${j}`)}</p>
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
