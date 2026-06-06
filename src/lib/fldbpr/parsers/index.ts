import * as XLSX from "xlsx";
import { parseHrRows } from "./hr";
import type { ParseResult } from "./types";

/** Registry of parser ids → row-mapping function. Each FLDBPR category in the DB
 *  points to one of these via `parser_id`. */
const PARSERS: Record<string, (rows: unknown[][]) => ParseResult> = {
  hr_v1: parseHrRows,
};

/** Read first sheet of an xlsx/xls/csv file into array-of-arrays. */
export function loadSheet(buffer: Buffer | ArrayBuffer): unknown[][] {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error("Workbook has no sheets.");
  const ws = wb.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: null,
    raw: true,
  }) as unknown[][];
}

/** Parse a file buffer with the parser id stored in the FLDBPR category row. */
export function parseBuffer(buffer: Buffer | ArrayBuffer, parserId: string): ParseResult {
  const fn = PARSERS[parserId];
  if (!fn) throw new Error(`Unknown parser: ${parserId}`);
  const rows = loadSheet(buffer);
  return fn(rows);
}

export function hasParser(parserId: string | null | undefined): boolean {
  return !!(parserId && parserId in PARSERS);
}
