import { redirect } from "next/navigation";
import { getConfig, isOnboarded } from "@/lib/config";
import { ScrapeForm } from "./ScrapeForm";

export const dynamic = "force-dynamic";

export default async function ScrapePage() {
  const config = await getConfig();
  // First-login onboarding gate.
  if (!isOnboarded(config)) redirect("/config");

  const defaultMin = Number(process.env.LEADFORGE_MIN_LEADS ?? 25);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 lg:px-10">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">New scrape</h1>
        <p className="mt-2 text-muted">
          Describe who you want. We scrape, verify emails, and write a
          personalized opener for every lead.
        </p>
      </header>
      <ScrapeForm defaultMin={defaultMin} />
    </main>
  );
}
