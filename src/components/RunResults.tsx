"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CallRun, CallResult } from "@/lib/callAgents";

const dash = <span className="text-slate-300">—</span>;

function fmtDuration(ms: number | null) {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
function fmtCost(cents: number | null) {
  if (cents == null) return null;
  return `$${(cents / 100).toFixed(2)}`;
}

const PENDING = (s: string) => s !== "analyzed" && s !== "error";

export default function RunResults({ runId }: { runId: string }) {
  const [run, setRun] = useState<CallRun | null>(null);
  const [results, setResults] = useState<CallResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/call-runs/${runId}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setRun(data.run);
      setResults(data.results || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load run");
    } finally {
      setLoading(false);
    }
  }, [runId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetch(`/api/call-runs/${runId}/refresh`, { method: "POST" });
      await load();
    } catch {
      /* ignore */
    } finally {
      setRefreshing(false);
    }
  }, [runId, load]);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-poll while any call is still pending.
  const anyPending = results.some((r) => r.retell_call_id && PENDING(r.call_status));
  useEffect(() => {
    if (!anyPending) return;
    timer.current = setTimeout(() => refresh(), 5000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [anyPending, results, refresh]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link href="/agents" className="text-sm text-brand-600 hover:underline">
            ← Back to agents
          </Link>
          <h1 className="text-2xl font-semibold mt-1">Run results</h1>
          {run && (
            <p className="text-sm text-slate-500">
              {run.total_leads} leads · status {run.status} · calls placed to{" "}
              <span className="font-mono">{run.test_phone}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="text-sm px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </div>
      )}
      {anyPending && (
        <div className="text-xs text-slate-500">
          Calls in progress — results update automatically every few seconds.
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                {["Lead", "Phone", "Status", "Score", "Interest", "Qualified", "Summary", "Recording", "Dur", "Cost"].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left text-xs font-semibold uppercase tracking-wide px-3 py-2"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && results.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : results.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    No calls in this run.
                  </td>
                </tr>
              ) : (
                results.map((r) => {
                  const customEntries = r.custom_data
                    ? Object.entries(r.custom_data)
                    : [];
                  const hasDetails = customEntries.length > 0 || !!r.transcript;
                  const isOpen = expanded.has(r.id);
                  return (
                    <Fragment key={r.id}>
                      <tr className="hover:bg-slate-50 align-top">
                        <td className="px-3 py-2 font-medium text-slate-900 max-w-[12rem] truncate">
                          {r.lead_name || dash}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{r.lead_phone || dash}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={r.call_status} />
                        </td>
                        <td className="px-3 py-2">
                          {r.qualification_score != null ? (
                            <ScoreBadge score={r.qualification_score} />
                          ) : (
                            dash
                          )}
                        </td>
                        <td className="px-3 py-2">{r.interest_level || dash}</td>
                        <td className="px-3 py-2">
                          {r.qualified == null ? dash : r.qualified ? "Yes" : "No"}
                        </td>
                        <td className="px-3 py-2 max-w-[20rem] text-slate-600">
                          {r.summary || dash}
                          {hasDetails && (
                            <button
                              type="button"
                              onClick={() => toggle(r.id)}
                              className="ml-2 text-xs text-brand-600 hover:underline whitespace-nowrap"
                            >
                              {isOpen ? "hide" : "details"}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {r.recording_url ? (
                            <a
                              href={r.recording_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-brand-600 hover:underline"
                            >
                              Play
                            </a>
                          ) : (
                            dash
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs">{fmtDuration(r.duration_ms) || dash}</td>
                        <td className="px-3 py-2 text-xs">{fmtCost(r.cost_cents) || dash}</td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50">
                          <td colSpan={10} className="px-4 py-3 space-y-3">
                            {customEntries.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-slate-500 mb-1">
                                  Captured data
                                </div>
                                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-sm">
                                  {customEntries.map(([k, v]) => (
                                    <div key={k} className="flex gap-1">
                                      <dt className="text-slate-500">{k}:</dt>
                                      <dd className="text-slate-800 break-words">
                                        {v === null || v === "" ? "—" : String(v)}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            )}
                            {r.transcript && (
                              <div>
                                <div className="text-xs font-semibold text-slate-500 mb-1">
                                  Transcript
                                </div>
                                <pre className="text-xs text-slate-700 whitespace-pre-wrap max-h-64 overflow-y-auto">
                                  {r.transcript}
                                </pre>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    analyzed: "bg-emerald-100 text-emerald-700",
    ended: "bg-sky-100 text-sky-700",
    ongoing: "bg-amber-100 text-amber-700",
    registered: "bg-slate-100 text-slate-600",
    error: "bg-red-100 text-red-700",
  };
  return (
    <span className={`text-xs rounded-full px-2 py-0.5 ${map[status] || "bg-slate-100 text-slate-600"}`}>
      {status}
    </span>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 8 ? "bg-emerald-100 text-emerald-700" : score >= 5 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600";
  return <span className={`text-sm font-semibold rounded px-2 py-0.5 ${tone}`}>{score}/10</span>;
}
