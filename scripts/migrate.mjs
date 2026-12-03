// Minimal forward-only migration runner for plain PostgreSQL.
//   DATABASE_MIGRATION_URL=postgres://owner:pw@host/db node scripts/migrate.mjs
// Applies db/migrations/*.sql in filename order, each in its own transaction, and records them
// in public.schema_migrations. Use the OWNER role here - not the restricted app role.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

// `--if-configured` (used by the Vercel build): do nothing unless DATABASE_MIGRATION_URL is set, so a normal
// build never touches the database and never falls back to the restricted app role.
if (process.argv.includes("--if-configured") && !process.env.DATABASE_MIGRATION_URL) {
  console.log("DATABASE_MIGRATION_URL not set - skipping migrations.");
  process.exit(0);
}

const url = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_MIGRATION_URL (owner role) before running migrations.");
  process.exit(1);
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  await client.query(`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`);
  const done = new Set((await client.query("select name from public.schema_migrations")).rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

  let applied = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    process.stdout.write(`Applying ${file} ... `);
    try {
      await client.query("begin");
      await client.query(await readFile(join(dir, file), "utf8"));
      await client.query("insert into public.schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log("done");
      applied++;
    } catch (err) {
      await client.query("rollback");
      console.log("FAILED");
      // Help diagnose a half-applied database: which database we are in and what is recorded as done.
      try {
        const d = await client.query(
          "select current_database() as db, (select count(*)::int from information_schema.tables where table_schema='public') as tables, (select string_agg(name, ', ' order by name) from public.schema_migrations) as recorded",
        );
        console.log("Diagnostics:", JSON.stringify(d.rows[0]));
      } catch {}
      throw err;
    }
  }
  console.log(applied ? `Applied ${applied} migration(s).` : "Database is up to date.");

  // Optional: give the restricted app role its login password (the role itself is created by migration 5).
  const appPassword = process.env.SELLPILOT_APP_PASSWORD;
  if (appPassword) {
    await client.query(`alter role sellpilot_app login password ${client.escapeLiteral(appPassword)}`);
    console.log("sellpilot_app login password set.");
  }
  // Optional: make one registered user a platform admin (bound by user id, so changing the email later cannot hand it on).
  const adminEmail = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    const r = await client.query(
      "insert into public.platform_admins (user_id) select id from public.users where lower(email) = $1 on conflict do nothing returning user_id",
      [adminEmail],
    );
    const exists = await client.query("select 1 from public.platform_admins pa join public.users u on u.id = pa.user_id where lower(u.email) = $1", [adminEmail]);
    console.log(exists.rowCount ? `Platform admin ready for ${adminEmail}${r.rowCount ? " (newly added)" : ""}.` : `No account with ${adminEmail} yet: register it first, then redeploy.`);
  }
  const check = await client.query(
    "select (select count(*)::int from public.schema_migrations) as migrations, (select count(*)::int from information_schema.tables where table_schema='public') as tables, (select rolcanlogin from pg_roles where rolname='sellpilot_app') as app_login",
  );
  console.log("Database check:", JSON.stringify(check.rows[0]));
} finally {
  await client.end();
}
