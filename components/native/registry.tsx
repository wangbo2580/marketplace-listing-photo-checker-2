import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import PhotoToolPage from "./PhotoToolPage";
import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import PricingPage from "./PricingPage";
import LegalPage from "./LegalPage";
import GuidePage from "./GuidePage";
import CheckImageSizePage from "./CheckImageSizePage";
import ComparisonPage from "./ComparisonPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/poshmark-photo-resizer/": PhotoToolPage,
  "/ebay-image-pixel-test/": PhotoToolPage,
  "/ebay-image-resizer/": PhotoToolPage,
  "/etsy-thumbnail-preview/": PhotoToolPage,
  "/etsy-thumbnail-troubleshooting/": PhotoToolPage,
  "/ebay-photos-not-uploading/": PhotoToolPage,
  "/contact/": ContactPage,
  "/pricing/": PricingPage,
  "/privacy/": LegalPage,
  "/cookies/": LegalPage,
  "/refund/": LegalPage,
  "/terms/": LegalPage,
  "/how-to-check-your-listing-photos/": GuidePage,
  "/check-image-size/": CheckImageSizePage,
  "/photo-requirements/ebay/": GuidePage,
  "/photo-requirements/etsy/": GuidePage,
  "/photo-requirements/facebook-marketplace/": GuidePage,
  "/photo-requirements/poshmark/": GuidePage,
  "/photo-requirements/vinted/": GuidePage,
  "/photo-requirements/": GuidePage,
  "/marketplace-photo-checker-vs-photoroom/": ComparisonPage,
};

