import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="bg-canvas text-ink">
      <SiteNav />
      <Hero />
      <Integrations />
      <HowItWorks />
      <Differentiators />
      <Faq />
      <FinalCta />
      <SiteFooter />
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-on-dark font-bold">
        L
      </span>
      <span className="text-lg font-semibold tracking-tight">LeadForge</span>
    </Link>
  );
}

function SiteNav() {
  return (
    <header className="sticky top-0 z-[1100] border-b border-border/70 bg-canvas/80 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Logo />
        <div className="hidden items-center gap-8 text-sm text-muted md:flex">
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#why" className="hover:text-ink">Why LeadForge</a>
          <a href="#faq" className="hover:text-ink">FAQ</a>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login" className="text-sm font-medium text-ink hover:text-accent-strong">
            Sign in
          </Link>
          <Link
            href="/login"
            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:bg-accent-strong"
          >
            Start free
          </Link>
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
      <div>
        <h1 className="text-balance text-5xl font-semibold leading-[1.05] tracking-[-0.03em] lg:text-6xl">
          Cold lists in. <span className="text-accent-strong">Warm openers</span> out.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
          LeadForge scrapes B2B leads for your niche, verifies every email, and
          writes a personalized first line for each one. You export a CSV that is
          ready to send.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="rounded-xl bg-accent px-6 py-3 font-semibold text-accent-ink transition hover:bg-accent-strong"
          >
            Start scraping free
          </Link>
          <a
            href="#how"
            className="rounded-xl border px-6 py-3 font-semibold text-ink transition hover:bg-surface-2"
          >
            See how it works
          </a>
        </div>
        <p className="mt-4 text-sm text-muted">
          Bring your own API keys. No credit card to start.
        </p>
      </div>

      <LeadPreview />
    </section>
  );
}

// Concrete product preview: a result row with the exact export columns.
function LeadPreview() {
  const rows = [
    {
      name: "Dana",
      email: "dana@northwind.io",
      line: "Noticed Northwind just opened a second clinic, congrats on the Austin expansion.",
    },
    {
      name: "Marcus",
      email: "marcus@brightpath.co",
      line: "Saw BrightPath is hiring three SDRs; thought this might save them ramp time.",
    },
    {
      name: "Lena",
      email: "lena@ferratech.de",
      line: "Your post on shop-floor sensors lined up with what we built for FerraTech.",
    },
  ];
  return (
    <div className="rounded-[16px] border bg-ink-2 p-5 text-on-dark shadow-[0_24px_60px_-30px_rgba(0,0,0,0.5)]">
      <div className="flex items-center justify-between px-1 pb-4">
        <span className="text-sm font-medium text-on-dark-muted">leads-export.csv</span>
        <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink">
          ready to send
        </span>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.email} className="rounded-xl bg-white/[0.04] p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="font-medium">{r.name}</span>
              <span className="font-mono text-xs text-on-dark-muted">{r.email}</span>
            </div>
            <p className="mt-1.5 text-sm leading-snug text-on-dark-muted">
              <span className="text-accent-strong">{"{{Personalization}}"} </span>
              {r.line}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Integrations() {
  const names = ["Apify", "Anymailfinder", "Anthropic", "OpenAI", "Instantly"];
  return (
    <section className="border-y border-border/70 bg-surface/60">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-6 py-7 text-muted">
        <span className="text-sm">Built on</span>
        {names.map((n) => (
          <span key={n} className="text-base font-semibold text-ink/70">
            {n}
          </span>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      n: "01",
      title: "Scrape",
      body: "Describe a niche, location, and the roles you want. We run Apify's leads-finder and top up from Google Maps when a search runs thin, then drop duplicate domains and emails.",
    },
    {
      n: "02",
      title: "Enrich",
      body: "Every contact runs through Anymailfinder for discovery and deliverability checks, so you ship verified addresses instead of guesses that bounce.",
    },
    {
      n: "03",
      title: "Personalize",
      body: "Your own prompt and tone drive Anthropic or OpenAI to write one specific opener per lead, referencing their company and role. Export, or hand off to Instantly.",
    },
  ];
  return (
    <section id="how" className="mx-auto max-w-6xl px-6 py-20">
      <h2 className="max-w-2xl text-3xl font-semibold tracking-tight lg:text-4xl">
        Three steps from a search box to a sendable list.
      </h2>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {steps.map((s) => (
          <div key={s.n} className="rounded-[14px] border bg-surface p-6">
            <span className="font-mono text-sm text-accent-strong">{s.n}</span>
            <h3 className="mt-3 text-xl font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Differentiators() {
  return (
    <section id="why" className="bg-ink-2 text-on-dark">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight lg:text-4xl">
          Most tools stop at the email. The personalization is the work.
        </h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2">
          <Point
            title="Your keys, your spend"
            body="Connect your own Anthropic, OpenAI, and Instantly keys. Keys are encrypted with AES-256 before they touch the database and only decrypted inside the job."
          />
          <Point
            title="A meter on every run"
            body="Scraping and AI cost real money. Each job tracks lead counts by source and an estimated cost, so nothing surprises you."
          />
          <Point
            title="A real fallback, not an empty result"
            body="When the primary source comes up short, Google Maps fills the gap automatically, and we merge and de-duplicate before you ever see the list."
          />
          <Point
            title="Openers written your way"
            body="Save a prompt and a tone once. Every lead gets a line that sounds like you, not a generic mail-merge token."
          />
        </div>
      </div>
    </section>
  );
}

function Point({ title, body }: { title: string; body: string }) {
  return (
    <div className="border-t border-white/10 pt-6">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-on-dark-muted">{body}</p>
    </div>
  );
}

function Faq() {
  const items = [
    {
      q: "Do I need my own API keys?",
      a: "Yes. You bring Anthropic or OpenAI for personalization and, optionally, Instantly for sending. This keeps you in control of spend and data.",
    },
    {
      q: "Where do the leads come from?",
      a: "The primary source is Apify's leads-finder. If a search returns fewer leads than your threshold, LeadForge tops up from Google Maps and de-duplicates the combined set.",
    },
    {
      q: "How are emails verified?",
      a: "Every address is checked through Anymailfinder for discovery and deliverability, and each lead is tagged verified, risky, or unknown.",
    },
    {
      q: "What is in the export?",
      a: "A CSV with first_name, email, and the personalization line at minimum, plus company, title, source, and status when available.",
    },
  ];
  return (
    <section id="faq" className="mx-auto max-w-3xl px-6 py-20">
      <h2 className="text-3xl font-semibold tracking-tight lg:text-4xl">Questions</h2>
      <div className="mt-10 divide-y divide-border">
        {items.map((it) => (
          <details key={it.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink">
              {it.q}
              <span className="text-muted transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-24">
      <div className="rounded-[20px] bg-accent px-8 py-14 text-center text-accent-ink">
        <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight lg:text-4xl">
          Stop pasting names into a prompt one at a time.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-accent-ink/80">
          Run one scrape and get a verified, personalized list you can send today.
        </p>
        <Link
          href="/login"
          className="mt-8 inline-block rounded-xl bg-ink px-6 py-3 font-semibold text-on-dark transition hover:bg-ink-2"
        >
          Start scraping free
        </Link>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted sm:flex-row">
        <Logo />
        <p>© {new Date().getFullYear()} LeadForge. For outreach you would actually open.</p>
      </div>
    </footer>
  );
}
