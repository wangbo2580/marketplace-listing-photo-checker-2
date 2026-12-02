// The owner's analytics tags, read from lib/site-config.json's
// analyticsTags key (never hard-coded) and rendered on the production
// build only — a preview build must never load a tag or count a visit.
// The hosts these loaders touch are already allow-listed in
// scripts/csp-script-hosts.mjs, and the build's inline-script hashes
// cover the snippets below.

import { siteConfig, isPreviewDeployment, type SiteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src: string; domain?: string };
};

export default function AnalyticsTags() {
  if (isPreviewDeployment()) return null;
  const tags = (siteConfig as SiteConfig & { analyticsTags?: AnalyticsTags }).analyticsTags;
  if (!tags) return null;
  const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
  const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";
  return (
    <>
      {ga4 ? (
        <>
          <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`} />
          <script
            dangerouslySetInnerHTML={{
              __html:
                `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4}');`,
            }}
          />
        </>
      ) : null}
      {clarity ? (
        <script
          dangerouslySetInnerHTML={{
            __html:
              `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};` +
              `t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];` +
              `y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarity}");`,
          }}
        />
      ) : null}
      {tags.plausible?.src ? (
        <script async src={tags.plausible.src} data-domain={tags.plausible.domain} />
      ) : null}
      {tags.cloudflare ? (
        <script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: tags.cloudflare })}
        />
      ) : null}
    </>
  );
}
