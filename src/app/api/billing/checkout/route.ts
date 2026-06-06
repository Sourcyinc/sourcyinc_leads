import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/billing";
import { createCheckoutSession } from "@/lib/stripe";

export const runtime = "nodejs";

const Schema = z.object({
  minutes: z.coerce.number().int().min(1).max(1000000),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid minutes" }, { status: 400 });
  }
  const { minutes } = parsed.data;

  try {
    const { pricePerMinuteCents } = await getSettings();
    const origin =
      req.headers.get("origin") ||
      new URL(req.url).origin ||
      "http://localhost:3001";
    const checkout = await createCheckoutSession({
      minutes,
      unitAmountCents: pricePerMinuteCents,
      tenantId: session.tenant_id,
      origin,
    });
    if (!checkout.url) {
      return NextResponse.json({ error: "Stripe did not return a URL" }, { status: 502 });
    }
    return NextResponse.json({ url: checkout.url });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Stripe error";
    return NextResponse.json({ error: `Stripe: ${msg}` }, { status: 502 });
  }
}
