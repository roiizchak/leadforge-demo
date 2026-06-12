import { ApifyClient } from "apify-client";
import type { JobParams, LeadSource } from "./types";

// Normalized lead shape produced by both scrapers before enrich/personalize.
export interface LeadDraft {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  title: string | null;
  linkedin: string | null;
  domain: string | null;
  source: LeadSource;
  raw: Record<string, unknown>;
}

/** Thrown when leads-finder returns an error item instead of leads. */
export class LeadsFinderError extends Error {}

const LEADS_FINDER_ACTOR = "code_crafter/leads-finder";
const GOOGLE_PLACES_ACTOR = "compass/crawler-google-places";

function client(): ApifyClient {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("APIFY_TOKEN is not set");
  return new ApifyClient({ token });
}

function splitList(s: string | undefined): string[] {
  if (!s) return [];
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function pick<T = string>(obj: Record<string, unknown>, keys: string[]): T | null {
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return null;
}

function domainOf(
  email: string | null,
  website: string | null,
): string | null {
  if (website) {
    try {
      const host = new URL(
        website.startsWith("http") ? website : `https://${website}`,
      ).hostname;
      return host.replace(/^www\./, "").toLowerCase();
    } catch {
      /* fall through */
    }
  }
  if (email && email.includes("@")) return email.split("@")[1].toLowerCase();
  return null;
}

function splitName(full: string | null): { first: string | null; last: string | null } {
  if (!full) return { first: null, last: null };
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { first: parts[0], last: null };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

// leads-finder's contact_location is a strict enum (mostly "<state>, us" and
// country names). Map a free-text location onto it; the city goes to the free
// contact_city field. If we can't match a region, we skip contact_location and
// rely on contact_city + keywords so the run never 400s on a bad enum value.
const US_STATES: Record<string, string> = {
  alabama: "alabama, us", alaska: "alaska, us", arizona: "arizona, us",
  arkansas: "arkansas, us", california: "california, us", colorado: "colorado, us",
  connecticut: "connecticut, us", delaware: "delaware, us", florida: "florida, us",
  georgia: "georgia, us", hawaii: "hawaii, us", idaho: "idaho, us",
  illinois: "illinois, us", indiana: "indiana, us", iowa: "iowa, us",
  kansas: "kansas, us", kentucky: "kentucky, us", louisiana: "louisiana, us",
  maine: "maine, us", maryland: "maryland, us", massachusetts: "massachusetts, us",
  michigan: "michigan, us", minnesota: "minnesota, us", mississippi: "mississippi, us",
  missouri: "missouri, us", montana: "montana, us", nebraska: "nebraska, us",
  nevada: "nevada, us", "new hampshire": "new hampshire, us",
  "new jersey": "new jersey, us", "new mexico": "new mexico, us",
  "new york": "new york, us", "north carolina": "north carolina, us",
  "north dakota": "north dakota, us", ohio: "ohio, us", oklahoma: "oklahoma, us",
  oregon: "oregon, us", pennsylvania: "pennsylvania, us",
  "rhode island": "rhode island, us", "south carolina": "south carolina, us",
  "south dakota": "south dakota, us", tennessee: "tennessee, us", texas: "texas, us",
  utah: "utah, us", vermont: "vermont, us", virginia: "virginia, us",
  washington: "washington, us", "west virginia": "west virginia, us",
  wisconsin: "wisconsin, us", wyoming: "wyoming, us",
  "district of columbia": "district of columbia, us", dc: "district of columbia, us",
};
const COUNTRIES = new Set([
  "united states", "usa", "us", "germany", "india", "united kingdom", "uk",
  "france", "canada", "netherlands", "mexico", "belgium", "japan", "brazil",
  "australia", "spain", "italy", "israel", "ireland", "switzerland", "sweden",
  "portugal", "poland", "singapore", "united arab emirates", "uae",
]);
const COUNTRY_ALIASES: Record<string, string> = {
  usa: "united states", us: "united states", uk: "united kingdom",
  uae: "united arab emirates",
};

function normalizeLocation(location: string): {
  contactLocation?: string;
  contactCity?: string;
} {
  const parts = location.split(",").map((p) => p.trim()).filter(Boolean);
  const lower = parts.map((p) => p.toLowerCase());
  const full = lower.join(", ");

  // exact region match, e.g. "texas, us"
  if (Object.values(US_STATES).includes(full)) return { contactLocation: full };

  let contactLocation: string | undefined;
  let contactCity: string | undefined;
  for (const token of lower) {
    if (!contactLocation && US_STATES[token]) contactLocation = US_STATES[token];
    else if (!contactLocation && COUNTRIES.has(token))
      contactLocation = COUNTRY_ALIASES[token] ?? token;
  }
  // first token that isn't the matched region becomes the city
  const cityToken = parts.find(
    (p) => !US_STATES[p.toLowerCase()] && !COUNTRIES.has(p.toLowerCase()),
  );
  if (cityToken) contactCity = cityToken;
  return { contactLocation, contactCity };
}

/** Primary scrape: code_crafter/leads-finder. Returns normalized drafts. */
export async function runLeadsFinder(params: JobParams): Promise<LeadDraft[]> {
  const input: Record<string, unknown> = {
    fetch_count: Math.max(1, Math.min(params.count, 50000)),
    file_name: "LeadForge",
    email_status: ["validated"],
  };
  const titles = splitList(params.jobTitles);
  if (titles.length) input.contact_job_title = titles;
  if (params.location) {
    const { contactLocation, contactCity } = normalizeLocation(params.location);
    if (contactLocation) input.contact_location = [contactLocation];
    if (contactCity) input.contact_city = [contactCity];
  }
  // company_industry is a strict enum in the actor; to keep free-text input safe
  // we route both niche and industry into the free-text company_keywords field.
  const keywords = [...splitList(params.niche), ...splitList(params.industry)];
  if (keywords.length) input.company_keywords = keywords;

  const run = await client().actor(LEADS_FINDER_ACTOR).call(input);
  const { items } = await client()
    .dataset(run.defaultDatasetId)
    .listItems({ clean: true });

  // The actor sometimes "succeeds" but writes a single {error} item (e.g. the
  // free-Apify-plan restriction). Surface it instead of creating junk leads.
  if (items.length && (items[0] as Record<string, unknown>).error) {
    throw new LeadsFinderError(
      String((items[0] as Record<string, unknown>).error),
    );
  }

  return items.map((it) => normalizeLeadsFinder(it as Record<string, unknown>));
}

function normalizeLeadsFinder(it: Record<string, unknown>): LeadDraft {
  const org = (it.organization ?? it.company ?? {}) as Record<string, unknown>;
  let first = pick(it, ["first_name", "firstName", "given_name"]);
  let last = pick(it, ["last_name", "lastName", "family_name"]);
  if (!first && !last) {
    const split = splitName(pick(it, ["name", "full_name", "fullName"]));
    first = split.first;
    last = split.last;
  }
  const email = pick(it, ["email", "email_address", "work_email"]);
  const website = pick(it, ["website_url", "website", "domain", "company_domain"]) ??
    (pick(org, ["website_url", "primary_domain", "website", "domain"]) as string | null);
  const company =
    pick(it, ["organization_name", "company_name", "company"]) ??
    (pick(org, ["name"]) as string | null);

  return {
    first_name: first,
    last_name: last,
    email,
    phone: pick(it, ["phone", "phone_number", "mobile"]),
    company,
    title: pick(it, ["title", "job_title", "headline"]),
    linkedin: pick(it, ["linkedin_url", "linkedin", "linkedinUrl"]),
    domain: domainOf(email, website),
    source: "apify",
    raw: it,
  };
}

/** Fallback/top-up: compass/crawler-google-places (Google Maps). */
export async function runGooglePlaces(
  params: JobParams,
  needed: number,
): Promise<LeadDraft[]> {
  const term = [params.niche, params.industry].filter(Boolean).join(" ") || "business";
  const input: Record<string, unknown> = {
    searchStringsArray: [term],
    locationQuery: params.location || "United States",
    maxCrawledPlacesPerSearch: Math.max(1, Math.min(needed, 200)),
    scrapeContacts: true, // pull emails from the business website
    skipClosedPlaces: true,
    language: "en",
  };

  const run = await client().actor(GOOGLE_PLACES_ACTOR).call(input);
  const { items } = await client()
    .dataset(run.defaultDatasetId)
    .listItems({ clean: true });

  return items.map((it) => normalizeGooglePlaces(it as Record<string, unknown>));
}

function normalizeGooglePlaces(it: Record<string, unknown>): LeadDraft {
  const website = pick(it, ["website", "url", "domain"]);
  const emails = it.emails as string[] | undefined;
  const email =
    (Array.isArray(emails) && emails.length ? emails[0] : null) ??
    pick(it, ["email"]);
  const linkedinArr = it.linkedIns as string[] | undefined;
  const company = pick(it, ["title", "name"]);
  const phonesArr = it.phones as string[] | undefined;
  const phone =
    pick(it, ["phone", "phoneUnformatted"]) ??
    (Array.isArray(phonesArr) && phonesArr.length ? phonesArr[0] : null);

  return {
    first_name: null,
    last_name: null,
    email,
    phone,
    company,
    title: pick(it, ["categoryName", "category"]),
    linkedin: Array.isArray(linkedinArr) && linkedinArr.length ? linkedinArr[0] : null,
    domain: domainOf(email, website),
    source: "gmaps",
    raw: it,
  };
}
