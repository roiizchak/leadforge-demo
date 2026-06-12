import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { JobRow } from "@/lib/types";
import { OrderList } from "./OrderList";

export const dynamic = "force-dynamic";

export default async function OrderPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: jobs } = await supabase
    .from("jobs")
    .select("*")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 lg:px-10">
      <header className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">History</h1>
          <p className="mt-2 text-muted">Every scrape you have run, with its results.</p>
        </div>
        <Link
          href="/scrape"
          className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:bg-accent-strong"
        >
          New scrape
        </Link>
      </header>

      <OrderList initial={(jobs as JobRow[]) ?? []} />
    </main>
  );
}
