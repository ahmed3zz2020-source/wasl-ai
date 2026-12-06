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
//
// ⭐⭐⭐ WAVE 08 (w8-6): THE SEAL OF THE REBUILD
//   ⭐⭐⭐ ① the SECOND consent is checked INSIDE the function that
//     drops the database ⇒ no caller can reach the DROP without it,
//   ⭐⭐⭐ ② every refusal has its OWN exit code and its OWN message
//     that NAMES the consent that is missing,
//   ⭐⭐⭐ ③ the name of the database is LOCKED by a closed list ⇒ a
//     free value of the environment never reaches the text of a
//     statement (the guard `tools/sql-safety-guard.ts` reads the place
//     as `locked-identifier`),
//   ⭐⭐⭐ ④ the modules of the server are loaded WHEN they are needed
//     ⇒ the consent is proved without a server and without a
//     database (`tests/tools/db-rebuild-seal.test.ts`).
// ⭐ usage: db:rebuild --yes --allow-live
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the seal

/** ⭐⭐⭐ The FIRST consent: the operator accepts the deletion. */
export const REBUILD_YES_FLAG = '--yes';

/** ⭐⭐⭐ The SECOND consent: the operator accepts the deletion of the live database. */
export const REBUILD_ALLOW_LIVE_FLAG = '--allow-live';

/** ⭐ The flag that asks the tool for its usage. */
export const REBUILD_HELP_FLAG = '--help';

/** ⭐⭐⭐ THE EXIT CODES OF THE TOOL (a code is a contract). */
export const REBUILD_EXIT_CODES = Object.freeze({
  /** ⭐ The rebuild finished. */
  ok: 0,
  /** ⭐ The rebuild failed for a reason that is not a refusal. */
  failed: 1,
  /** ⭐ The FIRST consent is missing: `--yes`. */
  missingFirstConsent: 2,
  /** ⭐⭐⭐ The SECOND consent is missing: `--allow-live`. */
  missingSecondConsent: 3,
  /** ⭐ The command line holds a flag that the tool does not know. */
  unknownFlag: 4,
  /** ⭐ The name of the database is not in the closed list. */
  databaseNameNotAllowed: 5,
});

/** ⭐⭐⭐ THE CODES OF THE REFUSALS (a code never carries a secret). */
export const REBUILD_CODES = Object.freeze({
  /** ⭐ The first consent is missing. */
  needsYes: 'rebuild_needs_the_flag_yes',
  /** ⭐⭐⭐ The second consent is missing. */
  needsAllowLive: 'rebuild_needs_the_flag_allow_live',
  /** ⭐ The command line holds a flag that the tool does not know. */
  unknownFlag: 'rebuild_unknown_flag',
  /** ⭐ The name of the database is not in the closed list. */
  databaseNameNotAllowed: 'rebuild_database_name_not_allowed',
});

/**
 * ⭐⭐⭐ THE CLOSED LIST of the databases that this tool may drop.
 * ⛔ It is CLOSED: a name that is not here is refused ⇒ a free value
 *   of the environment never reaches the text of a statement.
 * ⭐ The two names are the ones that the project declares for itself:
 *   `wasl_local` (the default of the application) and
 *   `wasl_backup_scratch` (the independent name of the drills).
 * ⭐⭐⭐ ADDING A NAME IS THE DECISION OF THE OWNER: the name of a
 *   database of a deployment is not a value of the code.
 */
export const REBUILD_ALLOWED_DATABASES: readonly string[] = Object.freeze([
  'wasl_local',
  'wasl_backup_scratch',
]);

/** ⭐⭐⭐ THE USAGE OF THE TOOL (the operator reads it when it refuses). */
export const REBUILD_USAGE = [
  'usage: db:rebuild --yes --allow-live',
  `  ${REBUILD_YES_FLAG}        the first consent: the operator accepts the deletion`,
  `  ${REBUILD_ALLOW_LIVE_FLAG}  the second consent: the operator accepts the deletion of the live database`,
].join('\n');

/** ⭐⭐⭐ THE ERROR OF THE REBUILD: it carries a code, never a secret. */
export class RebuildRefusalError extends Error {
  /** ⭐⭐⭐ The code of the refusal (the caller reads it, not the text). */
  readonly code: string;

  constructor(code: string, detail?: string) {
    super(detail === undefined ? code : `${code}:${detail}`);
    this.name = 'RebuildRefusalError';
    this.code = code;
  }
}

// ------------------------------------------------------------ the consent

/**
 * ⭐⭐⭐ THE CONSENT OF THE REBUILD (the rule of the seal).
 * ⛔ The rebuild drops the database of the application ⇒ it needs the
 *   FIRST consent (`--yes`) AND the SECOND consent (`--allow-live`).
 * ⛔ The refusal is a THROWN ERROR with a code: it cannot be missed and
 *   it cannot be mistaken for a success.
 * ⛔ The check happens BEFORE anything is touched ⇒ no deletion, no
 *   connection and no file when the consent is missing.
 */
export function assertRebuildAllowed(options: {
  readonly yes: boolean;
  readonly allowLive: boolean;
}): void {
  if (!options.yes) throw new RebuildRefusalError(REBUILD_CODES.needsYes);
  if (!options.allowLive) throw new RebuildRefusalError(REBUILD_CODES.needsAllowLive);
}

/**
 * ⭐⭐⭐ THE LOCK OF THE NAME OF THE DATABASE (the third rule of the seal).
 * ⛔ A name that is not an identifier is refused.
 * ⛔ A name that is not in the CLOSED LIST is refused ⇒ the value
 *   that comes from the environment (`WASL_PG_DATABASE`) never reaches
 *   the text of a statement unless the owner declared it.
 * ⭐ The same shape as the closed list of `server/role-scope.ts`: a
 *   list that the code declares, a check that runs BEFORE the value is
 *   used, and an error that carries a code.
 */
export function assertRebuildDatabaseAllowed(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new RebuildRefusalError(REBUILD_CODES.databaseNameNotAllowed, name);
  }
  if (!REBUILD_ALLOWED_DATABASES.includes(name)) {
    throw new RebuildRefusalError(REBUILD_CODES.databaseNameNotAllowed, name);
  }
  return name;
}

/**
 * ⭐⭐⭐ THE NAME OF THE DATABASE AS TEXT OF A STATEMENT — LOCKED.
 * ⛔ A name that is not an identifier is refused.
 * ⛔ A name that is not in the closed list is refused.
 * ⭐⭐⭐ The guard `tools/sql-safety-guard.ts` reads this place as
 *   `locked-identifier` (and NOT as `UNSAFE`) for the same reason.
 */
export function quoteIdent(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('database_name_invalid');
  if (!REBUILD_ALLOWED_DATABASES.includes(value)) {
    throw new RebuildRefusalError(REBUILD_CODES.databaseNameNotAllowed, value);
  }
  return `"${value}"`;
}

// ------------------------------------------------------------ the command line

/** ⭐ The options of the command line of the rebuild. */
export interface RebuildCliOptions {
  /** ⭐ The operator passed `--yes`. */
  readonly yes: boolean;
  /** ⭐ The operator passed `--allow-live`. */
  readonly allowLive: boolean;
  /** ⭐ The operator asked for the usage. */
  readonly help: boolean;
  /** ⭐ The flags that the tool does not know (a typo is never ignored). */
  readonly unknownFlags: readonly string[];
}

/**
 * ⭐⭐ Read the command line of the rebuild.
 * ⭐ A flag that is not known is REPORTED, never ignored: a typo in
 *   `--allow-live` must not turn into a silent refusal.
 */
export function parseRebuildCli(argv: readonly string[]): RebuildCliOptions {
  let yes = false;
  let allowLive = false;
  let help = false;
  const unknownFlags: string[] = [];
  for (const argument of argv) {
    if (argument === REBUILD_YES_FLAG) {
      yes = true;
      continue;
    }
    if (argument === REBUILD_ALLOW_LIVE_FLAG) {
      allowLive = true;
      continue;
    }
    if (argument === REBUILD_HELP_FLAG || argument === '-h') {
      help = true;
      continue;
    }
    unknownFlags.push(argument);
  }
  return { yes, allowLive, help, unknownFlags };
}

/** ⭐⭐⭐ THE EXIT CODE OF A FAILURE (the code of the refusal decides). */
export function rebuildExitCodeOf(error: unknown): number {
  if (error instanceof RebuildRefusalError) {
    if (error.code === REBUILD_CODES.needsYes) return REBUILD_EXIT_CODES.missingFirstConsent;
    if (error.code === REBUILD_CODES.needsAllowLive) return REBUILD_EXIT_CODES.missingSecondConsent;
    if (error.code === REBUILD_CODES.unknownFlag) return REBUILD_EXIT_CODES.unknownFlag;
    if (error.code === REBUILD_CODES.databaseNameNotAllowed) {
      return REBUILD_EXIT_CODES.databaseNameNotAllowed;
    }
  }
  return REBUILD_EXIT_CODES.failed;
}

/** ⭐⭐⭐ THE LINE THAT NAMES THE CONSENT THAT IS MISSING. */
export function rebuildHintOf(error: unknown): string | null {
  if (!(error instanceof RebuildRefusalError)) return null;
  if (error.code === REBUILD_CODES.needsYes) {
    return `the rebuild deletes the local database - it needs ${REBUILD_YES_FLAG}`;
  }
  if (error.code === REBUILD_CODES.needsAllowLive) {
    return `the rebuild drops the live database - it needs ${REBUILD_ALLOW_LIVE_FLAG}`;
  }
  if (error.code === REBUILD_CODES.unknownFlag) {
    return `the flags of the rebuild are ${REBUILD_YES_FLAG} and ${REBUILD_ALLOW_LIVE_FLAG}`;
  }
  if (error.code === REBUILD_CODES.databaseNameNotAllowed) {
    return `the name of the database must be in the closed list (${REBUILD_ALLOWED_DATABASES.join(', ')})`;
  }
  return null;
}

// ------------------------------------------------------------ the rebuild

const ROOT = path.resolve(import.meta.dirname, '..');

export interface RebuildReport {
  readonly steps: string[];
  readonly databaseName: string;
}

/**
 * ⭐⭐⭐ THE REBUILD (the rule of the seal).
 * ⛔ The consent is checked INSIDE this function ⇒ a caller that
 *   forgets it cannot reach the DROP: the refusal happens before the
 *   first connection.
 * ⛔ The name of the database is checked before the first connection
 *   too ⇒ nothing is touched when the name is not in the closed list.
 */
export async function rebuildDatabase(options: {
  readonly yes: boolean;
  readonly allowLive: boolean;
  readonly root?: string;
}): Promise<RebuildReport> {
  // ⭐⭐⭐ WAVE 08 (w8-6): the consent is checked FIRST, inside the
  //   function that drops the database.
  assertRebuildAllowed(options);
  const root = options.root ?? ROOT;
  // ⭐⭐⭐ WAVE 08 (w8-6): the modules of the server are loaded WHEN
  //   they are needed ⇒ the seal can be proved without a server and
  //   without a database.
  const { loadConfig } = await import('../server/config.ts');
  const { createPool, ADMIN_STATEMENT_TIMEOUT_MS } = await import('../server/db/pool.ts');
  const { ensureDatabase, runMigrations, seedDatabase } = await import('../server/db/setup.ts');
  const config = loadConfig(process.env, root, { requirePassword: false });
  // ⭐⭐⭐ WAVE 08 (w8-6): the name of the database is LOCKED before a
  //   single connection is opened.
  const databaseName = assertRebuildDatabaseAllowed(config.databaseName);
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
      [databaseName],
    );
    await admin.query(`drop database if exists ${quoteIdent(config.databaseName)} with (force)`);
    steps.push(`database ${databaseName} dropped`);
  } finally {
    await admin.end();
  }

  steps.push(
    ...(await ensureDatabase({
      superuserUrl,
      databaseName,
      host: '127.0.0.1',
      port: Number(process.env['WASL_PG_PORT'] ?? '5432'),
      appPassword,
      ownerPassword,
      testPasscode: config.testPasscode,
    })),
  );

  const ownerUrl = `postgresql://wasl_owner:${encodeURIComponent(ownerPassword)}@127.0.0.1:${
    process.env['WASL_PG_PORT'] ?? '5432'
  }/${databaseName}`;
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
        database: databaseName,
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
  return { steps, databaseName };
}

// ------------------------------------------------------------ the command

/**
 * ⭐⭐⭐ THE TEXT OF A FAILURE (fail closed).
 * ⭐ The module of the safety redacts the secrets of the text.
 * ⛔ When that module is not here, ONLY the code of the refusal is
 *   printed ⇒ a secret can never reach the terminal.
 */
function safeTextOf(error: unknown, redact: ((text: string) => string) | null): string {
  const message = error instanceof Error ? error.message : String(error);
  if (redact !== null) return redact(message);
  if (error instanceof RebuildRefusalError) return error.code;
  return 'rebuild_failed';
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
  const cli = parseRebuildCli(process.argv.slice(2));
  if (cli.help) {
    process.stdout.write(`${REBUILD_USAGE}\n`);
    process.exitCode = REBUILD_EXIT_CODES.ok;
  } else if (cli.unknownFlags.length > 0) {
    process.stderr.write(`rebuild failed: ${REBUILD_CODES.unknownFlag}:${cli.unknownFlags.join(',')}\n`);
    process.stderr.write(`${REBUILD_USAGE}\n`);
    process.exitCode = REBUILD_EXIT_CODES.unknownFlag;
  } else {
    try {
      // ⭐⭐⭐ WAVE 08 (w8-6): the consent is checked BEFORE the
      //   database is touched: a refusal never drops anything.
      assertRebuildAllowed(cli);
      const report = await rebuildDatabase({ yes: cli.yes, allowLive: cli.allowLive });
      const text = report.steps.map((step) => `- ${step}`).join('\n');
      // ⭐⭐ WAVE 05 (rule ④): the guard proves that no secret is in the
      //   lines before they reach the terminal.
      const { assertNoSecretInText } = await import('../server/backup/safety.ts');
      assertNoSecretInText(text, [
        process.env['WASL_PG_PASSWORD'],
        process.env['WASL_PG_OWNER_PASSWORD'],
      ]);
      process.stdout.write(`${text}\n`);
      process.exitCode = REBUILD_EXIT_CODES.ok;
    } catch (error) {
      let redact: ((text: string) => string) | null = null;
      try {
        const safety = await import('../server/backup/safety.ts');
        redact = safety.redactSecrets;
      } catch {
        redact = null;
      }
      process.stderr.write(`rebuild failed: ${safeTextOf(error, redact)}\n`);
      const hint = rebuildHintOf(error);
      if (hint !== null) process.stderr.write(`${hint}\n`);
      process.exitCode = rebuildExitCodeOf(error);
    }
  }
}
