import { z } from "zod";

export const CustomFieldSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["string", "number", "boolean", "enum"]).default("string"),
  description: z.string().trim().max(400).optional(),
  choices: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});
export type CustomFieldDef = z.infer<typeof CustomFieldSchema>;

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  businessName: z.string().trim().max(160).optional(),
  businessInfo: z.string().trim().max(4000).optional(),
  qualificationCriteria: z.string().trim().max(4000).optional(),
  questions: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  knowledgeBase: z.string().trim().max(20000).optional(),
  prompt: z.string().trim().max(20000).optional(),
  industry: z.string().trim().max(60).optional(),
  customFields: z.array(CustomFieldSchema).max(30).default([]),
  voiceId: z.string().trim().min(1).default("11labs-Adrian"),
  language: z.string().trim().min(2).max(10).default("en-US"),
});
export type CreateAgentInput = z.infer<typeof CreateAgentSchema>;

export const CreateRunSchema = z.object({
  agentId: z.string().regex(/^\d+$/),
  segmentId: z.string().regex(/^\d+$/).optional(),
  source: z.enum(["all", "sunbiz", "dfs"]).default("all"),
  filters: z.record(z.string(), z.string()).default({}),
  limit: z.coerce.number().int().min(1).max(50).default(5),
  testPhone: z.string().trim().regex(/^\+\d{7,15}$/, "Use E.164, e.g. +13055551234"),
});
export type CreateRunInput = z.infer<typeof CreateRunSchema>;

export interface CallAgent {
  id: string;
  name: string;
  business_name: string | null;
  business_info: string | null;
  qualification_criteria: string | null;
  questions: string[];
  knowledge_base: string | null;
  prompt: string | null;
  industry: string | null;
  custom_fields: CustomFieldDef[];
  voice_id: string;
  language: string;
  retell_llm_id: string | null;
  retell_agent_id: string | null;
  retell_kb_id: string | null;
  created_at: string;
}

export interface CallRun {
  id: string;
  agent_id: string;
  segment_id: string | null;
  source: string;
  filters: Record<string, string>;
  lead_limit: number;
  test_mode: boolean;
  test_phone: string | null;
  status: string;
  total_leads: number;
  created_at: string;
}

export interface CallResult {
  id: string;
  run_id: string;
  lead_uid: string | null;
  lead_name: string | null;
  lead_phone: string | null;
  to_number: string | null;
  retell_call_id: string | null;
  call_status: string;
  duration_ms: number | null;
  cost_cents: number | null;
  qualification_score: number | null;
  interest_level: string | null;
  qualified: boolean | null;
  summary: string | null;
  transcript: string | null;
  recording_url: string | null;
  custom_data: Record<string, unknown> | null;
}

/** Common RetellAI voice options for the agent wizard. */
export const VOICE_OPTIONS = [
  { id: "11labs-Adrian", label: "Adrian (male, en)" },
  { id: "11labs-Anna", label: "Anna (female, en)" },
  { id: "11labs-Marissa", label: "Marissa (female, en)" },
  { id: "openai-Alloy", label: "Alloy (neutral, en)" },
];
