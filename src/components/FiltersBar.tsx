"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useTransition } from "react";

const ENTITY_TYPES = [
  { value: "", label: "All entity types" },
  { value: "LLC", label: "LLC" },
  { value: "PROFIT_CORP", label: "Profit Corp" },
  { value: "NON_PROFIT_CORP", label: "Non-Profit Corp" },
  { value: "FOREIGN", label: "Foreign" },
  { value: "LIMITED_PARTNERSHIP", label: "Limited Partnership" },
  { value: "GENERAL_PARTNERSHIP", label: "General Partnership" },
  { value: "TRUST", label: "Trust" },
  { value: "TRADEMARK", label: "Trademark" },
  { value: "OTHER", label: "Other" },
];

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "A", label: "Active" },
  { value: "I", label: "Inactive" },
];

const CONTACT_OPTIONS = [
  { value: "", label: "Any contactability" },
  { value: "phone", label: "Has phone" },
  { value: "email", label: "Has email" },
  { value: "phone+email", label: "Has phone & email" },
  { value: "none", label: "No phone, no email" },
];

interface State {
  search: string;
  city: string;
  state: string;
  contactability: string;
  // sunbiz
  entity_type: string;
  status: string;
  industry: string;
  source_year: string;
  // dfs / fldbpr
  category: string;
  county: string;
  // fldbpr
  lic_status: string;
}

const EMPTY: State = {
  search: "",
  city: "",
  state: "",
  contactability: "",
  entity_type: "",
  status: "",
  industry: "",
  source_year: "",
  category: "",
  county: "",
  lic_status: "",
};

function readFromParams(p: URLSearchParams): State {
  const has_phone = p.get("has_phone");
  const has_email = p.get("has_email");
  let contactability = "";
  if (has_phone === "true" && has_email === "true") contactability = "phone+email";
  else if (has_phone === "true") contactability = "phone";
  else if (has_email === "true") contactability = "email";
  else if (has_phone === "false" && has_email === "false") contactability = "none";

  return {
    search: p.get("search") || "",
    city: p.get("city") || "",
    state: p.get("state") || "",
    contactability,
    entity_type: p.get("entity_type") || "",
    status: p.get("status") || "",
    industry: p.get("industry") || "",
    source_year: p.get("source_year") || "",
    category: p.get("category") || "",
    county: p.get("county") || "",
    lic_status: p.get("lic_status") || "",
  };
}

interface Category {
  name: string;
  normalized_name: string;
  total_leads: number;
}

export default function FiltersBar() {
  const router = useRouter();
  const params = useSearchParams();
  const source = params.get("source") || "all";
  const [state, setState] = useState<State>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setState(readFromParams(params));
  }, [params]);

  // Load categories when DFS or FLDBPR is active (different endpoints/shapes).
  useEffect(() => {
    let cancelled = false;
    if (source === "dfs") {
      fetch("/api/categories", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { categories: [] }))
        .then((d) => {
          if (!cancelled) setCategories(d.categories || []);
        })
        .catch(() => {});
    } else if (source === "fldbpr") {
      fetch("/api/data-sources/fldbpr/categories", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => {
          if (!cancelled) {
            const cats = (d.items || [])
              .filter((c: { licensee_count?: number }) => (c.licensee_count ?? 0) > 0)
              .map((c: { name: string; normalized_name: string; licensee_count: number }) => ({
                name: c.name,
                normalized_name: c.normalized_name,
                total_leads: c.licensee_count,
              }));
            setCategories(cats);
          }
        })
        .catch(() => {});
    } else {
      setCategories([]);
    }
    return () => {
      cancelled = true;
    };
  }, [source]);

  function applyFilters(next: State) {
    const sp = new URLSearchParams();
    if (source !== "all") sp.set("source", source);
    if (next.search) sp.set("search", next.search);
    if (next.city) sp.set("city", next.city);
    if (next.state) sp.set("state", next.state);

    switch (next.contactability) {
      case "phone": sp.set("has_phone", "true"); break;
      case "email": sp.set("has_email", "true"); break;
      case "phone+email":
        sp.set("has_phone", "true");
        sp.set("has_email", "true");
        break;
      case "none":
        sp.set("has_phone", "false");
        sp.set("has_email", "false");
        break;
    }

    if (source === "sunbiz") {
      if (next.entity_type) sp.set("entity_type", next.entity_type);
      if (next.status) sp.set("status", next.status);
      if (next.industry) sp.set("industry", next.industry);
      if (next.source_year) sp.set("source_year", next.source_year);
    } else if (source === "dfs") {
      if (next.category) sp.set("category", next.category);
      if (next.county) sp.set("county", next.county);
    } else if (source === "fldbpr") {
      if (next.category) sp.set("category", next.category);
      if (next.county) sp.set("county", next.county);
      if (next.lic_status) sp.set("lic_status", next.lic_status);
    }

    const qs = sp.toString();
    startTransition(() => {
      router.push(qs ? `/dashboard?${qs}` : "/dashboard");
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    applyFilters(state);
  }

  function handleClear() {
    setState(EMPTY);
    // Preserve only the active source on clear.
    const qs = source !== "all" ? `?source=${source}` : "";
    startTransition(() => router.push(`/dashboard${qs}`));
  }

  const input =
    "rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Common filters */}
        <input
          type="text"
          placeholder="Name contains..."
          value={state.search}
          onChange={(e) => setState({ ...state, search: e.target.value })}
          className={input}
        />
        <input
          type="text"
          placeholder="City"
          value={state.city}
          onChange={(e) => setState({ ...state, city: e.target.value })}
          className={input}
        />
        <input
          type="text"
          placeholder="State (e.g. FL)"
          maxLength={2}
          value={state.state}
          onChange={(e) => setState({ ...state, state: e.target.value })}
          className={input}
        />
        <select
          value={state.contactability}
          onChange={(e) => setState({ ...state, contactability: e.target.value })}
          className={input}
        >
          {CONTACT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        {/* Sunbiz-specific filters */}
        {source === "sunbiz" && (
          <>
            <select
              value={state.entity_type}
              onChange={(e) => setState({ ...state, entity_type: e.target.value })}
              className={input}
            >
              {ENTITY_TYPES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              value={state.status}
              onChange={(e) => setState({ ...state, status: e.target.value })}
              className={input}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Industry"
              value={state.industry}
              onChange={(e) => setState({ ...state, industry: e.target.value })}
              className={input}
            />
            <input
              type="number"
              placeholder="Source year"
              value={state.source_year}
              onChange={(e) => setState({ ...state, source_year: e.target.value })}
              className={input}
            />
          </>
        )}

        {/* DFS-specific filters */}
        {source === "dfs" && (
          <>
            <select
              value={state.category}
              onChange={(e) => setState({ ...state, category: e.target.value })}
              className={input}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.normalized_name} value={c.normalized_name}>
                  {c.name} ({c.total_leads})
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="County"
              value={state.county}
              onChange={(e) => setState({ ...state, county: e.target.value })}
              className={input}
            />
          </>
        )}

        {/* FLDBPR-specific filters */}
        {source === "fldbpr" && (
          <>
            <select
              value={state.category}
              onChange={(e) => setState({ ...state, category: e.target.value })}
              className={input}
            >
              <option value="">All industries</option>
              {categories.map((c) => (
                <option key={c.normalized_name} value={c.normalized_name}>
                  {c.name} ({c.total_leads})
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="County"
              value={state.county}
              onChange={(e) => setState({ ...state, county: e.target.value })}
              className={input}
            />
            <select
              value={state.lic_status}
              onChange={(e) => setState({ ...state, lic_status: e.target.value })}
              className={input}
            >
              <option value="">Any license status</option>
              <option value="Current">Current</option>
              <option value="Expired">Expired</option>
              <option value="Inactive">Inactive</option>
              <option value="Closed">Closed</option>
            </select>
          </>
        )}
      </div>

      <div className="flex justify-end gap-2 mt-4">
        <button
          type="button"
          onClick={handleClear}
          className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
        >
          Clear
        </button>
        <button
          type="submit"
          className="text-sm px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700"
        >
          Apply
        </button>
      </div>
    </form>
  );
}
