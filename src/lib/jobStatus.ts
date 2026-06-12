import type { JobStatus, JobProgress } from "./types";

export const STATUS_META: Record<
  JobStatus,
  { label: string; pct: number; tone: "active" | "done" | "fail" }
> = {
  pending: { label: "Queued", pct: 8, tone: "active" },
  scraping: { label: "Scraping leads", pct: 35, tone: "active" },
  enriching: { label: "Verifying emails", pct: 62, tone: "active" },
  personalizing: { label: "Writing openers", pct: 85, tone: "active" },
  done: { label: "Complete", pct: 100, tone: "done" },
  failed: { label: "Failed", pct: 100, tone: "fail" },
};

export const ACTIVE_STATUSES: JobStatus[] = [
  "pending",
  "scraping",
  "enriching",
  "personalizing",
];

export function isActive(status: JobStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

// Linear order of the pipeline, used to derive per-step state.
const ORDER: JobStatus[] = [
  "pending",
  "scraping",
  "enriching",
  "personalizing",
  "done",
];

export type StepKey = "scrape" | "enrich" | "personalize";
export type StepState = "done" | "active" | "pending" | "fail";

export const STEPS: { key: StepKey; label: string; status: JobStatus }[] = [
  { key: "scrape", label: "Scrape", status: "scraping" },
  { key: "enrich", label: "Enrich", status: "enriching" },
  { key: "personalize", label: "Personalize", status: "personalizing" },
];

/** State of one step given the job's current status. */
export function stepState(jobStatus: JobStatus, stepStatus: JobStatus): StepState {
  if (jobStatus === "failed") {
    // The step that was running when it failed is the last active one; show the
    // rest as pending. We can't know exactly which, so mark none as fail here;
    // the caller surfaces the error separately.
    return "pending";
  }
  const cur = ORDER.indexOf(jobStatus);
  const step = ORDER.indexOf(stepStatus);
  if (cur > step) return "done";
  if (cur === step) return "active";
  return "pending";
}

/** Count tuple for a step from the live progress object. */
export function countFor(
  key: StepKey,
  progress: JobProgress | null | undefined,
): { current: number; total: number } {
  const p = progress ?? { total: 0, scraped: 0, enriched: 0, personalized: 0 };
  if (key === "scrape") return { current: p.scraped, total: p.total };
  if (key === "enrich") return { current: p.enriched, total: p.total };
  return { current: p.personalized, total: p.total };
}
