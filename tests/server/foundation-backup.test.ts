// ============================================================
// WASL AI — FOUNDATION BUILD 02 — PHASE 01
// M-04: the backup and the restore drill
// ------------------------------------------------------------
// ⭐ THE PROPERTY UNDER TEST
//   A backup of a SCRATCH database that the drill builds itself can
//   be restored into another database and the data really comes
//   back: the schema, the migrations, the fixtures and the password
//   hashes.
// ⭐⭐ WAVE 08 (w8-5) — THE SOURCE OF THE COPY IS NOT THE LIVE ONE
//   ① W4-6-04: the drill creates a scratch database, migrates it and
//      seeds it, and the copy READS THAT ONE, so the live database is
//      never copied while the other files are writing in it.
//   ② W4-6-05: the name of every database of the drill carries the
//      identifier of the run, so two overlapping runs never drop the
//      database of each other.
// ⭐ The drill uses the real PostgreSQL binaries (pg_dump / pg_restore).
// ⛔ The two scratch databases are dropped afterwards: the drill
//   leaves nothing behind.
// ⛔ The drill is SKIPPED when the superuser connection is not
//   available (it needs CREATE DATABASE).
// ⛔ Synthetic data only.
// ============================================================

import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';

import { loadConfig } from '../../server/config.ts';
import { runMigrations, seedDatabase } from '../../server/db/setup.ts';
import type { PgPool } from '../../server/db/pool.ts';
import { runBackup } from '../../tools/wasl-db-backup.ts';
import { dropScratchDatabase, runRestore } from '../../tools/wasl-db-restore.ts';

/** ⭐ The root of the tree (the tools and the tests live under it). */
const ROOT = path.resolve(import.meta.dirname, '..', '..');

const SUPERUSER_URL =
  process.env['WASL_PG_SUPERUSER_URL'] ?? 'postgresql://postgres@127.0.0.1:5432/postgres';

/**
 * ⭐⭐⭐ THE IDENTIFIER OF THE RUN (W4-6-05).
 * ⭐ The process id alone is not enough (the system reuses it), so
 *   the time of the run is added, and the name of a database of the
 *   drill is never the same in two runs that overlap.
 */
const RUN_ID = `${process.pid.toString(36)}_${Date.now().toString(36)}`;

/** ⭐⭐ The source of the copy: a scratch database that this drill builds. */
const SOURCE_DATABASE = `wasl_drill_src_${RUN_ID}`;

/** ⭐⭐ The target of the restore: another scratch database of the same run. */
const TARGET_DATABASE = `wasl_drill_dst_${RUN_ID}`;

/**
 * ⭐⭐ The statement that creates a database.
 * ⭐ The name travels as a PARAMETER and the server quotes it (%I), so
 *   the name never becomes the text of a statement that this process
 *   builds.
 */
const CREATE_DATABASE_SQL = `select format('create database %I', $1::text) as statement`;

/** ⭐ Build the statement of a database and read it from the named column. */
async function buildDatabaseStatement(
  pool: PgPool,
  databaseName: string,
): Promise<string> {
  const built = await pool.query<{ statement: string }>(CREATE_DATABASE_SQL, [databaseName]);
  const row = built.rows[0] as Record<string, unknown> | undefined;
  const statement = row?.['statement'] ?? Object.values(row ?? {})[0];
  if (typeof statement !== 'string' || statement === '') {
    throw new Error('drill_statement_not_built');
  }
  return statement;
}

/** ⭐ The same connection, another database (the credentials stay). */
function withDatabase(url: string, databaseName: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${databaseName}`;
  return parsed.toString();
}

test('FOUNDATION 11) the backup and the restore drill (M-04)', async (t) => {
  // ⭐⭐ WAVE 08 (w8-5): the two names of this run carry the
  //   identifier of the run (W4-6-05), so two overlapping runs never
  //   touch the same database.

  // ⭐ The drill needs a privileged connection (CREATE DATABASE). When
  //   the local server refuses it, the drill is SKIPPED and not failed:
  //   the rest of the suite does not depend on it.
  const probe = await import('../../server/db/pool.ts');
  let privileged = probe.createPool(SUPERUSER_URL, 1);
  try {
    await privileged.query('select 1');
  } catch {
    await privileged.end();
    t.skip('the privileged connection is not available for the restore drill');
    return;
  } finally {
    await privileged.end();
  }

  // ⭐⭐ WAVE 08 (w8-5): the source of the copy is a scratch database
  //   that this drill builds itself (W4-6-04), so the live database is
  //   never copied and never written in.
  // ⭐⭐ The drill leaves nothing behind: the two databases of THIS run
  //   are dropped, and only them (the names carry the run).
  // ⭐⭐ The cleanup is registered BEFORE the first database is created
  //   ⇒ ⭐ a failure in the middle never leaves a database behind.
  t.after(async () => {
    await dropScratchDatabase(TARGET_DATABASE, SUPERUSER_URL);
    await dropScratchDatabase(SOURCE_DATABASE, SUPERUSER_URL);
    const cleaner = probe.createPool(SUPERUSER_URL, 2);
    try {
      const rows = await cleaner.query<{ count: string }>(
        `select count(*)::text as count from pg_database where datname = any($1::text[])`,
        [[TARGET_DATABASE, SOURCE_DATABASE]],
      );
      assert.equal(
        Number(rows.rows[0]?.count ?? '0'),
        0,
        'a scratch database of the drill was left behind',
      );
    } finally {
      await cleaner.end();
    }
  });

  const admin = probe.createPool(SUPERUSER_URL, 2);
  try {
    await admin.query(await buildDatabaseStatement(admin, SOURCE_DATABASE));
  } finally {
    await admin.end();
  }

  // ⭐⭐ The schema and the fixtures of the source: they are the rows
  //   that the copy must bring back.
  const builder = probe.createPool(withDatabase(SUPERUSER_URL, SOURCE_DATABASE), 2);
  try {
    await runMigrations(builder);
    const config = loadConfig(process.env, ROOT, { requirePassword: false });
    await seedDatabase(builder, config.testPasscode, '');
  } finally {
    await builder.end();
  }

  await t.test('⭐⭐ M-04a: the backup is written and the restore brings the data back', async () => {
    // ⭐⭐ The source of the copy is NAMED: the scratch database of
    //   this run, never the live one.
    const backup = await runBackup(ROOT, { sourceDatabase: SOURCE_DATABASE });
    assert.ok(backup.bytes > 0, 'the backup file is empty');
    assert.equal(backup.sourceDatabase, SOURCE_DATABASE, 'the copy read another database');
    assert.equal(backup.sourceIsLive, false, 'the copy read the live database');
    // ⭐ D-069 / M69: the artifact is ENCRYPTED and the manifest holds
    //   the hash of the clear text dump.
    assert.ok(backup.file.endsWith('.dump.enc'), 'the artifact is not encrypted');
    assert.match(backup.manifest.plain_sha256, /^[0-9a-f]{64}$/, 'the manifest holds no hash');

    try {
      const report = await runRestore({
        dumpFile: backup.file,
        targetDatabase: TARGET_DATABASE,
        superuserUrl: SUPERUSER_URL,
      });
      // ⭐ The schema came back with every migration.
      assert.ok(
        report.migrations.includes('003_phase01_security'),
        `the restored schema misses a migration: ${report.migrations.join(', ')}`,
      );
      // ⭐ The fixtures came back.
      assert.ok(report.tenants.includes('tnt_alpha'), 'the seeded company did not come back');
      assert.ok(report.tenants.includes('tnt_beta'), 'the seeded company did not come back');
      assert.ok(report.users >= 7, `the restored database holds ${report.users} users`);
      // ⭐ The password hashes came back and still verify: the backup
      //   holds the derived value, never the passcode.
      assert.equal(report.passcodeVerified, true, 'the restored hash does not verify');
      // ⭐ The restore reports the key and the hash it used, and the
      //   measured duration (the RTO of the drill).
      assert.equal(report.plainSha256, backup.manifest.plain_sha256, 'the restored hash is another one');
      assert.equal(report.keyFingerprint, backup.manifest.key_fingerprint, 'the key is another one');
      assert.ok(report.durationMs > 0, 'the restore was not measured');
      // ⭐⭐ WAVE 08 (w8-5): the rows of the source came back, so the
      //   drill copied a database that really held data.
      assert.deepEqual(
        [...report.rowsWarnings],
        [],
        'the rows of the copy differ from the rows of the manifest',
      );
      if (report.rowsCompared > 0) {
        assert.equal(report.rowsVerified, true, 'the rows of the copy are not the rows of the manifest');
      }
    } finally {
      await dropScratchDatabase(TARGET_DATABASE, SUPERUSER_URL);
    }
  });

  await t.test('⭐⭐ M-04b: the drill leaves nothing behind', async () => {
    const check = await runRestore({
      dumpFile: (await runBackup(ROOT, { sourceDatabase: SOURCE_DATABASE })).file,
      targetDatabase: TARGET_DATABASE,
      superuserUrl: SUPERUSER_URL,
    });
    assert.ok(check.tenants.length >= 3, 'the scratch database is empty');
    await dropScratchDatabase(TARGET_DATABASE, SUPERUSER_URL);

    // ⭐ The scratch database is gone: the drill is repeatable.
    const admin = probe.createPool(SUPERUSER_URL, 2);
    try {
      const rows = await admin.query<{ count: string }>(
        `select count(*)::text as count from pg_database where datname = $1`,
        [TARGET_DATABASE],
      );
      assert.equal(Number(rows.rows[0]?.count ?? '0'), 0, 'the scratch database was left behind');
    } finally {
      await admin.end();
    }
  });
});
