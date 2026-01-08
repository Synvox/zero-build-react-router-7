import { db } from "./db";
import { type Migration, runMigrations } from "./migration";
import { sql } from "./sql";

console.time("init");
const migrations = [await importMigration("init")] as Migration[];

export async function importMigration(name: string) {
  return {
    name,
    ...(await import(`./migrations/${name}.ts`)),
  };
}

console.time("waitReady");
await db.waitReady;
console.timeEnd("waitReady");

console.time("create schema");
await sql`
  create schema if not exists migrations;
  create table if not exists migrations.migrations (
    id serial primary key,
    name text not null unique,
    batch integer not null,
    migration_time timestamptz not null default now()
  );

  create index if not exists idx_migrations_name on migrations.migrations (name);
  create index if not exists idx_migrations_batch on migrations.migrations (batch);
`.exec();

console.timeEnd("create schema");
await runMigrations(sql, migrations);

console.time("simple query");
await sql`select 1`.first();
console.timeEnd("simple query");
console.timeEnd("init");
