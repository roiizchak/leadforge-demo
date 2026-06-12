import { NextResponse } from "next/server";
import { requireUser, Unauthorized, unauthorizedResponse } from "@/lib/auth";
import { leadsToCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let supabase, user;
  try {
    ({ supabase, user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) return unauthorizedResponse();
    throw e;
  }

  // Confirm the job belongs to the user.
  const { data: job } = await supabase
    .from("jobs")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: leads, error } = await supabase
    .from("leads")
    .select("*")
    .eq("job_id", id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("failed to load leads for export", error);
    return NextResponse.json({ error: "Failed to export" }, { status: 500 });
  }

  const csv = leadsToCsv(leads ?? []);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leadforge-${id.slice(0, 8)}.csv"`,
    },
  });
}
