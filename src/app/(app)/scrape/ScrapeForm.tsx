"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { JobRow, JobProgress } from "@/lib/types";
import {
  STATUS_META,
  isActive,
  STEPS,
  stepState,
  countFor,
} from "@/lib/jobStatus";

export function ScrapeForm({ defaultMin }: { defaultMin: number }) {
  const [form, setForm] = useState({
    niche: "",
    location: "",
    count: 50,
    jobTitles: "",
    industry: "",
    minLeads: defaultMin,
    demo: true,
  });
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Poll job status while active.
  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    async function tick() {
      const res = await fetch(`/api/jobs/${jobId}`);
      if (!res.ok) return;
      const { job } = (await res.json()) as { job: JobRow };
      if (stop) return;
      setJob(job);
      if (!isActive(job.status) && pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }
    tick();
    pollRef.current = setInterval(tick, 2000);
    return () => {
      stop = true;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [jobId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setJob(null);
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (res.ok) {
      setJobId(data.id);
    } else {
      setError(data.error || "Failed to start scrape");
    }
  }

  function reset() {
    setJobId(null);
    setJob(null);
    setError(null);
  }

  if (jobId) {
    return <RunPanel job={job} onReset={reset} />;
  }

  const set = (k: keyof typeof form, v: string | number) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <form
      onSubmit={submit}
      className="grid gap-6 rounded-[14px] border bg-surface p-6 md:grid-cols-2"
    >
      <Field label="Niche / keywords" required full>
        <input
          required
          value={form.niche}
          onChange={(e) => set("niche", e.target.value)}
          placeholder="e.g. dental clinics, B2B SaaS, fitness studios"
          className="input"
        />
      </Field>

      <Field label="Location">
        <input
          value={form.location}
          onChange={(e) => set("location", e.target.value)}
          placeholder="e.g. Austin, Texas"
          className="input"
        />
      </Field>

      <Field label="Industry">
        <input
          value={form.industry}
          onChange={(e) => set("industry", e.target.value)}
          placeholder="e.g. Healthcare"
          className="input"
        />
      </Field>

      <Field label="Job titles (comma separated)" full>
        <input
          value={form.jobTitles}
          onChange={(e) => set("jobTitles", e.target.value)}
          placeholder="e.g. founder, owner, head of marketing"
          className="input"
        />
      </Field>

      <Field label="Number of leads">
        <input
          type="number"
          min={1}
          max={1000}
          value={form.count}
          onChange={(e) => set("count", Number(e.target.value))}
          className="input"
        />
      </Field>

      <Field label="Google Maps fallback threshold">
        <input
          type="number"
          min={1}
          value={form.minLeads}
          onChange={(e) => set("minLeads", Number(e.target.value))}
          className="input"
        />
        <p className="mt-1 text-xs text-muted">
          If the primary source returns fewer, we top up from Google Maps.
        </p>
      </Field>

      <div className="md:col-span-2 flex items-start gap-3 rounded-xl bg-surface-2 p-4">
        <button
          type="button"
          role="switch"
          aria-checked={form.demo}
          onClick={() => setForm((f) => ({ ...f, demo: !f.demo }))}
          className={
            "mt-0.5 h-6 w-11 shrink-0 rounded-full p-0.5 transition " +
            (form.demo ? "bg-accent" : "bg-border")
          }
        >
          <span
            className={
              "block h-5 w-5 rounded-full bg-white transition-transform " +
              (form.demo ? "translate-x-5" : "translate-x-0")
            }
          />
        </button>
        <div>
          <p className="text-sm font-medium text-ink">Demo mode</p>
          <p className="text-sm text-muted">
            Generate realistic sample leads with no scraping credits. AI
            personalization still runs for real. Turn off to use live Apify
            scraping (needs a paid Apify plan for the leads-finder source).
          </p>
        </div>
      </div>

      {error && (
        <p className="md:col-span-2 rounded-lg bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="md:col-span-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-accent px-6 py-3 font-semibold text-accent-ink transition hover:bg-accent-strong disabled:opacity-60"
        >
          {submitting ? "Starting…" : "Start scrape"}
        </button>
      </div>
    </form>
  );
}

function RunPanel({ job, onReset }: { job: JobRow | null; onReset: () => void }) {
  const status = job?.status ?? "pending";
  const meta = STATUS_META[status];
  const active = isActive(status);
  const counts = (job?.source_counts as { apify: number; gmaps: number }) ?? {
    apify: 0,
    gmaps: 0,
  };

  return (
    <div className="rounded-[14px] border bg-surface p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-ink">{meta.label}</h2>
          <p className="mt-1 text-sm text-muted">
            {active
              ? "This can take a few minutes. You can leave this page; it keeps running."
              : status === "done"
                ? `${job?.lead_count ?? 0} leads ready.`
                : job?.error || "The job failed."}
          </p>
        </div>
        {active && <Spinner />}
      </div>

      <Stepper job={job} />

      {status === "done" && (
        <>
          {job?.error && (
            <p className="mt-5 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
              Note: {job.error}
            </p>
          )}
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Total leads" value={job?.lead_count ?? 0} />
            <Stat label="From leads-finder" value={counts.apify} />
            <Stat label="From Google Maps" value={counts.gmaps} />
            <Stat label="Est. cost" value={`$${Number(job?.cost_estimate ?? 0).toFixed(2)}`} />
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={`/api/jobs/${job?.id}/export`}
              className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:bg-accent-strong"
            >
              Export CSV
            </a>
            <Link
              href="/order"
              className="rounded-xl border px-5 py-2.5 font-semibold text-ink transition hover:bg-surface-2"
            >
              View in history
            </Link>
            <button
              onClick={onReset}
              className="rounded-xl px-5 py-2.5 font-semibold text-muted transition hover:text-ink"
            >
              New scrape
            </button>
          </div>
        </>
      )}

      {status === "failed" && (
        <button
          onClick={onReset}
          className="mt-8 rounded-xl border px-5 py-2.5 font-semibold text-ink transition hover:bg-surface-2"
        >
          Try again
        </button>
      )}
    </div>
  );
}

function Stepper({ job }: { job: JobRow | null }) {
  const status = job?.status ?? "pending";
  const progress = job?.progress as JobProgress | null;
  const failed = status === "failed";

  return (
    <ol className="mt-6 space-y-3">
      {STEPS.map((step) => {
        const state = stepState(status, step.status);
        const { current, total } = countFor(step.key, progress);
        const showCount = total > 0 && (state === "active" || state === "done");
        return (
          <li key={step.key} className="flex items-center gap-3">
            <StepIcon state={failed && state === "pending" ? "pending" : state} failed={failed} />
            <span
              className={
                "text-sm font-medium " +
                (state === "pending" ? "text-muted" : "text-ink")
              }
            >
              {step.label}
            </span>
            {showCount && (
              <span className="font-mono text-xs text-muted">
                {state === "done" ? total : `${current}/${total}`}
              </span>
            )}
            {state === "active" && total > 0 && (
              <span className="ml-auto h-1.5 w-28 overflow-hidden rounded-full bg-surface-2">
                <span
                  className="block h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.round((current / total) * 100)}%` }}
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepIcon({ state }: { state: "done" | "active" | "pending" | "fail"; failed?: boolean }) {
  if (state === "done")
    return (
      <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-accent-ink">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="m4 10 4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  if (state === "active")
    return (
      <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-surface-2 border-t-accent-strong" />
    );
  return <span className="h-6 w-6 shrink-0 rounded-full border-2 border-border" />;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-surface-2 p-4">
      <div className="font-mono text-2xl font-semibold text-ink">{value}</div>
      <div className="mt-1 text-xs text-muted">{label}</div>
    </div>
  );
}

function Field({
  label,
  children,
  full,
  required,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
  required?: boolean;
}) {
  return (
    <label className={"block" + (full ? " md:col-span-2" : "")}>
      <span className="text-sm font-medium text-ink">
        {label}
        {required && <span className="text-accent-strong"> *</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function Spinner() {
  return (
    <div className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-surface-2 border-t-accent-strong" />
  );
}
