import { getConfig } from "@/lib/config";
import { decryptSecret, maskSecret } from "@/lib/crypto";
import { ConfigForm } from "./ConfigForm";

export const dynamic = "force-dynamic";

function safeMask(enc: string | null | undefined): string | null {
  if (!enc) return null;
  try {
    return maskSecret(decryptSecret(enc));
  } catch {
    return "••••";
  }
}

export default async function ConfigPage() {
  const config = await getConfig();

  const initial = {
    aiProvider: config?.ai_provider ?? "anthropic",
    promptPersonalization:
      config?.prompt_personalization ??
      "Write a single, specific one-line opener for a cold email to this lead. Reference their company and role. No greeting, no sign-off, under 30 words.",
    promptTone:
      config?.prompt_tone ?? "Friendly, direct, and concise. No hype, no buzzwords.",
    keys: {
      instantly: { set: Boolean(config?.instantly_key_enc), mask: safeMask(config?.instantly_key_enc) },
      anthropic: { set: Boolean(config?.anthropic_key_enc), mask: safeMask(config?.anthropic_key_enc) },
      openai: { set: Boolean(config?.openai_key_enc), mask: safeMask(config?.openai_key_enc) },
    },
  };

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 lg:px-10">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Settings</h1>
        <p className="mt-2 text-muted">
          Connect your API keys and shape how the AI writes each opener. Keys are
          encrypted before they touch the database.
        </p>
      </header>
      <ConfigForm initial={initial} />
    </main>
  );
}
