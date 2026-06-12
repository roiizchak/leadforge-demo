// Fail-fast environment validation.
// PURE: reads only process.env. MUST NOT import next/headers, config.ts, or any
// Supabase request client — this module is imported by pipeline/background code,
// which would break the standalone Netlify function bundle otherwise.

const REQUIRED_SERVER_VARS = [
  "MASTER_ENCRYPTION_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "PIPELINE_SECRET",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

let validated = false;

/**
 * Throw if any security-critical server env var is missing, so the app fails
 * loudly at first use instead of running with insecure/undefined defaults.
 * Idempotent: only checks once per process.
 */
export function assertServerEnv(): void {
  if (validated) return;
  const missing = REQUIRED_SERVER_VARS.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        `Refusing to start without them.`,
    );
  }
  validated = true;
}
