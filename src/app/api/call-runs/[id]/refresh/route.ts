import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getTenantId } from "@/lib/session";
import { getCall } from "@/lib/retell";
import { debitForCall, isTenantInternal } from "@/lib/billing";

export const runtime = "nodejs";

interface PendingRow {
  id: string;
  retell_call_id: string | null;
  call_status: string;
}

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Poll RetellAI for each non-terminal call and update its result row. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const internal = await isTenantInternal(tenantId);

  try {
    const { rows: pending } = await query<PendingRow>(
      `SELECT id::text AS id, retell_call_id, call_status
         FROM app.call_results
        WHERE run_id = $1 AND tenant_id = $2 AND retell_call_id IS NOT NULL
          AND call_status NOT IN ('analyzed', 'error')`,
      [id, tenantId]
    );

    for (const r of pending) {
      try {
        const c = await getCall(r.retell_call_id as string);
        const analysis = c.call_analysis;
        const custom = (analysis?.custom_analysis_data || {}) as Record<string, unknown>;
        const hasAnalysis =
          !!analysis &&
          (analysis.call_summary !== undefined || Object.keys(custom).length > 0);
        const status = hasAnalysis ? "analyzed" : c.call_status || "registered";
        const cost = c.call_cost?.combined_cost;

        await query(
          `UPDATE app.call_results SET
             call_status = $2,
             duration_ms = COALESCE($3, duration_ms),
             cost_cents = COALESCE($4, cost_cents),
             qualification_score = COALESCE($5, qualification_score),
             interest_level = COALESCE($6, interest_level),
             qualified = COALESCE($7, qualified),
             summary = COALESCE($8, summary),
             transcript = COALESCE($9, transcript),
             recording_url = COALESCE($10, recording_url),
             custom_data = COALESCE($11::jsonb, custom_data),
             updated_at = now()
           WHERE id = $1`,
          [
            r.id,
            status,
            num(c.duration_ms),
            cost != null ? Math.round(cost) : null,
            num(custom["qualification_score"]),
            (custom["interest_level"] as string) ?? null,
            typeof custom["qualified"] === "boolean" ? custom["qualified"] : null,
            analysis?.call_summary ?? null,
            c.transcript ?? null,
            c.recording_url ?? null,
            hasAnalysis ? JSON.stringify(custom) : null,
          ]
        );

        // Deduct the call's real duration from the tenant's balance (once).
        // Internal tenants are unmetered: mark processed without billing.
        const durMs = num(c.duration_ms);
        if (durMs && durMs > 0) {
          if (internal) {
            await query(
              `UPDATE app.call_results SET billed_seconds = 0
                 WHERE id = $1 AND tenant_id = $2 AND billed_seconds IS NULL`,
              [r.id, tenantId]
            );
          } else {
            await debitForCall({
              tenantId,
              callResultId: r.id,
              seconds: Math.ceil(durMs / 1000),
            });
          }
        }
      } catch {
        /* skip this call; try again on next refresh */
      }
    }

    // Mark the run done when nothing is pending anymore.
    const { rows: stillPending } = await query<{ n: number }>(
      `SELECT count(*)::int AS n FROM app.call_results
        WHERE run_id = $1 AND tenant_id = $2 AND retell_call_id IS NOT NULL
          AND call_status NOT IN ('analyzed', 'error')`,
      [id, tenantId]
    );
    if (stillPending[0]?.n === 0) {
      await query(`UPDATE app.call_runs SET status = 'done' WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
    }

    return NextResponse.json({ ok: true, refreshed: pending.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
