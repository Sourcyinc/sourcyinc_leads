import { SignJWT, jwtVerify, type JWTPayload } from "jose";

const COOKIE_NAME = "sourcy_auth";

export interface AuthClaims extends JWTPayload {
  sub: string;
  email: string;
  name?: string;
  role: string;
  tenant_id: string;
}

function secret(): Uint8Array {
  const raw = process.env.JWT_SECRET;
  if (!raw || raw.length < 24) {
    throw new Error("JWT_SECRET is missing or too short (need 24+ chars).");
  }
  return new TextEncoder().encode(raw);
}

function ttlSeconds(): number {
  const raw = process.env.JWT_TTL_SECONDS;
  const n = raw ? parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 7 * 24 * 60 * 60;
}

export async function signSession(claims: Omit<AuthClaims, "iat" | "exp">): Promise<string> {
  return await new SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds()}s`)
    .sign(secret());
}

export async function verifySession(token: string): Promise<AuthClaims | null> {
  try {
    const { payload } = await jwtVerify<AuthClaims>(token, secret());
    return payload;
  } catch {
    return null;
  }
}

export const AUTH_COOKIE = COOKIE_NAME;

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ttlSeconds(),
  };
}
