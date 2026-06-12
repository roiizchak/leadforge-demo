import { timingSafeEqual } from "node:crypto";
import { assertServerEnv } from "../../src/lib/env";
import { runPipeline } from "../../src/lib/pipeline";

// Netlify Background Function (filename ends in -background): returns 202
// immediately and may run up to 15 minutes — long enough for a full scrape.
// The Next route handler triggers this via HTTP with a shared secret.

/** Constant-time string compare; false if lengths differ. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const handler = async (req: Request) => {
  assertServerEnv(); // PIPELINE_SECRET et al. must be present

  const secret = process.env.PIPELINE_SECRET ?? "";
  const provided = req.headers.get("x-pipeline-secret") ?? "";
  // Fail closed: empty/unset secret can never match a (non-empty) header.
  if (!secret || !safeEqual(provided, secret)) {
    return new Response("forbidden", { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { jobId?: unknown } | null;
  const jobId = typeof body?.jobId === "string" ? body.jobId : null;
  if (!jobId) return new Response("bad request", { status: 400 });

  // Only jobId is trusted from the request. runPipeline atomically claims the
  // job row and reads user_id + params from the DB — the body cannot specify
  // whose pipeline runs or with what params.
  await runPipeline(jobId);
  return new Response("ok");
};

export default handler;
