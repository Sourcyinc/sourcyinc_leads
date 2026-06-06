import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

interface CategoryRow {
  id: string;
  name: string;
  normalized_name: string;
  parser_id: string | null;
  created_at: string;
  licensee_count: number;
}

async function requireSuperadmin() {
  const s = await getSession();
  return s?.role === "superadmin";
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

export async function GET() {
  // Any authenticated user can read the category list (used by Leads filters).
  // Middleware already enforces auth on /api/*.
  try {
    const { rows } = await query<CategoryRow>(
      `SELECT c.id::text AS id, c.name, c.normalized_name, c.parser_id,
              c.created_at::text AS created_at,
              (SELECT count(*)::int FROM leadgen.fldbpr_licensees l WHERE l.category_id = c.id) AS licensee_count
         FROM leadgen.fldbpr_categories c
        ORDER BY c.name ASC`
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export async function POST(req: Request) {
  if (!(await requireSuperadmin())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid name" }, { status: 400 });
  }
  const { name } = parsed.data;
  const base = slugify(name) || "category";
  let slug = base;
  for (let i = 2; ; i++) {
    const ex = await query(
      `SELECT 1 FROM leadgen.fldbpr_categories WHERE normalized_name = $1`,
      [slug]
    );
    if (ex.rowCount === 0) break;
    slug = `${base}_${i}`;
  }
  try {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO leadgen.fldbpr_categories (name, normalized_name)
       VALUES ($1, $2)
       RETURNING id::text AS id`,
      [name, slug]
    );
    return NextResponse.json(
      { id: rows[0].id, name, normalized_name: slug, parser_id: null },
      { status: 201 }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
