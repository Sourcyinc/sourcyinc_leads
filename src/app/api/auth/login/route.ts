import { NextResponse } from "next/server";
import { z } from "zod";
import { findUserByEmail, verifyPassword, markLoginNow } from "@/lib/users";
import { signSession, AUTH_COOKIE, cookieOptions } from "@/lib/auth";

export const runtime = "nodejs";

const BodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 400 });
  }

  const { email, password } = parsed.data;
  const user = await findUserByEmail(email);
  if (!user || !user.is_active) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const token = await signSession({
    sub: user.id,
    email: user.email,
    name: user.name ?? undefined,
    role: user.role,
    tenant_id: user.tenant_id,
  });

  await markLoginNow(user.id).catch(() => undefined);

  const res = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  });
  res.cookies.set(AUTH_COOKIE, token, cookieOptions());
  return res;
}
