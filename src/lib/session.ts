import { cookies } from "next/headers";
import { AUTH_COOKIE, verifySession, type AuthClaims } from "@/lib/auth";

/** Read + verify the current session inside server routes/components. */
export async function getSession(): Promise<AuthClaims | null> {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  return token ? await verifySession(token) : null;
}

/** The current tenant id, or null if unauthenticated. Routes are already
 *  gated by middleware, so this is normally non-null inside protected routes. */
export async function getTenantId(): Promise<string | null> {
  return (await getSession())?.tenant_id ?? null;
}
