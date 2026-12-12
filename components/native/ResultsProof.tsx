"use client";

// Real proof beside the plans: the last 7 days' actual result count, read from
// the site's own Worker (/api/_site/stats). Nothing is invented — when the
// count is zero or cannot be read, this renders nothing at all.
import { useEffect, useState } from "react";

export default function ResultsProof() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/_site/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && typeof d.results7d === "number") setCount(d.results7d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (count === null || count <= 0) return null;
  return (
    <p className="sec-body resultsproof">
      In the last 7 days, {count.toLocaleString("en-US")} photo checks on this site returned a
      pass or fail — the running count from our own records, not an estimate.
    </p>
  );
}
