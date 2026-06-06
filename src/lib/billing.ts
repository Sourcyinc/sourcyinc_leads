import { query } from "@/lib/db";

export interface BillingSettings {
  pricePerMinuteCents: number;
  bundleMinutes: number[];
}

const DEFAULT_BUNDLES = [500, 1000, 5000];

export async function getSettings(): Promise<BillingSettings> {
  const { rows } = await query<{ key: string; value: string }>(
    `SELECT key, value FROM app.settings WHERE key IN ('price_per_minute_cents','bundle_minutes')`
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  let bundles = DEFAULT_BUNDLES;
  try {
    const parsed = JSON.parse(map.bundle_minutes ?? "[]");
    if (Array.isArray(parsed)) {
      const nums = parsed.filter((n): n is number => typeof n === "number" && n > 0);
      if (nums.length) bundles = nums;
    }
  } catch {
    /* keep default */
  }
  const price = Number(map.price_per_minute_cents);
  return {
    pricePerMinuteCents: Number.isFinite(price) && price > 0 ? Math.round(price) : 20,
    bundleMinutes: bundles,
  };
}

export async function setSettings(s: {
  pricePerMinuteCents?: number;
  bundleMinutes?: number[];
}): Promise<void> {
  if (s.pricePerMinuteCents !== undefined) {
    await query(
      `INSERT INTO app.settings (key, value, updated_at)
       VALUES ('price_per_minute_cents', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [String(Math.round(s.pricePerMinuteCents))]
    );
  }
  if (s.bundleMinutes !== undefined) {
    await query(
      `INSERT INTO app.settings (key, value, updated_at)
       VALUES ('bundle_minutes', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify(s.bundleMinutes)]
    );
  }
}

export async function getBalanceSeconds(tenantId: string): Promise<number> {
  const { rows } = await query<{ balance_seconds: string }>(
    `SELECT balance_seconds::text AS balance_seconds FROM auth.tenants WHERE id = $1`,
    [tenantId]
  );
  return rows[0] ? Number(rows[0].balance_seconds) : 0;
}

/** Sourcy / staff tenants are flagged internal: no balance enforcement and no
 *  debit on call refresh. Marked via auth.tenants.is_internal. */
export async function isTenantInternal(tenantId: string): Promise<boolean> {
  const { rows } = await query<{ is_internal: boolean }>(
    `SELECT is_internal FROM auth.tenants WHERE id = $1`,
    [tenantId]
  );
  return rows[0]?.is_internal === true;
}

/** Credit minutes to a tenant. Idempotent by stripe_session_id when provided. */
export async function credit(opts: {
  tenantId: string;
  seconds: number;
  reason: "purchase" | "grant" | "adjustment";
  amountCents?: number;
  stripeSessionId?: string;
}): Promise<{ credited: boolean }> {
  if (opts.stripeSessionId) {
    const ex = await query(
      `SELECT 1 FROM app.minute_ledger WHERE stripe_session_id = $1`,
      [opts.stripeSessionId]
    );
    if ((ex.rowCount ?? 0) > 0) return { credited: false };
  }
  await query(
    `UPDATE auth.tenants SET balance_seconds = balance_seconds + $2 WHERE id = $1`,
    [opts.tenantId, opts.seconds]
  );
  await query(
    `INSERT INTO app.minute_ledger (tenant_id, delta_seconds, reason, amount_cents, stripe_session_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [opts.tenantId, opts.seconds, opts.reason, opts.amountCents ?? null, opts.stripeSessionId ?? null]
  );
  return { credited: true };
}

/** Debit a single call's duration once (idempotent via call_results.billed_seconds). */
export async function debitForCall(opts: {
  tenantId: string;
  callResultId: string;
  seconds: number;
}): Promise<void> {
  // Atomic claim: only the first refresh that sets billed_seconds proceeds.
  const claim = await query(
    `UPDATE app.call_results SET billed_seconds = $2
       WHERE id = $1 AND tenant_id = $3 AND billed_seconds IS NULL`,
    [opts.callResultId, opts.seconds, opts.tenantId]
  );
  if (!claim.rowCount) return;
  await query(
    `UPDATE auth.tenants SET balance_seconds = balance_seconds - $2 WHERE id = $1`,
    [opts.tenantId, opts.seconds]
  );
  await query(
    `INSERT INTO app.minute_ledger (tenant_id, delta_seconds, reason, call_result_id)
     VALUES ($1, $2, 'usage', $3)`,
    [opts.tenantId, -opts.seconds, opts.callResultId]
  );
}
