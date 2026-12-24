"use client";

// The site's shared header and footer, in the site's own design: the petrol
// inspection-tag world. Every page renders SiteHeader (inside its opening
// colour field) and SiteFooter. The chrome contract: config.nav with
// aria-current (from usePathname, with the optional currentPath prop as the
// prerender fallback), config.brandLogo, config.footerGroups, named links
// and buttons, the skip link on every page. The header ends with the
// account area (Google sign-in; this site has accounts), then its link to
// the checker as the header's action. It offers no checkout control.

import { useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import type { UiStrings } from "@/lib/ui-strings";
import { renderCopy } from "../native/copy";
import { AccountArea } from "../AccountArea";

/** Compare route paths ignoring a trailing slash ("/pricing/" === "/pricing"). */
function normPath(p: string): string {
  const trimmed = p.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function SiteHeader({
  config,
  t,
  currentPath,
  skipTo = "#main",
  checkerHref = "/#checker",
  withCta = true,
  hideCheckerLinks = false,
}: {
  config: SiteConfig;
  t: UiStrings;
  currentPath?: string;
  /** Where this page's skip link should land; defaults to the main landmark. */
  skipTo?: string;
  /** The header's checker button. The page that hosts the checker passes
   *  false: there the header button would repeat the tool's own start action
   *  one screen above it. */
  checkerHref?: string;
  withCta?: boolean;
  /** The page that hosts the checker also folds the header's checker link
   *  away, for the same reason: it links to the page the visitor is already
   *  on, one screen above the tool, and the tool's first screen stays at six
   *  decisions. */
  hideCheckerLinks?: boolean;
}) {
  const navItems = hideCheckerLinks
    ? config.nav.filter((item) => normPath(item.href) !== "/")
    : config.nav;
  const pathname = usePathname();
  const current = normPath(currentPath ?? pathname ?? "/");
  const brand = config.brandName ?? config.title;
  const [navOpen, setNavOpen] = useState(false);
  return (
    <header className="nav">
      <a className="skip-link" href={skipTo}>
        {t.skipToContent}
      </a>
      <div className="wrap navrow">
        {/* On the page the visitor is already on, the brand is plain text:
            a link back to this page would be a control that goes nowhere,
            and the checker's first screen stays at six decisions. */}
        {current === "/" ? (
          <span className="mark">
            {config.brandLogo ? (
              <img src={config.brandLogo} alt={`${brand} logo`} width={26} height={26} />
            ) : null}
            <span>{brand}</span>
          </span>
        ) : (
          <a className="mark" href="/" aria-label={brand}>
            {config.brandLogo ? (
              <img src={config.brandLogo} alt={`${brand} logo`} width={26} height={26} />
            ) : null}
            <span>{brand}</span>
          </a>
        )}
        <nav className="navlinks" aria-label="Main">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={current === normPath(item.href) ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <button
          type="button"
          className="navmenu"
          aria-expanded={navOpen}
          aria-controls="navdrawer"
          onClick={() => setNavOpen((v) => !v)}
        >
          Menu
        </button>
        <nav id="navdrawer" className="navdrawer" aria-label="Menu" hidden={!navOpen}>
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={current === normPath(item.href) ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        {withCta ? (
          <a className="btn-primary navcta" href={checkerHref}>
            <span className="cta-long">{t.checkNow}</span>
            <span className="cta-short">{t.checkNowShort}</span>
          </a>
        ) : null}
        <AccountArea />
      </div>
    </header>
  );
}

export function SiteFooter({ config, t, noteId }: { config: SiteConfig; t: UiStrings; noteId?: string }) {
  const brand = config.brandName ?? config.title;
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="wrap fgrid">
        <div className="fbrand">
          <span className="fmark">
            {config.brandLogo ? (
              <img src={config.brandLogo} alt={`${brand} logo`} width={22} height={22} />
            ) : null}
            {brand}
          </span>
          <p id={noteId} className="fnote">{renderCopy(config.footerNote, "fnote")}</p>
          <p className="fnote">
            Support <a href="mailto:hello@marketplacelistingphotochecker.com">hello@marketplacelistingphotochecker.com</a>
          </p>
        </div>
        {groups.map((group) => (
          <div className="fgroup" key={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="wrap fsmall">
        <p className="attrib">
          Made with <a href="https://shipsite.ai">ShipSite.ai</a>
        </p>
        <p>
          © 2026 {brand}. Photo rules compiled 30 Nov 2026; each platform makes
          the final call on its own listing.
        </p>
      </div>
    </footer>
  );
}
