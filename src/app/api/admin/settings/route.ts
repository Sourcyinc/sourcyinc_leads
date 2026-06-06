import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getSettings, setSettings } from "@/lib/billing";

export const runtime = "nodejs";

const UpdateSchema = z.object({
  pricePerMinuteCents: z.coerce.number().int().min(1).max(100000).optional(),
  bundleMinutes: z.array(z.coerce.number().int().min(1).max(1000000)).max(12).optional(),
});

async function requireSuperadmin() {
  const session = await getSession();
  return session?.role === "superadmin";
}

export async function GET() {
  if (!(await requireSuperadmin())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    return NextResponse.json(await getSettings());
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!(await requireSuperadmin())) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid settings", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }
  try {
    await setSettings(parsed.data);
    return NextResponse.json(await getSettings());
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
