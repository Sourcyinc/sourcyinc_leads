import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { createUser, findUserByEmail } from "@/lib/users";

export const runtime = "nodejs";

const CreateUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(120).optional(),
  role: z.enum(["admin", "member"]).default("member"),
});

interface TeamUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

function canManage(role?: string): boolean {
  return role === "admin" || role === "superadmin";
}

export async function GET() {
  const session = await getSession();
  if (!session?.tenant_id || !canManage(session.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    const { rows } = await query<TeamUser>(
      `SELECT id::text AS id, email, name, role, is_active, created_at::text AS created_at
         FROM auth.users WHERE tenant_id = $1 ORDER BY id ASC`,
      [session.tenant_id]
    );
    return NextResponse.json({ items: rows });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.tenant_id || !canManage(session.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { email, password, name, role } = parsed.data;

  if (await findUserByEmail(email)) {
    return NextResponse.json({ error: "Email already in use" }, { status: 409 });
  }

  try {
    const user = await createUser({
      tenantId: session.tenant_id,
      email,
      password,
      name,
      role,
    });
    return NextResponse.json(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      { status: 201 }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
