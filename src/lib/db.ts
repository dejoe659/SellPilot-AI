import { Pool, type PoolClient } from "pg";

const globalForPg = globalThis as unknown as { __pgPool?: Pool; __rlsChecked?: boolean };

export function getPool(): Pool {
  if (!globalForPg.__pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    globalForPg.__pgPool = new Pool({ connectionString, max: 8, idleTimeoutMillis: 30_000 });
  }
  return globalForPg.__pgPool;
}

/**
 * Row Level Security is skipped for superusers, BYPASSRLS roles and table owners.
 * In production, refuse to run as such a role instead of silently losing tenant isolation.
 */
async function assertRlsEnforced(client: PoolClient) {
  if (globalForPg.__rlsChecked || process.env.NODE_ENV !== "production") return;
  const { rows } = await client.query(`
    select (r.rolsuper or r.rolbypassrls) as bypass,
           coalesce((select c.relowner = r.oid from pg_class c
                      where c.relname = 'employees' and c.relnamespace = 'public'::regnamespace), false) as owner
      from pg_roles r where r.rolname = current_user`);
  if (rows[0]?.bypass || rows[0]?.owner) {
    throw new Error(
      "DATABASE_URL must use the restricted `sellpilot_app` role (not a superuser, BYPASSRLS role or table owner).",
    );
  }
  globalForPg.__rlsChecked = true;
}

/**
 * Runs `fn` in a transaction as the given user. `app.user_id` is set transaction-locally, so
 * Postgres Row Level Security sees exactly that user. This is the ONLY way tenant data is queried.
 */
export async function withUser<T>(userId: string, fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await assertRlsEnforced(client);
    await client.query("begin");
    await client.query("select set_config('app.user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * For trusted server-to-server callers that have no signed-in user (the Paystack webhook).
 * No `app.user_id` is set, so RLS exposes nothing: it may only call SECURITY DEFINER functions that
 * validate their own input (complete_subscription_payment / fail_subscription_payment).
 */
export async function withSystem<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await assertRlsEnforced(client);
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Postgres error code helper (e.g. "23505" unique_violation). */
export const pgErrorCode = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : undefined;

/** Message from a RAISE EXCEPTION we deliberately show to users (SQLSTATE P0001). */
export function userFacingDbMessage(error: unknown, fallback: string) {
  if (pgErrorCode(error) === "P0001" && error instanceof Error) return error.message;
  if (pgErrorCode(error) === "23514") return "A value is out of range. Please check the amounts and try again.";
  if (pgErrorCode(error) === "23505") return "That record already exists.";
  return fallback;
}
