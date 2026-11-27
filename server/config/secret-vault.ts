// ============================================================
// WASL AI — wave 7 (w7-4) — the local secret vault
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It gives the application ONE place where a secret is read from:
//   a local vault (a JSON file that lives OUTSIDE the repository,
//   with the mode 0600), and it rotates the value of a key without
//   ever writing the old value anywhere.
//
// ⭐⭐ THE EIGHT RULES
//   ① THE VAULT IS A JSON FILE OUTSIDE THE REPOSITORY.
//     ⭐ The path comes from the environment variable
//       `WASL_SECRET_VAULT` or from an explicit option.
//     ⛔ The writers REFUSE a path that is under the root of the
//       project ⇒ the vault is never created inside the repository.
//   ② THE MODE OF THE FILE IS 0600 (0400 is accepted too).
//     ⛔ A wider mode is refused: the file is read by the owner
//       only.
//   ③ A KEY IS ASKED FOR BY ITS FINGERPRINT (the hash of the
//     value), never by its text.
//     ⭐ The caller declares the hash it expects and the loader
//       proves that the value of the vault hashes to it.
//   ④ THE LOADER REFUSES FOUR SHAPES (and it names the shape):
//     a missing file · a wide mode · a missing key · a value of
//     the wrong type.
//   ⑤ THE ROTATION WRITES THE NEW VALUE AND ITS NEW FINGERPRINT.
//     ⛔ The old value is never written: not in the vault, not in
//       the audit log, not in the output of the tool and not in an
//       error message.
//   ⑥ THE AUDIT LOG CARRIES THE FINGERPRINT ONLY.
//     ⭐ It is the rule of `server/log.ts`: a fingerprint, not a
//       text. ⛔ The fingerprint of the OLD value is not written
//       either (a hash of an old value would allow an offline
//       check of a guessed old value).
//   ⑦ WHEN A VAULT IS CONFIGURED, IT IS THE ONLY SOURCE.
//     ⛔ There is no silent fallback to the environment: a broken
//       vault is a visible failure, never a quiet downgrade.
//   ⑧ NO EXTERNAL SERVICE AND NO PURCHASE.
//     ⭐ The vault is a file on the machine of the operator: there
//       is nothing to call, no account to open and nothing to pay.
//
// ⛔ The module uses the built-ins of Node only (no dependency).
// ⛔ It never opens a network and it never opens a database.
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐ The environment variable that holds the path of the vault. */
export const SECRET_VAULT_ENV = 'WASL_SECRET_VAULT';

/** ⭐ The version of the format of the vault file. */
export const SECRET_VAULT_VERSION = 1;

/** ⭐ The mode that the vault file must have. */
export const VAULT_FILE_MODE = 0o600;

/** ⭐ The modes that are accepted (the owner reads and writes, nobody else). */
export const ALLOWED_VAULT_MODES: readonly number[] = Object.freeze([0o400, 0o600]);

/** ⭐ The algorithm of the fingerprint. */
export const FINGERPRINT_ALGORITHM = 'sha256';

/** ⭐ The number of hexadecimal characters of the fingerprint. */
export const FINGERPRINT_HEX_LENGTH = 64;

/** ⭐ The prefix of the fingerprint (the algorithm and the separator). */
export const FINGERPRINT_PREFIX = 'sha256:';

/** ⭐ The length of the whole fingerprint (the prefix and the hash). */
export const FINGERPRINT_LENGTH = FINGERPRINT_PREFIX.length + FINGERPRINT_HEX_LENGTH;

/** ⭐ The name of the audit log that sits next to the vault. */
export const AUDIT_LOG_NAME = 'secret-vault-audit.log';

/** ⭐ The prefix of the name of the temporary file of an atomic write. */
const TEMPORARY_PREFIX = '.secret-vault-';

/** ⭐ The codes of the refusals (stable ⇒ a report can be counted by them). */
export const VAULT_ERROR_CODES = Object.freeze({
  pathMissing: 'vault_path_missing',
  insideRepository: 'vault_inside_repository',
  missing: 'vault_missing',
  permissions: 'vault_permissions',
  unreadable: 'vault_unreadable',
  invalid: 'vault_invalid',
  versionUnsupported: 'vault_version_unsupported',
  exists: 'vault_exists',
  keyMissing: 'key_missing',
  valueTypeInvalid: 'value_type_invalid',
  valueEmpty: 'value_empty',
  fingerprintInvalid: 'fingerprint_invalid',
  fingerprintMismatch: 'fingerprint_mismatch',
  secretMissing: 'secret_missing',
  badCall: 'bad_call',
});

/** ⭐⭐⭐ One refusal of the vault (the code is the contract of the error). */
export class SecretVaultError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SecretVaultError';
    this.code = code;
  }
}

/** ⭐⭐ One secret of the vault: its value and the fingerprint of that value. */
export interface VaultSecretEntry {
  /** ⭐ The hash of the value (`sha256:` and sixty four hexadecimal characters). */
  readonly fingerprint: string;
  /** ⭐ The value itself (it never leaves the machine). */
  readonly value: string;
  /** ⭐ The date of the last rotation (null when the key was never rotated). */
  readonly rotated_at: string | null;
}

/** ⭐⭐ The file of the vault. */
export interface SecretVaultFile {
  readonly version: number;
  readonly created_at: string;
  readonly secrets: Readonly<Record<string, VaultSecretEntry>>;
}

/**
 * ⭐⭐ One entry of the file as it was read (the types are not forced).
 * ⭐ The types are kept as they are on purpose: the inspection
 *   must be able to REPORT a value of the wrong type instead of
 *   losing it.
 */
interface RawVaultEntry {
  readonly fingerprint: unknown;
  readonly value: unknown;
  readonly rotated_at: unknown;
}

/** ⭐⭐ The file of the vault as it was read (the types are not forced). */
interface RawVaultFile {
  readonly version: number;
  readonly created_at: string;
  readonly secrets: Readonly<Record<string, RawVaultEntry>>;
}

/** ⭐⭐ A secret that was read from the vault. */
export interface LoadedSecret {
  readonly key: string;
  readonly value: string;
  readonly fingerprint: string;
  readonly source: 'vault';
}

/** ⭐⭐ A secret that was resolved for the application. */
export interface ResolvedSecret {
  readonly key: string;
  readonly value: string;
  /** ⭐ `vault` when the vault answered, `environment` when the environment did. */
  readonly source: 'vault' | 'environment';
  /** ⭐ The fingerprint of the value (never the value). */
  readonly fingerprint: string;
}

/** ⭐⭐ The report of the inspection of a vault. */
export interface VaultCheckEntry {
  readonly key: string;
  /** ⭐ The fingerprint of the value (a hash, never the text). */
  readonly fingerprint: string;
  /** ⭐ The length of the fingerprint (the number of hexadecimal characters). */
  readonly fingerprint_length: number;
  /** ⭐ True when the stored fingerprint is the hash of the stored value. */
  readonly fingerprint_ok: boolean;
  /** ⭐ The type of the value (`string` when the value can be used). */
  readonly value_type: string;
  readonly rotated_at: string | null;
}

export interface VaultCheckError {
  readonly code: string;
  readonly key: string | null;
}

export interface VaultCheckReport {
  readonly ok: boolean;
  readonly vault_path: string;
  /** ⭐ The mode of the file in octal (`0600`). */
  readonly mode: string;
  readonly mode_ok: boolean;
  /** ⭐ The number of the keys of the vault. */
  readonly keys: number;
  readonly entries: readonly VaultCheckEntry[];
  /** ⭐ The refusals that the inspection found. */
  readonly errors: readonly VaultCheckError[];
}

// ------------------------------------------------------------ the helpers

/** ⭐⭐ The root of the project (the default root of the "outside the repository" rule). */
export function defaultRepoRoot(): string {
  return path.resolve(import.meta.dirname, '../..');
}

/** ⭐⭐ The fingerprint of a value: the algorithm and the hash, never the text. */
export function fingerprintOf(value: string): string {
  return `${FINGERPRINT_PREFIX}${crypto.createHash('sha256').update(value, 'utf8').digest('hex')}`;
}

/** ⭐⭐ Is the string the shape of a fingerprint? */
export function isFingerprint(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^${FINGERPRINT_PREFIX}[0-9a-f]{${FINGERPRINT_HEX_LENGTH}}$`).test(value);
}

/** ⭐⭐ The mode of a file (the three low bits of the permissions). */
export function fileModeOf(filePath: string): number {
  return fs.statSync(filePath).mode & 0o777;
}

/** ⭐⭐ Is the mode one of the accepted ones? */
export function isAllowedVaultMode(mode: number): boolean {
  return ALLOWED_VAULT_MODES.includes(mode);
}

/** ⭐⭐ Is the path inside the repository? */
export function isInsideRepository(vaultPath: string, repoRoot: string): boolean {
  const target = path.resolve(vaultPath);
  const root = path.resolve(repoRoot);
  if (target === root) return true;
  const relative = path.relative(root, target);
  if (relative === '') return true;
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** ⭐⭐⭐ Refuse a path that is inside the repository (rule ①). */
export function assertOutsideRepository(vaultPath: string, repoRoot: string): void {
  if (isInsideRepository(vaultPath, repoRoot)) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.insideRepository,
      `the vault must live outside the repository (${repoRoot})`,
    );
  }
}

/** ⭐⭐ The path of the vault: the explicit one wins, then the environment. */
export function resolveVaultPath(
  options: { readonly explicit?: string | null; readonly env?: NodeJS.ProcessEnv } = {},
): string {
  const env = options.env ?? process.env;
  const raw = options.explicit ?? env[SECRET_VAULT_ENV] ?? '';
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.pathMissing,
      `${SECRET_VAULT_ENV} is not set and no vault path was given`,
    );
  }
  return path.resolve(raw);
}

/** ⭐⭐ The path of the audit log: it sits next to the vault (outside the repository). */
export function auditLogPath(vaultPath: string): string {
  return path.join(path.dirname(path.resolve(vaultPath)), AUDIT_LOG_NAME);
}

// ------------------------------------------------------------ the reading

/** ⭐⭐⭐ Read the shape of the file (the version and the keys). */
function readVaultShape(parsed: unknown): RawVaultFile {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new SecretVaultError(VAULT_ERROR_CODES.invalid, 'the vault file is not an object');
  }
  const record = parsed as Record<string, unknown>;
  const version = record['version'];
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new SecretVaultError(VAULT_ERROR_CODES.invalid, 'the version of the vault file is not a number');
  }
  if (version !== SECRET_VAULT_VERSION) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.versionUnsupported,
      `the version of the vault file is not supported (${version})`,
    );
  }
  const rawSecrets = record['secrets'];
  if (typeof rawSecrets !== 'object' || rawSecrets === null || Array.isArray(rawSecrets)) {
    throw new SecretVaultError(VAULT_ERROR_CODES.invalid, 'the secrets of the vault file are not an object');
  }
  const secrets: Record<string, RawVaultEntry> = {};
  for (const [key, value] of Object.entries(rawSecrets as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new SecretVaultError(VAULT_ERROR_CODES.invalid, `the entry of the key ${key} is not an object`);
    }
    const entry = value as Record<string, unknown>;
    secrets[key] = {
      fingerprint: entry['fingerprint'],
      value: entry['value'],
      rotated_at: entry['rotated_at'],
    };
  }
  const createdAt = record['created_at'];
  return {
    version,
    created_at: typeof createdAt === 'string' ? createdAt : '',
    secrets,
  };
}

/** ⭐⭐ Read the file of the vault and refuse every shape that cannot be used. */
export function readVaultFile(
  vaultPath: string,
  options: { readonly repoRoot?: string; readonly requireOutsideRepository?: boolean } = {},
): { readonly file: RawVaultFile; readonly mode: number } {
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  if (options.requireOutsideRepository !== false) {
    assertOutsideRepository(vaultPath, repoRoot);
  }
  const target = path.resolve(vaultPath);
  let stats: fs.Stats;
  try {
    stats = fs.statSync(target);
  } catch {
    throw new SecretVaultError(VAULT_ERROR_CODES.missing, `the vault file is not there: ${target}`);
  }
  if (!stats.isFile()) {
    throw new SecretVaultError(VAULT_ERROR_CODES.missing, `the vault path is not a file: ${target}`);
  }
  const mode = stats.mode & 0o777;
  if (!isAllowedVaultMode(mode)) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.permissions,
      `the mode of the vault must be 0600 (it is ${mode.toString(8).padStart(4, '0')})`,
    );
  }
  let text: string;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    throw new SecretVaultError(VAULT_ERROR_CODES.unreadable, `the vault file cannot be read: ${target}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SecretVaultError(VAULT_ERROR_CODES.invalid, 'the vault file is not a valid JSON');
  }
  return { file: readVaultShape(parsed), mode };
}

/**
 * ⭐⭐ Read the file of the vault and force the shape of every entry.
 * ⛔ A value that is not a string and a fingerprint that is not the
 *   shape of a fingerprint are refused here (they never reach the
 *   caller as a usable secret).
 */
export function loadVaultFile(
  vaultPath: string,
  options: { readonly repoRoot?: string; readonly requireOutsideRepository?: boolean } = {},
): SecretVaultFile {
  const raw = readVaultFile(vaultPath, options);
  const secrets: Record<string, VaultSecretEntry> = {};
  for (const [key, entry] of Object.entries(raw.file.secrets)) {
    if (typeof entry.value !== 'string') {
      throw new SecretVaultError(
        VAULT_ERROR_CODES.valueTypeInvalid,
        `the value of the key ${key} is not a string`,
      );
    }
    if (entry.value.length === 0) {
      throw new SecretVaultError(VAULT_ERROR_CODES.valueEmpty, `the value of the key ${key} is empty`);
    }
    if (!isFingerprint(entry.fingerprint)) {
      throw new SecretVaultError(
        VAULT_ERROR_CODES.fingerprintInvalid,
        `the fingerprint of the key ${key} is not the shape of a fingerprint`,
      );
    }
    secrets[key] = {
      fingerprint: entry.fingerprint,
      value: entry.value,
      rotated_at: typeof entry.rotated_at === 'string' ? entry.rotated_at : null,
    };
  }
  return {
    version: raw.file.version,
    created_at: raw.file.created_at,
    secrets,
  };
}

// ------------------------------------------------------------ the loading

export interface LoadSecretOptions {
  readonly vaultPath: string;
  readonly key: string;
  /** ⭐⭐ The fingerprint that the caller expects (the hash, never the text). */
  readonly expectedFingerprint?: string | null;
  readonly repoRoot?: string;
}

/** ⭐⭐⭐ Load one secret of the vault by its key and by its fingerprint. */
export function loadSecret(options: LoadSecretOptions): LoadedSecret {
  const vault = loadVaultFile(options.vaultPath, { repoRoot: options.repoRoot });
  const entry = vault.secrets[options.key];
  if (entry === undefined) {
    throw new SecretVaultError(VAULT_ERROR_CODES.keyMissing, `the key ${options.key} is not in the vault`);
  }
  const computed = fingerprintOf(entry.value);
  if (entry.fingerprint !== computed) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.fingerprintMismatch,
      `the fingerprint of the key ${options.key} does not match its value`,
    );
  }
  if (options.expectedFingerprint !== undefined && options.expectedFingerprint !== null) {
    if (options.expectedFingerprint !== computed) {
      throw new SecretVaultError(
        VAULT_ERROR_CODES.fingerprintMismatch,
        `the fingerprint of the key ${options.key} is not the expected one`,
      );
    }
  }
  return { key: options.key, value: entry.value, fingerprint: computed, source: 'vault' };
}

export interface ResolveSecretOptions {
  readonly key: string;
  readonly env?: NodeJS.ProcessEnv;
  /** ⭐ The path of the vault (the environment variable is used when it is absent). */
  readonly vaultPath?: string | null;
  readonly expectedFingerprint?: string | null;
  readonly repoRoot?: string;
}

/**
 * ⭐⭐⭐ Resolve a secret for the application.
 * ⭐ When a vault is configured it is the ONLY source (rule ⑦): a
 *   broken vault is a visible failure and never a quiet fallback
 *   to the environment.
 * ⭐ When no vault is configured the environment answers, as it
 *   did before the vault existed.
 */
export function resolveSecret(options: ResolveSecretOptions): ResolvedSecret {
  const env = options.env ?? process.env;
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const configured = options.vaultPath ?? env[SECRET_VAULT_ENV] ?? null;
  if (typeof configured === 'string' && configured.trim() !== '') {
    const loaded = loadSecret({
      vaultPath: configured,
      key: options.key,
      expectedFingerprint: options.expectedFingerprint ?? null,
      repoRoot,
    });
    return {
      key: options.key,
      value: loaded.value,
      source: 'vault',
      fingerprint: loaded.fingerprint,
    };
  }
  const fromEnv = env[options.key];
  if (typeof fromEnv !== 'string' || fromEnv === '') {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.secretMissing,
      `the secret ${options.key} is not in the vault and not in the environment`,
    );
  }
  return {
    key: options.key,
    value: fromEnv,
    source: 'environment',
    fingerprint: fingerprintOf(fromEnv),
  };
}

// ------------------------------------------------------------ the writing

/** ⭐⭐ Write the file of the vault (atomic, and the mode is 0600). */
export function writeVaultFile(vaultPath: string, vault: SecretVaultFile): void {
  const target = path.resolve(vaultPath);
  const directory = path.dirname(target);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temporary = path.join(
    directory,
    `${TEMPORARY_PREFIX}${process.pid}-${crypto.randomBytes(4).toString('hex')}.tmp`,
  );
  const text = `${JSON.stringify(vault, null, 2)}\n`;
  try {
    // ⭐⭐ The temporary file carries the mode 0600 from the first
    //   byte: the secret is never readable by anybody else, not
    //   even during the write.
    fs.writeFileSync(temporary, text, { mode: VAULT_FILE_MODE });
    fs.chmodSync(temporary, VAULT_FILE_MODE);
    fs.renameSync(temporary, target);
    fs.chmodSync(target, VAULT_FILE_MODE);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

export interface CreateVaultOptions {
  readonly vaultPath: string;
  /** ⭐ The keys and their values (the values are written once and never printed). */
  readonly entries: Readonly<Record<string, string>>;
  readonly repoRoot?: string;
  readonly now?: () => Date;
}

/** ⭐⭐⭐ Create the vault (rule ①: never inside the repository). */
export function createVault(options: CreateVaultOptions): SecretVaultFile {
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const target = path.resolve(options.vaultPath);
  assertOutsideRepository(target, repoRoot);
  if (fs.existsSync(target)) {
    throw new SecretVaultError(VAULT_ERROR_CODES.exists, `the vault file is already there: ${target}`);
  }
  const now = options.now ?? (() => new Date());
  const secrets: Record<string, VaultSecretEntry> = {};
  for (const [key, value] of Object.entries(options.entries)) {
    if (typeof value !== 'string' || value.length === 0) {
      throw new SecretVaultError(
        VAULT_ERROR_CODES.valueEmpty,
        `the value of the key ${key} is empty or is not a string`,
      );
    }
    secrets[key] = { fingerprint: fingerprintOf(value), value, rotated_at: null };
  }
  const vault: SecretVaultFile = {
    version: SECRET_VAULT_VERSION,
    created_at: now().toISOString(),
    secrets,
  };
  writeVaultFile(target, vault);
  return vault;
}

export interface RotateSecretOptions {
  readonly vaultPath: string;
  readonly key: string;
  /** ⭐⭐ The new value (it is written once and never printed). */
  readonly newValue: string;
  readonly repoRoot?: string;
  readonly now?: () => Date;
  readonly auditPath?: string;
}

export interface RotationResult {
  readonly key: string;
  /** ⭐ The NEW fingerprint (a hash, never a text). */
  readonly fingerprint: string;
  readonly rotated_at: string;
  readonly audit_path: string;
}

/** ⭐⭐⭐ Rotate the value of a key (rule ⑤ and rule ⑥). */
export function rotateSecret(options: RotateSecretOptions): RotationResult {
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const now = options.now ?? (() => new Date());
  const vault = loadVaultFile(options.vaultPath, { repoRoot });
  const entry = vault.secrets[options.key];
  if (entry === undefined) {
    throw new SecretVaultError(VAULT_ERROR_CODES.keyMissing, `the key ${options.key} is not in the vault`);
  }
  if (typeof options.newValue !== 'string' || options.newValue.length === 0) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.valueEmpty,
      `the new value of the key ${options.key} is empty or is not a string`,
    );
  }
  const stamp = now().toISOString();
  const fingerprint = fingerprintOf(options.newValue);
  const next: SecretVaultFile = {
    version: vault.version,
    created_at: vault.created_at,
    secrets: {
      ...vault.secrets,
      // ⭐⭐⭐ The old entry is REPLACED: the old value is not in
      //   the file that is written.
      [options.key]: { fingerprint, value: options.newValue, rotated_at: stamp },
    },
  };
  writeVaultFile(options.vaultPath, next);
  const auditPath = options.auditPath ?? auditLogPath(options.vaultPath);
  // ⭐⭐⭐ The audit line carries the fingerprint only: the new
  //   fingerprint, the name of the key and the date. ⛔ The value
  //   is not in it, and the fingerprint of the OLD value is not in
  //   it either.
  appendAuditLine(auditPath, {
    ts: stamp,
    event: 'secret_vault_rotation',
    key: options.key,
    fingerprint,
    rotation_id: `rot_${crypto.randomBytes(6).toString('hex')}`,
  });
  return { key: options.key, fingerprint, rotated_at: stamp, audit_path: auditPath };
}

/** ⭐⭐ One line of the audit log (the fields are the safe ones only). */
export interface AuditLine {
  readonly ts: string;
  readonly event: string;
  readonly key: string;
  readonly fingerprint: string;
  readonly rotation_id: string;
}

/** ⭐⭐ Append one line to the audit log (the mode of the log is 0600 too). */
export function appendAuditLine(auditPath: string, line: AuditLine): void {
  const target = path.resolve(auditPath);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  fs.appendFileSync(target, `${JSON.stringify(line)}\n`, { mode: VAULT_FILE_MODE });
  fs.chmodSync(target, VAULT_FILE_MODE);
}

// ------------------------------------------------------------ the inspection

/** ⭐⭐ Inspect the vault (it reports the refusals instead of throwing). */
export function checkVault(
  vaultPath: string,
  options: { readonly repoRoot?: string } = {},
): VaultCheckReport {
  const target = path.resolve(vaultPath);
  const errors: VaultCheckError[] = [];
  let stats: fs.Stats;
  try {
    stats = fs.statSync(target);
  } catch {
    errors.push({ code: VAULT_ERROR_CODES.missing, key: null });
    return {
      ok: false,
      vault_path: target,
      mode: '0000',
      mode_ok: false,
      keys: 0,
      entries: [],
      errors,
    };
  }
  const mode = stats.mode & 0o777;
  const modeOk = isAllowedVaultMode(mode);
  if (!modeOk) {
    errors.push({ code: VAULT_ERROR_CODES.permissions, key: null });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch {
    errors.push({ code: VAULT_ERROR_CODES.invalid, key: null });
    return {
      ok: false,
      vault_path: target,
      mode: mode.toString(8).padStart(4, '0'),
      mode_ok: modeOk,
      keys: 0,
      entries: [],
      errors,
    };
  }
  let raw: RawVaultFile;
  try {
    raw = readVaultShape(parsed);
  } catch (error) {
    errors.push({ code: (error as SecretVaultError).code, key: null });
    return {
      ok: false,
      vault_path: target,
      mode: mode.toString(8).padStart(4, '0'),
      mode_ok: modeOk,
      keys: 0,
      entries: [],
      errors,
    };
  }
  const entries: VaultCheckEntry[] = [];
  for (const [key, entry] of Object.entries(raw.secrets)) {
    const valueType = Array.isArray(entry.value) ? 'array' : typeof entry.value;
    let fingerprintOk = false;
    if (typeof entry.value !== 'string') {
      errors.push({ code: VAULT_ERROR_CODES.valueTypeInvalid, key });
    } else if (entry.value.length === 0) {
      errors.push({ code: VAULT_ERROR_CODES.valueEmpty, key });
    } else if (!isFingerprint(entry.fingerprint)) {
      errors.push({ code: VAULT_ERROR_CODES.fingerprintInvalid, key });
    } else if (entry.fingerprint !== fingerprintOf(entry.value)) {
      errors.push({ code: VAULT_ERROR_CODES.fingerprintMismatch, key });
    } else {
      fingerprintOk = true;
    }
    entries.push({
      key,
      fingerprint: typeof entry.fingerprint === 'string' ? entry.fingerprint : '',
      fingerprint_length:
        typeof entry.fingerprint === 'string'
          ? entry.fingerprint.replace(FINGERPRINT_PREFIX, '').length
          : 0,
      fingerprint_ok: fingerprintOk,
      value_type: valueType,
      rotated_at: typeof entry.rotated_at === 'string' ? entry.rotated_at : null,
    });
  }
  return {
    ok: errors.length === 0,
    vault_path: target,
    mode: mode.toString(8).padStart(4, '0'),
    mode_ok: modeOk,
    keys: entries.length,
    entries,
    errors,
  };
}
