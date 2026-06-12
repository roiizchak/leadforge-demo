"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AiProvider } from "@/lib/types";

interface KeyState {
  set: boolean;
  mask: string | null;
}
interface Initial {
  aiProvider: AiProvider;
  promptPersonalization: string;
  promptTone: string;
  keys: { instantly: KeyState; anthropic: KeyState; openai: KeyState };
}

export function ConfigForm({ initial }: { initial: Initial }) {
  const router = useRouter();
  const [aiProvider, setAiProvider] = useState<AiProvider>(initial.aiProvider);
  const [promptPersonalization, setPP] = useState(initial.promptPersonalization);
  const [promptTone, setTone] = useState(initial.promptTone);
  const [instantly, setInstantly] = useState("");
  const [anthropic, setAnthropic] = useState("");
  const [openai, setOpenai] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        aiProvider,
        promptPersonalization,
        promptTone,
        instantly,
        anthropic,
        openai,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      setMsg({ kind: "ok", text: "Saved." });
      setInstantly("");
      setAnthropic("");
      setOpenai("");
      router.refresh();
    } else {
      setMsg({ kind: "err", text: data.error || "Failed to save" });
    }
  }

  return (
    <form onSubmit={save} className="space-y-8">
      <Section
        title="API keys"
        desc="Bring your own keys. Anthropic or OpenAI powers personalization; Instantly is stored for sending outreach later."
      >
        <KeyField
          label="Anthropic API key"
          placeholder="sk-ant-..."
          value={anthropic}
          onChange={setAnthropic}
          state={initial.keys.anthropic}
        />
        <KeyField
          label="OpenAI API key"
          placeholder="sk-..."
          value={openai}
          onChange={setOpenai}
          state={initial.keys.openai}
        />
        <KeyField
          label="Instantly API key"
          placeholder="Instantly key"
          value={instantly}
          onChange={setInstantly}
          state={initial.keys.instantly}
        />
      </Section>

      <Section title="AI personalization" desc="Pick the model and tell it how to write.">
        <div>
          <span className="text-sm font-medium text-ink">Provider</span>
          <div className="mt-2 inline-flex rounded-xl bg-surface-2 p-1">
            {(["anthropic", "openai"] as AiProvider[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAiProvider(p)}
                className={
                  "rounded-lg px-4 py-1.5 text-sm font-medium capitalize transition " +
                  (aiProvider === p
                    ? "bg-surface text-ink shadow-sm"
                    : "text-muted hover:text-ink")
                }
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-medium text-ink">Personalization prompt</span>
          <p className="mb-1.5 text-xs text-muted">
            Drives the <code className="rounded bg-surface-2 px-1">{"{{Personalization}}"}</code> line for every lead.
          </p>
          <textarea
            required
            value={promptPersonalization}
            onChange={(e) => setPP(e.target.value)}
            rows={4}
            className="w-full rounded-xl border bg-surface px-3.5 py-2.5 text-ink outline-none transition focus:border-accent-strong"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-ink">Tone / angle</span>
          <input
            value={promptTone}
            onChange={(e) => setTone(e.target.value)}
            className="mt-1.5 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-ink outline-none transition focus:border-accent-strong"
          />
        </label>
      </Section>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:bg-accent-strong disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
        {msg && (
          <span className={msg.kind === "ok" ? "text-sm text-ok" : "text-sm text-danger"}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[14px] border bg-surface p-6">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-1 mb-5 text-sm text-muted">{desc}</p>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function KeyField({
  label,
  placeholder,
  value,
  onChange,
  state,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  state: KeyState;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm font-medium text-ink">
        {label}
        {state.set && (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">
            saved {state.mask}
          </span>
        )}
      </span>
      <input
        type="password"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={state.set ? "Enter a new key to replace" : placeholder}
        className="mt-1.5 w-full rounded-xl border bg-surface px-3.5 py-2.5 font-mono text-sm text-ink outline-none transition focus:border-accent-strong"
      />
    </label>
  );
}
