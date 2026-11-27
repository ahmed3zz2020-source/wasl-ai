// ============================================================
// WASL AI — FOUNDATION BUILD 02 — PHASE 01 — rebuild from zero
// WAVE 05 (w5-4): the rebuild of the live database is explicit
// ------------------------------------------------------------
// ⭐ The proof that the environment can be rebuilt from nothing:
//   npm run db:rebuild -- --yes --allow-live
// ⭐ It drops the local database, then runs the whole setup again:
//   the roles, the migrations and the synthetic fixtures.
// ⛔ It NEVER touches anything else: the PostgreSQL cluster stays, the
//   other databases stay, and the local credentials file is rewritten
//   with fresh passwords.
// ⛔ It refuses to run without the explicit `--yes`: it deletes the
//   local synthetic database.
// ⭐⭐ WAVE 05 (w5-4): the rebuild ALWAYS drops the database of the
//   application, so it needs the SECOND consent `--allow-live` as
//   well. ⛔ One consent is not enough for a deletion.
// ⛔ No secret is written to a line: the fresh passwords go to the
//   local credentials file with the mode 0600 and nowhere else.
// ⛔ The database holds synthetic fixtures only.
// ============================================================

// ⭐⭐⭐ W5-2 (PROPOSED — this file belongs to another owner):
//   the name of the database reaches the text of the statement ⇒ ⇒ it
//   must be a LOCKED name ⇒ ⇒ the value that comes from the
//   environment is refused when it is not the name of a database ⇒ ⇒
//   the guard of `tools/sql-safety-guard.ts` then reads this place as
//   `locked-identifier` and NOT as `UNSAFE`.
//   The same helper already exists in `tools/wasl-db-restore.ts`.
// ============================================================

/** ⭐⭐⭐ W5-2 (PROPOSED): the name of the database is a LOCKED name.
 * ⭐⭐ The name comes from the environment ⇒ ⇒ the code refuses it
 * ⭐⭐ when it is not the name of a database ⇒ ⇒ the name can never
 * ⭐⭐ break the quotes of the statement and become SQL.
 */
function quoteIdent(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('database_name_invalid');
  return `"${value}"`;
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { loadConfig } from '../server/config.ts';
import { createPool, ADMIN_STATEMENT_TIMEOUT_MS } from '../server/db/pool.ts';
import { ensureDatabase, runMigrations, seedDatabase } from '../server/db/setup.ts';
import {
  ALLOW_LIVE_FLAG,
  assertNoSecretInText,
  redactSecrets,
} from '../server/backup/safety.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

export interface RebuildReport {
  readonly steps: string[];
  readonly databaseName: string;
}

/**
 * ⭐⭐⭐ THE CONSENT OF THE REBUILD (WAVE 05, rule ①).
 * ⛔ The rebuild drops the database of the application, so it needs
 *   the flag `--allow-live` next to the `--yes`.
 * ⛔ The refusal is a THROWN ERROR: the database is never dropped.
 */
export function assertRebuildAllowed(options: {
  readonly yes: boolean;
  readonly allowLive: boolean;
}): void {
  if (!options.yes) throw new Error('rebuild_needs_the_flag_yes');
  if (!options.allowLive) throw new Error(`rebuild_needs_the_flag_allow_live:${ALLOW_LIVE_FLAG}`);
}

/** ⭐ Drop the local database and build it again from zero. */
export async function rebuildDatabase(root: string = ROOT): Promise<RebuildReport> {
  const config = loadConfig(process.env, root, { requirePassword: false });
  const superuserUrl =
    process.env['WASL_PG_SUPERUSER_URL'] ?? 'postgresql://postgres@127.0.0.1:5432/postgres';
  const appPassword = crypto.randomBytes(18).toString('base64url');
  const ownerPassword = crypto.randomBytes(18).toString('base64url');
  const steps: string[] = [];

  // ⭐ The database is dropped: the open connections are stopped first
  //   (a DROP DATABASE waits for them).
  const admin = createPool(superuserUrl, 2, { statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS });
  try {
    await admin.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
        where datname = $1 and pid <> pg_backend_pid()`,
      [config.databaseName],
    );
    await admin.query(`drop database if exists ${quoteIdent(config.databaseName)} with (force)`);
    steps.push(`database ${config.databaseName} dropped`);
  } finally {
    await admin.end();
  }

  steps.push(
    ...(await ensureDatabase({
      superuserUrl,
      databaseName: config.databaseName,
      host: '127.0.0.1',
      port: Number(process.env['WASL_PG_PORT'] ?? '5432'),
      appPassword,
      ownerPassword,
      testPasscode: config.testPasscode,
    })),
  );

  const ownerUrl = `postgresql://wasl_owner:${encodeURIComponent(ownerPassword)}@127.0.0.1:${
    process.env['WASL_PG_PORT'] ?? '5432'
  }/${config.databaseName}`;
  const ownerPool = createPool(ownerUrl, 2, { statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS });
  try {
    steps.push(...(await runMigrations(ownerPool)));
    steps.push(...(await seedDatabase(ownerPool, config.testPasscode)));
  } finally {
    await ownerPool.end();
  }

  // ⭐ The fresh credentials are written to `.local/` (git ignored).
  const localDir = path.join(root, '.local');
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(
    path.join(localDir, 'pg-credentials.json'),
    `${JSON.stringify(
      {
        host: '127.0.0.1',
        port: Number(process.env['WASL_PG_PORT'] ?? '5432'),
        database: config.databaseName,
        app_password: appPassword,
        owner_password: ownerPassword,
        generated_at: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );
  steps.push('credentials written to .local/pg-credentials.json');
  return { steps, databaseName: config.databaseName };
}

if (import.meta.filename === process.argv[1]) {
  const args = process.argv.slice(2);
  const yes = args.includes('--yes');
  const allowLive = args.includes(ALLOW_LIVE_FLAG);
  try {
    // ⭐⭐ WAVE 05: the consent is checked BEFORE the database is
    //   touched: a refusal never drops anything.
    assertRebuildAllowed({ yes, allowLive });
    const report = await rebuildDatabase();
    const text = report.steps.map((step) => `- ${step}`).join('\n');
    // ⭐⭐ WAVE 05 (rule ④): the guard proves that no secret is in the
    //   lines before they reach the terminal.
    assertNoSecretInText(text, [
      process.env['WASL_PG_PASSWORD'],
      process.env['WASL_PG_OWNER_PASSWORD'],
    ]);
    process.stdout.write(`${text}\n`);
  } catch (error) {
    const message = redactSecrets((error as Error).message);
    process.stderr.write(`rebuild failed: ${message}\n`);
    if (message.startsWith('rebuild_needs_the_flag_allow_live')) {
      process.stderr.write('the rebuild drops the live database - it needs --allow-live\n');
    }
    process.exitCode = 1;
  }
}
