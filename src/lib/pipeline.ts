import { createSupabaseAdminClient } from "./supabase/admin";
import { getDecryptedKeys } from "./keys";
import { runLeadsFinder, runGooglePlaces, type LeadDraft } from "./apify";
import { generateDemoLeads } from "./demoLeads";
import { findEmailOnSite } from "./webEmail";
import { dedupeLeads } from "./dedup";
import { enrichLead } from "./enrich";
import { personalizeLead } from "./personalize";
import { parseJobParams } from "./validation";
import type { JobParams, JobStatus, SourceCounts, JobProgress } from "./types";

/** Error whose message is safe to surface to the end user. */
class UserFacingError extends Error {}

// Rough unit costs for the per-job meter (USD). Estimates, shown to the user.
const COST = {
  apifyLead: 0.0015, // leads-finder ~ $1.5 / 1k
  gmapsPlace: 0.004, // google-places ~ $4 / 1k
  amfCredit: 0.02, // anymailfinder credit
  aiInPerMTok: 1.0, // haiku-class input
  aiOutPerMTok: 5.0, // haiku-class output
};

const CONCURRENCY = 5;

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function setStatus(
  jobId: string,
  status: JobStatus,
  extra: Record<string, unknown> = {},
) {
  const admin = createSupabaseAdminClient();
  await admin.from("jobs").update({ status, ...extra }).eq("id", jobId);
}

async function writeProgress(jobId: string, progress: JobProgress) {
  const admin = createSupabaseAdminClient();
  await admin.from("jobs").update({ progress }).eq("id", jobId);
}

/**
 * Run the full scrape → enrich → personalize → persist pipeline for a job.
 * Takes ONLY the jobId — userId and params are loaded from the DB row, never
 * from a caller, so the (publicly reachable) background function cannot be told
 * to run a pipeline for an arbitrary user. Designed to run detached. Never
 * throws to the caller; failures are written to the job row.
 */
export async function runPipeline(jobId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  let cost = 0;
  const progress: JobProgress = { total: 0, scraped: 0, enriched: 0, personalized: 0 };

  // Atomically claim the job (pending -> scraping). A single UPDATE locks the
  // row, so concurrent dispatches race-safely: only one matches, the rest get
  // zero rows and no-op. This is the single source of truth for "started".
  const { data: claimed } = await admin
    .from("jobs")
    .update({ status: "scraping" })
    .eq("id", jobId)
    .eq("status", "pending")
    .select("user_id, params")
    .maybeSingle();
  if (!claimed) return; // already claimed / not pending — prevent double run

  const userId = claimed.user_id;
  let params: JobParams;
  try {
    params = parseJobParams(claimed.params); // defensive re-validate of DB params
  } catch {
    await admin
      .from("jobs")
      .update({ status: "failed", error: "Invalid job parameters." })
      .eq("id", jobId);
    return;
  }

  try {
    const keys = await getDecryptedKeys(userId);
    if (!keys || (!keys.anthropic && !keys.openai)) {
      throw new UserFacingError("No AI key configured. Add one in Settings.");
    }
    let drafts: LeadDraft[] = [];
    let scrapeNote: string | null = null;
    let apifyCount = 0;
    let gmapsCount = 0;

    if (params.demo) {
      // Demo mode: synthetic leads, no scraping credits. AI still runs for real.
      drafts = generateDemoLeads(params);
      apifyCount = drafts.length;
      scrapeNote = "Demo mode: synthetic leads, AI personalization is real.";
    } else {
      // 1. leads-finder requires a PAID Apify plan to run via API, so it is off
      // by default. Enable with LEADFORGE_ENABLE_LEADSFINDER=true on a paid plan.
      // A failure is non-fatal: we note it and fall through to Google Maps.
      if (process.env.LEADFORGE_ENABLE_LEADSFINDER === "true") {
        try {
          drafts = await runLeadsFinder(params);
        } catch (e) {
          // Don't surface the raw upstream error to the UI; log it server-side.
          console.error("leads-finder failed", e);
          scrapeNote =
            "leads-finder was unavailable; used Google Maps instead.";
        }
        apifyCount = drafts.length;
        cost += apifyCount * COST.apifyLead;
      }

      // 2. Google Maps is the primary source on the free plan. Run it whenever
      // we still need leads to reach the requested count.
      if (drafts.length < params.count) {
        const needed = params.count - drafts.length;
        const gmaps = await runGooglePlaces(params, Math.max(needed, params.minLeads));
        gmapsCount = gmaps.length;
        cost += gmapsCount * COST.gmapsPlace;
        drafts = drafts.concat(gmaps);
      }
    }

    // 3. Dedup (skip for demo: synthetic leads are unique by email), then cap.
    drafts = (params.demo ? drafts : dedupeLeads(drafts)).slice(0, params.count);

    progress.total = drafts.length;
    progress.scraped = drafts.length;
    await writeProgress(jobId, progress);

    // 4. Enrich (email find/verify) — optional. Anymailfinder bills per lookup,
    // so it only runs when ANYMAILFINDER_API_KEY is set. Without it we keep the
    // emails the scrapers returned (leads-finder emails are already validated;
    // gmaps website emails are unverified).
    await setStatus(jobId, "enriching");
    const enrichEnabled = !params.demo && Boolean(process.env.ANYMAILFINDER_API_KEY);
    const enriched = await mapLimit(drafts, CONCURRENCY, async (d) => {
      let out;
      // Paid path: Anymailfinder find/verify.
      if (enrichEnabled) {
        const r = await enrichLead(d);
        cost += r.credits * COST.amfCredit;
        out = { ...d, email: r.email ?? d.email, email_status: r.status };
      } else if (!d.email && !params.demo && d.domain) {
        // Free path: if the scraper found no email but we have a website, scrape
        // the site for a contact email (no API cost).
        const websiteUrl = (d.raw?.website as string) ?? `https://${d.domain}`;
        const scraped = await findEmailOnSite(websiteUrl, d.domain);
        out = scraped
          ? { ...d, email: scraped, email_status: "unknown" as const }
          : { ...d, email_status: "unknown" as const };
      } else {
        out = {
          ...d,
          email_status:
            d.email && d.source === "apify"
              ? ("verified" as const)
              : ("unknown" as const),
        };
      }
      progress.enriched++;
      await writeProgress(jobId, progress);
      return out;
    });

    // 5. Personalize
    await setStatus(jobId, "personalizing");
    const finalLeads = await mapLimit(enriched, CONCURRENCY, async (d) => {
      const p = await personalizeLead(d, keys);
      cost +=
        (p.inTokens / 1_000_000) * COST.aiInPerMTok +
        (p.outTokens / 1_000_000) * COST.aiOutPerMTok;
      progress.personalized++;
      await writeProgress(jobId, progress);
      return { ...d, personalization: p.text };
    });

    // recompute true source counts after dedup/cap
    const sourceCounts: SourceCounts = { apify: 0, gmaps: 0 };
    for (const l of finalLeads) sourceCounts[l.source]++;
    apifyCount = sourceCounts.apify;
    gmapsCount = sourceCounts.gmaps;

    // 6. Persist leads
    if (finalLeads.length) {
      const rows = finalLeads.map((l) => ({
        job_id: jobId,
        user_id: userId,
        first_name: l.first_name,
        last_name: l.last_name,
        email: l.email,
        email_status: l.email_status,
        phone: l.phone,
        company: l.company,
        title: l.title,
        linkedin: l.linkedin,
        source: l.source,
        personalization: l.personalization,
        raw: l.raw as never,
      }));
      const { error } = await admin.from("leads").insert(rows);
      if (error) {
        console.error("failed to save leads", error);
        throw new Error("Failed to save leads.");
      }
    }

    await setStatus(jobId, "done", {
      lead_count: finalLeads.length,
      source_counts: { apify: apifyCount, gmaps: gmapsCount },
      cost_estimate: Number(cost.toFixed(4)),
      progress,
      error: scrapeNote, // non-fatal note (e.g. leads-finder plan restriction)
    });
  } catch (err) {
    // Only surface messages we've explicitly marked user-facing; everything else
    // gets a generic message and is logged server-side (no internals to client).
    const message =
      err instanceof UserFacingError ? err.message : "The job failed. Please try again.";
    if (!(err instanceof UserFacingError)) console.error("pipeline failed", err);
    await admin
      .from("jobs")
      .update({
        status: "failed",
        error: message,
        cost_estimate: Number(cost.toFixed(4)),
      })
      .eq("id", jobId);
  }
}
