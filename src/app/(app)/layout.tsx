import { redirect } from "next/navigation";
import { requireUser, Unauthorized } from "@/lib/auth";
import { Sidebar } from "./_components/Sidebar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    ({ user } = await requireUser());
  } catch (e) {
    if (e instanceof Unauthorized) redirect("/login");
    throw e;
  }

  return (
    <div className="flex min-h-dvh bg-canvas">
      <Sidebar email={user.email ?? ""} />
      <div className="flex-1 overflow-x-hidden">{children}</div>
    </div>
  );
}
