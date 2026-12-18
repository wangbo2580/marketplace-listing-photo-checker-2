// Trial-task settlement (server-only): one row per logical job in
// shipsite_events for this project (prj_440e01ea-f02). The row's id is
// derived from ["trial_task", projectId, stableJobId], so a retried or
// replayed settlement collapses into one row via INSERT OR IGNORE.
// Only the Worker calls settleTrialTask — browsers can never claim the
// trial_task name (the events endpoint 400s it).
import { createHash, randomUUID } from "node:crypto";

export const TRIAL_PROJECT_ID = "prj_440e01ea-f02";

export function trialTaskEventId(projectId, stableJobId) {
  return (
    "evs_" +
    createHash("sha256")
      .update(JSON.stringify(["trial_task", projectId, stableJobId]), "utf8")
      .digest("hex")
      .slice(0, 16)
  );
}

// One id per logical job (a retry inside one request is still one job).
export function newTrialTaskJobId() {
  return "vc_" + randomUUID();
}

// Workers AI pricing for the visual check's model, @cf/meta/llama-3.2-11b-vision-instruct:
// $0.049 per M input tokens, $0.676 per M output tokens
// (developers.cloudflare.com/workers-ai/platform/pricing/, retrieved 2026-06).
const PRICE_INPUT_PER_M = 0.049;
const PRICE_OUTPUT_PER_M = 0.676;

// Total USD millionths over every attempt of the job, from the model's own
// usage reports; null when no attempt reported usable usage.
export function costMicrosFromUsage(usages) {
  let micros = 0;
  let seen = false;
  for (const usage of Array.isArray(usages) ? usages : []) {
    if (!usage || typeof usage !== "object") continue;
    const promptTokens = typeof usage.prompt_tokens === "number" && Number.isFinite(usage.prompt_tokens) && usage.prompt_tokens >= 0 ? usage.prompt_tokens : null;
    const completionTokens = typeof usage.completion_tokens === "number" && Number.isFinite(usage.completion_tokens) && usage.completion_tokens >= 0 ? usage.completion_tokens : null;
    if (promptTokens === null && completionTokens === null) continue;
    seen = true;
    micros += ((promptTokens ?? 0) / 1e6) * PRICE_INPUT_PER_M * 1e6 + ((completionTokens ?? 0) / 1e6) * PRICE_OUTPUT_PER_M * 1e6;
  }
  return seen ? Math.round(micros) : null;
}

// job: {
//   stableJobId, projectId?, visitorKey, path?, sid?,
//   occurredAt?,                     // ISO, defaults to now
//   tier,                            // "anonymous" | free | pro | studio | ...
//   access,                          // "free" | "paid" — from the entitlement the job reserved
//   outcome,                         // "ok" (usable delivery) | "error"
//   costMicros,                      // number | null (unknown)
//   allowance,                       // free limit per 30 days for free access; the tier's monthly limit otherwise
//   reachedLimit,                    // free access only: this job consumed the check that reaches the free limit
//   excluded,                        // probe/sample/owner/test run — measured, marked, never counted as a hit
// }
export async function settleTrialTask(env, job) {
  if (!env?.DB || !job || typeof job.stableJobId !== "string" || !job.stableJobId) return false;
  const projectId = typeof job.projectId === "string" && job.projectId ? job.projectId : TRIAL_PROJECT_ID;
  const occurredAt = typeof job.occurredAt === "string" && job.occurredAt ? job.occurredAt : new Date().toISOString();
  const id = trialTaskEventId(projectId, job.stableJobId);
  try {
    // "hit" is 1 once per account reaching the free limit, else 0: excluded
    // runs (owner, samples, probes, tests) never claim it.
    let hit = 0;
    if (job.access === "free" && job.reachedLimit && !job.excluded) {
      const prior = await env.DB
        .prepare("SELECT id FROM shipsite_events WHERE name='trial_task' AND visitor_key=? AND json_extract(props,'$.hit')=1 LIMIT 1")
        .bind(job.visitorKey ?? "")
        .first();
      if (!prior) hit = 1;
    }
    // covered_from carries an ISO date only since measurement is continuous and
    // complete under this policy: every accepted job settles from the first
    // settled row onward, so coverage starts at that row (the first row's own
    // occurred_at) and stays at the project's earliest settled row.
    const earliest = await env.DB
      .prepare("SELECT occurred_at FROM shipsite_events WHERE name='trial_task' AND json_extract(props,'$.project')=? ORDER BY occurred_at ASC LIMIT 1")
      .bind(projectId)
      .first();
    const coveredFrom = typeof earliest?.occurred_at === "string" && earliest.occurred_at ? earliest.occurred_at : occurredAt;
    const props = {
      project: projectId,
      access: job.access ?? null,
      outcome: job.outcome ?? null,
      cost_micros: typeof job.costMicros === "number" && Number.isFinite(job.costMicros) ? job.costMicros : null,
      allowance: typeof job.allowance === "number" && Number.isFinite(job.allowance) ? job.allowance : null,
      hit,
      covered_from: coveredFrom,
      tier: job.tier ?? null,
    };
    if (job.excluded) props.excluded = 1;
    await env.DB
      .prepare("INSERT OR IGNORE INTO shipsite_events (id, name, path, visitor_key, props, sid, occurred_at) VALUES (?,?,?,?,?,?,?)")
      .bind(id, "trial_task", typeof job.path === "string" ? job.path : null, job.visitorKey ?? null, JSON.stringify(props), job.sid ?? null, occurredAt)
      .run();
    return true;
  } catch (error) {
    // Settlement never breaks the visitor's check; an unsettlement gap shows
    // up as a missing row, never as a wrong one.
    console.warn(`trial-task-settle: ${error?.message ?? error}`);
    return false;
  }
}
