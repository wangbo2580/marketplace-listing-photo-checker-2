import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import EbayDesk from "./tools/EbayDesk";
import PhotoBench from "./tools/PhotoBench";
import { renderCopy } from "./copy";
import "./photo-tools.css";

export default function PhotoToolPage({route, content, config}: NativeRouteProps) {
  const t=uiStringsFor(config.language ?? "en");
  const portrait=route.path==="/poshmark-photo-resizer/";
  const diagnose=route.path==="/ebay-photos-not-uploading/";
  const resize=route.path==="/ebay-image-resizer/";
  return <>
    <div className="field-hero field-slim bench-nav"><SiteHeader config={config} currentPath={route.path} t={t} skipTo="#photo-test" /></div>
    <main id="main" className="photo-tool">
      <div className="bench-heading">
        <h1>{content.h1.replace(/^EBay/, "eBay")}</h1>
        <p>{content.heroText}</p>
      </div>
      {diagnose||resize ? <EbayDesk diagnose={diagnose} /> : <PhotoBench portrait={portrait} />}
      <article className="bench-copy">
        {content.sections.map(s=><section key={s.id} id={s.id}>
          <h2>{s.title}</h2>
          {[s.body,...(s.items ?? []).map(item=>item.body)].map((para,i)=><p key={i}>{renderCopy(para,s.id+i)}</p>)}
        </section>)}
        <a href="#photo-test">Back to the {diagnose ? "diagnosis" : portrait||resize ? "resizer" : "pixel test"} ↑</a>
      </article>
    </main>
    <SiteFooter config={config} t={t} />
  </>;
}
