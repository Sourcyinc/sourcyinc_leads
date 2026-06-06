import { query } from "@/lib/db";

/**
 * Overview metrics. Designed to stay cheap on prod:
 *  - sunbiz.companies has millions of rows → use pg_class.reltuples estimate (instant).
 *  - leadgen (DFS) is small → exact counts / GROUP BY are fine.
 */

export interface CategoryTotal {
  category_name: string;
  total_leads: number;
}

export interface RecentImport {
  id: string;
  source_filename: string;
  category_name: string | null;
  total_rows_read: number;
  rows_inserted: number;
  status: string;
  imported_at: string;
}

export interface Overview {
  sunbizEstimate: number; // approximate (≈)
  dfsTotal: number; // exact
  fldbprTotal: number; // exact
  categoryCount: number;
  categories: CategoryTotal[];
  fldbprCategories: CategoryTotal[];
  dfsContact: { total: number; withEmail: number; withPhone: number };
  recentImports: RecentImport[];
  error?: string;
}

export async function getOverview(): Promise<Overview> {
  const empty: Overview = {
    sunbizEstimate: 0,
    dfsTotal: 0,
    fldbprTotal: 0,
    categoryCount: 0,
    categories: [],
    fldbprCategories: [],
    dfsContact: { total: 0, withEmail: 0, withPhone: 0 },
    recentImports: [],
  };

  try {
    const [est, dfs, cats, contact, imports, fldbpr, fldbprCats] = await Promise.all([
      query<{ est: string }>(
        `SELECT GREATEST(reltuples, 0)::bigint AS est
           FROM pg_class WHERE oid = 'sunbiz.companies'::regclass`
      ),
      query<{ n: number }>(`SELECT count(*)::int AS n FROM leadgen.licensee_leads`),
      query<CategoryTotal>(
        `SELECT category_name, total_leads::int AS total_leads
           FROM leadgen.v_category_totals
          WHERE total_leads > 0
          ORDER BY total_leads DESC`
      ),
      query<{ total: number; with_email: number; with_phone: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE email IS NOT NULL AND email <> '')::int AS with_email,
                count(*) FILTER (WHERE business_phone IS NOT NULL AND business_phone <> '')::int AS with_phone
           FROM leadgen.licensee_leads`
      ),
      query<RecentImport>(
        `SELECT id::text AS id, source_filename, category_name,
                total_rows_read, rows_inserted, status, imported_at::text AS imported_at
           FROM leadgen.v_batch_summary
          ORDER BY imported_at DESC
          LIMIT 8`
      ),
      query<{ n: number }>(`SELECT count(*)::int AS n FROM leadgen.fldbpr_licensees`),
      query<CategoryTotal>(
        `SELECT c.name AS category_name,
                count(l.id)::int AS total_leads
           FROM leadgen.fldbpr_categories c
           JOIN leadgen.fldbpr_licensees l ON l.category_id = c.id
          GROUP BY c.id, c.name
          ORDER BY total_leads DESC`
      ),
    ]);

    const c = contact.rows[0] ?? { total: 0, with_email: 0, with_phone: 0 };
    return {
      sunbizEstimate: Number(est.rows[0]?.est ?? 0),
      dfsTotal: dfs.rows[0]?.n ?? 0,
      fldbprTotal: fldbpr.rows[0]?.n ?? 0,
      categoryCount: cats.rows.length,
      categories: cats.rows,
      fldbprCategories: fldbprCats.rows,
      dfsContact: { total: c.total, withEmail: c.with_email, withPhone: c.with_phone },
      recentImports: imports.rows,
    };
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : "Failed to load overview" };
  }
}
