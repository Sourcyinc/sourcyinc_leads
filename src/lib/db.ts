import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

function buildPool(): Pool {
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5432;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASS;
  const database = process.env.DB_NAME;
  const useSsl = (process.env.DB_SSL ?? "true").toLowerCase() !== "false";

  if (!host || !user || !password || !database) {
    throw new Error(
      "Missing Postgres env vars (DB_HOST, DB_USER, DB_PASS, DB_NAME)."
    );
  }

  const p = new Pool({
    host,
    port,
    user,
    password,
    database,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    // OS-level TCP keepalive so dead connections (Aurora idle close, WSL/network
    // hiccups) are detected and evicted instead of returned to the caller.
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  // Surface pool-level errors instead of crashing or silently dropping queries.
  p.on("error", (err) => {
    console.error("[pg pool] idle client error:", err.message);
  });
  return p;
}

export const pool: Pool =
  global.__pgPool ?? (global.__pgPool = buildPool());

export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<{ rows: T[]; rowCount: number }> {
  const result = await pool.query(text, params as never);
  return { rows: result.rows as T[], rowCount: result.rowCount ?? 0 };
}
