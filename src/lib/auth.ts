import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "./supabase/server";

// Request-only auth helper. Wraps createSupabaseServerClient (which imports
// next/headers), so this module is REQUEST-ONLY. MUST NOT be imported by
// pipeline.ts, keys.ts, or netlify/functions/* — that breaks the background
// function bundle (see CLAUDE.md bundling rule). Enforced by ESLint.

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Thrown by requireUser() when there is no authenticated session. */
export class Unauthorized extends Error {
  constructor() {
    super("Unauthorized");
  }
}

/**
 * Resolve the authenticated user via getUser() (validates the JWT against
 * Supabase). Throws Unauthorized when there is no session. Default-deny: every
 * API route that touches user data MUST call this before doing work.
 */
export async function requireUser(): Promise<{ supabase: ServerClient; user: User }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Unauthorized();
  return { supabase, user };
}

/** Standard 401 response for an Unauthorized throw in a route handler. */
export function unauthorizedResponse(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
