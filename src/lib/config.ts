import { createSupabaseServerClient } from "./supabase/server";
import type { ConfigRow } from "./types";

/** Read the current user's config row (RLS-scoped). Null if not onboarded. */
export async function getConfig(): Promise<ConfigRow | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("configs")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  return data;
}

/** True when the user has saved at least one key + prompts (onboarding done). */
export function isOnboarded(config: ConfigRow | null): boolean {
  return Boolean(
    config &&
      (config.anthropic_key_enc || config.openai_key_enc) &&
      config.prompt_personalization,
  );
}
