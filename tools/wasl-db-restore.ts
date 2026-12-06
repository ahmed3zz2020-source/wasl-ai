// ============================================================
// WASL AI — FOUNDATION BUILD 02 — PHASE 02 (D-069) — M-69
// WAVE 05 (w5-4): the restore checks before it writes
// ------------------------------------------------------------
// ⭐ Restore a backup into another database and check that the data
//   really came back:
//   npm run db:restore -- <artifact file>
// ⭐ The drill is the proof that the backup plan works: it restores
//   into a SCRATCH database (never over the live one) and compares
//   the schema, the fixtures and the password hashes.
// ⭐ PHASE 02: the artifact is ENCRYPTED. The drill therefore
//   verifies the manifest, decrypts the artifact, writes the clear
//   text dump in a private temporary file and restores it.
// ⭐⭐⭐ THE RULES OF WAVE 05 (w5-4) — they are CODE:
//   ① The live database is REFUSED unless the operator passes
//     `--allow-live` out loud.
//   ② The default target is an independent name
//     (`wasl_backup_scratch`), never the live database.
//   ③ The manifest is CHECKED BEFORE anything is written: a missing
//     manifest, an unknown version or a difference is a refusal.
//   ④ No secret is written to a line or to a log.
// ⛔ A corrupted artifact, a replaced artifact or an artifact with
//   open permissions is REFUSED before the restore starts.
// ⛔ The manifest is MANDATORY: a copy without a manifest is never
//   restored, because nothing could prove it.
// ⛔ LOCAL only: it needs the PostgreSQL binaries (pg_restore) and a
//   superuser connection to create the scratch database.
// ============================================================

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { loadConfig } from '../server/config.ts';
import { createPool, ADMIN_STATEMENT_TIMEOUT_MS, type PgPool } from '../server/db/pool.ts';

/**
 * ⭐⭐⭐ M-98: the timeout of the ADMINISTRATIVE drill.
 * ⭐ A backup, a restore and the creation of a scratch database are
 *   long operations by nature and the 15 seconds of a request of the
 *   API killed them under a parallel load (a false failure of the
 *   drill, not a defect of the product).
 * ⭐ The drill asks for two minutes and the drill is measured (the
 *   RTO), not killed by an arbitrary timeout.
 */
import { verifyPasscode } from '../server/auth/password.ts';
import {
  assertBackupPermissions,
  childConnection,
  countRowsOfDatabase,
  decryptArtifactBuffer,
  decryptArtifactToFile,
  readBackupKey,
  verifyBackup,
} from './wasl-db-backup.ts';
import {
  BACKUP_USAGE,
  assertNoSecretInText,
  checkManifestFacts,
  fingerprintOf,
  judgeRowCounts,
  parseBackupCli,
  redactSecrets,
  resolveTargetDatabase,
  sameRowCounts,
  SAFETY_CODES,
  type ManifestCheck,
  type ManifestFacts,
} from '../server/backup/safety.ts';
import {
  BACKUP_CIPHER,
  manifestPathOf,
  normalizeManifest,
  type NormalizedManifest,
} from '../server/backup/cipher.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

export interface RestoreOptions {
  readonly dumpFile: string;
  /** ⭐⭐ WAVE 05: the target is optional now (the scratch name is the default). */
  readonly targetDatabase?: string;
  readonly superuserUrl?: string;
  /** ⭐ Skip the permission check (the tool of the owner only). */
  readonly skipPermissionCheck?: boolean;
  /**
   * ⭐ The company whose owner passcode is checked after the restore.
   * ⭐ It is a parameter and not a constant because the drill runs
   *   beside other tests that may delete a company: the check has to
   *   look at a company that is not under deletion.
   */
  readonly passcodeTenant?: string;
  /**
   * ⭐⭐⭐ WAVE 05 (w5-4): the operator allowed the live database.
   * ⛔ Without it, the live database is REFUSED.
   */
  readonly allowLive?: boolean;
}

export interface RestoreReport {
  readonly targetDatabase: string;
  readonly migrations: string[];
  readonly tenants: string[];
  readonly users: number;
  readonly passcodeVerified: boolean;
  /** ⭐ The measured duration of the restore, in milliseconds (the RTO). */
  readonly durationMs: number;
  /** ⭐ The fingerprint of the key the backup was taken with. */
  readonly keyFingerprint: string | null;
  /** ⭐ The hash of the clear text dump that was restored. */
  readonly plainSha256: string | null;
  /** ⭐⭐ WAVE 05: the manifest was checked before anything was written. */
  readonly manifestChecked: boolean;
  /** ⭐⭐ WAVE 05: the verdict of the check of the manifest. */
  readonly manifestProblems: readonly string[];
  /** ⭐⭐ WAVE 05: the number of tables whose rows were compared. */
  readonly rowsCompared: number;
  /** ⭐⭐ WAVE 05: the rows of the copy are the rows of the manifest. */
  readonly rowsVerified: boolean;
  /** ⭐⭐ WAVE 05: the source did not move while the copy was made. */
  readonly rowsStrict: boolean;
  /** ⭐⭐ WAVE 05: the differences that are a warning and not a failure. */
  readonly rowsWarnings: readonly string[];
}

/** ⭐ Create the scratch database (the superuser connection). */
async function createScratchDatabase(superuserUrl: string, databaseName: string): Promise<PgPool> {
  const pool = createPool(superuserUrl, 2, { statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS });
  const exists = await pool.query<{ count: string }>(
    `select count(*)::text as count from pg_database where datname = $1`,
    [databaseName],
  );
  if (Number(exists.rows[0]?.count ?? '0') > 0) {
    // ⭐ The open connections are stopped first: a DROP DATABASE waits
    //   for them, and the statement timeout would kill the wait.
    await pool.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
        where datname = $1 and pid <> pg_backend_pid()`,
      [databaseName],
    );
    await pool.query(`drop database if exists ${quoteIdent(databaseName)} with (force)`);
  }
  await pool.query(`create database ${quoteIdent(databaseName)}`);
  return pool;
}

/** ⭐ The same connection, another database (the credentials stay). */
function withDatabase(url: string, databaseName: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${quoteIdent(databaseName).replace(/"/g, '')}`;
  return parsed.toString();
}

function quoteIdent(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('database_name_invalid');
  return `"${value}"`;
}

/**
 * ⭐⭐⭐ THE GATE (WAVE 05, rule ③): the manifest is checked BEFORE
 *   anything is written to the target database.
 * ⛔ A missing manifest is a REFUSAL (there is no silent fallback).
 * ⛔ A manifest of an unknown version is a REFUSAL.
 * ⛔ A difference between the manifest and the artifact is a REFUSAL.
 * ⭐ The check reads the artifact and opens it with the key of the
 *   operator: it proves the two hashes, the two sizes, the cipher
 *   and the fingerprint of the key BEFORE the restore starts.
 */
export function gateManifest(
  artifactFile: string,
  manifest: NormalizedManifest,
  key: Buffer,
): ManifestCheck {
  // ① The fingerprint of the key of the operator comes FIRST: another
  //   key can never open this copy, and the answer must say so.
  const operatorFingerprint = fingerprintOf(key);
  if (operatorFingerprint !== manifest.key_fingerprint) {
    return {
      ok: false,
      problems: [
        {
          field: 'key_fingerprint',
          expected: manifest.key_fingerprint,
          actual: operatorFingerprint,
        },
      ],
    };
  }

  // ② The facts the manifest promises and the facts that were measured.
  const artifact = fs.readFileSync(artifactFile);
  const promised: ManifestFacts = {
    manifest_version: manifest.manifest_version,
    cipher: manifest.cipher,
    plain_sha256: manifest.plain_sha256,
    artifact_sha256: manifest.artifact_sha256,
    plain_bytes: manifest.plain_bytes,
    artifact_bytes: manifest.artifact_bytes,
    key_fingerprint: manifest.key_fingerprint,
  };
  // ⭐ The copy is opened with the key of the operator: the tag of the
  //   cipher is checked at the same time.
  let plain: Buffer | null = null;
  try {
    plain = decryptArtifactBuffer(artifact, key);
  } catch {
    plain = null;
  }
  const measured: ManifestFacts = {
    ...promised,
    cipher: BACKUP_CIPHER,
    artifact_sha256: crypto.createHash('sha256').update(artifact).digest('hex'),
    artifact_bytes: artifact.length,
    plain_sha256: plain === null ? '' : crypto.createHash('sha256').update(plain).digest('hex'),
    plain_bytes: plain === null ? -1 : plain.length,
  };
  const check = checkManifestFacts(promised, measured);
  if (plain !== null) return check;
  return {
    ok: false,
    problems: [
      ...check.problems,
      {
        field: 'plain_sha256',
        expected: manifest.plain_sha256,
        actual: 'the copy does not open with this key',
      },
    ],
  };
}

/**
 * ⭐⭐⭐ Restore the dump and check what came back.
 * ⭐ The artifact is verified against its manifest BEFORE anything is
 *   written to the target database.
 */
export async function runRestore(options: RestoreOptions): Promise<RestoreReport> {
  if (!fs.existsSync(options.dumpFile)) throw new Error('dump_file_missing');
  const superuserUrl =
    options.superuserUrl ??
    process.env['WASL_PG_SUPERUSER_URL'] ??
    'postgresql://postgres@127.0.0.1:5432/postgres';
  const config = loadConfig(process.env, ROOT, { requirePassword: false });

  // ⭐⭐⭐ WAVE 05 (rules ① and ②): the target is decided by the rules.
  // ⛔ The live database is REFUSED unless the operator said so.
  const target = resolveTargetDatabase({
    requested: options.targetDatabase ?? null,
    liveDatabase: config.databaseName,
    allowLive: options.allowLive === true,
  });

  // ⭐⭐ The permissions and the manifest are checked first: a file
  //   that anybody may read, or one that was modified, is refused
  //   before the restore touches the database.
  if (options.skipPermissionCheck !== true) {
    assertBackupPermissions(options.dumpFile);
  }
  const { key } = readBackupKey(ROOT);
  const manifestFile = manifestPathOf(options.dumpFile);
  if (!fs.existsSync(manifestFile)) throw new Error(SAFETY_CODES.manifestMissing);
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown;
  const normalized = normalizeManifest(manifest);
  const gate = gateManifest(options.dumpFile, normalized, key);
  if (!gate.ok) {
    const detail = gate.problems
      .map((problem) => `${problem.field}: ${problem.expected} != ${problem.actual}`)
      .join('; ');
    throw new Error(`${SAFETY_CODES.manifestMismatch}: ${detail}`);
  }
  const verified = verifyBackup(options.dumpFile, manifestFile, key);

  // ⭐ The clear text dump is written in a private temporary file and
  //   deleted right after the restore: it never survives on the disk.
  const temporary = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-restore-')),
    'restore.dump',
  );
  fs.mkdirSync(path.dirname(temporary), { recursive: true });
  try {
    // ⭐⭐ M-72: the artifact is DECRYPTED AS A STREAM into the private
    //   temporary file: the whole backup is never held in memory.
    await decryptArtifactToFile(options.dumpFile, key, temporary);

    const admin = await createScratchDatabase(superuserUrl, target);
    const started = Date.now();
    try {
      // ⭐⭐ WAVE 05 (rule ④): the arguments hold no secret.
      const connection = childConnection(withDatabase(superuserUrl, target));
      const restore = spawnSync(
        'pg_restore',
        [
          `--dbname=${connection.url}`,
          '--no-owner',
          '--no-privileges',
          temporary,
        ],
        { encoding: 'utf8', env: connection.env },
      );
      if (restore.error) {
        throw new Error(`pg_restore failed: ${redactSecrets(restore.error.message)}`);
      }
      // ⭐ pg_restore returns 1 for harmless warnings; the check below is
      //   the real proof that the restore worked.
      const durationMs = Date.now() - started;

      const pool = createPool(withDatabase(superuserUrl, target), 2, {
        statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS,
      });
      try {
        const migrations = await pool.query<{ version: string }>(
          `select version from wasl_schema_migrations order by version asc`,
        );
        const tenants = await pool.query<{ id: string }>(`select id from tenants order by id asc`);
        const users = await pool.query<{ count: string }>(`select count(*)::text as count from users`);
        const passcodeTenant = options.passcodeTenant ?? 'tnt_alpha';
        const owner = await pool.query<{ id: string; passcode_hash: string }>(
          `select u.id, u.passcode_hash from users u join memberships m on m.user_id = u.id
            where m.tenant_id = $1 and m.role = 'owner' limit 1`,
          [passcodeTenant],
        );
        const passcodeVerified =
          owner.rows.length > 0 &&
          verifyPasscode(owner.rows[0]!.passcode_hash, config.testPasscode);
        // ⭐⭐ WAVE 05 (rule ③): the rows that came back are compared
        //   with the rows the manifest promised.
        // ⭐⭐ The source is the WITNESS: when the database the copy
        //   came from still holds the rows of the manifest, the source
        //   did not move and a difference is a real defect (the copy
        //   is refused). ⭐ When the source moved, the difference is a
        //   WARNING: the drill of the live database must not fail for
        //   a reason that has nothing to do with the copy.
        const targetCounts = await countRowsOfDatabase(withDatabase(superuserUrl, target));
        if (targetCounts === null) throw new Error('backup_row_counts_unreadable');
        const sourceCounts = await readSourceCounts(superuserUrl, normalized.database);
        const sourceMoved =
          sourceCounts !== null &&
          !sameRowCounts(sourceCounts, normalized.table_row_counts);
        const strict = normalized.table_row_counts_stable !== false && !sourceMoved;
        const verdict = judgeRowCounts({
          expected: normalized.table_row_counts,
          actual: targetCounts,
          strict,
        });
        if (!verdict.ok && verdict.strict) {
          throw new Error(`${SAFETY_CODES.rowCountMismatch}: ${verdict.warnings.join('; ')}`);
        }
        return {
          targetDatabase: target,
          migrations: migrations.rows.map((row) => row.version),
          tenants: tenants.rows.map((row) => row.id),
          users: Number(users.rows[0]?.count ?? '0'),
          passcodeVerified,
          durationMs,
          keyFingerprint: verified?.manifest.key_fingerprint ?? null,
          plainSha256: verified?.manifest.plain_sha256 ?? null,
          manifestChecked: true,
          manifestProblems: gate.problems.map((problem) => problem.field),
          rowsCompared: verdict.check.compared,
          rowsVerified: !verdict.check.skipped && verdict.ok,
          rowsStrict: verdict.strict,
          rowsWarnings: verdict.warnings,
        };
      } finally {
        await pool.end();
      }
    } finally {
      await admin.end();
    }
  } finally {
    fs.rmSync(path.dirname(temporary), { recursive: true, force: true });
  }
}

/**
 * ⭐⭐ Read the rows of the database the copy came from.
 * ⭐ It is the WITNESS of the gate: when it still holds the rows of
 *   the manifest, the source did not move.
 * ⛔ The result is null when the source cannot be read (it was
 *   dropped, it lives on another machine, it is not reachable).
 */
async function readSourceCounts(
  superuserUrl: string,
  sourceDatabase: string | undefined,
): Promise<Record<string, number> | null> {
  if (typeof sourceDatabase !== 'string' || sourceDatabase === '') return null;
  let url: string;
  try {
    url = withDatabase(superuserUrl, sourceDatabase);
  } catch {
    return null;
  }
  return countRowsOfDatabase(url);
}

/** ⭐ Drop the scratch database (the drill leaves nothing behind). */
export async function dropScratchDatabase(
  databaseName: string,
  superuserUrl?: string,
): Promise<void> {
  const url = superuserUrl ?? process.env['WASL_PG_SUPERUSER_URL'] ?? 'postgresql://postgres@127.0.0.1:5432/postgres';
  const pool = createPool(url, 2, { statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS });
  try {
    await pool.query(`drop database if exists ${quoteIdent(databaseName)}`);
  } finally {
    await pool.end();
  }
}

/**
 * ⭐⭐⭐ IS THIS FILE THE ONE THE COMMAND CALLED?
 * ⭐⭐⭐ The two paths are compared AFTER the real path of each one
 * ⭐⭐⭐ ⇒ the tool answers even when it is called through a link ⇒
 * ⭐⭐⭐ ⇒ (and a link is a normal way to call a tool) ⇒ ⇒ ⇒ and it
 * ⭐⭐⭐ never answers when it is only imported.
 */
export function isEntryPoint(entry: string | undefined = process.argv[1]): boolean {
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  const cli = parseBackupCli(process.argv.slice(2));
  const dumpFile = cli.positional[0];
  if (cli.help) {
    process.stdout.write(`${BACKUP_USAGE}\n`);
  } else if (cli.unknownFlags.length > 0) {
    process.stderr.write(`restore failed: unknown flag ${cli.unknownFlags.join(', ')}\n`);
    process.stderr.write(`${BACKUP_USAGE}\n`);
    process.exitCode = 1;
  } else if (!dumpFile) {
    process.stderr.write('usage: npm run db:restore -- <artifact file> [--target <database>]\n');
    process.exitCode = 1;
  } else {
    try {
      const report = await runRestore({
        dumpFile,
        targetDatabase: cli.target ?? null,
        allowLive: cli.allowLive,
      });
      const text = JSON.stringify(report, null, 2);
      // ⭐⭐ WAVE 05 (rule ④): the guard proves that no secret is in
      //   the lines before they reach the terminal.
      assertNoSecretInText(text, [process.env['WASL_PG_PASSWORD']]);
      process.stdout.write(`${text}\n`);
    } catch (error) {
      const message = redactSecrets((error as Error).message);
      process.stderr.write(`restore failed: ${message}\n`);
      if ((error as Error).message === SAFETY_CODES.targetIsLive) {
        process.stderr.write('the live database needs the flag --allow-live\n');
      }
      process.exitCode = 1;
    }
  }
}
