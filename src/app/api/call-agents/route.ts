import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession, getTenantId } from "@/lib/session";
import { CreateAgentSchema, type CallAgent } from "@/lib/callAgents";
import {
  buildPrompt,
  createRetellLlm,
  createAgent,
  createKnowledgeBase,
  analysisFields,
} from "@/lib/retell";

export const runtime = "nodejs";

const SELECT = `id::text AS id, name, business_name, business_info,
  qualification_criteria, questions, knowledge_base, prompt, industry, custom_fields,
  voice_id, language, retell_llm_id, retell_agent_id, retell_kb_id,
  created_at::text AS created_at`;

export async function GET() {
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { rows } = await query<CallAgent>(
      `SELECT ${SELECT} FROM app.call_agents WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC`,
      [tenantId]
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CreateAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid agent", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const cfg = parsed.data;

  // 1) Create the Retell knowledge base (optional) + LLM + Agent (lives in RetellAI).
  let llmId: string;
  let agentId: string;
  let kbId: string | null = null;
  try {
    if (cfg.knowledgeBase) {
      const kb = await createKnowledgeBase({
        name: `${cfg.name} KB`,
        text: cfg.knowledgeBase,
        title: cfg.businessName || "Business knowledge",
      });
      kbId = kb.knowledge_base_id;
    }
    const prompt = buildPrompt(cfg);
    const llm = await createRetellLlm({
      generalPrompt: prompt,
      knowledgeBaseIds: kbId ? [kbId] : undefined,
    });
    llmId = llm.llm_id;
    const agent = await createAgent({
      llmId,
      voiceId: cfg.voiceId,
      agentName: cfg.name,
      language: cfg.language,
      postCallAnalysis: analysisFields(cfg.customFields),
    });
    agentId = agent.agent_id;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "RetellAI error";
    return NextResponse.json({ error: `RetellAI: ${msg}` }, { status: 502 });
  }

  // 2) Persist (scoped to the caller's tenant).
  try {
    const { rows } = await query<CallAgent>(
      `INSERT INTO app.call_agents
         (tenant_id, name, business_name, business_info, qualification_criteria,
          questions, knowledge_base, prompt, industry, custom_fields, voice_id, language,
          retell_llm_id, retell_agent_id, retell_kb_id, created_by_id)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16)
       RETURNING ${SELECT}`,
      [
        session.tenant_id,
        cfg.name,
        cfg.businessName ?? null,
        cfg.businessInfo ?? null,
        cfg.qualificationCriteria ?? null,
        JSON.stringify(cfg.questions),
        cfg.knowledgeBase ?? null,
        cfg.prompt ?? null,
        cfg.industry ?? null,
        JSON.stringify(cfg.customFields),
        cfg.voiceId,
        cfg.language,
        llmId,
        agentId,
        kbId,
        session.sub,
      ]
    );
    return NextResponse.json(rows[0], { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
