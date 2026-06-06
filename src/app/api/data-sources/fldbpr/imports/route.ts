import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

interface ImportRow {
  id: string;
  source_filename: string;
  category_id: string;
  category_name: string;
  parser_id: string | null;
  status: string;
  total_rows_read: number;
  rows_inserted: number;
  rows_updated: number;
  rows_skipped: number;
  error_message: string | null;
  imported_at: string;
}

export async function GET() {
  const s = await getSession();
  if (s?.role !== "superadmin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    const { rows } = await query<ImportRow>(
      `SELECT i.id::text AS id, i.source_filename, i.category_id::text AS category_id,
              c.name AS category_name, i.parser_id, i.status,
              i.total_rows_read, i.rows_inserted, i.rows_updated, i.rows_skipped,
              i.error_message, i.imported_at::text AS imported_at
         FROM leadgen.fldbpr_imports i
         JOIN leadgen.fldbpr_categories c ON c.id = i.category_id
        ORDER BY i.imported_at DESC, i.id DESC
        LIMIT 50`
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
