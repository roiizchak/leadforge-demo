import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

// Free email discovery: fetch a business website and extract an email from the
// HTML. No API, no cost. Used to boost email yield on the Apify free plan where
// Google Maps often returns a website but no email.
//
// SSRF hardening: the target host comes from scraped data, so requests are
// pinned to a validated public IP (a custom undici connect.lookup), redirects
// are followed manually with re-validation, and only http/https is allowed.
// This closes DNS-rebinding (no second, unchecked resolution at connect time).

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Reject tracking/asset/placeholder noise that matches the email shape.
const JUNK = /(\.(png|jpe?g|gif|svg|webp|css|js)$)|sentry|wixpress|example\.|your-?email|email@|@sentry|@2x|\.webp/i;

const COMMON_PATHS = ["", "/contact", "/contact-us", "/about", "/about-us"];
const MAX_REDIRECTS = 3;

/** True if an IP literal is loopback / private / link-local / otherwise non-public. */
function isBlockedAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isBlockedV4(ip);
  if (kind === 6) return isBlockedV6(ip);
  return true; // unparseable -> deny
}

function isBlockedV4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
  const [a, b] = p;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 10) return true; // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 169 && b === 254) return true; // link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedV6(ip: string): boolean {
  // Allowlist global unicast only (2000::/3). Everything else is denied:
  // loopback (::1), unspecified (::), link-local (fe80::/10), ULA (fc00::/7),
  // multicast (ff00::/8), and ALL IPv4-mapped forms (::ffff:* — dotted, hex,
  // compressed, or expanded), which would otherwise need fragile unwrapping.
  // Public sites resolve to v4 (handled by isBlockedV4) or global-unicast v6.
  const head = ip.toLowerCase().split(":")[0];
  const n = parseInt(head, 16);
  if (!Number.isFinite(n)) return true; // leading "::" / unparseable -> deny
  return !(n >= 0x2000 && n <= 0x3fff);
}

// undici connect.lookup-compatible resolver that rejects non-public addresses.
type LookupCb = (err: Error | null, address?: string, family?: number) => void;
function safeLookup(hostname: string, _options: unknown, cb: LookupCb): void {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err || !addresses?.length) return cb(err ?? new Error("DNS resolution failed"));
    for (const a of addresses) {
      if (isBlockedAddress(a.address)) return cb(new Error("blocked address"));
    }
    const first = addresses[0];
    cb(null, first.address, first.family);
  });
}

const ssrfSafeAgent = new Agent({ connect: { lookup: safeLookup as never } });

function normalizeUrl(site: string): string | null {
  try {
    const u = new URL(site.startsWith("http") ? site : `https://${site}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return null;
  }
}

async function fetchText(url: string, ms: number): Promise<string | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const parsed = new URL(current);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

      const res = await undiciFetch(current, {
        signal: ctrl.signal,
        redirect: "manual",
        dispatcher: ssrfSafeAgent,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; LeadForgeBot/1.0)" },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc || hop === MAX_REDIRECTS) return null;
        current = new URL(loc, current).toString(); // re-validated at top of loop + connect
        continue;
      }
      if (!res.ok) return null;
      return await res.text();
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function extractBest(html: string, domain: string | null): string | null {
  const found = new Set<string>();
  // Prefer explicit mailto: links.
  for (const m of html.matchAll(/mailto:([^"'?>\s]+)/gi)) {
    const e = m[1].trim().toLowerCase();
    if (e && !JUNK.test(e)) found.add(e);
  }
  for (const m of html.matchAll(EMAIL_RE)) {
    const e = m[0].trim().toLowerCase();
    if (!JUNK.test(e)) found.add(e);
  }
  if (!found.size) return null;
  const list = [...found];
  // Prefer an address on the company's own domain, then info@/contact@, else first.
  if (domain) {
    const onDomain = list.find((e) => e.endsWith("@" + domain));
    if (onDomain) return onDomain;
  }
  const role = list.find((e) => /^(info|contact|hello|sales|admin|office)@/.test(e));
  return role ?? list[0];
}

/**
 * Try to find a contact email on a business website. Checks the homepage and a
 * couple of common contact pages. Returns null on any failure (never throws).
 */
export async function findEmailOnSite(
  website: string,
  domain: string | null,
  timeoutMs = 7000,
): Promise<string | null> {
  const base = normalizeUrl(website);
  if (!base) return null;
  for (const path of COMMON_PATHS) {
    const html = await fetchText(base + path, timeoutMs);
    if (!html) continue;
    const email = extractBest(html, domain);
    if (email) return email;
  }
  return null;
}
