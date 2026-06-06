import { z } from "zod";

/** A saved audience = a named source + filter combination (app.saved_segments). */
export const SegmentSourceEnum = z.enum(["all", "sunbiz", "dfs"]);

export const CreateSegmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  source: SegmentSourceEnum.default("all"),
  // The dashboard URL filters (search, city, entity_type, has_phone, ...).
  filters: z.record(z.string(), z.string()).default({}),
});

export type CreateSegmentInput = z.infer<typeof CreateSegmentSchema>;

export interface SavedSegment {
  id: string;
  name: string;
  source: string;
  filters: Record<string, string>;
  created_at: string;
}

/** Build the /dashboard query string that reproduces a saved segment. */
export function segmentToQuery(seg: Pick<SavedSegment, "source" | "filters">): string {
  const sp = new URLSearchParams();
  if (seg.source && seg.source !== "all") sp.set("source", seg.source);
  for (const [k, v] of Object.entries(seg.filters || {})) {
    if (v != null && v !== "") sp.set(k, String(v));
  }
  return sp.toString();
}
