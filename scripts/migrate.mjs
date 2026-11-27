// Minimal forward-only migration runner for plain PostgreSQL.
//   DATABASE_MIGRATION_URL=postgres://owner:pw@host/db node scripts/migrate.mjs
// Applies db/migrations/*.sql in filename order, each in its own transaction, and records them
// in public.schema_migrations. Use the OWNER role here - not the restricted app role.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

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
      throw err;
    }
  }
  console.log(applied ? `Applied ${applied} migration(s).` : "Database is up to date.");
} finally {
  await client.end();
}
