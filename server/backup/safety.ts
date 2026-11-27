// ============================================================
// WASL AI — WAVE 05 (w5-4) — the safety policy of the backup
// ------------------------------------------------------------
// ⭐ WHY THIS FILE EXISTS
//   The backup path had no rule about the database it touches.
//   A copy could land on the live database without anybody asking
//   for it, and the restore wrote into the target before it had
//   looked at the manifest.
// ⭐⭐ THE FOUR RULES (they are CODE, not documentation)
//   ① The live database is REFUSED unless the operator passes
//     `--allow-live` explicitly.
//   ② The default name of a copy is an independent one
//     (`wasl_backup_scratch`), never the live database.
//   ③ The restore CHECKS the manifest before it writes anything.
//   ④ No secret is ever written to a line or to a log.
// ⭐ THE FILE IS PURE
//   It imports nothing but `node:crypto`.
//   It never opens a connection and it never touches the disk.
//   ⇒ the rules can be proved without a server and without a
//     database, which is exactly what the drill of the wave does.
// ⛔ The rules are the DEFAULT: an operation that needs the live
//   database must say so out loud, every time.
// ============================================================

import crypto from 'node:crypto';

/** ⭐ The independent name of the database of a drill. */
export const DEFAULT_SCRATCH_DATABASE = 'wasl_backup_scratch';

/** ⭐ The flag that allows an operation to touch the live database. */
export const ALLOW_LIVE_FLAG = '--allow-live';

/** ⭐ The flag that names the source database of a copy. */
export const SOURCE_FLAG = '--source';

/** ⭐ The flag that names the target database of a copy. */
export const TARGET_FLAG = '--target';

/** ⭐ The flag that asks the tool for its usage. */
export const HELP_FLAG = '--help';

/**
 * ⭐⭐ The names that are NEVER the target of a copy.
 * ⛔ They are refused even with `--allow-live`: they belong to
 *   the cluster, not to the application.
 */
export const PROTECTED_DATABASE_NAMES: readonly string[] = Object.freeze([
  'postgres',
  'template0',
  'template1',
]);

/** ⭐ The role of a database in a copy. */
export type DatabaseRole = 'source' | 'target';

/** ⭐⭐ The error codes of the policy (a code never carries a secret). */
export const SAFETY_CODES = Object.freeze({
  sourceNameInvalid: 'backup_source_name_invalid',
  targetNameInvalid: 'restore_target_name_invalid',
  sourceIsProtected: 'backup_source_is_protected',
  targetIsProtected: 'restore_target_is_protected',
  sourceIsLive: 'backup_source_is_live',
  targetIsLive: 'restore_target_is_live',
  manifestMissing: 'backup_manifest_missing',
  manifestVersionUnknown: 'backup_manifest_version_unknown',
  manifestMismatch: 'backup_manifest_mismatch',
  rowCountMismatch: 'backup_row_count_mismatch',
  secretInOutput: 'backup_secret_in_output',
});

/** ⭐ The rule that decides whether a database may be used. */
export interface DatabasePolicy {
  /** ⭐ The database of the application (the live one). */
  readonly liveDatabase: string;
  /** ⭐ The operator said out loud that the live database is allowed. */
  readonly allowLive: boolean;
}

/** ⭐ Is the name a valid identifier of a PostgreSQL database? */
export function isValidDatabaseName(name: string): boolean {
  return /^[a-z_][a-z0-9_]{0,62}$/.test(name);
}

/** ⭐ Is the name one of the databases of the cluster? */
export function isProtectedDatabaseName(name: string): boolean {
  return PROTECTED_DATABASE_NAMES.includes(name);
}

/** ⭐⭐ Is the name the database of the application? */
export function isLiveDatabaseName(name: string, liveDatabase: string): boolean {
  return name === liveDatabase;
}

/**
 * ⭐⭐⭐ THE RULE ① — the live database is refused by default.
 * ⛔ The refusal is a THROWN ERROR with a code: it cannot be
 *   missed and it cannot be mistaken for a success.
 * ⭐ The protected names of the cluster are refused ALWAYS.
 */
export function assertDatabaseAllowed(
  name: string,
  policy: DatabasePolicy,
  role: DatabaseRole,
): void {
  if (!isValidDatabaseName(name)) {
    throw new Error(role === 'source' ? SAFETY_CODES.sourceNameInvalid : SAFETY_CODES.targetNameInvalid);
  }
  if (isProtectedDatabaseName(name)) {
    throw new Error(role === 'source' ? SAFETY_CODES.sourceIsProtected : SAFETY_CODES.targetIsProtected);
  }
  if (isLiveDatabaseName(name, policy.liveDatabase) && !policy.allowLive) {
    throw new Error(role === 'source' ? SAFETY_CODES.sourceIsLive : SAFETY_CODES.targetIsLive);
  }
}

/** ⭐⭐ THE RULE ② — the default name of a copy is an independent one. */
export function defaultScratchDatabase(): string {
  return DEFAULT_SCRATCH_DATABASE;
}

/** ⭐⭐ The source of a copy: the rule ① and the rule ② together. */
export interface ResolvedSource {
  /** ⭐ The name of the database the copy reads. */
  readonly database: string;
  /** ⭐ The copy reads the live database (the operator asked for it). */
  readonly isLive: boolean;
}

/**
 * ⭐⭐ Resolve the source of a copy.
 * ⭐ No name given and no permission ⇒ the independent scratch name.
 * ⭐ No name given but the permission ⇒ the live database (the
 *   operator asked for the real backup).
 * ⭐ A name given ⇒ the rules decide, and the live one is refused
 *   unless the permission is there.
 */
export function resolveSourceDatabase(options: {
  readonly requested: string | null;
  readonly liveDatabase: string;
  readonly allowLive: boolean;
}): ResolvedSource {
  if (options.requested === null) {
    if (options.allowLive) {
      assertDatabaseAllowed(options.liveDatabase, options, 'source');
      return { database: options.liveDatabase, isLive: true };
    }
    return { database: DEFAULT_SCRATCH_DATABASE, isLive: false };
  }
  assertDatabaseAllowed(options.requested, options, 'source');
  return {
    database: options.requested,
    isLive: isLiveDatabaseName(options.requested, options.liveDatabase),
  };
}

/**
 * ⭐⭐ Resolve the target of a copy.
 * ⭐ No name given ⇒ the independent scratch name, NEVER the live one.
 * ⭐ A name given ⇒ the rules decide.
 */
export function resolveTargetDatabase(options: {
  readonly requested: string | null;
  readonly liveDatabase: string;
  readonly allowLive: boolean;
}): string {
  const requested = options.requested ?? DEFAULT_SCRATCH_DATABASE;
  assertDatabaseAllowed(requested, options, 'target');
  return requested;
}

/** ⭐ The options of the command line of the backup path. */
export interface BackupCliOptions {
  /** ⭐ The operator passed `--allow-live`. */
  readonly allowLive: boolean;
  /** ⭐ The source database the operator named. */
  readonly source: string | null;
  /** ⭐ The target database the operator named. */
  readonly target: string | null;
  /** ⭐ The arguments that are not a flag. */
  readonly positional: readonly string[];
  /** ⭐ The flags the tool does not know (a typo must not be ignored). */
  readonly unknownFlags: readonly string[];
  /** ⭐ The operator asked for the usage. */
  readonly help: boolean;
}

/**
 * ⭐⭐ Read the command line of the backup path.
 * ⭐ A flag that is not known is REPORTED, never ignored: a typo
 *   in `--allow-live` must not turn into a silent refusal.
 */
export function parseBackupCli(argv: readonly string[]): BackupCliOptions {
  let allowLive = false;
  let source: string | null = null;
  let target: string | null = null;
  let help = false;
  const positional: string[] = [];
  const unknownFlags: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    if (argument === ALLOW_LIVE_FLAG) {
      allowLive = true;
      continue;
    }
    if (argument === HELP_FLAG || argument === '-h') {
      help = true;
      continue;
    }
    if (argument === SOURCE_FLAG || argument === TARGET_FLAG) {
      const value = argv[index + 1] ?? '';
      if (value === '' || value.startsWith('--')) {
        unknownFlags.push(argument);
        continue;
      }
      if (argument === SOURCE_FLAG) source = value;
      else target = value;
      index += 1;
      continue;
    }
    if (argument.startsWith(`${SOURCE_FLAG}=`)) {
      source = argument.slice(SOURCE_FLAG.length + 1);
      continue;
    }
    if (argument.startsWith(`${TARGET_FLAG}=`)) {
      target = argument.slice(TARGET_FLAG.length + 1);
      continue;
    }
    if (argument.startsWith('-')) {
      unknownFlags.push(argument);
      continue;
    }
    positional.push(argument);
  }

  return { allowLive, source, target, positional, unknownFlags, help };
}

// ------------------------------------------------------------ the manifest

/** ⭐⭐ The facts of a manifest (what the backup promises). */
export interface ManifestFacts {
  readonly manifest_version: number;
  readonly cipher: string;
  readonly plain_sha256: string;
  readonly artifact_sha256: string;
  readonly plain_bytes: number;
  readonly artifact_bytes: number;
  readonly key_fingerprint: string;
}

/** ⭐ One difference between the manifest and the artifact. */
export interface ManifestProblem {
  /** ⭐ The field that differs. */
  readonly field: string;
  /** ⭐ What the manifest says. */
  readonly expected: string;
  /** ⭐ What the artifact really holds. */
  readonly actual: string;
}

/** ⭐⭐ The verdict of the check of the manifest. */
export interface ManifestCheck {
  /** ⭐ Every fact agrees. */
  readonly ok: boolean;
  /** ⭐ The differences (empty when everything agrees). */
  readonly problems: readonly ManifestProblem[];
}

/** ⭐ The versions of the manifest this build understands. */
export const KNOWN_MANIFEST_VERSIONS: readonly number[] = Object.freeze([1, 2]);

/** ⭐⭐ Is the version of the manifest one this build understands? */
export function isKnownManifestVersion(version: number): boolean {
  return KNOWN_MANIFEST_VERSIONS.includes(version);
}

/**
 * ⭐⭐⭐ THE RULE ③ — the manifest is checked BEFORE anything is written.
 * ⭐ The check compares the fingerprint of the key, the cipher, the
 *   two hashes and the two sizes.
 * ⛔ A difference is a REFUSAL: the restore stops before it writes.
 */
export function checkManifestFacts(
  manifest: ManifestFacts,
  actual: ManifestFacts,
): ManifestCheck {
  const problems: ManifestProblem[] = [];
  const compare = (field: keyof ManifestFacts): void => {
    const expected = String(manifest[field]);
    const found = String(actual[field]);
    if (expected !== found) problems.push({ field, expected, actual: found });
  };
  // ⭐ The order of the comparison is the order of the answer: the
  //   encrypted bytes first, then their size, then the clear text.
  compare('artifact_sha256');
  compare('artifact_bytes');
  compare('plain_sha256');
  compare('plain_bytes');
  compare('cipher');
  compare('key_fingerprint');
  return { ok: problems.length === 0, problems };
}

// ------------------------------------------------------------ the rows

/** ⭐ One difference between the rows of the manifest and the rows. */
export interface RowCountProblem {
  /** ⭐ The table that differs. */
  readonly table: string;
  /** ⭐ The number of rows the manifest promised. */
  readonly expected: number | null;
  /** ⭐ The number of rows that are really there. */
  readonly actual: number | null;
}

/** ⭐⭐ The verdict of the check of the rows. */
export interface RowCountCheck {
  /** ⭐ Every table agrees. */
  readonly ok: boolean;
  /** ⭐ The differences (empty when everything agrees). */
  readonly problems: readonly RowCountProblem[];
  /** ⭐ The number of tables that were compared. */
  readonly compared: number;
  /** ⭐ The manifest holds no row counts (an old backup). */
  readonly skipped: boolean;
}

/**
 * ⭐⭐ Compare the rows of the manifest with the rows that came back.
 * ⭐ A table that is missing on one side is a difference.
 * ⛔ A difference is a REFUSAL: the restore stops.
 */
export function compareRowCounts(
  expected: Readonly<Record<string, number>> | null | undefined,
  actual: Readonly<Record<string, number>>,
): RowCountCheck {
  if (expected === null || expected === undefined || Object.keys(expected).length === 0) {
    return { ok: true, problems: [], compared: 0, skipped: true };
  }
  const problems: RowCountProblem[] = [];
  const tables = new Set<string>([...Object.keys(expected), ...Object.keys(actual)]);
  for (const table of tables) {
    const promised = expected[table];
    const found = actual[table];
    if (promised === undefined || found === undefined) {
      problems.push({
        table,
        expected: promised ?? null,
        actual: found ?? null,
      });
      continue;
    }
    if (promised !== found) problems.push({ table, expected: promised, actual: found });
  }
  return {
    ok: problems.length === 0,
    problems,
    compared: tables.size,
    skipped: false,
  };
}

/**
 * ⭐⭐ Are the two sets of rows the same?
 * ⭐ The backup measures the rows before the copy and after it: when
 *   the two are the same, the source did not move and the rows of the
 *   manifest are a promise the restore can hold it to.
 */
export function sameRowCounts(
  left: Readonly<Record<string, number>>,
  right: Readonly<Record<string, number>>,
): boolean {
  const leftNames = Object.keys(left);
  const rightNames = Object.keys(right);
  if (leftNames.length !== rightNames.length) return false;
  for (const name of leftNames) {
    if (left[name] !== right[name]) return false;
  }
  return true;
}

/**
 * ⭐⭐⭐ THE VERDICT OF THE ROWS.
 * ⭐ A difference of a QUIET source is a FAILURE: the copy is refused.
 * ⭐ A difference of a MOVING source is a WARNING: the drill of the
 *   live database would fail for a reason that has nothing to do with
 *   the copy, and the manifest says that the source was moving.
 * ⭐ The decision is PURE: it is decided before anything is written.
 */
export interface RowVerdict {
  /** ⭐ The rows agree (or the comparison was skipped). */
  readonly ok: boolean;
  /** ⭐ The source was quiet: a difference is a failure. */
  readonly strict: boolean;
  /** ⭐ The differences that are a warning and not a failure. */
  readonly warnings: readonly string[];
  /** ⭐ The full check (the number of tables that were compared). */
  readonly check: RowCountCheck;
}

export function judgeRowCounts(options: {
  readonly expected: Readonly<Record<string, number>> | null | undefined;
  readonly actual: Readonly<Record<string, number>>;
  readonly strict: boolean;
}): RowVerdict {
  const check = compareRowCounts(options.expected, options.actual);
  const warnings = check.problems.map(
    (problem) =>
      `${problem.table}: ${String(problem.expected)} != ${String(problem.actual)}`,
  );
  return {
    ok: check.ok,
    strict: options.strict,
    warnings: check.ok ? [] : warnings,
    check,
  };
}

// ------------------------------------------------------------ the secrets

/**
 * ⭐⭐⭐ THE RULE ④ — no secret leaves the process.
 * ⭐ The secret of a connection string is replaced by a mask.
 * ⭐ The value of a secret in a text is replaced by a mask.
 * ⛔ The mask is what the operator sees: the tool never prints the
 *   secret, not even in an error message.
 */
export function redactSecrets(text: string): string {
  return text
    .replace(
      /(\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql):\/\/[^\s:/@"']+):([^\s/@"'\\]+)@/g,
      '$1:***@',
    )
    .replace(
      /(\b(?:PGPASSWORD|password|passwd|pwd|passcode|secret|token)\s*=\s*)("[^"]*"|'[^']*'|[^\s,;"']+)/gi,
      '$1***',
    );
}

/**
 * ⭐⭐⭐ Guard the output: refuse to print a secret.
 * ⛔ The guard is a THROWN ERROR: a line that carries a secret
 *   never reaches the terminal and never reaches the log.
 */
export function assertNoSecretInText(
  text: string,
  secrets: readonly (string | undefined | null)[],
): void {
  for (const secret of secrets) {
    if (typeof secret !== 'string') continue;
    if (secret.length < 4) continue;
    if (text.includes(secret)) throw new Error(SAFETY_CODES.secretInOutput);
  }
}

/** ⭐⭐ The fingerprint of a key: the first sixteen characters of its hash. */
export function fingerprintOf(key: Buffer): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/** ⭐⭐ The usage of the backup path (no secret, no name of a person). */
export const BACKUP_USAGE = [
  'usage:',
  '  db:backup [--source <database>] [--allow-live]',
  '  db:restore <artifact> [--target <database>] [--allow-live]',
  '  db:verify <artifact>',
  '  db:rebuild --yes --allow-live',
  `the default database of a copy is ${DEFAULT_SCRATCH_DATABASE}`,
  `the live database is refused unless ${ALLOW_LIVE_FLAG} is passed`,
].join('\n');
