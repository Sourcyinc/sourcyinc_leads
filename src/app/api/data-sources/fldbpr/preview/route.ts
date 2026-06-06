import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { parseBuffer, hasParser } from "@/lib/fldbpr/parsers";

export const runtime = "nodejs";

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const PREVIEW_ROWS = 50;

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

  // Resolve the parser for this category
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
      { error: `No parser implemented for this category yet (parser_id=${parserId ?? "null"}). Contact the platform admin.` },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = parseBuffer(buffer, parserId as string);
    return NextResponse.json({
      filename: file.name,
      parserId,
      totalRows: result.totalRows,
      mappedRows: result.rows.length,
      warnings: result.warnings,
      preview: result.rows.slice(0, PREVIEW_ROWS),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Parse error" },
      { status: 400 }
    );
  }
}
