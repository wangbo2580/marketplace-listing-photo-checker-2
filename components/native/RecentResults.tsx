"use client";

// The pricing page's "real results in the last 7 days" display, beside the
// plans. The count comes from /api/stats, which sums this site's own
// completed-check records in D1. Nothing here invents a number: 0 renders as
// 0, and an unavailable counter says so instead of showing a made-up figure.

import { useEffect, useState } from "react";

export default function RecentResults() {
  // "loading" until the real answer arrives; null when the counter cannot
  // answer honestly; otherwise the real number of completed checks.
  const [last7days, setLast7days] = useState<number | null | "loading">("loading");

  useEffect(() => {
    let alive = true;
    fetch("/api/stats", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { last7days?: unknown }) => {
        if (!alive) return;
        setLast7days(
          typeof data?.last7days === "number" && Number.isFinite(data.last7days)
            ? (data.last7days as number)
            : null,
        );
      })
      .catch(() => {
        if (alive) setLast7days(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  let text: string;
  if (last7days === "loading") {
    text = "Counting the photo checks completed in the last 7 days…";
  } else if (last7days === null) {
    text = "The last-7-days results count is not available right now.";
  } else if (last7days === 0) {
    text = "0 photo checks completed in the last 7 days.";
  } else {
    text = `${last7days} photo check${last7days === 1 ? "" : "s"} completed in the last 7 days.`;
  }

  return (
    <aside className="weekstat" id="recent-results" aria-label="Real results in the last 7 days">
      <p className="weekstat-count" data-testid="recent-results-value">{text}</p>
      <p className="weekstat-note">
        A live count from this site&apos;s own completed-check records — never an estimate.
      </p>
    </aside>
  );
}
