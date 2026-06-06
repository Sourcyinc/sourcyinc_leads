/**
 * Create or update an admin user in auth.users.
 *
 * Usage:
 *   npm run create-admin
 *
 * Reads DB_HOST / DB_PORT / DB_USER / DB_PASS / DB_NAME / DB_SSL from
 * .env.local (auto-loaded). Prompts for email + password + optional name
 * via the terminal. Idempotent: upserts on email.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import { Client } from "pg";

function loadDotEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      const content = readFileSync(join(process.cwd(), file), "utf-8");
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i);
        if (!m) continue;
        let value = m[2].trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (process.env[m[1]] === undefined) process.env[m[1]] = value;
      }
    } catch {
      // file not present — skip
    }
  }
}

async function main() {
  loadDotEnv();

  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5432;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASS;
  const database = process.env.DB_NAME;
  const useSsl = (process.env.DB_SSL ?? "true").toLowerCase() !== "false";

  if (!host || !user || !password || !database) {
    console.error(
      "Missing DB_* env vars. Copy .env.example to .env.local and fill it in."
    );
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  const email = (await rl.question("Admin email: ")).trim();
  const pwd1 = (await rl.question("Password (visible while typing): ")).trim();
  const pwd2 = (await rl.question("Confirm password: ")).trim();
  const name = (await rl.question("Name (optional): ")).trim();
  rl.close();

  if (!email || !email.includes("@")) {
    console.error("Invalid email.");
    process.exit(1);
  }
  if (pwd1.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }
  if (pwd1 !== pwd2) {
    console.error("Passwords do not match.");
    process.exit(1);
  }

  const hash = await bcrypt.hash(pwd1, 12);

  const client = new Client({
    host,
    port,
    user,
    password,
    database,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await client.connect();
    // Ensure the bootstrap "Sourcy" tenant exists, then upsert a super-admin in it.
    await client.query(
      `INSERT INTO auth.tenants (name, slug) VALUES ('Sourcy', 'sourcy')
       ON CONFLICT (slug) DO NOTHING`
    );
    const tenant = await client.query(
      `SELECT id FROM auth.tenants WHERE slug = 'sourcy'`
    );
    const tenantId = tenant.rows[0].id;
    const result = await client.query(
      `INSERT INTO auth.users (tenant_id, email, password_hash, name, role)
       VALUES ($1, $2, $3, $4, 'superadmin')
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             name = COALESCE(EXCLUDED.name, auth.users.name),
             role = 'superadmin',
             is_active = TRUE
       RETURNING id, email, role, created_at`,
      [tenantId, email, hash, name || null]
    );
    console.log("\nAdmin user ready:");
    console.log(result.rows[0]);
  } catch (e) {
    console.error("Failed to create admin:", e instanceof Error ? e.message : e);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
