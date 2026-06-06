import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getTenantId } from "@/lib/session";
import { CreateAgentSchema, type CallAgent } from "@/lib/callAgents";
import {
  buildPrompt,
  createKnowledgeBase,
  deleteKnowledgeBase,
  updateRetellLlm,
  updateAgent,
  analysisFields,
} from "@/lib/retell";

export const runtime = "nodejs";

const SELECT = `id::text AS id, name, business_name, business_info,
  qualification_criteria, questions, knowledge_base, prompt, industry, custom_fields,
  voice_id, language, retell_llm_id, retell_agent_id, retell_kb_id,
  created_at::text AS created_at`;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { rows } = await query<CallAgent>(
      `SELECT ${SELECT} FROM app.call_agents WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(rows[0]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

interface AgentRefs {
  retell_llm_id: string | null;
  retell_agent_id: string | null;
  retell_kb_id: string | null;
  knowledge_base: string | null;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const parsed = CreateAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid agent", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const cfg = parsed.data;
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Load the existing Retell refs (only within the caller's tenant).
  let refs: AgentRefs;
  try {
    const { rows } = await query<AgentRefs>(
      `SELECT retell_llm_id, retell_agent_id, retell_kb_id, knowledge_base
         FROM app.call_agents WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    refs = rows[0];
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  // Update RetellAI (only this app-created agent's llm/agent/kb).
  let kbId: string | null = refs.retell_kb_id;
  try {
    const newKb = cfg.knowledgeBase?.trim() || "";
    const oldKb = (refs.knowledge_base || "").trim();
    const kbChanged = newKb !== oldKb;

    if (kbChanged) {
      if (newKb) {
        const kb = await createKnowledgeBase({
          name: `${cfg.name} KB`,
          text: newKb,
          title: cfg.businessName || "Business knowledge",
        });
        kbId = kb.knowledge_base_id;
      } else {
        kbId = null; // KB cleared
      }
      // Best-effort cleanup of the previous (app-owned) KB.
      if (refs.retell_kb_id) {
        try {
          await deleteKnowledgeBase(refs.retell_kb_id);
        } catch {
          /* ignore */
        }
      }
    }

    if (refs.retell_llm_id) {
      await updateRetellLlm(refs.retell_llm_id, {
        generalPrompt: buildPrompt(cfg),
        ...(kbChanged ? { knowledgeBaseIds: kbId ? [kbId] : [] } : {}),
      });
    }
    if (refs.retell_agent_id) {
      await updateAgent(refs.retell_agent_id, {
        voiceId: cfg.voiceId,
        language: cfg.language,
        agentName: cfg.name,
        postCallAnalysis: analysisFields(cfg.customFields),
      });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "RetellAI error";
    return NextResponse.json({ error: `RetellAI: ${msg}` }, { status: 502 });
  }

  try {
    const { rows } = await query<CallAgent>(
      `UPDATE app.call_agents SET
         name = $2, business_name = $3, business_info = $4,
         qualification_criteria = $5, questions = $6::jsonb, knowledge_base = $7,
         prompt = $8, industry = $9, custom_fields = $10::jsonb,
         voice_id = $11, language = $12, retell_kb_id = $13, updated_at = now()
       WHERE id = $1 AND tenant_id = $14
       RETURNING ${SELECT}`,
      [
        id,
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
        kbId,
        tenantId,
      ]
    );
    return NextResponse.json(rows[0]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { rowCount } = await query(
      `DELETE FROM app.call_agents WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (rowCount === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
