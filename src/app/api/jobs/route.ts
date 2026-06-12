import { NextResponse } from "next/server";
import { requireUser, Unauthorized, unauthorizedResponse } from "@/lib/auth";
import { parseJobParams, ValidationError } from "@/lib/validation";
import { runPipeline } from "@/lib/pipeline";

export const dynamic = "force-dynamic";
// Allow the detached pipeline to keep running on the local Node server.
export const maxDuration = 800;

export async function GET() {
  let supabase, user;
  try {
    ({ supabase, user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) return unauthorizedResponse();
    throw e;
  }

  const { data, error } = await supabase
    .from("jobs")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("failed to list jobs", error);
    return NextResponse.json({ error: "Failed to load jobs" }, { status: 500 });
  }
  return NextResponse.json({ jobs: data });
}

function liveAllowlist(): Set<string> {
  return new Set(
    (process.env.LEADFORGE_LIVE_ALLOWLIST ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export async function POST(request: Request) {
  let supabase, user;
  try {
    ({ supabase, user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) return unauthorizedResponse();
    throw e;
  }

  // Must be onboarded (has an AI key).
  const { data: config } = await supabase
    .from("configs")
    .select("anthropic_key_enc, openai_key_enc")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!config || (!config.anthropic_key_enc && !config.openai_key_enc)) {
    return NextResponse.json(
      { error: "Add an AI key in Settings before scraping.", code: "no_config" },
      { status: 400 },
    );
  }

  // Validate + sanitize the request body into JobParams.
  const raw = await request.json().catch(() => null);
  const defaultMin = Number(process.env.LEADFORGE_MIN_LEADS ?? 25);
  let params;
  try {
    params = parseJobParams(raw, defaultMin);
  } catch (e) {
    const msg = e instanceof ValidationError ? e.message : "Invalid request";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Live (paid) scraping is gated to an allowlist; everyone else may use demo.
  if (!params.demo && !liveAllowlist().has(user.id)) {
    return NextResponse.json(
      {
        error: "Live scraping isn't enabled for your account yet. Use Demo mode.",
        code: "live_disabled",
      },
      { status: 403 },
    );
  }

  // Atomic, race-safe create + per-user hourly rate limit (Postgres RPC).
  const cap = Number(process.env.LEADFORGE_HOURLY_JOB_CAP ?? 5);
  const { data: jobId, error } = await supabase.rpc("create_job", {
    p_params: params as never,
    p_cap: cap,
  });

  if (error) {
    console.error("create_job failed", error);
    return NextResponse.json({ error: "Failed to create job" }, { status: 500 });
  }
  if (!jobId) {
    return NextResponse.json(
      { error: "Hourly scrape limit reached. Try again later." },
      { status: 429 },
    );
  }

  // Kick the pipeline. On Netlify (serverless) a detached promise would be
  // killed when this function returns, so hand off to a Background Function
  // (15-min budget). Locally (persistent Node server) run it detached. Only the
  // jobId is sent; the pipeline derives user_id + params from the DB row.
  const base = process.env.SITE_URL || process.env.URL || process.env.DEPLOY_URL;
  if (base) {
    await fetch(`${base}/.netlify/functions/pipeline-background`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-pipeline-secret": process.env.PIPELINE_SECRET ?? "",
      },
      body: JSON.stringify({ jobId }),
    }).catch((e) => console.error("failed to dispatch pipeline", e));
  } else {
    void runPipeline(jobId).catch((e) => console.error("pipeline crashed", e));
  }

  return NextResponse.json({ id: jobId });
}
