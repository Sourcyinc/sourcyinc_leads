"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

const TABS = [
  { value: "all", label: "All sources", hint: "Combined" },
  { value: "sunbiz", label: "Companies", hint: "Sunbiz" },
  { value: "dfs", label: "Licensed Professionals", hint: "DFS" },
  { value: "fldbpr", label: "Licensed Businesses", hint: "FLDBPR" },
] as const;

// Filters that don't carry over when the source changes.
const SOURCE_SPECIFIC = [
  "entity_type",
  "status",
  "industry",
  "source_year",
  "filing_date_from",
  "filing_date_to",
  "category",
  "county",
  "lic_status",
];

export default function SourceTabs() {
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const current = params.get("source") || "all";

  function selectSource(source: string) {
    if (source === current) return;
    const sp = new URLSearchParams(params.toString());
    SOURCE_SPECIFIC.forEach((k) => sp.delete(k));
    if (source === "all") sp.delete("source");
    else sp.set("source", source);
    const qs = sp.toString();
    startTransition(() => router.push(qs ? `/dashboard?${qs}` : "/dashboard"));
  }

  return (
    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      {TABS.map((t) => {
        const active = current === t.value;
        return (
          <button
            key={t.value}
            type="button"
            onClick={() => selectSource(t.value)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              active
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
            <span
              className={`ml-2 text-xs ${active ? "text-white/70" : "text-slate-400"}`}
            >
              {t.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
