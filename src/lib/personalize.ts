import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { LeadDraft } from "./apify";
import type { AiProvider } from "./types";
import type { DecryptedKeys } from "./keys";

// Cheap, fast models keep per-lead personalization affordable.
const ANTHROPIC_MODEL = "claude-haiku-4-5";
const OPENAI_MODEL = "gpt-4o-mini";

export interface PersonalizeResult {
  text: string | null;
  inTokens: number;
  outTokens: number;
  provider: AiProvider | null;
}

function buildPrompt(lead: LeadDraft, instruction: string, tone: string): string {
  const facts = [
    lead.first_name && `First name: ${lead.first_name}`,
    lead.last_name && `Last name: ${lead.last_name}`,
    lead.title && `Title: ${lead.title}`,
    lead.company && `Company: ${lead.company}`,
    lead.domain && `Website: ${lead.domain}`,
    lead.phone && `Phone: ${lead.phone}`,
    lead.linkedin && `LinkedIn: ${lead.linkedin}`,
  ]
    .filter(Boolean)
    .join("\n");

  // Channel guidance: pick the angle that fits the contact data we actually have.
  // On the Apify free plan many leads have a phone but no email, so a call /
  // voicemail-ready opener is more useful than an email-only one.
  let channel: string;
  if (lead.email) {
    channel =
      "Channel: email. Write a first line for a cold email that earns a reply.";
  } else if (lead.phone) {
    channel =
      "Channel: phone (no email on file). Write a single spoken-sounding opener usable to start a cold call or leave a short voicemail. It must sound natural said out loud, not read.";
  } else {
    channel = "Channel: generic outreach opener.";
  }

  return `${instruction}

${channel}

Tone: ${tone}

Lead:
${facts || "(limited data available)"}

Return ONLY the one-line opener text, nothing else.`;
}

async function viaAnthropic(
  key: string,
  prompt: string,
): Promise<PersonalizeResult> {
  const client = new Anthropic({ apiKey: key });
  const msg = await client.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 200,
    messages: [{ role: "user", content: prompt }],
  });
  const text = msg.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join(" ")
    .trim();
  return {
    text: text || null,
    inTokens: msg.usage.input_tokens,
    outTokens: msg.usage.output_tokens,
    provider: "anthropic",
  };
}

async function viaOpenAI(key: string, prompt: string): Promise<PersonalizeResult> {
  const client = new OpenAI({ apiKey: key });
  const res = await client.chat.completions.create({
    model: OPENAI_MODEL,
    max_tokens: 200,
    messages: [{ role: "user", content: prompt }],
  });
  return {
    text: res.choices[0]?.message?.content?.trim() || null,
    inTokens: res.usage?.prompt_tokens ?? 0,
    outTokens: res.usage?.completion_tokens ?? 0,
    provider: "openai",
  };
}

/**
 * Generate the {{Personalization}} line for a lead.
 * Tries the user's chosen provider first, falls back to the other if its key
 * exists. Returns text=null (never throws) so one bad lead can't kill the job.
 */
export async function personalizeLead(
  lead: LeadDraft,
  keys: DecryptedKeys,
): Promise<PersonalizeResult> {
  const prompt = buildPrompt(lead, keys.promptPersonalization, keys.promptTone);
  const order: AiProvider[] =
    keys.aiProvider === "openai" ? ["openai", "anthropic"] : ["anthropic", "openai"];

  for (const provider of order) {
    try {
      if (provider === "anthropic" && keys.anthropic)
        return await viaAnthropic(keys.anthropic, prompt);
      if (provider === "openai" && keys.openai)
        return await viaOpenAI(keys.openai, prompt);
    } catch {
      // try the next provider
    }
  }
  return { text: null, inTokens: 0, outTokens: 0, provider: null };
}
