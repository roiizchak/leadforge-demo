import type { LeadDraft } from "./apify";
import type { JobParams } from "./types";

// Demo data source: produces realistic B2B leads with zero scraping cost so the
// app can be shown end-to-end without a paid Apify plan. AI personalization
// still runs for real on top of these leads.

const FIRST = [
  "Dana", "Marcus", "Lena", "Priya", "Owen", "Sofia", "Caleb", "Maya",
  "Liam", "Aisha", "Noah", "Elena", "Diego", "Hannah", "Ravi", "Clara",
  "Tomas", "Yara", "Felix", "Nadia", "Jonah", "Ines", "Mateo", "Greta",
];
const LAST = [
  "Whitfield", "Okafor", "Brandt", "Nair", "Castellano", "Mendez", "Friedman",
  "Halloran", "Petrov", "Sato", "Almeida", "Rosenthal", "Larsen", "Bianchi",
  "Devlin", "Khoury", "Vasquez", "Lindqvist", "Adeyemi", "Toms",
];
const COMPANY_SUFFIX = ["Labs", "Group", "Collective", "Partners", "Studio", "Works", "& Co", "Health", "Digital", "Systems"];
const DEFAULT_TITLES = ["Founder", "Owner", "Managing Director", "Head of Growth", "Operations Lead"];

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}

// Stable pseudo-shuffle by index so we don't need Math.random.
function spread(i: number, mod: number): number {
  return (i * 1103515245 + 12345) % mod;
}

/** Build N realistic demo leads from the scrape params. */
export function generateDemoLeads(params: JobParams): LeadDraft[] {
  const count = Math.max(1, Math.min(params.count, 500));
  const titles = params.jobTitles
    ? params.jobTitles.split(",").map((t) => t.trim()).filter(Boolean)
    : DEFAULT_TITLES;
  const nicheWord = (params.niche.split(/[, ]+/)[0] || "Acme")
    .replace(/[^a-zA-Z]/g, "");
  const nicheCap = nicheWord.charAt(0).toUpperCase() + nicheWord.slice(1);

  const leads: LeadDraft[] = [];
  for (let i = 0; i < count; i++) {
    const first = pick(FIRST, spread(i, FIRST.length));
    const last = pick(LAST, spread(i * 7 + 3, LAST.length));
    const company = `${nicheCap} ${pick(COMPANY_SUFFIX, spread(i, COMPANY_SUFFIX.length))}`;
    const domain = `${slug(company)}.com`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}@${domain}`;
    const title = pick(titles, spread(i, titles.length));
    const areaCode = 200 + (spread(i, 700));
    const phone = `+1 ${areaCode}-${String(100 + spread(i, 900)).padStart(3, "0")}-${String(1000 + spread(i * 13, 9000)).padStart(4, "0")}`;

    leads.push({
      first_name: first,
      last_name: last,
      email,
      phone,
      company,
      title,
      linkedin: `https://www.linkedin.com/in/${first.toLowerCase()}-${last.toLowerCase()}`,
      domain,
      source: "apify",
      raw: {
        demo: true,
        niche: params.niche,
        location: params.location || null,
      },
    });
  }
  return leads;
}
