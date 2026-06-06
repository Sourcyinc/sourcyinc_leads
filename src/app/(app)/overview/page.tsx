import Link from "next/link";
import { getOverview } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

export default async function OverviewPage() {
  const o = await getOverview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="text-sm text-slate-500">
          Snapshot of the lead database across all sources.
        </p>
      </div>

      {o.error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {o.error}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card
          label="Total leads"
          value={`≈ ${fmt(o.sunbizEstimate + o.dfsTotal)}`}
          hint="Companies + Licensed Professionals"
        />
        <Card
          label="Companies (Sunbiz)"
          value={`≈ ${fmt(o.sunbizEstimate)}`}
          hint="Estimated (live row count)"
          href="/dashboard?source=sunbiz"
        />
        <Card
          label="Licensed Professionals (DFS)"
          value={fmt(o.dfsTotal)}
          hint="Exact"
          href="/dashboard?source=dfs"
        />
        <Card
          label="Licensed Businesses (FLDBPR)"
          value={fmt(o.fldbprTotal)}
          hint="Exact"
          href="/dashboard?source=fldbpr"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* DFS by category */}
        <Panel title="Licensed Professionals by category">
          {o.categories.length === 0 ? (
            <Empty />
          ) : (
            <ul className="space-y-2">
              {o.categories.slice(0, 12).map((c) => {
                const max = o.categories[0].total_leads || 1;
                return (
                  <li key={c.category_name} className="text-sm">
                    <div className="flex justify-between mb-0.5">
                      <span className="text-slate-700 truncate pr-2">
                        {c.category_name}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {fmt(c.total_leads)}
                      </span>
                    </div>
                    <div className="h-2 rounded bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-brand-500"
                        style={{ width: `${pct(c.total_leads, max)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Contactability + recent imports */}
        <div className="space-y-4">
          <Panel title="DFS contactability">
            <div className="grid grid-cols-2 gap-3">
              <Stat
                label="Has email"
                value={`${pct(o.dfsContact.withEmail, o.dfsContact.total)}%`}
                sub={`${fmt(o.dfsContact.withEmail)} of ${fmt(o.dfsContact.total)}`}
              />
              <Stat
                label="Has phone"
                value={`${pct(o.dfsContact.withPhone, o.dfsContact.total)}%`}
                sub={`${fmt(o.dfsContact.withPhone)} of ${fmt(o.dfsContact.total)}`}
              />
            </div>
          </Panel>

          <Panel title="Recent imports (DFS)">
            {o.recentImports.length === 0 ? (
              <Empty />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-slate-500">
                    <tr className="text-left text-xs uppercase tracking-wide">
                      <th className="py-1 pr-3">File</th>
                      <th className="py-1 pr-3">Category</th>
                      <th className="py-1 pr-3 text-right">Rows</th>
                      <th className="py-1">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {o.recentImports.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 pr-3 max-w-[12rem] truncate">
                          {r.source_filename}
                        </td>
                        <td className="py-1.5 pr-3 text-slate-600">
                          {r.category_name || "—"}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {fmt(r.total_rows_read)}
                        </td>
                        <td className="py-1.5">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Card({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  href?: string;
}) {
  const inner = (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm h-full">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block hover:opacity-90 transition">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-700 mb-3">{title}</h2>
      {children}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold text-slate-900">{value}</div>
      {sub && <div className="text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const ok = status === "completed";
  return (
    <span
      className={`text-xs rounded-full px-2 py-0.5 ${
        ok ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
      }`}
    >
      {status}
    </span>
  );
}

function Empty() {
  return <div className="text-sm text-slate-400">No data yet.</div>;
}
