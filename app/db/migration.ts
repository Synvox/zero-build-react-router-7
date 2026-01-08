import type { Sql } from "./sql";

/**
 * Migration function type - performs database operations
 */
export type MigrationFn = (sql: Sql) => Promise<void>;

/**
 * Migration definition with name and up function
 */
export interface Migration {
  name: string;
  up: MigrationFn;
}

/**
 * Result of running migrations
 */
export interface MigrationResult {
  applied: string[];
  batch: number;
}

/**
 * Applied migration record
 */
export interface AppliedMigration {
  id: number;
  name: string;
  batch: number;
  migrationTime: Date;
}

/**
 * Migration statistics
 */
export interface MigrationStats {
  totalMigrations: number;
  totalBatches: number;
  lastMigrationName: string | null;
  lastMigrationTime: Date | null;
  lastBatch: number;
}

// ========================================
// Batch Operations
// ========================================

/**
 * Gets the next batch number.
 *
 * @returns The next batch number (current max + 1)
 */
export async function getNextBatch(sql: Sql): Promise<number> {
  const row = await sql`
    select
      coalesce(max(batch), 0) + 1 as next_batch
    from
      migrations.migrations
  `.first<{ nextBatch: number }>();

  return row!.nextBatch;
}

/**
 * Gets the current batch number (0 if no migrations).
 *
 * @returns The current batch number
 */
export async function getCurrentBatch(sql: Sql): Promise<number> {
  const row = await sql`
    select
      coalesce(max(batch), 0) as current_batch
    from
      migrations.migrations
  `.first<{ currentBatch: number }>();

  return row!.currentBatch;
}

// ========================================
// Migration Record Operations
// ========================================

/**
 * Records a migration as applied.
 *
 * @param migrationName - Name of the migration
 * @param batchNumber - Optional batch number (defaults to next batch)
 * @returns The recorded migration
 */
export async function recordMigration(
  sql: Sql,
  migrationName: string,
  batchNumber?: number
): Promise<AppliedMigration> {
  const actualBatch = batchNumber ?? (await getNextBatch(sql));

  const row = await sql`
    insert into
      migrations.migrations (name, batch)
    values
      (
        ${migrationName},
        ${actualBatch}
      )
    returning
      id,
      name,
      batch,
      migration_time
  `.first<{
    id: number;
    name: string;
    batch: number;
    migrationTime: Date;
  }>();

  return {
    id: row!.id,
    name: row!.name,
    batch: row!.batch,
    migrationTime: row!.migrationTime as Date,
  };
}

/**
 * Checks if a specific migration has been applied.
 *
 * @param migrationName - Name of the migration to check
 * @returns Whether the migration has been applied
 */
export async function hasMigration(
  sql: Sql,
  migrationName: string
): Promise<boolean> {
  const row = await sql`
    select
      1
    from
      migrations.migrations
    where
      name = ${migrationName}
    limit
      1
  `.first<{ "?column?": number }>();

  return !!row;
}

/**
 * Gets all applied migrations.
 *
 * @returns Array of applied migrations ordered by id
 */
export async function getAppliedMigrations(
  sql: Sql
): Promise<AppliedMigration[]> {
  const rows = await sql`
    select
      id,
      name,
      batch,
      migration_time
    from
      migrations.migrations
    order by
      id asc
  `.all<{
    id: number;
    name: string;
    batch: number;
    migrationTime: Date;
  }>();

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    batch: r.batch,
    migrationTime: r.migrationTime as Date,
  }));
}

/**
 * Gets migrations by batch number.
 *
 * @param batchNumber - The batch number to filter by
 * @returns Array of migrations in the specified batch
 */
export async function getMigrationsByBatch(
  sql: Sql,
  batchNumber: number
): Promise<AppliedMigration[]> {
  const rows = await sql`
    select
      id,
      name,
      batch,
      migration_time
    from
      migrations.migrations
    where
      batch = ${batchNumber}
    order by
      id asc
  `.all<{
    id: number;
    name: string;
    batch: number;
    migrationTime: Date;
  }>();

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    batch: r.batch,
    migrationTime: r.migrationTime as Date,
  }));
}

/**
 * Gets migrations from the latest batch.
 *
 * @returns Array of migrations in the latest batch
 */
export async function getLatestBatchMigrations(
  sql: Sql
): Promise<AppliedMigration[]> {
  const currentBatch = await getCurrentBatch(sql);
  if (currentBatch === 0) {
    return [];
  }
  return getMigrationsByBatch(sql, currentBatch);
}

/**
 * Gets pending migrations from a list of migration names.
 * Returns names that are NOT in the migrations table.
 *
 * @param migrationNames - Array of migration names to check
 * @returns Array of migration names that haven't been applied
 */
export async function getPendingMigrations(
  sql: Sql,
  migrationNames: string[]
): Promise<string[]> {
  if (migrationNames.length === 0) {
    return [];
  }

  // Get all applied migration names
  const appliedRows = await sql`
    select
      name
    from
      migrations.migrations
    where
      name in (${sql.join(migrationNames.map((name) => sql.literal(name)))})
  `.all<{ name: string }>();

  const appliedSet = new Set(appliedRows.map((r) => r.name));

  // Return names that are not in the applied set, maintaining original order
  return migrationNames.filter((name) => !appliedSet.has(name));
}

/**
 * Gets migration statistics.
 *
 * @returns Migration statistics
 */
export async function getStats(sql: Sql): Promise<MigrationStats> {
  const row = await sql`
    select
      (
        select
          count(*)::integer
        from
          migrations.migrations
      ) as total_migrations,
      (
        select
          count(distinct batch)::integer
        from
          migrations.migrations
      ) as total_batches,
      (
        select
          name
        from
          migrations.migrations
        order by
          id desc
        limit
          1
      ) as last_migration_name,
      (
        select
          migration_time
        from
          migrations.migrations
        order by
          id desc
        limit
          1
      ) as last_migration_time,
      coalesce(
        (
          select
            max(batch)
          from
            migrations.migrations
        ),
        0
      ) as last_batch
  `.first<{
    totalMigrations: number;
    totalBatches: number;
    lastMigrationName: string | null;
    lastMigrationTime: Date | null;
    lastBatch: number;
  }>();

  return row
    ? {
        totalMigrations: row.totalMigrations,
        totalBatches: row.totalBatches,
        lastMigrationName: row.lastMigrationName,
        lastMigrationTime: row.lastMigrationTime as Date | null,
        lastBatch: row.lastBatch,
      }
    : {
        totalMigrations: 0,
        totalBatches: 0,
        lastMigrationName: null,
        lastMigrationTime: null,
        lastBatch: 0,
      };
}

// ========================================
// High-Level Migration Operations
// ========================================

/**
 * Runs pending migrations in order.
 *
 * @param migrations - Array of migration objects with name and up function
 * @returns Object containing applied migration names and batch number
 */
export async function runMigrations(
  sql: Sql,
  migrations: Migration[]
): Promise<MigrationResult> {
  return await sql.tx(async (sql) => {
    // Get all migration names
    const migrationNames = migrations.map((m) => m.name);

    // Get pending migrations
    const pendingNames = await getPendingMigrations(sql, migrationNames);
    const pendingNamesSet = new Set(pendingNames);
    const pendingMigrations = migrations.filter((m) =>
      pendingNamesSet.has(m.name)
    );

    if (pendingMigrations.length === 0) {
      return { applied: [], batch: 0 };
    }

    // Get batch number for this run
    const batch = await getNextBatch(sql);

    // Run migrations in order
    const applied: string[] = [];
    for (const migration of pendingMigrations) {
      // Run the migration
      await migration.up(sql);

      // Record it
      await recordMigration(sql, migration.name, batch);
      applied.push(migration.name);
    }

    return { applied, batch };
  });
}

/**
 * Gets the status of all migrations.
 *
 * @param migrations - Array of migration objects to check against
 * @returns Object with applied, pending, and stats
 */
export async function getMigrationStatus(
  sql: Sql,
  migrations: Migration[]
): Promise<{
  applied: Array<{ name: string; batch: number; migrationTime: Date }>;
  pending: string[];
  stats: MigrationStats;
}> {
  // Get applied migrations
  const appliedMigrations = await getAppliedMigrations(sql);

  // Get pending migrations
  const migrationNames = migrations.map((m) => m.name);
  const pending = await getPendingMigrations(sql, migrationNames);

  // Get stats
  const stats = await getStats(sql);

  return {
    applied: appliedMigrations.map((r) => ({
      name: r.name,
      batch: r.batch,
      migrationTime: r.migrationTime,
    })),
    pending,
    stats,
  };
}
