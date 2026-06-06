"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CallAgent, CallRun } from "@/lib/callAgents";

interface Segment {
  id: string;
  name: string;
  source: string;
}

const input =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function RunLauncher({ agentId }: { agentId: string }) {
  const router = useRouter();
  const [agent, setAgent] = useState<CallAgent | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [runs, setRuns] = useState<CallRun[]>([]);
  const [segmentId, setSegmentId] = useState("");
  const [limit, setLimit] = useState(2);
  const [testPhone, setTestPhone] = useState("");
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/call-agents/${agentId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((a) => setAgent(a));
    fetch("/api/segments", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        setSegments(d.items || []);
        if (d.items?.[0]) setSegmentId(d.items[0].id);
      });
    fetch(`/api/call-runs?agentId=${agentId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setRuns(d.items || []));
    try {
      const saved = localStorage.getItem("sourcy_test_phone");
      if (saved) setTestPhone(saved);
    } catch {
      /* ignore */
    }
  }, [agentId]);

  async function launch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\+\d{7,15}$/.test(testPhone)) {
      setError("Enter the test phone in E.164 format, e.g. +13055551234");
      return;
    }
    setLaunching(true);
    try {
      localStorage.setItem("sourcy_test_phone", testPhone);
      const res = await fetch("/api/call-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          segmentId: segmentId || undefined,
          limit,
          testPhone,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      const { id } = await res.json();
      router.push(`/runs/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to launch run");
      setLaunching(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Link href="/agents" className="text-sm text-brand-600 hover:underline">
          ← Back to agents
        </Link>
        <h1 className="text-2xl font-semibold mt-1">
          {agent ? agent.name : "Agent"}
        </h1>
        {agent?.business_name && (
          <p className="text-sm text-slate-500">{agent.business_name}</p>
        )}
        {agent?.knowledge_base && (
          <p className="text-xs text-slate-400">Knowledge base attached</p>
        )}
      </div>

      <form
        onSubmit={launch}
        className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
      >
        <div>
          <h2 className="text-sm font-semibold text-slate-700">Test your agent</h2>
          <p className="text-xs text-slate-500">
            Place a test call to hear your agent qualify a lead. It uses real
            leads&apos; names from the audience, but dials <b>your test number</b>
            — not the leads.
          </p>
        </div>

        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Audience</span>
          <select
            className={input}
            value={segmentId}
            onChange={(e) => setSegmentId(e.target.value)}
          >
            <option value="">All leads (no audience filter)</option>
            {segments.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.source})
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">
              How many leads to call
            </span>
            <input
              type="number"
              min={1}
              max={50}
              className={input}
              value={limit}
              onChange={(e) => setLimit(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">
              Test phone (your number, E.164)
            </span>
            <input
              type="tel"
              className={input}
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="+13055551234"
            />
          </label>
        </div>

        <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3 py-2">
          <b>Test mode.</b> This places real calls to your <b>test phone</b> so you
          can experience the agent — the actual leads are <b>not</b> called. Keep it
          to 1–2 leads so the calls don&apos;t overlap on your line.
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={launching || !agent?.retell_agent_id}
            className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {launching ? "Placing test call..." : "Place test call"}
          </button>
        </div>
      </form>

      {runs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700 mb-2">Recent runs</h2>
          <ul className="divide-y divide-slate-100">
            {runs.map((r) => (
              <li key={r.id} className="py-2 flex items-center justify-between text-sm">
                <span className="text-slate-600">
                  {r.created_at?.slice(0, 16).replace("T", " ")} · {r.total_leads} leads ·{" "}
                  <span className="text-slate-400">{r.status}</span>
                </span>
                <Link href={`/runs/${r.id}`} className="text-brand-600 hover:underline">
                  View results
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
