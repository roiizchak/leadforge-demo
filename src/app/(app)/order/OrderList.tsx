"use client";

import { useEffect, useState } from "react";
import type { JobRow, JobParams, SourceCounts, JobProgress } from "@/lib/types";
import { STATUS_META, isActive, STEPS, stepState, countFor } from "@/lib/jobStatus";

export function OrderList({ initial }: { initial: JobRow[] }) {
  const [jobs, setJobs] = useState<JobRow[]>(initial);

  // Refresh while any job is still running.
  useEffect(() => {
    const anyActive = jobs.some((j) => isActive(j.status));
    if (!anyActive) return;
    const t = setInterval(async () => {
      const res = await fetch("/api/jobs");
      if (res.ok) {
        const { jobs } = (await res.json()) as { jobs: JobRow[] };
        setJobs(jobs);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [jobs]);

  if (!jobs.length) {
    return (
      <div className="rounded-[14px] border border-dashed bg-surface p-12 text-center">
        <p className="text-ink font-medium">No scrapes yet</p>
        <p className="mt-1 text-sm text-muted">
          Your first lead list is one form away.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} />
      ))}
    </div>
  );
}

function JobCard({ job }: { job: JobRow }) {
  const params = job.params as unknown as JobParams;
  const meta = STATUS_META[job.status];
  const counts = (job.source_counts as unknown as SourceCounts) ?? { apify: 0, gmaps: 0 };
  const done = job.status === "done";
  const active = isActive(job.status);

  // Current phase + count for an in-flight job.
  const activeStep = active ? STEPS.find((s) => stepState(job.status, s.status) === "active") : null;
  const phaseCount = activeStep
    ? countFor(activeStep.key, job.progress as JobProgress | null)
    : null;

  return (
    <div className="rounded-[14px] border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h3 className="truncate font-semibold text-ink">
              {params?.niche || "Scrape"}
            </h3>
            <StatusBadge status={job.status} label={meta.label} tone={meta.tone} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {[params?.location, params?.industry, params?.jobTitles]
              .filter(Boolean)
              .join(" · ") || "—"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {new Date(job.created_at).toLocaleString()}
          </p>
          {active && (
            <p className="mt-2 flex items-center gap-2 text-sm font-medium text-ink">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-surface-2 border-t-accent-strong" />
              {meta.label}
              {phaseCount && phaseCount.total > 0 && (
                <span className="font-mono text-xs text-muted">
                  {phaseCount.current}/{phaseCount.total}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-6">
          <Metric value={job.lead_count} label="leads" />
          <Metric value={counts.apify} label="finder" />
          <Metric value={counts.gmaps} label="maps" />
          <Metric value={`$${Number(job.cost_estimate).toFixed(2)}`} label="cost" />
          {done && (
            <a
              href={`/api/jobs/${job.id}/export`}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:bg-accent-strong"
            >
              CSV
            </a>
          )}
        </div>
      </div>

      {job.status === "failed" && job.error && (
        <p className="mt-3 rounded-lg bg-[color-mix(in_oklch,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-danger">
          {job.error}
        </p>
      )}
    </div>
  );
}

function Metric({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="text-center">
      <div className="font-mono text-lg font-semibold text-ink">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  );
}

function StatusBadge({
  label,
  tone,
}: {
  status: string;
  label: string;
  tone: "active" | "done" | "fail";
}) {
  const cls =
    tone === "done"
      ? "bg-[color-mix(in_oklch,var(--ok)_18%,transparent)] text-ok"
      : tone === "fail"
        ? "bg-[color-mix(in_oklch,var(--danger)_15%,transparent)] text-danger"
        : "bg-surface-2 text-muted";
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}
