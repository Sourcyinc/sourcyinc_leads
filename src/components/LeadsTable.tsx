"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import type { NormalizedLead } from "@/lib/query";

interface ApiResponse {
  items: NormalizedLead[];
  cursor: string | null;
  hasMore: boolean;
}

const dash = <span className="text-slate-300">—</span>;

export default function LeadsTable() {
  const params = useSearchParams();
  const source = params.get("source") || "all";

  const [items, setItems] = useState<NormalizedLead[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stack of opaque page tokens. Entry i produced page i; null = first page.
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const currentCursor = cursorStack[cursorStack.length - 1];
  const page = cursorStack.length;

  const filtersKey = (() => {
    const sp = new URLSearchParams(params.toString());
    sp.sort();
    return sp.toString();
  })();

  const fetchPage = useCallback(
    async (cursor: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams(params.toString());
        if (cursor) sp.set("cursor", cursor);
        const res = await fetch(`/api/leads?${sp.toString()}`, { cache: "no-store" });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error || `HTTP ${res.status}`);
        }
        const data: ApiResponse = await res.json();
        setItems(data.items);
        setHasMore(data.hasMore);
        setNextCursor(data.cursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load leads");
        setItems([]);
        setHasMore(false);
        setNextCursor(null);
      } finally {
        setLoading(false);
      }
    },
    [params]
  );

  // Reset to page 1 whenever filters (incl. source) change.
  useEffect(() => {
    setCursorStack([null]);
  }, [filtersKey]);

  useEffect(() => {
    fetchPage(currentCursor);
  }, [currentCursor, fetchPage]);

  function nextPage() {
    if (!hasMore || !nextCursor) return;
    setCursorStack((s) => [...s, nextCursor]);
  }

  function prevPage() {
    if (cursorStack.length <= 1) return;
    setCursorStack((s) => s.slice(0, -1));
  }

  const headers = HEADERS[source] ?? HEADERS.all;

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                {headers.map((h) => (
                  <Th key={h}>{h}</Th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className="px-4 py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className="px-4 py-8 text-center text-slate-500">
                    No leads match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((r) => <Row key={r.lead_uid} r={r} source={source} />)
              )}
            </tbody>
          </table>
        </div>
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <div className="text-slate-500">
          Page {page} · {items.length} rows {loading && "· loading..."}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={prevPage}
            disabled={cursorStack.length <= 1 || loading}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={nextPage}
            disabled={!hasMore || loading}
            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

const HEADERS: Record<string, string[]> = {
  all: ["Source", "Name", "Segment", "City", "ST", "ZIP", "Phone", "Email"],
  sunbiz: ["Doc #", "Company", "Type", "Status", "City", "ST", "ZIP", "Filing", "Phone", "Email"],
  dfs: ["License #", "Name", "Category", "County", "City", "ST", "ZIP", "NPN", "Phone", "Email"],
  fldbpr: ["License #", "Name (DBA)", "Type", "Status", "County", "City", "ST", "ZIP", "Phone", "Email"],
};

function Row({ r, source }: { r: NormalizedLead; source: string }) {
  if (source === "sunbiz") {
    return (
      <tr className="hover:bg-slate-50">
        <Td mono>{r.native_id}</Td>
        <Td className="font-medium text-slate-900 max-w-xs truncate">{r.name}</Td>
        <Td>{r.entity_type || dash}</Td>
        <Td>{r.status || dash}</Td>
        <Td>{r.city || dash}</Td>
        <Td>{r.state || dash}</Td>
        <Td mono>{r.zip || dash}</Td>
        <Td>{r.filing_date || dash}</Td>
        <Td>{r.phone || dash}</Td>
        <Td>{r.email || dash}</Td>
      </tr>
    );
  }
  if (source === "dfs") {
    return (
      <tr className="hover:bg-slate-50">
        <Td mono>{r.license_number || dash}</Td>
        <Td className="font-medium text-slate-900 max-w-xs truncate">{r.name}</Td>
        <Td>{r.segment || dash}</Td>
        <Td>{r.county || dash}</Td>
        <Td>{r.city || dash}</Td>
        <Td>{r.state || dash}</Td>
        <Td mono>{r.zip || dash}</Td>
        <Td mono>{r.npn_number || dash}</Td>
        <Td>{r.phone || dash}</Td>
        <Td>{r.email || dash}</Td>
      </tr>
    );
  }
  if (source === "fldbpr") {
    return (
      <tr className="hover:bg-slate-50">
        <Td mono>{r.license_number || dash}</Td>
        <Td className="font-medium text-slate-900 max-w-xs truncate">{r.name}</Td>
        <Td>{r.segment || dash}</Td>
        <Td>{r.status || dash}</Td>
        <Td>{r.county || dash}</Td>
        <Td>{r.city || dash}</Td>
        <Td>{r.state || dash}</Td>
        <Td mono>{r.zip || dash}</Td>
        <Td>{r.phone || dash}</Td>
        <Td>{r.email || dash}</Td>
      </tr>
    );
  }
  // combined
  return (
    <tr className="hover:bg-slate-50">
      <Td><SourceBadge source={r.source} /></Td>
      <Td className="font-medium text-slate-900 max-w-xs truncate">{r.name}</Td>
      <Td>{r.segment || dash}</Td>
      <Td>{r.city || dash}</Td>
      <Td>{r.state || dash}</Td>
      <Td mono>{r.zip || dash}</Td>
      <Td>{r.phone || dash}</Td>
      <Td>{r.email || dash}</Td>
    </tr>
  );
}

function SourceBadge({ source }: { source: "sunbiz" | "dfs" | "fldbpr" }) {
  const tone =
    source === "dfs"
      ? "bg-emerald-100 text-emerald-700"
      : source === "fldbpr"
        ? "bg-violet-100 text-violet-700"
        : "bg-sky-100 text-sky-700";
  const label = source === "dfs" ? "DFS" : source === "fldbpr" ? "FLDBPR" : "Sunbiz";
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {label}
    </span>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="text-left text-xs font-semibold uppercase tracking-wide px-3 py-2">
      {children}
    </th>
  );
}

function Td({
  children,
  className,
  mono,
}: {
  children: React.ReactNode;
  className?: string;
  mono?: boolean;
}) {
  return (
    <td
      className={`px-3 py-2 align-top ${mono ? "font-mono text-xs" : ""} ${className || ""}`}
    >
      {children}
    </td>
  );
}
