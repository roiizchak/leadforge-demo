import { createSupabaseAdminClient } from "./supabase/admin";
import { decryptSecret } from "./crypto";
import type { ConfigRow } from "./types";

// Admin-only key access for server jobs (the pipeline / Netlify background
// function). Kept separate from config.ts so it never imports the cookie-based
// server client (next/headers), which can't bundle into a standalone function.

export interface DecryptedKeys {
  instantly: string | null;
  anthropic: string | null;
  openai: string | null;
  aiProvider: ConfigRow["ai_provider"];
  promptPersonalization: string;
  promptTone: string;
}

/**
 * Server-only: load + decrypt a user's keys for the pipeline.
 * Uses the admin client (jobs run outside a request session) but scopes by userId.
 */
export async function getDecryptedKeys(
  userId: string,
): Promise<DecryptedKeys | null> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("configs")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;

  return {
    instantly: data.instantly_key_enc ? decryptSecret(data.instantly_key_enc) : null,
    anthropic: data.anthropic_key_enc ? decryptSecret(data.anthropic_key_enc) : null,
    openai: data.openai_key_enc ? decryptSecret(data.openai_key_enc) : null,
    aiProvider: data.ai_provider,
    promptPersonalization: data.prompt_personalization,
    promptTone: data.prompt_tone,
  };
}
