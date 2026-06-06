import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import TeamPanel from "@/components/TeamPanel";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const session = await getSession();
  if (session?.role !== "admin" && session?.role !== "superadmin") {
    redirect("/dashboard");
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Team</h1>
        <p className="text-sm text-slate-500">Users in your account.</p>
      </div>
      <TeamPanel />
    </div>
  );
}
