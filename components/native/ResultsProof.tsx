"use client";

import { useEffect, useState } from "react";

export default function ResultsProof() {
  const [count, setCount] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetch("/api/_site/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive) setCount(d?.ok && Number.isSafeInteger(d.results7d) && d.results7d >= 0 ? d.results7d : null);
      })
      .catch(() => { if (alive) setCount(null); });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <p className="sec-body resultsproof" role="status">
      {count === undefined ? "Loading the last 7 days’ result count…" : count === null
        ? "The last 7 days’ result count is temporarily unavailable."
        : `Completed photo checks in the last 7 days: ${count.toLocaleString("en-US")}.`}
    </p>
  );
}
