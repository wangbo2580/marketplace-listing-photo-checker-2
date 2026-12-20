// Importing globals.css is what pulls the Tailwind theme into Next's CSS
// pipeline (compiled, hashed, and linked into the document head). PageRenderer
// owns <html>/<head>, but Next 16 hoists imported stylesheets into the
// rendered head via React's stylesheet precedence, so the link lands beside
// the site's recipe sheet.
import "./globals.css";

import PageView from "@/components/site/PageView";
import CheckoutEvents from "@/components/site/CheckoutEvents";
import AnalyticsTags from "@/components/site/AnalyticsTags";

export const metadata = {
  title: "Marketplace Listing Photo Checker",
  description:
    "Check your product photos against eBay, Etsy, Mercari, Poshmark, Vinted, Depop, Facebook Marketplace and Shopify listing rules — every rule dated to its source.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageView />
      <CheckoutEvents />
      <AnalyticsTags />
      {children}
    </>
  );
}
