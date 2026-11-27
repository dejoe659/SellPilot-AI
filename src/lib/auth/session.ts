import { cache } from "react";
import { cookies, headers } from "next/headers";
import { getPool } from "@/lib/db";
import { generateToken, hashToken } from "@/lib/auth/password";
import { SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth/constants";

export type SessionUser = { id: string; email: string; fullName: string };

/** Creates a database session and sets the httpOnly cookie. Only the token HASH is stored. */
export async function createSession(userId: string) {
  const token = generateToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = (await headers()).get("user-agent");

  await getPool().query("select auth_create_session($1, $2, $3, $4)", [userId, hashToken(token), expires, userAgent]);

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await getPool().query("select auth_delete_session($1)", [hashToken(token)]);
  store.delete(SESSION_COOKIE);
}

/** Validates the session cookie against the database. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { rows } = await getPool().query("select * from auth_resolve_session($1)", [hashToken(token)]);
  const row = rows[0];
  return row ? { id: row.user_id, email: row.email, fullName: row.full_name } : null;
});
