import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getSession();
  if (session?.role !== "superadmin") redirect("/dashboard");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="text-sm text-slate-500">Manage tenants (customer accounts).</p>
      </div>
      <AdminPanel />
    </div>
  );
}
