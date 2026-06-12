import { createClient } from "@supabase/supabase-js";
import { assertServerEnv } from "../env";

// Service-role client for trusted server-side jobs (the scrape pipeline).
// Bypasses RLS, so it must ONLY be used in server code, never exposed to the
// browser. Every query still scopes by user_id explicitly.
export function createSupabaseAdminClient() {
  assertServerEnv(); // fail loudly if security-critical env vars are missing
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}
