"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const IGNORED = ["source", "cursor", "limit"];

export default function SaveAudienceButton() {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function currentFilters() {
    const source = params.get("source") || "all";
    const filters: Record<string, string> = {};
    params.forEach((v, k) => {
      if (!IGNORED.includes(k) && v !== "") filters[k] = v;
    });
    return { source, filters };
  }

  const { source, filters } = currentFilters();
  const filterCount = Object.keys(filters).length;

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/segments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), source, filters }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      setOpen(false);
      setName("");
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setError(null);
        }}
        className="text-sm px-3 py-2 rounded-lg border border-brand-600 text-brand-700 hover:bg-brand-50"
      >
        Save as audience
      </button>

      {saved && (
        <span className="ml-3 text-sm text-emerald-600">
          Saved ·{" "}
          <Link href="/audiences" className="underline">
            view audiences
          </Link>
        </span>
      )}

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Audience name
          </label>
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder="e.g. FL agencies with email"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <p className="mt-2 text-xs text-slate-500">
            Source: <span className="font-medium">{source}</span> ·{" "}
            {filterCount} filter{filterCount === 1 ? "" : "s"}
          </p>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving || !name.trim()}
              className="text-sm px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
