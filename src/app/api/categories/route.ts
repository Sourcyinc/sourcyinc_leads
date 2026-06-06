import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const runtime = "nodejs";

interface CategoryRow {
  name: string;
  normalized_name: string;
  total_leads: number;
}

/** DFS license categories with at least one lead, for the filter dropdown. */
export async function GET() {
  try {
    const { rows } = await query<CategoryRow>(`
      SELECT category_name AS name,
             category_normalized_name AS normalized_name,
             total_leads::int AS total_leads
        FROM leadgen.v_category_totals
       WHERE total_leads > 0
       ORDER BY category_name ASC
    `);
    return NextResponse.json({ categories: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
