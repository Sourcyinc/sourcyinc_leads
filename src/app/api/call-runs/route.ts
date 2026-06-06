import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession, getTenantId } from "@/lib/session";
import { CreateRunSchema, type CallRun } from "@/lib/callAgents";
import {
  buildSunbizSql,
  buildDfsSql,
  type Filters,
  type NormalizedLead,
} from "@/lib/query";
import { createPhoneCall, fromNumber } from "@/lib/retell";
import { getBalanceSeconds, isTenantInternal } from "@/lib/billing";

export const runtime = "nodejs";

/** Resolve up to `limit` leads (that have a phone) for a source + filters. */
async function resolveLeads(
  source: string,
  rawFilters: Record<string, string>,
  limit: number
): Promise<NormalizedLead[]> {
  const f = { ...rawFilters, has_phone: true } as unknown as Filters;

  const runSunbiz = async (n: number) => {
    const { sql, params } = buildSunbizSql(f, null, n);
    return (await query<NormalizedLead>(sql, params)).rows.slice(0, n);
  };
  const runDfs = async (n: number) => {
    const { sql, params } = buildDfsSql(f, null, n);
    return (await query<NormalizedLead>(sql, params)).rows.slice(0, n);
  };

  if (source === "sunbiz") return runSunbiz(limit);
  if (source === "dfs") return runDfs(limit);
  // all → DFS first, then Sunbiz to fill.
  const dfs = await runDfs(limit);
  if (dfs.length >= limit) return dfs;
  const sb = await runSunbiz(limit - dfs.length);
  return [...dfs, ...sb];
}

export async function GET(req: Request) {
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const agentId = new URL(req.url).searchParams.get("agentId");
  const hasAgent = !!agentId && /^\d+$/.test(agentId);
  try {
    const { rows } = await query<CallRun>(
      `SELECT id::text AS id, agent_id::text AS agent_id,
              segment_id::text AS segment_id, source, filters, lead_limit,
              test_mode, test_phone, status, total_leads, created_at::text AS created_at
         FROM app.call_runs
        WHERE tenant_id = $1 ${hasAgent ? "AND agent_id = $2" : ""}
        ORDER BY created_at DESC, id DESC
        LIMIT 50`,
      hasAgent ? [tenantId, agentId] : [tenantId]
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CreateRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid run", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { agentId, segmentId, testPhone, limit } = parsed.data;
  let { source, filters } = parsed.data;

  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const tenantId = session.tenant_id;

  // Load agent (must be an app-created agent in THIS tenant with a Retell id).
  let agent: { retell_agent_id: string | null; business_name: string | null };
  try {
    const { rows } = await query<{ retell_agent_id: string | null; business_name: string | null }>(
      `SELECT retell_agent_id, business_name FROM app.call_agents WHERE id = $1 AND tenant_id = $2`,
      [agentId, tenantId]
    );
    if (rows.length === 0) return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    agent = rows[0];
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "DB error" }, { status: 500 });
  }
  if (!agent.retell_agent_id) {
    return NextResponse.json({ error: "Agent has no RetellAI id" }, { status: 400 });
  }

  // Enforce minute balance: block runs when the tenant is out of minutes.
  // Internal tenants (Sourcy / platform staff) are unmetered.
  const internal = await isTenantInternal(tenantId);
  if (!internal && (await getBalanceSeconds(tenantId)) <= 0) {
    return NextResponse.json(
      { error: "No minutes remaining. Buy more in Billing to run calls." },
      { status: 402 }
    );
  }

  // If a saved segment is chosen, it defines source + filters (within this tenant).
  if (segmentId) {
    const { rows } = await query<{ source: string; filters: Record<string, string> }>(
      `SELECT source, filters FROM app.saved_segments WHERE id = $1 AND tenant_id = $2`,
      [segmentId, tenantId]
    );
    if (rows.length === 0) return NextResponse.json({ error: "Audience not found" }, { status: 404 });
    source = rows[0].source as typeof source;
    filters = rows[0].filters || {};
  }

  // Resolve leads with a phone number.
  let leads: NormalizedLead[];
  try {
    leads = await resolveLeads(source, filters, limit);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Lead query error" }, { status: 500 });
  }

  // No callable leads → fail fast with a clear reason instead of an empty run.
  if (leads.length === 0) {
    const hint =
      source === "sunbiz"
        ? "Sunbiz company leads are not phone-enriched yet (no phone numbers), so they can't be called. Pick a Licensed Professionals (DFS) audience, or 'All leads'."
        : "No leads with a phone number matched this audience.";
    return NextResponse.json({ error: hint }, { status: 400 });
  }

  // Create the run row (scoped to the caller's tenant).
  let runId: string;
  try {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO app.call_runs
         (tenant_id, agent_id, segment_id, source, filters, lead_limit, test_mode, test_phone, status, total_leads, created_by_id)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,true,$7,'running',$8,$9)
       RETURNING id::text AS id`,
      [tenantId, agentId, segmentId ?? null, source, JSON.stringify(filters), limit, testPhone, leads.length, session.sub]
    );
    runId = rows[0].id;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "DB error" }, { status: 500 });
  }

  // Fire one outbound call per lead (demo: always to the test number).
  const from = fromNumber();
  for (const lead of leads) {
    let callId: string | null = null;
    let status = "registered";
    let errMsg: string | null = null;
    try {
      const r = await createPhoneCall({
        fromNumber: from,
        toNumber: testPhone,
        overrideAgentId: agent.retell_agent_id,
        dynamicVariables: {
          lead_name: lead.name || "there",
          business_name: agent.business_name || "our company",
          business_city: lead.city || "",
        },
        metadata: { run_id: runId, lead_uid: lead.lead_uid },
      });
      callId = r.call_id;
      status = r.call_status || "registered";
    } catch (e) {
      status = "error";
      errMsg = e instanceof Error ? e.message : "call error";
    }
    await query(
      `INSERT INTO app.call_results
         (tenant_id, run_id, lead_uid, lead_name, lead_phone, to_number, retell_call_id, call_status, summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [tenantId, runId, lead.lead_uid, lead.name, lead.phone, testPhone, callId, status, errMsg]
    );
  }

  return NextResponse.json({ id: runId, total_leads: leads.length }, { status: 201 });
}
