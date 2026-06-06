/**
 * Minimal RetellAI API client (server-only). Docs: https://docs.retellai.com
 * Base https://api.retellai.com, auth: Authorization: Bearer <RETELL_API_KEY>.
 */

const BASE = "https://api.retellai.com";

function apiKey(): string {
  const k = process.env.RETELL_API_KEY;
  if (!k) throw new Error("RETELL_API_KEY is not set in the environment.");
  return k;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Retell ${method} ${path} → ${res.status}: ${text.slice(0, 500)}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

// ---------- Post-call analysis fields (qualification) ----------

export const QUALIFICATION_ANALYSIS = [
  {
    type: "number",
    name: "qualification_score",
    description:
      "On a scale of 1-10, how qualified and interested is this lead in the business based on the call. 1 = not at all, 10 = extremely interested and a strong fit.",
  },
  {
    type: "enum",
    name: "interest_level",
    choices: ["high", "medium", "low", "none"],
    description: "Overall interest level the lead expressed during the call.",
  },
  {
    type: "boolean",
    name: "qualified",
    description: "Whether the lead is a qualified prospect worth following up with.",
  },
] as const;

/** A user-defined data point the agent should extract from the call. */
export interface CustomField {
  name: string;
  type: "string" | "number" | "boolean" | "enum";
  description?: string;
  choices?: string[];
}

/** post_call_analysis_data = the default qualification fields + the user's custom
 *  fields (deduped by name). Sent to RetellAI on agent create/update. */
export function analysisFields(custom: CustomField[] = []): unknown[] {
  const reserved = new Set<string>(QUALIFICATION_ANALYSIS.map((f) => f.name));
  const extra = (custom || [])
    .filter((f) => f && f.name && !reserved.has(f.name))
    .map((f) => ({
      type: f.type,
      name: f.name,
      description: f.description || f.name,
      ...(f.type === "enum" && f.choices?.length ? { choices: f.choices } : {}),
    }));
  return [...QUALIFICATION_ANALYSIS, ...extra];
}

// ---------- Prompt builder ----------

export interface AgentConfig {
  businessName?: string | null;
  businessInfo?: string | null;
  qualificationCriteria?: string | null;
  questions?: string[];
  prompt?: string | null;
}

export function buildPrompt(cfg: AgentConfig): string {
  // A full, hand/AI-authored prompt takes precedence (it already includes
  // identity, scripts, rules, and {{lead_name}} variables).
  if (cfg.prompt && cfg.prompt.trim()) return cfg.prompt.trim();

  const business = cfg.businessName?.trim() || "our company";
  const lines: string[] = [];
  lines.push(
    `You are a friendly, professional sales development representative calling on behalf of ${business}.`
  );
  lines.push(
    `You are speaking with {{lead_name}}. Greet them by name, be concise, polite, and never pushy.`
  );
  if (cfg.businessInfo?.trim()) {
    lines.push(`\nAbout the business:\n${cfg.businessInfo.trim()}`);
  }
  lines.push(
    `\nYour goal is to QUALIFY this lead: figure out whether they are a good fit and how interested they are in what ${business} offers.`
  );
  if (cfg.qualificationCriteria?.trim()) {
    lines.push(`\nQualification criteria (what makes a good lead):\n${cfg.qualificationCriteria.trim()}`);
  }
  const qs = (cfg.questions || []).map((q) => q.trim()).filter(Boolean);
  if (qs.length) {
    lines.push(`\nNaturally work these questions into the conversation:`);
    qs.forEach((q) => lines.push(`- ${q}`));
  }
  lines.push(
    `\nKeep the call under a few minutes. If they are clearly not interested, thank them politely and end the call. At the end, thank them for their time.`
  );
  return lines.join("\n");
}

// ---------- API surface ----------

export interface CreateKnowledgeBaseResult {
  knowledge_base_id: string;
  status?: string;
}

/** Create a knowledge base from a single text blob (products, prices, FAQs...).
 *  This endpoint uses multipart/form-data; knowledge_base_texts is a JSON string. */
export async function createKnowledgeBase(opts: {
  name: string;
  text: string;
  title?: string;
}): Promise<CreateKnowledgeBaseResult> {
  const fd = new FormData();
  fd.append("knowledge_base_name", opts.name.slice(0, 40));
  fd.append(
    "knowledge_base_texts",
    JSON.stringify([
      { title: (opts.title || "Business knowledge").slice(0, 100), text: opts.text },
    ])
  );
  const res = await fetch(`${BASE}/create-knowledge-base`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` }, // let fetch set multipart boundary
    body: fd,
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Retell POST /create-knowledge-base → ${res.status}: ${text.slice(0, 500)}`
    );
  }
  return (text ? JSON.parse(text) : {}) as CreateKnowledgeBaseResult;
}

export async function deleteKnowledgeBase(kbId: string): Promise<void> {
  await call("DELETE", `/delete-knowledge-base/${kbId}`);
}

export interface CreateLlmResult {
  llm_id: string;
}

export async function createRetellLlm(opts: {
  generalPrompt: string;
  beginMessage?: string;
  model?: string;
  knowledgeBaseIds?: string[];
}): Promise<CreateLlmResult> {
  return call<CreateLlmResult>("POST", "/create-retell-llm", {
    general_prompt: opts.generalPrompt,
    begin_message: opts.beginMessage ?? "Hi, am I speaking with {{lead_name}}?",
    ...(opts.model ? { model: opts.model } : {}),
    ...(opts.knowledgeBaseIds ? { knowledge_base_ids: opts.knowledgeBaseIds } : {}),
  });
}

export async function updateRetellLlm(
  llmId: string,
  opts: { generalPrompt?: string; beginMessage?: string; knowledgeBaseIds?: string[] }
): Promise<void> {
  await call("PATCH", `/update-retell-llm/${llmId}`, {
    ...(opts.generalPrompt !== undefined ? { general_prompt: opts.generalPrompt } : {}),
    ...(opts.beginMessage !== undefined ? { begin_message: opts.beginMessage } : {}),
    ...(opts.knowledgeBaseIds !== undefined
      ? { knowledge_base_ids: opts.knowledgeBaseIds }
      : {}),
  });
}

export async function updateAgent(
  agentId: string,
  opts: {
    voiceId?: string;
    language?: string;
    agentName?: string;
    postCallAnalysis?: unknown[];
  }
): Promise<void> {
  await call("PATCH", `/update-agent/${agentId}`, {
    ...(opts.voiceId !== undefined ? { voice_id: opts.voiceId } : {}),
    ...(opts.language !== undefined ? { language: opts.language } : {}),
    ...(opts.agentName !== undefined ? { agent_name: opts.agentName } : {}),
    ...(opts.postCallAnalysis !== undefined
      ? { post_call_analysis_data: opts.postCallAnalysis }
      : {}),
  });
}

export interface CreateAgentResult {
  agent_id: string;
}

export async function createAgent(opts: {
  llmId: string;
  voiceId: string;
  agentName: string;
  language?: string;
  webhookUrl?: string;
  postCallAnalysis?: unknown[];
}): Promise<CreateAgentResult> {
  return call<CreateAgentResult>("POST", "/create-agent", {
    response_engine: { type: "retell-llm", llm_id: opts.llmId },
    voice_id: opts.voiceId,
    agent_name: opts.agentName,
    language: opts.language ?? "en-US",
    post_call_analysis_data: opts.postCallAnalysis ?? QUALIFICATION_ANALYSIS,
    ...(opts.webhookUrl ? { webhook_url: opts.webhookUrl } : {}),
  });
}

export interface CreatePhoneCallResult {
  call_id: string;
  call_status: string;
}

export async function createPhoneCall(opts: {
  fromNumber: string;
  toNumber: string;
  overrideAgentId: string;
  dynamicVariables?: Record<string, string>;
  metadata?: Record<string, unknown>;
}): Promise<CreatePhoneCallResult> {
  return call<CreatePhoneCallResult>("POST", "/v2/create-phone-call", {
    from_number: opts.fromNumber,
    to_number: opts.toNumber,
    override_agent_id: opts.overrideAgentId,
    ...(opts.dynamicVariables ? { retell_llm_dynamic_variables: opts.dynamicVariables } : {}),
    ...(opts.metadata ? { metadata: opts.metadata } : {}),
  });
}

export interface GetCallResult {
  call_id: string;
  call_status: string; // registered | ongoing | ended | error | not_connected
  transcript?: string;
  duration_ms?: number;
  recording_url?: string;
  call_cost?: { combined_cost?: number };
  call_analysis?: {
    call_summary?: string;
    user_sentiment?: string;
    call_successful?: boolean;
    custom_analysis_data?: Record<string, unknown>;
  };
}

export async function getCall(callId: string): Promise<GetCallResult> {
  return call<GetCallResult>("GET", `/v2/get-call/${callId}`);
}

export function fromNumber(): string {
  const n = process.env.RETELL_FROM_NUMBER;
  if (!n) throw new Error("RETELL_FROM_NUMBER is not set in the environment.");
  return n;
}
