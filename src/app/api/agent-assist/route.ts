import { NextResponse } from "next/server";
import { z } from "zod";
import { generateAgentConfig, suggestField } from "@/lib/openai";

export const runtime = "nodejs";

const Schema = z.object({
  mode: z.enum(["full", "field"]).default("full"),
  brief: z.string().trim().min(3).max(4000).optional(),
  industry: z.string().trim().max(60).optional(),
  field: z.string().trim().max(60).optional(),
  context: z.string().trim().max(4000).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { mode, brief, industry, field, context } = parsed.data;

  try {
    if (mode === "field") {
      if (!field) return NextResponse.json({ error: "field required" }, { status: 400 });
      const text = await suggestField(field, context || "");
      return NextResponse.json({ text });
    }
    if (!brief) return NextResponse.json({ error: "brief required" }, { status: 400 });
    const config = await generateAgentConfig(brief, industry);
    return NextResponse.json({ config });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "AI error";
    return NextResponse.json({ error: `AI: ${msg}` }, { status: 502 });
  }
}
