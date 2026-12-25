"use client";

// The site's task/job data lines (owner-accounts.md, "Events"): every tool
// attempt is task_start → task_complete | task_error, a saved result is an
// export, and every finished job reports one tool_job at the visitor's
// first action afterwards (next: download | adjust | retry | another, or
// leave on pagehide). Everything goes through lib/track.trackEvent — the
// same helper and the same table as every other event. Analytics must
// never break the tool: every emit is best-effort.
import { trackEvent } from "./track";

export type ToolName = "technical-check" | "visual-check" | "resize-export";
type JobOutcome = "success" | "fail";
type NextAction = "play" | "download" | "adjust" | "retry" | "another" | "leave";

type PendingJob = {
  tool: ToolName;
  outcome: JobOutcome;
  reason?: string;
  lane: string;
  fmt?: string;
  ms: number;
  kbps?: number;
  // At most 4 numeric traits of the tool's own (count, megapixels…);
  // never a file name or anything the visitor typed.
  traits?: Record<string, number>;
};

let pending: PendingJob | null = null;
let bound = false;
let attemptSeq = 0;

function flush(next: NextAction): void {
  const job = pending;
  if (!job) return;
  pending = null;
  trackEvent("tool_job", {
    tool: job.tool,
    next,
    outcome: job.outcome,
    reason: job.reason,
    lane: job.lane,
    fmt: job.fmt,
    ms: job.ms,
    dur_s: Math.round((job.ms / 1000) * 10) / 10,
    kbps: job.kbps,
    ...job.traits,
  });
}

// The first thing the visitor does after the result or the failure names
// the next step. Runs in the capture phase, before the page's own handlers.
function classify(target: EventTarget | null): NextAction | null {
  const el = target instanceof Element ? target : null;
  if (!el) return null;
  if (el.closest("a[download]")) return "download";
  if (el.closest("[data-jtbd-action], [data-retry]")) return "retry";
  if (el.closest("select, label, .chip, .examples, .visualrow, .r-main")) return "adjust";
  return null;
}

function bind(): void {
  if (bound || typeof window === "undefined") return;
  bound = true;
  window.addEventListener(
    "click",
    (e) => {
      // The download step is an export wherever it falls in the visit: the
      // act of saving the result is reported even when the pending job was
      // already flushed by an earlier action (a preset change, a new photo).
      const el = e.target instanceof Element ? e.target : null;
      if (!el?.closest(".cover-review, [data-example-output]") && el?.closest("a[download], [data-shipsite-export]")) {
        trackEvent("export", { tool: pending?.tool ?? "resize-export", fmt: pending?.fmt ?? "file" });
      }
      if (!pending) return;
      const next = classify(e.target);
      if (!next) return;
      flush(next);
    },
    true,
  );
  window.addEventListener("pagehide", () => {
    if (pending) flush("leave");
  });
}

export function startAttempt(tool: ToolName, retry: boolean): string {
  const attemptId = `${tool}-${Date.now().toString(36)}-${(attemptSeq += 1)}`;
  trackEvent("task_start", { tool, retry, attempt_id: attemptId });
  return attemptId;
}

export function completeTask(tool: ToolName, attemptId: string, flags: { excluded?: boolean; preset?: string; count?: number } = {}): void {
  trackEvent("task_complete", { tool, attempt_id: attemptId, ...flags });
}

// reason is a short code of the site's own — never the error's text.
export function failTask(tool: ToolName, attemptId: string | null, reason: string): void {
  trackEvent("task_error", { tool, attempt_id: attemptId, reason });
}

// Called when a job reaches a result or a failure. The tool_job itself is
// reported at the visitor's first action afterwards (or leave on pagehide);
// a still-pending job replaced by a later one is reported as "another".
export function endToolJob(job: PendingJob): void {
  bind();
  if (pending) flush("another");
  pending = job;
}
