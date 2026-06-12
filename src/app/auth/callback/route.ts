import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Exchanges an auth code (email-confirmation / magic-link callback) for a
// session, then redirects into the app. Only same-origin relative `next`
// targets are honored to avoid open-redirects.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/scrape";
  // Reject absolute / protocol-relative URLs — only in-app paths allowed.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/scrape";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.error("auth callback exchange failed", error);
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
