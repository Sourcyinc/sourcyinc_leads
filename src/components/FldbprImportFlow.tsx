"use client";

import { useEffect, useRef, useState } from "react";

interface Category {
  id: string;
  name: string;
  parser_id: string | null;
}

interface PreviewResponse {
  filename: string;
  parserId: string;
  totalRows: number;
  mappedRows: number;
  warnings: string[];
  preview: Record<string, unknown>[];
}

interface ImportResponse {
  batchId: string;
  filename: string;
  totalRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  warnings: string[];
}

const PREVIEW_COLS = [
  ["license_number", "License #"],
  ["description", "Type"],
  ["dba_name", "DBA"],
  ["owner_name", "Owner"],
  ["location_city", "City"],
  ["location_county", "County"],
  ["location_phone", "Phone"],
  ["location_email", "Email"],
  ["lic_status", "Status"],
  ["lic_expiry", "Expires"],
];

const input =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function FldbprImportFlow() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/data-sources/fldbpr/categories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setCategories(d.items || []))
      .catch(() => {});
  }, []);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function doPreview() {
    if (!file || !categoryId) return;
    setPreviewing(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("categoryId", categoryId);
      const res = await fetch("/api/data-sources/fldbpr/preview", { method: "POST", body: fd });
      const b = await res.json();
      if (!res.ok) throw new Error(b?.error || `HTTP ${res.status}`);
      setPreview(b);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setPreviewing(false);
    }
  }

  async function doImport() {
    if (!file || !categoryId || !preview) return;
    setImporting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("categoryId", categoryId);
      const res = await fetch("/api/data-sources/fldbpr/import", { method: "POST", body: fd });
      const b = await res.json();
      if (!res.ok) throw new Error(b?.error || `HTTP ${res.status}`);
      setResult(b);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const canPreview = file && categoryId && !!selectedCategory?.parser_id;
  const noParser = !!selectedCategory && !selectedCategory.parser_id;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
      <h2 className="text-sm font-semibold text-slate-700">Import a file</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Industry / category</span>
          <select
            className={`${input} w-full`}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPreview(null);
              setResult(null);
            }}
          >
            <option value="">— pick one —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id} disabled={!c.parser_id}>
                {c.name}
                {c.parser_id ? "" : " (no parser yet)"}
              </option>
            ))}
          </select>
          {noParser && (
            <span className="block text-xs text-amber-700 mt-1">
              No parser implemented for this category yet. Send a sample file to the platform admin to add support.
            </span>
          )}
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">File (.xlsx, .xls, .csv)</span>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setResult(null);
            }}
            className="block w-full text-sm text-slate-600 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-brand-50 file:text-brand-700 file:cursor-pointer"
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={doPreview}
          disabled={!canPreview || previewing || importing}
          className="text-sm px-4 py-2 rounded-lg border border-brand-600 text-brand-700 hover:bg-brand-50 disabled:opacity-50"
        >
          {previewing ? "Parsing..." : "Preview"}
        </button>
        <button
          type="button"
          onClick={doImport}
          disabled={!preview || importing || previewing}
          className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {importing ? "Importing..." : "Import"}
        </button>
        {(preview || result) && (
          <button
            type="button"
            onClick={reset}
            className="text-sm px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        )}
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>
      )}

      {result && (
        <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
          ✓ Imported <b>{result.filename}</b>: <b>{result.inserted}</b> new ·{" "}
          <b>{result.updated}</b> updated · {result.skipped} skipped (of {result.totalRows}).
        </div>
      )}

      {preview && !result && (
        <div className="space-y-2">
          <div className="text-sm text-slate-600">
            <b>{preview.mappedRows}</b> rows mapped (of {preview.totalRows} read). Parser: <code>{preview.parserId}</code>.
          </div>
          {preview.warnings.length > 0 && (
            <ul className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2 space-y-0.5">
              {preview.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  {PREVIEW_COLS.map(([, label]) => (
                    <th key={label} className="text-left font-semibold uppercase tracking-wide px-3 py-2">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.preview.slice(0, 20).map((r, i) => (
                  <tr key={i}>
                    {PREVIEW_COLS.map(([key]) => (
                      <td key={key} className="px-3 py-1.5 text-slate-700 max-w-[14rem] truncate">
                        {r[key] == null ? <span className="text-slate-300">—</span> : String(r[key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {preview.preview.length > 20 && (
              <div className="px-3 py-2 text-xs text-slate-400 border-t border-slate-100">
                showing 20 of {preview.preview.length} preview rows
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
