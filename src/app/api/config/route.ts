import { NextResponse } from "next/server";
import { requireUser, Unauthorized, unauthorizedResponse } from "@/lib/auth";
import { encryptSecret, decryptSecret, maskSecret } from "@/lib/crypto";
import { parseConfigInput, ValidationError } from "@/lib/validation";

export async function GET() {
  let supabase, user;
  try {
    ({ supabase, user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) return unauthorizedResponse();
    throw e;
  }

  const { data } = await supabase
    .from("configs")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const safeMask = (enc: string | null) => {
    if (!enc) return null;
    try {
      return maskSecret(decryptSecret(enc));
    } catch {
      return "••••";
    }
  };

  return NextResponse.json({
    aiProvider: data?.ai_provider ?? "anthropic",
    promptPersonalization: data?.prompt_personalization ?? "",
    promptTone: data?.prompt_tone ?? "",
    keys: {
      instantly: { set: Boolean(data?.instantly_key_enc), mask: safeMask(data?.instantly_key_enc ?? null) },
      anthropic: { set: Boolean(data?.anthropic_key_enc), mask: safeMask(data?.anthropic_key_enc ?? null) },
      openai: { set: Boolean(data?.openai_key_enc), mask: safeMask(data?.openai_key_enc ?? null) },
    },
  });
}

export async function POST(request: Request) {
  let supabase, user;
  try {
    ({ supabase, user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) return unauthorizedResponse();
    throw e;
  }

  const raw = await request.json().catch(() => null);
  let input;
  try {
    input = parseConfigInput(raw);
  } catch (e) {
    const msg = e instanceof ValidationError ? e.message : "Invalid body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Only overwrite a key when a non-empty new value is supplied.
  const update: Record<string, unknown> = {
    user_id: user.id,
    ai_provider: input.aiProvider,
    prompt_personalization: input.promptPersonalization,
    prompt_tone: input.promptTone,
  };
  if (input.instantly) update.instantly_key_enc = encryptSecret(input.instantly);
  if (input.anthropic) update.anthropic_key_enc = encryptSecret(input.anthropic);
  if (input.openai) update.openai_key_enc = encryptSecret(input.openai);

  const { error } = await supabase
    .from("configs")
    .upsert(update, { onConflict: "user_id" });

  if (error) {
    console.error("failed to save config", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
