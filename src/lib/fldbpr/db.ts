import { query } from "@/lib/db";
import type { LicenseeRow } from "./parsers/types";

const INSERT_COLS = [
  "category_id", "source_batch_id", "latest_batch_id", "license_number",
  "lic_code", "description", "units", "lic_status", "sec_status", "lic_expiry",
  "owner_name", "dba_name",
  "location_address", "location_address_line3", "location_city", "location_state",
  "location_zip", "location_county", "location_phone", "location_email",
  "main_routing", "main_address", "main_city", "main_state", "main_zip",
  "main_phone", "main_email",
  "mail_routing", "mail_address", "mail_city", "mail_state", "mail_zip",
  "mail_phone", "mailing_email",
];

const UPSERT_SET = [
  "latest_batch_id", "lic_code", "description", "units", "lic_status", "sec_status",
  "lic_expiry", "owner_name", "dba_name",
  "location_address", "location_address_line3", "location_city", "location_state",
  "location_zip", "location_county", "location_phone", "location_email",
  "main_routing", "main_address", "main_city", "main_state", "main_zip",
  "main_phone", "main_email",
  "mail_routing", "mail_address", "mail_city", "mail_state", "mail_zip",
  "mail_phone", "mailing_email",
];

/** Upsert one row, returning whether it was inserted (true) or updated (false).
 *  Uses Postgres `xmax = 0` idiom: xmax is 0 only for newly-inserted tuples. */
async function upsertOne(
  row: LicenseeRow,
  categoryId: string,
  batchId: string
): Promise<boolean> {
  const params: unknown[] = [
    categoryId, batchId, batchId, row.license_number,
    row.lic_code, row.description, row.units, row.lic_status, row.sec_status, row.lic_expiry,
    row.owner_name, row.dba_name,
    row.location_address, row.location_address_line3, row.location_city, row.location_state,
    row.location_zip, row.location_county, row.location_phone, row.location_email,
    row.main_routing, row.main_address, row.main_city, row.main_state, row.main_zip,
    row.main_phone, row.main_email,
    row.mail_routing, row.mail_address, row.mail_city, row.mail_state, row.mail_zip,
    row.mail_phone, row.mailing_email,
  ];
  const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
  const setClause = UPSERT_SET.map((c) => `${c} = EXCLUDED.${c}`).join(", ");
  const sql = `
    INSERT INTO leadgen.fldbpr_licensees (${INSERT_COLS.join(", ")})
    VALUES (${placeholders})
    ON CONFLICT (license_number, category_id) DO UPDATE SET
      ${setClause},
      last_seen_at = now(),
      updated_at = now()
    RETURNING (xmax = 0) AS inserted
  `;
  const { rows } = await query<{ inserted: boolean }>(sql, params);
  return rows[0]?.inserted === true;
}

export async function upsertLicensees(
  rows: LicenseeRow[],
  categoryId: string,
  batchId: string
): Promise<{ inserted: number; updated: number }> {
  let inserted = 0;
  let updated = 0;
  for (const row of rows) {
    const wasInserted = await upsertOne(row, categoryId, batchId);
    if (wasInserted) inserted++;
    else updated++;
  }
  return { inserted, updated };
}
