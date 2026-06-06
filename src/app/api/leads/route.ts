import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  buildSunbizSql,
  buildDfsSql,
  buildFldbprSql,
  ListQuerySchema,
  decodeCursor,
  encodeCursor,
  type NormalizedLead,
  type Filters,
} from "@/lib/query";

export const runtime = "nodejs";

type SourceKey = "sunbiz" | "dfs" | "fldbpr";

async function run(sql: string, params: unknown[]): Promise<NormalizedLead[]> {
  return (await query<NormalizedLead>(sql, params)).rows;
}

const BUILDERS = {
  sunbiz: buildSunbizSql,
  dfs: buildDfsSql,
  fldbpr: buildFldbprSql,
} as const;

/** Single-source page: keyset on that source's PK, fetch limit+1 to detect more. */
async function pageSingle(
  source: SourceKey,
  filters: Filters,
  cursorId: string | null,
  limit: number
): Promise<{ items: NormalizedLead[]; cursor: string | null; hasMore: boolean }> {
  const { sql, params } = BUILDERS[source](filters, cursorId, limit);
  const rows = await run(sql, params);
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const cursor =
    hasMore && items.length
      ? encodeCursor(source, items[items.length - 1].native_id)
      : null;
  return { items, cursor, hasMore };
}

/** Combined cascade: DFS → FLDBPR → Sunbiz (small/rich sources first). The cursor
 *  token names the current phase + native id within that source. */
async function pageCombined(
  filters: Filters,
  phase: SourceKey,
  cursorId: string | null,
  limit: number
): Promise<{ items: NormalizedLead[]; cursor: string | null; hasMore: boolean }> {
  const order: SourceKey[] = ["dfs", "fldbpr", "sunbiz"];
  const startIdx = order.indexOf(phase);
  const items: NormalizedLead[] = [];

  for (let i = startIdx; i < order.length; i++) {
    const src = order[i];
    const cur = i === startIdx ? cursorId : null;
    const need = limit - items.length;
    const { sql, params } = BUILDERS[src](filters, cur, need);
    const rows = await run(sql, params);
    const hasMoreHere = rows.length > need;
    const slice = hasMoreHere ? rows.slice(0, need) : rows;
    items.push(...slice);
    if (hasMoreHere) {
      return {
        items,
        cursor: encodeCursor(src, slice[slice.length - 1].native_id),
        hasMore: true,
      };
    }
    if (items.length >= limit) {
      // Page is full and current source is exhausted — point to start of next source.
      const next = order[i + 1];
      if (!next) return { items, cursor: null, hasMore: false };
      // Probe next to know if there's any data at all.
      const { sql: s2, params: p2 } = BUILDERS[next](filters, null, 1);
      const probe = await run(s2, p2);
      return {
        items,
        cursor: probe.length ? encodeCursor(next, null) : null,
        hasMore: probe.length > 0,
      };
    }
    // Else: items < limit, source exhausted with no more here, move to next source.
  }
  return { items, cursor: null, hasMore: false };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = Object.fromEntries(url.searchParams.entries());

  const parsed = ListQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid filters", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { source, cursor: rawCursor, limit } = parsed.data;
  const filters = parsed.data as Filters;
  const tok = decodeCursor(rawCursor);

  try {
    if (source === "sunbiz" || source === "dfs" || source === "fldbpr") {
      const cursorId = tok?.s === source ? tok.i : null;
      const res = await pageSingle(source, filters, cursorId, limit);
      return NextResponse.json(res);
    }

    // Combined view.
    const phase: SourceKey = (tok?.s as SourceKey) ?? "dfs";
    const cursorId = tok?.s === phase ? tok.i : null;
    const res = await pageCombined(filters, phase, cursorId, limit);
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
