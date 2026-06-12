import type { EmailStatus } from "./types";
import type { LeadDraft } from "./apify";

// Anymailfinder v5.1 REST client. Auth is a raw API key in the Authorization
// header (no "Bearer" prefix). Endpoints confirmed from the live API docs.
const BASE = "https://api.anymailfinder.com/v5.1";

export interface EnrichResult {
  email: string | null;
  status: EmailStatus;
  credits: number; // AMF calls made (cost metering)
}

function apiKey(): string {
  const k = process.env.ANYMAILFINDER_API_KEY;
  if (!k) throw new Error("ANYMAILFINDER_API_KEY is not set");
  return k;
}

function mapStatus(raw: unknown): EmailStatus {
  const s = String(raw ?? "").toLowerCase();
  if (s === "valid" || s === "verified" || s === "deliverable") return "verified";
  if (s === "risky" || s === "catch_all" || s === "accept_all" || s === "unknown_provider")
    return "risky";
  return "unknown";
}

// AMF responses vary slightly across endpoints; read defensively.
function readEmail(body: Record<string, unknown>): { email: string | null; status: string } {
  const results = (body.results ?? body) as Record<string, unknown>;
  const email =
    (results.email as string) ??
    (body.email as string) ??
    null;
  const status =
    (results.email_status as string) ??
    (results.validation as string) ??
    (body.email_status as string) ??
    (body.status as string) ??
    "";
  return { email: email || null, status };
}

async function amfPost(
  path: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: apiKey(),
      },
      body: JSON.stringify(payload),
    });
    // 200 = found/verified; 451 = searched but not found (still valid response).
    if (res.status === 401 || res.status === 402) {
      throw new Error(`Anymailfinder auth/credit error (${res.status})`);
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return body;
  } catch (err) {
    if (err instanceof Error && err.message.includes("Anymailfinder")) throw err;
    return null; // network hiccup: treat as no-result, don't kill the job
  }
}

/** Find a person's email by name + company/domain. */
export async function findPersonEmail(
  fullName: string,
  domain: string | null,
  company: string | null,
): Promise<EnrichResult> {
  const payload: Record<string, unknown> = { full_name: fullName };
  if (domain) payload.domain = domain;
  else if (company) payload.company_name = company;
  else return { email: null, status: "unknown", credits: 0 };

  const body = await amfPost("/find-email/person", payload);
  if (!body) return { email: null, status: "unknown", credits: 1 };
  const { email, status } = readEmail(body);
  return { email, status: email ? mapStatus(status) : "unknown", credits: 1 };
}

/** Verify a known email address. */
export async function verifyEmail(email: string): Promise<EnrichResult> {
  const body = await amfPost("/verify-email", { email });
  if (!body) return { email, status: "unknown", credits: 1 };
  const { status } = readEmail(body);
  return { email, status: mapStatus(status), credits: 1 };
}

/**
 * Enrich one lead: verify an existing email, or look one up when missing.
 * Cost-aware: at most one AMF call per lead.
 */
export async function enrichLead(lead: LeadDraft): Promise<EnrichResult> {
  if (lead.email) {
    return verifyEmail(lead.email);
  }
  const fullName = [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim();
  if (fullName && (lead.domain || lead.company)) {
    return findPersonEmail(fullName, lead.domain, lead.company);
  }
  // No email and not enough to look one up (common for gmaps company rows).
  return { email: null, status: "unknown", credits: 0 };
}
