"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/track";

// page_view on every page the visitor opens. entrance is true when the view
// opens a visit: the referrer is empty or another host, and this is not a
// reload. Nothing is kept in the browser (aggregate mode).
export default function PageView() {
  const pathname = usePathname();
  useEffect(() => {
    let entrance = true;
    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const reload = nav?.type === "reload";
      const ref = document.referrer;
      const sameOrigin = ref ? new URL(ref).origin === window.location.origin : false;
      entrance = !reload && !sameOrigin;
    } catch {
      entrance = true;
    }
    trackEvent("page_view", { entrance });
  }, [pathname]);
  return null;
}
