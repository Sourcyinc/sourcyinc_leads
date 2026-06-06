import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { credit } from "@/lib/billing";
import { retrieveSession } from "@/lib/stripe";

export const runtime = "nodejs";

const Schema = z.object({ sessionId: z.string().trim().min(1).max(200) });

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.tenant_id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }

  try {
    const s = await retrieveSession(parsed.data.sessionId);
    if (s.metadata?.tenant_id !== session.tenant_id) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    if (s.payment_status !== "paid") {
      return NextResponse.json({ credited: false, status: s.payment_status });
    }
    const minutes = parseInt(s.metadata?.minutes ?? "0", 10);
    if (!minutes || minutes <= 0) {
      return NextResponse.json({ credited: false, error: "no minutes in session" });
    }
    const r = await credit({
      tenantId: session.tenant_id,
      seconds: minutes * 60,
      reason: "purchase",
      amountCents: s.amount_total ?? undefined,
      stripeSessionId: s.id,
    });
    return NextResponse.json({ credited: r.credited, minutes });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Stripe error";
    return NextResponse.json({ error: `Stripe: ${msg}` }, { status: 502 });
  }
}
