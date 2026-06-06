"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface LedgerRow {
  id: string;
  delta_seconds: string;
  reason: string;
  amount_cents: number | null;
  created_at: string;
}
interface BillingData {
  balance_minutes: number;
  balance_seconds: number;
  price_per_minute_cents: number;
  bundles: number[];
  is_internal?: boolean;
  ledger: LedgerRow[];
}

const input =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function BillingPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/billing", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load billing");
    } finally {
      setLoading(false);
    }
  }, []);

  // On return from Stripe, confirm the session then refresh.
  useEffect(() => {
    const sessionId = params.get("session_id");
    if (params.get("canceled")) {
      setNotice("Payment canceled.");
      router.replace("/billing");
      return;
    }
    if (sessionId) {
      (async () => {
        try {
          const res = await fetch("/api/billing/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          });
          const b = await res.json().catch(() => ({}));
          if (res.ok && b.credited) setNotice(`Added ${b.minutes} minutes.`);
          else if (res.ok && !b.credited) setNotice("Payment already applied.");
        } catch {
          /* ignore */
        } finally {
          router.replace("/billing");
          load();
        }
      })();
    } else {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function buy(minutes: number) {
    if (!minutes || minutes <= 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ minutes }),
      });
      const b = await res.json();
      if (!res.ok) throw new Error(b?.error || `HTTP ${res.status}`);
      window.location.href = b.url; // go to Stripe Checkout
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed");
      setBusy(false);
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Loading...</div>;

  const price = data ? (data.price_per_minute_cents / 100).toFixed(2) : "—";

  return (
    <div className="space-y-4">
      {notice && (
        <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
          {notice}
        </div>
      )}
      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-500">Minutes balance</div>
            {data?.is_internal && (
              <span className="text-xs rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5">
                Unmetered
              </span>
            )}
          </div>
          <div className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">
            {data?.is_internal ? "∞" : (data?.balance_minutes ?? 0)}
          </div>
          <div className="text-xs text-slate-400">
            {data?.is_internal ? "Internal account — calls are not billed" : "minutes available for calls"}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-sm text-slate-500">Price per minute</div>
          <div className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">${price}</div>
          <div className="text-xs text-slate-400">current rate</div>
        </div>
      </div>

      {data?.is_internal ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm text-sm text-slate-500">
          You&apos;re on an internal (platform-staff) account. No billing applies —
          run all the calls you need.
        </div>
      ) : (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Buy minutes</h2>
        <div className="flex flex-wrap gap-2">
          {(data?.bundles ?? []).map((m) => (
            <button
              key={m}
              type="button"
              disabled={busy}
              onClick={() => buy(m)}
              className="px-4 py-2 rounded-lg border border-brand-600 text-brand-700 hover:bg-brand-50 disabled:opacity-50 text-sm"
            >
              {m.toLocaleString()} min
              <span className="block text-xs text-slate-400">
                ${((m * (data?.price_per_minute_cents ?? 0)) / 100).toFixed(2)}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Custom amount (minutes)</span>
            <input
              className={input}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="e.g. 250"
              inputMode="numeric"
            />
          </label>
          <button
            type="button"
            disabled={busy || !custom}
            onClick={() => buy(parseInt(custom, 10))}
            className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? "Redirecting..." : "Buy"}
          </button>
          {custom && Number(custom) > 0 && (
            <span className="text-sm text-slate-500 pb-2">
              = ${((Number(custom) * (data?.price_per_minute_cents ?? 0)) / 100).toFixed(2)}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400">Secure checkout via Stripe (test mode).</p>
      </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-2 text-sm font-semibold text-slate-700 border-b border-slate-100">
          Transactions
        </div>
        <table className="min-w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {(data?.ledger ?? []).length === 0 ? (
              <tr><td className="px-4 py-6 text-center text-slate-400">No transactions yet.</td></tr>
            ) : (
              data!.ledger.map((l) => {
                const mins = Math.round(Number(l.delta_seconds) / 60);
                const credit = mins >= 0;
                return (
                  <tr key={l.id}>
                    <td className="px-4 py-2 text-slate-600">{l.reason}</td>
                    <td className={`px-4 py-2 tabular-nums ${credit ? "text-emerald-600" : "text-slate-700"}`}>
                      {credit ? "+" : ""}{mins} min
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {l.amount_cents != null ? `$${(l.amount_cents / 100).toFixed(2)}` : "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-400">
                      {l.created_at?.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
