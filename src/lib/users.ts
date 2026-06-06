import bcrypt from "bcryptjs";
import { query } from "./db";

export interface UserRow {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  name: string | null;
  role: string;
  is_active: boolean;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const { rows } = await query<UserRow>(
    `SELECT id::text, tenant_id::text, email, password_hash, name, role, is_active
       FROM auth.users
      WHERE lower(email) = lower($1)
      LIMIT 1`,
    [email]
  );
  return rows[0] ?? null;
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(plain, hash);
}

export async function hashPassword(plain: string): Promise<string> {
  return await bcrypt.hash(plain, 12);
}

export async function markLoginNow(userId: string): Promise<void> {
  await query(
    `UPDATE auth.users SET last_login_at = NOW() WHERE id = $1::bigint`,
    [userId]
  );
}

export async function createUser(input: {
  tenantId: string;
  email: string;
  password: string;
  name?: string;
  role?: string;
}): Promise<UserRow> {
  const password_hash = await hashPassword(input.password);
  const { rows } = await query<UserRow>(
    `INSERT INTO auth.users (tenant_id, email, password_hash, name, role)
     VALUES ($1, $2, $3, $4, COALESCE($5, 'member'))
     RETURNING id::text, tenant_id::text, email, password_hash, name, role, is_active`,
    [input.tenantId, input.email, password_hash, input.name ?? null, input.role ?? null]
  );
  return rows[0];
}
