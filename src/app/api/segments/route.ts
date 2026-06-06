import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession, getTenantId } from "@/lib/session";
import { CreateSegmentSchema, type SavedSegment } from "@/lib/segments";

export const runtime = "nodejs";

export async function GET() {
  const tenantId = await getTenantId();
  if (!tenantId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { rows } = await query<SavedSegment>(
      `SELECT id::text AS id, name, source, filters, created_at::text AS created_at
         FROM app.saved_segments
        WHERE tenant_id = $1
        ORDER BY created_at DESC, id DESC`,
      [tenantId]
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CreateSegmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid segment", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { name, source, filters } = parsed.data;
  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { rows } = await query<SavedSegment>(
      `INSERT INTO app.saved_segments (tenant_id, name, source, filters, created_by_id)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING id::text AS id, name, source, filters, created_at::text AS created_at`,
      [session.tenant_id, name, source, JSON.stringify(filters), session.sub]
    );
    return NextResponse.json(rows[0], { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
