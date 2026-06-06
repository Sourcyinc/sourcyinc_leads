import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { parseBuffer, hasParser } from "@/lib/fldbpr/parsers";
import { upsertLicensees } from "@/lib/fldbpr/db";

export const runtime = "nodejs";
export const maxDuration = 300; // up to 5 minutes for large files

const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(req: Request) {
  const session = await getSession();
  if (session?.role !== "superadmin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart body" }, { status: 400 });
  }
  const file = form.get("file");
  const categoryId = String(form.get("categoryId") ?? "");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }
  if (!/^\d+$/.test(categoryId)) {
    return NextResponse.json({ error: "categoryId is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: `File too large (max ${MAX_BYTES / 1024 / 1024} MB)` }, { status: 413 });
  }

  // Resolve the parser
  let parserId: string | null = null;
  try {
    const { rows } = await query<{ parser_id: string | null }>(
      `SELECT parser_id FROM leadgen.fldbpr_categories WHERE id = $1`,
      [categoryId]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    parserId = rows[0].parser_id;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "DB error" }, { status: 500 });
  }
  if (!hasParser(parserId)) {
    return NextResponse.json(
      { error: `No parser implemented for this category yet (parser_id=${parserId ?? "null"}).` },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buffer).digest("hex");

  // Create the import row (status running) so we have a batchId for the upserts.
  let batchId: string;
  try {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO leadgen.fldbpr_imports
         (source_filename, source_checksum, category_id, parser_id, status, imported_by_user_id)
       VALUES ($1, $2, $3, $4, 'running', $5)
       RETURNING id::text AS id`,
      [file.name, checksum, categoryId, parserId, session.sub ?? null]
    );
    batchId = rows[0].id;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "DB error" }, { status: 500 });
  }

  try {
    const parsed = parseBuffer(buffer, parserId as string);
    const { inserted, updated } = await upsertLicensees(parsed.rows, categoryId, batchId);
    const skipped = parsed.totalRows - parsed.rows.length;
    await query(
      `UPDATE leadgen.fldbpr_imports SET
         status = 'completed',
         total_rows_read = $2,
         rows_inserted = $3,
         rows_updated = $4,
         rows_skipped = $5
       WHERE id = $1`,
      [batchId, parsed.totalRows, inserted, updated, skipped]
    );
    return NextResponse.json({
      batchId,
      filename: file.name,
      parserId,
      totalRows: parsed.totalRows,
      inserted,
      updated,
      skipped,
      warnings: parsed.warnings,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Import error";
    await query(
      `UPDATE leadgen.fldbpr_imports SET status = 'failed', error_message = $2 WHERE id = $1`,
      [batchId, msg]
    ).catch(() => {});
    return NextResponse.json({ error: msg, batchId }, { status: 500 });
  }
}
