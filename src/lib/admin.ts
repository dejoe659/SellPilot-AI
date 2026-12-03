import "server-only";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";

/**
 * Gate for every /admin page. A signed-in person who is not a platform admin (or nobody at all) gets a plain 404,
 * so the portal's existence is not revealed. The database ALSO re-checks on every admin function.
 */
export async function requirePlatformAdmin() {
  const user = await getSessionUser();
  if (!user) notFound();
  const { rows } = await withUser(user.id, (db) => db.query("select is_platform_admin() as ok"));
  if (!rows[0]?.ok) notFound();
  return user;
}

/** Calls one admin SQL function as the signed-in admin and returns its jsonb result. */
export async function adminQuery<T>(userId: string, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await withUser(userId, (db) => db.query(sql, params));
  return rows[0].r as T;
}
