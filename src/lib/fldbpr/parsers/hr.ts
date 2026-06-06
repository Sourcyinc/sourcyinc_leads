import type { ParseResult } from "./types";

/** Column headers expected from the FLDBPR Hotels & Restaurants (H&R) export. */
const COLS = [
  "License #", "Lic Code", "Description", "Units", "Lic Status", "Sec Status", "Lic Expiry",
  "Owner", "DBA",
  "Location Address", "Loc Address Line 3", "Location City", "Location State", "Location Zip",
  "Location County", "Location Phone",
  "Main Routing", "Main Address", "Main City", "Main State", "Main Zip", "Main Phone",
  "Mail Routing", "Mail Address", "Mail City", "Mail State", "Mail Zip", "Mail Phone",
  "Main Email", "Mailing Email", "Location Email",
] as const;

function s(v: unknown): string | null {
  if (v == null) return null;
  const t = String(v).trim();
  return t.length ? t : null;
}
function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}
function dt(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Parse Hotels & Restaurants rows. Input = array-of-arrays where rows[0] is header. */
export function parseHrRows(rows: unknown[][]): ParseResult {
  const warnings: string[] = [];
  const headers = ((rows[0] ?? []) as unknown[]).map((h) => (h == null ? "" : String(h).trim()));
  const idx: Record<string, number> = {};
  for (const col of COLS) {
    const i = headers.indexOf(col);
    if (i < 0) warnings.push(`Missing column: ${col}`);
    idx[col] = i;
  }
  const get = (row: unknown[], col: string) => {
    const i = idx[col];
    return i >= 0 ? row[i] : null;
  };

  const dataRows = rows.slice(1).filter((r) => r.some((v) => v != null && v !== ""));
  const out = dataRows
    .map((r) => ({
      license_number: s(get(r, "License #")) ?? "",
      lic_code: s(get(r, "Lic Code")),
      description: s(get(r, "Description")),
      units: num(get(r, "Units")),
      lic_status: s(get(r, "Lic Status")),
      sec_status: s(get(r, "Sec Status")),
      lic_expiry: dt(get(r, "Lic Expiry")),
      owner_name: s(get(r, "Owner")),
      dba_name: s(get(r, "DBA")),
      location_address: s(get(r, "Location Address")),
      location_address_line3: s(get(r, "Loc Address Line 3")),
      location_city: s(get(r, "Location City")),
      location_state: s(get(r, "Location State")),
      location_zip: s(get(r, "Location Zip")),
      location_county: s(get(r, "Location County")),
      location_phone: s(get(r, "Location Phone")),
      location_email: s(get(r, "Location Email")),
      main_routing: s(get(r, "Main Routing")),
      main_address: s(get(r, "Main Address")),
      main_city: s(get(r, "Main City")),
      main_state: s(get(r, "Main State")),
      main_zip: s(get(r, "Main Zip")),
      main_phone: s(get(r, "Main Phone")),
      main_email: s(get(r, "Main Email")),
      mail_routing: s(get(r, "Mail Routing")),
      mail_address: s(get(r, "Mail Address")),
      mail_city: s(get(r, "Mail City")),
      mail_state: s(get(r, "Mail State")),
      mail_zip: s(get(r, "Mail Zip")),
      mail_phone: s(get(r, "Mail Phone")),
      mailing_email: s(get(r, "Mailing Email")),
    }))
    .filter((r) => r.license_number);

  const skipped = dataRows.length - out.length;
  if (skipped > 0) warnings.push(`${skipped} row(s) skipped (missing License #)`);
  return { rows: out, warnings, totalRows: dataRows.length };
}
