"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

// The owner's analytics tags (lib/site-config.json, key analyticsTags). Shipsite
// keeps the ids current from the owner's settings, so an id change needs no code
// change here: the component reads the config at run time and never hard-codes
// one. Production build only (NEXT_PUBLIC_BUILD_ENV=production) — the bundler
// inlines that check, so a preview build never even carries the tags. Renders
// nothing; on mount it appends each vendor's tag to <head>.
export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    const appendTag = (src: string, attrs: [string, string][] = []) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of attrs) script.setAttribute(name, value);
      document.head.appendChild(script);
    };

    if (tags.ga4) {
      // Google Analytics 4: the gtag bootstrap as ordinary code, then the loader.
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer!.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      appendTag(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (tags.clarity) {
      // Microsoft Clarity: the queue bootstrap, then its tag.
      window.clarity =
        window.clarity ||
        function clarity() {
          (window.clarity!.q = window.clarity!.q || []).push(arguments);
        };
      appendTag(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (tags.cloudflare) {
      // Cloudflare Web Analytics: the beacon with its token attribute.
      appendTag("https://static.cloudflareinsights.com/beacon.min.js", [
        ["data-cf-beacon", JSON.stringify({ token: tags.cloudflare })],
      ]);
    }

    if (tags.plausible?.src) {
      // Plausible: the script address itself comes from the config, never written here.
      appendTag(tags.plausible.src, [["data-domain", tags.plausible.domain ?? ""]]);
    }
  }, []);

  return null;
}
