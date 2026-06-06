"use client";

import { useEffect, useState } from "react";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  created_at: string;
  user_count: number;
}

const input =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function AdminPanel() {
  const [items, setItems] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tenantName: "",
    adminEmail: "",
    adminPassword: "",
    adminName: "",
  });
  const [priceDollars, setPriceDollars] = useState("");
  const [bundles, setBundles] = useState("");
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingMsg, setPricingMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/tenants", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((await res.json()).items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tenants");
    } finally {
      setLoading(false);
    }
  }
  async function loadPricing() {
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const s = await res.json();
      setPriceDollars((s.pricePerMinuteCents / 100).toFixed(2));
      setBundles((s.bundleMinutes || []).join(", "));
    } catch {
      /* ignore */
    }
  }
  useEffect(() => {
    load();
    loadPricing();
  }, []);

  async function savePricing(e: React.FormEvent) {
    e.preventDefault();
    setPricingSaving(true);
    setPricingMsg(null);
    try {
      const cents = Math.round(parseFloat(priceDollars) * 100);
      const bundleMinutes = bundles
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pricePerMinuteCents: cents, bundleMinutes }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      const s = await res.json();
      setPriceDollars((s.pricePerMinuteCents / 100).toFixed(2));
      setBundles((s.bundleMinutes || []).join(", "));
      setPricingMsg("Saved");
      setTimeout(() => setPricingMsg(null), 2500);
    } catch (e) {
      setPricingMsg(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setPricingSaving(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantName: form.tenantName.trim(),
          adminEmail: form.adminEmail.trim(),
          adminPassword: form.adminPassword,
          adminName: form.adminName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      setForm({ tenantName: "", adminEmail: "", adminPassword: "", adminName: "" });
      setOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create tenant");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Global pricing */}
      <form onSubmit={savePricing} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">Pricing (global, all tenants)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Price per minute (USD)</span>
            <input className={input} value={priceDollars} onChange={(e) => setPriceDollars(e.target.value)} placeholder="0.20" inputMode="decimal" />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Bundles (minutes, comma-separated)</span>
            <input className={input} value={bundles} onChange={(e) => setBundles(e.target.value)} placeholder="500, 1000, 5000" />
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={pricingSaving} className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">
              {pricingSaving ? "Saving..." : "Save pricing"}
            </button>
            {pricingMsg && <span className="text-sm text-slate-500">{pricingMsg}</span>}
          </div>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          Tenants buy minutes at this price (e.g. set 0.15 for a promo). Bundles are quick-buy presets.
        </p>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          Platform tenants (customer accounts). Create a tenant and its first admin.
        </p>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-sm px-3 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700"
        >
          {open ? "Close" : "New tenant"}
        </button>
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      {open && (
        <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Tenant name *</span>
              <input className={input} value={form.tenantName} onChange={(e) => setForm({ ...form, tenantName: e.target.value })} placeholder="Acme Corp" required />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Admin name</span>
              <input className={input} value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} placeholder="Jane Doe" />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Admin email *</span>
              <input type="email" className={input} value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} placeholder="admin@acme.com" required />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Admin password * (min 8)</span>
              <input type="text" className={input} value={form.adminPassword} onChange={(e) => setForm({ ...form, adminPassword: e.target.value })} placeholder="temporary password" required />
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">
              {saving ? "Creating..." : "Create tenant + admin"}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              {["Tenant", "Slug", "Users", "Status", "Created"].map((h) => (
                <th key={h} className="text-left text-xs font-semibold uppercase tracking-wide px-3 py-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Loading...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No tenants yet.</td></tr>
            ) : (
              items.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-900">{t.name}</td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-500">{t.slug}</td>
                  <td className="px-3 py-2">{t.user_count}</td>
                  <td className="px-3 py-2">{t.status}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{t.created_at?.slice(0, 10)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
