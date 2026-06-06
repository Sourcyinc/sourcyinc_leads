import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getTenantId } from "@/lib/session";
import type { CallRun, CallResult } from "@/lib/callAgents";

export const runtime = "nodejs";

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
    const runRes = await query<CallRun>(
      `SELECT id::text AS id, agent_id::text AS agent_id, segment_id::text AS segment_id,
              source, filters, lead_limit, test_mode, test_phone, status,
              total_leads, created_at::text AS created_at
         FROM app.call_runs WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (runRes.rows.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const results = await query<CallResult>(
      `SELECT id::text AS id, run_id::text AS run_id, lead_uid, lead_name, lead_phone,
              to_number, retell_call_id, call_status, duration_ms, cost_cents,
              qualification_score, interest_level, qualified, summary, transcript, recording_url,
              custom_data
         FROM app.call_results WHERE run_id = $1 AND tenant_id = $2 ORDER BY id ASC`,
      [id, tenantId]
    );
    return NextResponse.json({ run: runRes.rows[0], results: results.rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
