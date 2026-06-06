"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { type SavedSegment, segmentToQuery } from "@/lib/segments";

const SOURCE_LABEL: Record<string, string> = {
  all: "All sources",
  sunbiz: "Companies",
  dfs: "Licensed Professionals",
};

export default function AudiencesList() {
  const [items, setItems] = useState<SavedSegment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/segments", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setItems(data.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load audiences");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    if (!confirm("Delete this audience?")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/segments/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete");
    } finally {
      setDeleting(null);
    }
  }

  if (loading) {
    return <div className="text-sm text-slate-500">Loading audiences...</div>;
  }

  if (error) {
    return (
      <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
        {error}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
        No audiences saved yet. Go to{" "}
        <Link href="/dashboard" className="text-brand-600 hover:underline">
          Leads
        </Link>
        , apply filters, and click <span className="font-medium">Save as audience</span>.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {items.map((seg) => {
        const chips = Object.entries(seg.filters || {});
        const qs = segmentToQuery(seg);
        return (
          <div
            key={seg.id}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-900 truncate">{seg.name}</h3>
              <span className="shrink-0 text-xs rounded-full bg-slate-100 text-slate-600 px-2 py-0.5">
                {SOURCE_LABEL[seg.source] || seg.source}
              </span>
            </div>

            <div className="flex flex-wrap gap-1 min-h-[1.5rem]">
              {chips.length === 0 ? (
                <span className="text-xs text-slate-400">No filters (all leads)</span>
              ) : (
                chips.map(([k, v]) => (
                  <span
                    key={k}
                    className="text-xs rounded bg-brand-50 text-brand-700 px-2 py-0.5"
                  >
                    {k}: {v}
                  </span>
                ))
              )}
            </div>

            <div className="flex items-center justify-between mt-auto pt-2">
              <Link
                href={qs ? `/dashboard?${qs}` : "/dashboard"}
                className="text-sm px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700"
              >
                Apply
              </Link>
              <button
                type="button"
                onClick={() => remove(seg.id)}
                disabled={deleting === seg.id}
                className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {deleting === seg.id ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
