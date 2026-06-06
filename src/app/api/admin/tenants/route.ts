import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { createUser, findUserByEmail } from "@/lib/users";

export const runtime = "nodejs";

const CreateTenantSchema = z.object({
  tenantName: z.string().trim().min(1).max(120),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8).max(200),
  adminName: z.string().trim().max(120).optional(),
});

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  created_at: string;
  user_count: number;
}

export async function GET() {
  const session = await getSession();
  if (session?.role !== "superadmin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    const { rows } = await query<TenantRow>(
      `SELECT t.id::text AS id, t.name, t.slug, t.status, t.created_at::text AS created_at,
              (SELECT count(*)::int FROM auth.users u WHERE u.tenant_id = t.id) AS user_count
         FROM auth.tenants t
        ORDER BY t.id DESC`
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (session?.role !== "superadmin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = CreateTenantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { tenantName, adminEmail, adminPassword, adminName } = parsed.data;

  if (await findUserByEmail(adminEmail)) {
    return NextResponse.json({ error: "Email already in use" }, { status: 409 });
  }

  try {
    // Unique slug
    const base = slugify(tenantName) || "tenant";
    let slug = base;
    for (let i = 2; ; i++) {
      const ex = await query(`SELECT 1 FROM auth.tenants WHERE slug = $1`, [slug]);
      if (ex.rowCount === 0) break;
      slug = `${base}-${i}`;
    }
    const t = await query<{ id: string }>(
      `INSERT INTO auth.tenants (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
      [tenantName, slug]
    );
    const tenantId = t.rows[0].id;
    const admin = await createUser({
      tenantId,
      email: adminEmail,
      password: adminPassword,
      name: adminName,
      role: "admin",
    });
    return NextResponse.json(
      {
        tenant: { id: tenantId, name: tenantName, slug },
        admin: { id: admin.id, email: admin.email, role: admin.role },
      },
      { status: 201 }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
