"use client";

import { useEffect, useState } from "react";

interface ImportRow {
  id: string;
  source_filename: string;
  category_name: string;
  parser_id: string | null;
  status: string;
  total_rows_read: number;
  rows_inserted: number;
  rows_updated: number;
  rows_skipped: number;
  error_message: string | null;
  imported_at: string;
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "completed"
      ? "bg-emerald-100 text-emerald-700"
      : status === "failed"
        ? "bg-red-100 text-red-700"
        : "bg-amber-100 text-amber-700";
  return <span className={`text-xs rounded-full px-2 py-0.5 ${tone}`}>{status}</span>;
}

export default function FldbprImports() {
  const [items, setItems] = useState<ImportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/data-sources/fldbpr/imports", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((await res.json()).items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load imports");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-700">Recent imports</h2>
        <button
          type="button"
          onClick={load}
          className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>
      {error && (
        <div className="px-4 py-2 text-sm text-red-600 bg-red-50 border-b border-red-200">{error}</div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              {["File", "Category", "Status", "Rows", "+ New", "↻ Updated", "Skipped", "Date"].map((h) => (
                <th key={h} className="text-left text-xs font-semibold uppercase tracking-wide px-3 py-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">Loading...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">No imports yet.</td></tr>
            ) : (
              items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 max-w-[14rem] truncate font-medium text-slate-900" title={r.source_filename}>
                    {r.source_filename}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{r.category_name}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                    {r.error_message && (
                      <div className="text-xs text-red-600 mt-1 max-w-[18rem] truncate" title={r.error_message}>
                        {r.error_message}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{r.total_rows_read}</td>
                  <td className="px-3 py-2 tabular-nums text-emerald-700">{r.rows_inserted}</td>
                  <td className="px-3 py-2 tabular-nums text-sky-700">{r.rows_updated}</td>
                  <td className="px-3 py-2 tabular-nums text-slate-500">{r.rows_skipped}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{r.imported_at?.slice(0, 16).replace("T", " ")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
