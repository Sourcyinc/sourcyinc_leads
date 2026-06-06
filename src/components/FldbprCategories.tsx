"use client";

import { useEffect, useState } from "react";

interface Category {
  id: string;
  name: string;
  normalized_name: string;
  parser_id: string | null;
  created_at: string;
  licensee_count: number;
}

const input =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function FldbprCategories() {
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/data-sources/fldbpr/categories", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((await res.json()).items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load categories");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/data-sources/fldbpr/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      setName("");
      setOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-700">Categories (industries)</h2>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
        >
          {open ? "Close" : "Add category"}
        </button>
      </div>
      {open && (
        <form onSubmit={submit} className="px-4 py-3 border-b border-slate-100 flex gap-2 items-end">
          <label className="flex-1">
            <span className="block text-sm font-medium text-slate-700 mb-1">Category name</span>
            <input
              className={`${input} w-full`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Cosmetology"
            />
          </label>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? "Adding..." : "Add"}
          </button>
        </form>
      )}
      {error && (
        <div className="px-4 py-2 text-sm text-red-600 bg-red-50 border-b border-red-200">{error}</div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              {["Name", "Slug", "Parser", "Records", "Created"].map((h) => (
                <th key={h} className="text-left text-xs font-semibold uppercase tracking-wide px-3 py-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">Loading...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No categories yet.</td></tr>
            ) : (
              items.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{c.name}</td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-500">{c.normalized_name}</td>
                  <td className="px-3 py-2">
                    {c.parser_id ? (
                      <span className="text-xs rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5">
                        {c.parser_id}
                      </span>
                    ) : (
                      <span className="text-xs rounded-full bg-amber-100 text-amber-700 px-2 py-0.5">
                        parser pending
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{c.licensee_count}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{c.created_at?.slice(0, 10)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
