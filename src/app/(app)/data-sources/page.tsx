import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DataSourcesPage() {
  const session = await getSession();
  if (session?.role !== "superadmin") redirect("/dashboard");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Data Sources</h1>
        <p className="text-sm text-slate-500">
          Ingest public lead data from external sources. Records are shared across all tenants.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Link
          href="/data-sources/fldbpr"
          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-brand-400 transition"
        >
          <div className="text-sm font-semibold text-slate-900">FLDBPR</div>
          <div className="text-xs text-slate-500 mt-1">
            Florida Dept. of Business & Professional Regulation
          </div>
          <div className="mt-3 text-xs text-slate-400">
            Upload xlsx/csv files received by email, pick the industry, preview, and import.
          </div>
        </Link>
        <div className="bg-white border border-dashed border-slate-200 rounded-xl p-4 shadow-sm opacity-60">
          <div className="text-sm font-semibold text-slate-500">Sunbiz</div>
          <div className="text-xs text-slate-400 mt-1">Managed via n8n workflows (existing)</div>
        </div>
        <div className="bg-white border border-dashed border-slate-200 rounded-xl p-4 shadow-sm opacity-60">
          <div className="text-sm font-semibold text-slate-500">DFS</div>
          <div className="text-xs text-slate-400 mt-1">Managed via sister repo scripts (existing)</div>
        </div>
      </div>
    </div>
  );
}
