import type { JobParams } from "./types";

// Runtime input validation for request bodies.
// PURE: imports only types. MUST NOT import auth.ts, config.ts, or any Supabase
// request client — the Netlify background function imports this module.

export class ValidationError extends Error {}

const MAX_COUNT = 1000;
const DEFAULT_MIN_LEADS = 25;
const MAX_PROMPT_LEN = 4000;
const MAX_FIELD_LEN = 500;

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(Math.trunc(n), max));
}

/**
 * Parse + sanitize an untrusted body into JobParams.
 * Throws ValidationError when the required niche is missing.
 * `defaultMin` is the env-configured Google-Maps fallback threshold.
 */
export function parseJobParams(input: unknown, defaultMin = DEFAULT_MIN_LEADS): JobParams {
  const body = (input ?? {}) as Record<string, unknown>;

  const niche = str(body.niche).trim().slice(0, MAX_FIELD_LEN);
  if (!niche) throw new ValidationError("Niche is required");

  const optStr = (v: unknown): string | undefined => {
    const s = str(v).trim().slice(0, MAX_FIELD_LEN);
    return s || undefined;
  };

  return {
    niche,
    location: str(body.location).trim().slice(0, MAX_FIELD_LEN),
    count: clampInt(body.count, 1, MAX_COUNT, 50),
    jobTitles: optStr(body.jobTitles),
    industry: optStr(body.industry),
    minLeads: clampInt(body.minLeads, 1, MAX_COUNT, defaultMin),
    demo: Boolean(body.demo),
  };
}

export interface ConfigInput {
  aiProvider: "anthropic" | "openai";
  promptPersonalization: string;
  promptTone: string;
  instantly?: string;
  anthropic?: string;
  openai?: string;
}

/**
 * Parse + bound the config POST body. Caps prompt/key lengths and rejects
 * non-string values. Throws ValidationError when the personalization prompt is
 * empty (it is required for the pipeline to run).
 */
export function parseConfigInput(input: unknown): ConfigInput {
  const body = (input ?? {}) as Record<string, unknown>;

  const promptPersonalization = str(body.promptPersonalization).trim().slice(0, MAX_PROMPT_LEN);
  if (!promptPersonalization) throw new ValidationError("Personalization prompt is required");

  const key = (v: unknown): string | undefined => {
    if (typeof v !== "string") return undefined;
    const s = v.trim();
    return s ? s.slice(0, MAX_FIELD_LEN) : undefined;
  };

  return {
    aiProvider: body.aiProvider === "openai" ? "openai" : "anthropic",
    promptPersonalization,
    promptTone: str(body.promptTone).trim().slice(0, MAX_PROMPT_LEN),
    instantly: key(body.instantly),
    anthropic: key(body.anthropic),
    openai: key(body.openai),
  };
}
