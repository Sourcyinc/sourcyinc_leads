import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getSettings, getBalanceSeconds, isTenantInternal } from "@/lib/billing";

export const runtime = "nodejs";

interface LedgerRow {
  id: string;
  delta_seconds: string;
  reason: string;
  amount_cents: number | null;
  created_at: string;
}

export async function GET() {
  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const settings = await getSettings();
    const balanceSeconds = await getBalanceSeconds(session.tenant_id);
    const internal = await isTenantInternal(session.tenant_id);
    const { rows: ledger } = await query<LedgerRow>(
      `SELECT id::text AS id, delta_seconds::text AS delta_seconds, reason,
              amount_cents, created_at::text AS created_at
         FROM app.minute_ledger
        WHERE tenant_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT 30`,
      [session.tenant_id]
    );
    return NextResponse.json({
      balance_seconds: balanceSeconds,
      balance_minutes: Math.floor(balanceSeconds / 60),
      price_per_minute_cents: settings.pricePerMinuteCents,
      bundles: settings.bundleMinutes,
      is_internal: internal,
      ledger,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
