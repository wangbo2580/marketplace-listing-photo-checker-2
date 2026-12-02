"use client";

// The owner's analytics tags, read from lib/site-config.json's
// analyticsTags key (never hard-coded) and appended on the production
// build only — a preview build must never load a tag or count a visit.
// The hosts these loaders touch are already allow-listed in
// scripts/csp-script-hosts.mjs.
//
// Authored code may not carry dangerouslySetInnerHTML, so the tags are
// appended imperatively in an effect: real <script> elements built with
// document.createElement and the same snippet text the loaders always used.

import { useEffect } from "react";

import { siteConfig, isPreviewDeployment, type SiteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src: string; domain?: string };
};

export default function AnalyticsTags() {
  useEffect(() => {
    if (isPreviewDeployment()) return;
    const tags = (siteConfig as SiteConfig & { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;
    const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
    const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";

    const appended: HTMLScriptElement[] = [];
    const appendTag = (attrs: Record<string, string>, text?: string) => {
      const el = document.createElement("script");
      for (const [name, value] of Object.entries(attrs)) {
        el.setAttribute(name, value);
      }
      if (text) el.textContent = text;
      document.head.appendChild(el);
      appended.push(el);
    };

    if (ga4) {
      appendTag({
        async: "true",
        src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`,
      });
      appendTag(
        {},
        `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4}');`,
      );
    }
    if (clarity) {
      appendTag(
        {},
        `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};` +
          `t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];` +
          `y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarity}");`,
      );
    }
    if (tags.plausible?.src) {
      appendTag({
        async: "true",
        src: tags.plausible.src,
        ...(tags.plausible.domain ? { "data-domain": tags.plausible.domain } : {}),
      });
    }
    if (tags.cloudflare) {
      appendTag({
        defer: "true",
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    return () => {
      for (const el of appended) el.remove();
    };
  }, []);

  return null;
}
