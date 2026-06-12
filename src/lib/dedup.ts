import type { LeadDraft } from "./apify";

/**
 * Merge leads from multiple sources and drop duplicates.
 * A lead is a duplicate if its email (normalized) OR its company domain has
 * already been seen. Apify (leads-finder) rows are kept over gmaps rows because
 * the input order places them first.
 */
export function dedupeLeads(drafts: LeadDraft[]): LeadDraft[] {
  const seenEmail = new Set<string>();
  const seenDomain = new Set<string>();
  const out: LeadDraft[] = [];

  for (const d of drafts) {
    const email = d.email?.trim().toLowerCase() || null;
    const domain = d.domain?.trim().toLowerCase() || null;

    if (email && seenEmail.has(email)) continue;
    if (domain && seenDomain.has(domain)) continue;

    if (email) seenEmail.add(email);
    if (domain) seenDomain.add(domain);
    out.push(d);
  }
  return out;
}
