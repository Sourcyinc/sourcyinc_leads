import { z } from "zod";

/**
 * Multi-source leads listing.
 *
 * Two physical sources live in the same Aurora DB:
 *   - sunbiz.companies        → "Companies (Sunbiz)"
 *   - leadgen.v_leads_full    → "Licensed Professionals (DFS)"
 *
 * They have different columns, so each source SELECTs into one shared
 * normalized shape (NormalizedLead). The dashboard exposes three views:
 *   source=sunbiz  → only companies
 *   source=dfs     → only licensed professionals
 *   source=all     → combined ("all in one"): DFS first, then Sunbiz,
 *                    paginated sequentially (always on each table's PK).
 */

export const SOURCES = ["all", "sunbiz", "dfs", "fldbpr"] as const;
export type Source = (typeof SOURCES)[number];

/**
 * Filters available to the leads listing. Empty/undefined values are ignored.
 * `city`/`state`/`zip` are common to both sources; the rest are source-specific.
 */
export const FiltersSchema = z.object({
  source: z.enum(SOURCES).default("all"),
  search: z.string().trim().min(1).optional(),

  // Common (mapped to each source's own columns)
  city: z.string().trim().min(1).optional(),
  state: z.string().trim().min(1).max(2).optional(),
  zip: z.string().trim().min(1).optional(),
  has_phone: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => (typeof v === "boolean" ? v : v === "true"))
    .optional(),
  has_email: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => (typeof v === "boolean" ? v : v === "true"))
    .optional(),

  // Sunbiz-specific
  entity_type: z.string().trim().min(1).optional(),
  status: z.string().trim().min(1).max(2).optional(),
  industry: z.string().trim().min(1).optional(),
  source_year: z.coerce.number().int().min(1900).max(2100).optional(),
  filing_date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  filing_date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),

  // DFS-specific
  category: z.string().trim().min(1).optional(), // normalized_name
  county: z.string().trim().min(1).optional(),

  // FLDBPR-specific
  lic_status: z.string().trim().min(1).optional(), // e.g. Current, Expired
});

export type Filters = z.infer<typeof FiltersSchema>;

export const ListQuerySchema = FiltersSchema.extend({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type ListQuery = z.infer<typeof ListQuerySchema>;

/** One row, normalized across both sources. Source-specific fields are null
 *  when they don't apply. `lead_uid` is globally unique; `native_id` is the
 *  source's own key (document_number for sunbiz, id for dfs). */
export interface NormalizedLead {
  source: "sunbiz" | "dfs" | "fldbpr";
  lead_uid: string;
  native_id: string;
  name: string;
  segment: string | null; // industry (sunbiz) | license category (dfs)
  entity_type: string | null;
  status: string | null;
  filing_date: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  county: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  naics_code: string | null;
  license_number: string | null;
  npn_number: string | null;
  source_file: string | null;
  source_year: number | null;
}

// ----------------------------------------------------------------------------
// Opaque cursor (base64url JSON). Hides the source/native-id split from the UI.
// ----------------------------------------------------------------------------

export type CursorToken = { s: "sunbiz" | "dfs" | "fldbpr"; i: string | null };

export function encodeCursor(s: "sunbiz" | "dfs" | "fldbpr", i: string | null): string {
  return Buffer.from(JSON.stringify({ s, i })).toString("base64url");
}

export function decodeCursor(token: string | undefined | null): CursorToken | null {
  if (!token) return null;
  try {
    const obj = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    if (obj && (obj.s === "sunbiz" || obj.s === "dfs")) {
      return { s: obj.s, i: typeof obj.i === "string" ? obj.i : null };
    }
  } catch {
    /* fall through */
  }
  return null;
}

// ----------------------------------------------------------------------------
// Per-source SQL builders. Each returns the normalized column set, keyset on
// its own PK, ordered ASC, fetching limit+1 rows to detect "has more".
// ----------------------------------------------------------------------------

const SUNBIZ_SELECT = `
  SELECT
    'sunbiz'::text                      AS source,
    'sunbiz:' || document_number        AS lead_uid,
    document_number                     AS native_id,
    company_name                        AS name,
    industry                            AS segment,
    entity_type,
    status,
    filing_date::text                   AS filing_date,
    principal_address                   AS address,
    principal_city                      AS city,
    principal_state                     AS state,
    principal_zip                       AS zip,
    NULL::text                          AS county,
    phone,
    email,
    website,
    naics_code,
    NULL::text                          AS license_number,
    NULL::text                          AS npn_number,
    source_file,
    source_year
  FROM sunbiz.companies`;

const FLDBPR_SELECT = `
  SELECT
    'fldbpr'::text                                          AS source,
    'fldbpr:' || l.id::text                                 AS lead_uid,
    l.id::text                                              AS native_id,
    COALESCE(l.dba_name, l.owner_name)                      AS name,
    l.description                                           AS segment,
    NULL::text                                              AS entity_type,
    l.lic_status                                            AS status,
    NULL::text                                              AS filing_date,
    l.location_address                                      AS address,
    l.location_city                                         AS city,
    l.location_state                                        AS state,
    l.location_zip                                          AS zip,
    l.location_county                                       AS county,
    COALESCE(l.location_phone, l.main_phone)                AS phone,
    COALESCE(l.location_email, l.main_email, l.mailing_email) AS email,
    NULL::text                                              AS website,
    NULL::text                                              AS naics_code,
    l.license_number,
    NULL::text                                              AS npn_number,
    NULL::text                                              AS source_file,
    NULL::smallint                                          AS source_year
  FROM leadgen.v_fldbpr_full l`;

const DFS_SELECT = `
  SELECT
    'dfs'::text                         AS source,
    'dfs:' || l.id::text                AS lead_uid,
    l.id::text                          AS native_id,
    l.license_name                      AS name,
    l.category_name                     AS segment,
    NULL::text                          AS entity_type,
    NULL::text                          AS status,
    NULL::text                          AS filing_date,
    l.business_address                  AS address,
    l.business_city                     AS city,
    l.state_code                        AS state,
    l.zip_code                          AS zip,
    l.business_county                   AS county,
    l.business_phone                    AS phone,
    l.email,
    NULL::text                          AS website,
    NULL::text                          AS naics_code,
    l.license_number,
    l.npn_number,
    NULL::text                          AS source_file,
    NULL::smallint                      AS source_year
  FROM leadgen.v_leads_full l`;

export function buildSunbizSql(
  f: Filters,
  cursor: string | null,
  limit: number
): { sql: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (f.search) where.push(`company_name ILIKE ${p("%" + f.search + "%")}`);
  if (f.city) where.push(`upper(principal_city) = upper(${p(f.city)})`);
  if (f.state) where.push(`upper(principal_state) = upper(${p(f.state)})`);
  if (f.zip) where.push(`principal_zip = ${p(f.zip)}`);
  if (f.entity_type) where.push(`entity_type = ${p(f.entity_type)}`);
  if (f.status) where.push(`status = ${p(f.status)}`);
  if (f.industry) where.push(`industry = ${p(f.industry)}`);
  if (f.source_year !== undefined) where.push(`source_year = ${p(f.source_year)}`);
  if (f.filing_date_from) where.push(`filing_date >= ${p(f.filing_date_from)}::date`);
  if (f.filing_date_to) where.push(`filing_date <= ${p(f.filing_date_to)}::date`);
  if (f.has_phone === true) where.push(`phone IS NOT NULL`);
  if (f.has_phone === false) where.push(`phone IS NULL`);
  if (f.has_email === true) where.push(`email IS NOT NULL`);
  if (f.has_email === false) where.push(`email IS NULL`);
  if (cursor) where.push(`document_number > ${p(cursor)}`);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `${SUNBIZ_SELECT} ${whereSql} ORDER BY document_number ASC LIMIT ${limit + 1}`;
  return { sql, params };
}

export function buildDfsSql(
  f: Filters,
  cursor: string | null,
  limit: number
): { sql: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (f.search) where.push(`l.license_name ILIKE ${p("%" + f.search + "%")}`);
  if (f.city) where.push(`upper(l.business_city) = upper(${p(f.city)})`);
  if (f.state) where.push(`upper(l.state_code) = upper(${p(f.state)})`);
  if (f.zip) where.push(`l.zip_code = ${p(f.zip)}`);
  if (f.category) where.push(`l.category_normalized_name = lower(${p(f.category)})`);
  if (f.county) where.push(`upper(l.business_county) = upper(${p(f.county)})`);
  if (f.has_phone === true) where.push(`l.business_phone IS NOT NULL`);
  if (f.has_phone === false) where.push(`l.business_phone IS NULL`);
  if (f.has_email === true) where.push(`l.email IS NOT NULL`);
  if (f.has_email === false) where.push(`l.email IS NULL`);
  if (cursor) where.push(`l.id > ${p(cursor)}::bigint`);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `${DFS_SELECT} ${whereSql} ORDER BY l.id ASC LIMIT ${limit + 1}`;
  return { sql, params };
}

export function buildFldbprSql(
  f: Filters,
  cursor: string | null,
  limit: number
): { sql: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (f.search)
    where.push(
      `(COALESCE(l.dba_name, l.owner_name) ILIKE ${p("%" + f.search + "%")} OR l.license_number ILIKE ${p("%" + f.search + "%")})`
    );
  if (f.city) where.push(`upper(l.location_city) = upper(${p(f.city)})`);
  if (f.state) where.push(`upper(l.location_state) = upper(${p(f.state)})`);
  if (f.zip) where.push(`l.location_zip = ${p(f.zip)}`);
  if (f.category) where.push(`l.category_normalized_name = lower(${p(f.category)})`);
  if (f.county) where.push(`upper(l.location_county) = upper(${p(f.county)})`);
  if (f.lic_status) where.push(`l.lic_status = ${p(f.lic_status)}`);
  if (f.has_phone === true) where.push(`(l.location_phone IS NOT NULL OR l.main_phone IS NOT NULL)`);
  if (f.has_phone === false) where.push(`(l.location_phone IS NULL AND l.main_phone IS NULL)`);
  if (f.has_email === true)
    where.push(`(l.location_email IS NOT NULL OR l.main_email IS NOT NULL OR l.mailing_email IS NOT NULL)`);
  if (f.has_email === false)
    where.push(`(l.location_email IS NULL AND l.main_email IS NULL AND l.mailing_email IS NULL)`);
  if (cursor) where.push(`l.id > ${p(cursor)}::bigint`);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `${FLDBPR_SELECT} ${whereSql} ORDER BY l.id ASC LIMIT ${limit + 1}`;
  return { sql, params };
}
