"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { type CallAgent, type CustomFieldDef, VOICE_OPTIONS } from "@/lib/callAgents";
import { INDUSTRY_TEMPLATES, findTemplate } from "@/lib/agentTemplates";

interface FormState {
  name: string;
  businessName: string;
  industry: string;
  prompt: string;
  customFields: CustomFieldDef[];
  knowledgeBase: string;
  voiceId: string;
  language: string;
}

const EMPTY: FormState = {
  name: "",
  businessName: "",
  industry: "",
  prompt: "",
  customFields: [],
  knowledgeBase: "",
  voiceId: VOICE_OPTIONS[0].id,
  language: "en-US",
};

function agentToForm(a: CallAgent): FormState {
  return {
    name: a.name || "",
    businessName: a.business_name || "",
    industry: a.industry || "",
    prompt: a.prompt || "",
    customFields: a.custom_fields || [],
    knowledgeBase: a.knowledge_base || "",
    voiceId: a.voice_id || VOICE_OPTIONS[0].id,
    language: a.language || "en-US",
  };
}

const input =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

export default function AgentsManager() {
  const [items, setItems] = useState<CallAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [aiBrief, setAiBrief] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/call-agents", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((await res.json()).items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load agents");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
    setError(null);
  }
  function startEdit(a: CallAgent) {
    setEditingId(a.id);
    setForm(agentToForm(a));
    setOpen(true);
    setError(null);
  }
  function closeForm() {
    setOpen(false);
    setEditingId(null);
    setForm(EMPTY);
  }

  async function generateWithAI() {
    if (aiBrief.trim().length < 3) return;
    setAiLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agent-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "full",
          brief: aiBrief.trim(),
          industry: form.industry || undefined,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      const { config } = await res.json();
      setForm((f) => ({
        ...f,
        businessName: f.businessName || config.businessName || "",
        prompt: config.prompt || f.prompt,
        customFields: config.customFields?.length ? config.customFields : f.customFields,
        knowledgeBase: f.knowledgeBase || config.knowledgeBaseSuggestion || "",
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  function applyTemplate(id: string) {
    const t = findTemplate(id);
    if (!t) {
      setForm((f) => ({ ...f, industry: "" }));
      return;
    }
    setForm((f) => ({
      ...f,
      industry: id,
      prompt: t.prompt || f.prompt,
      customFields: t.customFields.length ? t.customFields : f.customFields,
      businessName: f.businessName || t.businessName || "",
      knowledgeBase: f.knowledgeBase || t.knowledgeBaseHint || "",
    }));
  }

  // Custom field editor helpers
  function addCF() {
    setForm((f) => ({
      ...f,
      customFields: [...f.customFields, { name: "", type: "string", description: "" }],
    }));
  }
  function patchCF(i: number, patch: Partial<CustomFieldDef>) {
    setForm((f) => ({
      ...f,
      customFields: f.customFields.map((c, idx) => (idx === i ? { ...c, ...patch } : c)),
    }));
  }
  function removeCF(i: number) {
    setForm((f) => ({ ...f, customFields: f.customFields.filter((_, idx) => idx !== i) }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        businessName: form.businessName.trim() || undefined,
        industry: form.industry || undefined,
        prompt: form.prompt.trim() || undefined,
        knowledgeBase: form.knowledgeBase.trim() || undefined,
        voiceId: form.voiceId,
        language: form.language,
        customFields: form.customFields
          .map((c) => ({
            name: c.name.trim(),
            type: c.type,
            description: c.description?.trim() || undefined,
            choices:
              c.type === "enum"
                ? (c.choices || []).map((x) => x.trim()).filter(Boolean)
                : undefined,
          }))
          .filter((c) => c.name),
      };
      const res = await fetch(
        editingId ? `/api/call-agents/${editingId}` : "/api/call-agents",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.error || `HTTP ${res.status}`);
      }
      closeForm();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save agent");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this agent?")) return;
    try {
      await fetch(`/api/call-agents/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((a) => a.id !== id));
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          Agents that qualify your leads over the phone (powered by RetellAI).
        </p>
        <button
          type="button"
          onClick={() => (open ? closeForm() : startCreate())}
          className="text-sm px-3 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700"
        >
          {open ? "Close" : "New agent"}
        </button>
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      {open && (
        <form
          onSubmit={submit}
          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
        >
          <div className="rounded-lg border border-brand-200 bg-brand-50/60 p-3 space-y-2">
            <div className="text-sm font-medium text-slate-700">
              Generate with AI
            </div>
            <textarea
              className={input}
              rows={2}
              value={aiBrief}
              onChange={(e) => setAiBrief(e.target.value)}
              placeholder="Describe your business in a sentence or two: what you sell, to whom, and what makes a good lead..."
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={generateWithAI}
                disabled={aiLoading || aiBrief.trim().length < 3}
                className="text-sm px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {aiLoading ? "Generating..." : "Generate config"}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              The AI drafts the prompt, questions and custom fields — you can edit
              everything below before creating the agent.
            </p>
          </div>

          {!editingId && (
            <Field label="Start from an industry template">
              <select
                className={input}
                value={form.industry}
                onChange={(e) => applyTemplate(e.target.value)}
              >
                <option value="">Choose a template…</option>
                {INDUSTRY_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Agent name *">
              <input
                className={input}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Insurance qualifier"
                required
              />
            </Field>
            <Field label="Your business name">
              <input
                className={input}
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="e.g. Sourcy Insurance"
              />
            </Field>
          </div>

          <Field label="Agent prompt (the full instructions / script)">
            <textarea
              className={`${input} font-mono text-xs`}
              rows={14}
              value={form.prompt}
              onChange={(e) => setForm({ ...form, prompt: e.target.value })}
              placeholder="Pick a template above or write the agent's instructions here..."
            />
            <span className="block text-xs text-slate-400 mt-1">
              Variables you can use: <code>{"{{lead_name}}"}</code>,{" "}
              <code>{"{{business_name}}"}</code>, <code>{"{{business_city}}"}</code>.
            </span>
          </Field>

          <Field label="Knowledge base (products, prices, negotiation, FAQs — optional)">
            <textarea
              className={input}
              rows={4}
              value={form.knowledgeBase}
              onChange={(e) => setForm({ ...form, knowledgeBase: e.target.value })}
              placeholder="Reference material the agent can pull from during the call..."
            />
          </Field>

          {/* Custom extraction fields */}
          <Field label="Data to capture (custom fields the agent extracts)">
            <div className="space-y-2">
              {form.customFields.length === 0 && (
                <p className="text-xs text-slate-400">
                  Score, interest level and &quot;qualified&quot; are always captured.
                  Add your own fields below (e.g. employee_count, current_provider).
                </p>
              )}
              {form.customFields.map((c, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start border border-slate-100 rounded-lg p-2"
                >
                  <input
                    className={`${input} sm:col-span-3`}
                    value={c.name}
                    onChange={(e) => patchCF(i, { name: e.target.value })}
                    placeholder="field_name"
                  />
                  <select
                    className={`${input} sm:col-span-2`}
                    value={c.type}
                    onChange={(e) =>
                      patchCF(i, { type: e.target.value as CustomFieldDef["type"] })
                    }
                  >
                    <option value="string">text</option>
                    <option value="number">number</option>
                    <option value="boolean">yes/no</option>
                    <option value="enum">choices</option>
                  </select>
                  <input
                    className={`${input} ${c.type === "enum" ? "sm:col-span-4" : "sm:col-span-6"}`}
                    value={c.description || ""}
                    onChange={(e) => patchCF(i, { description: e.target.value })}
                    placeholder="what to extract"
                  />
                  {c.type === "enum" && (
                    <input
                      className={`${input} sm:col-span-2`}
                      value={(c.choices || []).join(", ")}
                      onChange={(e) =>
                        patchCF(i, { choices: e.target.value.split(",").map((s) => s.trim()) })
                      }
                      placeholder="a, b, c"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeCF(i)}
                    className="sm:col-span-1 px-2 py-2 rounded-lg border border-slate-300 text-slate-500 hover:bg-slate-50"
                    aria-label="Remove field"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addCF}
                className="text-sm text-brand-600 hover:underline"
              >
                + Add field
              </button>
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Voice">
              <select
                className={input}
                value={form.voiceId}
                onChange={(e) => setForm({ ...form, voiceId: e.target.value })}
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Language">
              <select
                className={input}
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
              >
                <option value="en-US">English (US)</option>
                <option value="es-ES">Spanish</option>
                <option value="es-419">Spanish (LatAm)</option>
                <option value="multi">Multilingual</option>
              </select>
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="text-sm px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !form.name.trim()}
              className="text-sm px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving
                ? editingId
                  ? "Saving changes in RetellAI..."
                  : "Creating agent in RetellAI..."
                : editingId
                  ? "Save changes"
                  : "Create agent"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading agents...</div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
          No agents yet. Click <span className="font-medium">New agent</span> to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((a) => (
            <div
              key={a.id}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900 truncate">{a.name}</h3>
                {a.retell_agent_id && (
                  <span className="shrink-0 text-xs rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5">
                    live
                  </span>
                )}
              </div>
              {a.business_name && (
                <div className="text-sm text-slate-600">{a.business_name}</div>
              )}
              <div className="text-xs text-slate-400">
                Voice: {a.voice_id} · {a.language}
                {a.custom_fields?.length ? ` · ${a.custom_fields.length} custom fields` : ""}
                {a.knowledge_base ? " · KB" : ""}
              </div>
              <div className="flex items-center justify-between mt-auto pt-2">
                <Link
                  href={`/agents/${a.id}`}
                  className="text-sm px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700"
                >
                  Configure run
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(a)}
                    className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(a.id)}
                    className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
    </label>
  );
}
