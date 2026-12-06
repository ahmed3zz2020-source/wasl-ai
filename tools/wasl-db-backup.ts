// ============================================================
// WASL AI — FOUNDATION BUILD 03 / PHASE 01 (D-070) — M-72
// WAVE 05 (w5-4): the backup is safe by default
// ------------------------------------------------------------
// ⭐ One command to take a local backup of the synthetic database:
//   npm run db:backup -- --allow-live
// ⭐⭐ WHAT IT DOES (M-72):
//   1) the dump of the database is READ AS A STREAM (pg_dump writes to
//      its standard output, never to a file),
//   2) the stream is ENCRYPTED chunk by chunk (AES-256-GCM) and only
//      the encrypted bytes are written to the disk,
//   3) the encrypted result is written to a TEMPORARY file with the
//      mode 0600, flushed, and then PUBLISHED with an atomic rename,
//   4) the manifest is published the same way,
//   5) the published artifact is VERIFIED by reading it back, so a
//      broken backup can never be reported as a success.
// ⭐⭐⭐ THE RULES OF WAVE 05 (w5-4) — they are CODE:
//   ① The live database is REFUSED unless the operator passes
//     `--allow-live` out loud.
//   ② The default name of a copy is an independent one
//     (`wasl_backup_scratch`), never the live database.
//   ③ The restore CHECKS the manifest before it writes anything.
//   ④ No secret is written to a line or to a log: the secret of the
//     connection travels in the environment and never in the
//     arguments of the child process.
// ⛔ A failure of pg_dump, of the cipher or of the process removes the
//   temporary file and writes no manifest: a partial copy is never
//   published and never reported as a success.
// ⛔ No upload, no cloud service, no network call: the off-host copy
//   is a DESIGN (see docs/FOUNDATION-BUILD-02-PHASE-02-REPORT.md),
//   not a transfer that this tool performs.
// ⛔ The command fails closed: without a readable database it writes
//   nothing.
//
// ⭐⭐⭐ WAVE 08 (w8-1): THE VAULT OF THE BACKUP PATH
//   The secret of the connection (the password of the privileged
//   role) and the key of the encryption may be read from the local
//   vault of wave 7: a file OUTSIDE the repository with the mode
//   0600.
//   ⭐ The key is asked for BY ITS FINGERPRINT (never by its text).
//   ⛔ A broken vault (a missing file · a wide mode) is a VISIBLE
//     REFUSAL and never a quiet downgrade.
//   ⭐ Without a vault the behaviour of today is kept: the variable
//     of the environment still works and the local key file is still
//     created on demand.
//   ⭐⭐⭐ The six rules and their codes are in the section "the vault"
//     of this file.
// ============================================================

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { loadConfig } from '../server/config.ts';
import {
  BACKUP_MAGIC,
  BACKUP_MAGIC_V2,
  buildStreamingManifest,
  createArtifactDecryptor,
  createArtifactEncryptor,
  deriveKey,
  manifestPathOf,
  normalizeManifest,
  type BackupManifest,
  type NormalizedManifest,
} from '../server/backup/cipher.ts';
import {
  BACKUP_USAGE,
  assertNoSecretInText,
  checkManifestFacts,
  fingerprintOf,
  parseBackupCli,
  redactSecrets,
  resolveSourceDatabase,
  resolveTargetDatabase,
  sameRowCounts,
  SAFETY_CODES,
  type ManifestCheck,
  type ManifestFacts,
  type ResolvedSource,
} from '../server/backup/safety.ts';
import {
  SECRET_VAULT_ENV,
  SecretVaultError,
  assertOutsideRepository,
  fingerprintOf as vaultFingerprintOf,
  loadSecret,
  loadVaultFile,
} from '../server/config/secret-vault.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHUNK_LIMIT = 1024 * 1024;

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/** ⭐ The same connection, another database (the credentials stay). */
function withDatabase(url: string, databaseName: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${databaseName}`;
  return parsed.toString();
}

/**
 * ⭐⭐⭐ THE SECRET LEAVES THE ARGUMENTS (WAVE 05, rule ④).
 * ⭐ The arguments of a child process are visible to every user of
 *   the machine, so the secret of the connection never goes there.
 * ⭐ The secret travels in the environment (PGPASSWORD), which is
 *   only readable by the owner of the process.
 * ⭐ The URL that is handed to the child holds no secret at all.
 */
export interface ChildConnection {
  /** ⭐ The URL without the secret. */
  readonly url: string;
  /** ⭐ The environment of the child (the secret is in PGPASSWORD). */
  readonly env: NodeJS.ProcessEnv;
}

export function childConnection(url: string): ChildConnection {
  const parsed = new URL(url);
  const secret = decodeURIComponent(parsed.password);
  parsed.password = '';
  if (parsed.searchParams.has('password')) parsed.searchParams.delete('password');
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (secret !== '') env['PGPASSWORD'] = secret;
  return { url: parsed.toString(), env };
}

// ------------------------------------------------------------ the vault

/**
 * ⭐⭐⭐ THE VAULT OF THE BACKUP PATH (WAVE 08 · w8-1).
 * ------------------------------------------------------------
 * ⭐ The backup path used to read its secrets from the environment
 *   only, so one secret had two doors.
 * ⭐ The vault of wave 7 (the file that lives OUTSIDE the repository
 *   with the mode 0600) is now the second door.
 *
 * ⭐⭐⭐ THE SIX RULES OF THIS SECTION (they are CODE):
 *   ① THE KEY IS ASKED FOR BY ITS FINGERPRINT: the operator declares
 *      the hash he expects and the loader proves that the value of
 *      the vault hashes to it.
 *   ② A BROKEN VAULT IS A VISIBLE REFUSAL: a missing file, a mode
 *      that is wider than 0600 and a broken shape stop the tool.
 *   ③ NO VAULT MEANS THE OLD BEHAVIOUR: the environment variable
 *      still works and the local key file is still created on demand.
 *   ④ THE VAULT IS AN EXTRA DOOR, NOT A REPLACEMENT: a vault that
 *      does not hold the key leaves the old door open for that key.
 *   ⑤ THE VAULT LIVES OUTSIDE THE REPOSITORY: a path inside the
 *      tree of the project is refused before anything is read.
 *   ⑥ THE OUTPUT CARRIES THE NAME OF THE KEY AND THE FINGERPRINT
 *      ONLY: the value of a secret never reaches a line or a file.
 *
 * ⛔ The tool NEVER writes a vault: it only reads one.
 * ⛔ It never opens a network and it never opens a database by itself.
 */

/** ⭐⭐⭐ The name of the key of the vault that holds the password of the privileged role. */
export const SUPERUSER_PASSWORD_KEY = 'WASL_PG_SUPERUSER_PASSWORD';

/** ⭐⭐⭐ The name of the key of the vault that holds the key of the encryption of the copy. */
export const BACKUP_ARTIFACT_KEY = 'WASL_BACKUP_KEY';

/** ⭐⭐⭐ The default URL of the privileged role (it carries no password). */
export const DEFAULT_SUPERUSER_URL = 'postgresql://postgres@127.0.0.1:5432/postgres';

/**
 * ⭐⭐⭐ The refusals of the vault of the backup path.
 * ⭐ The codes of the vault itself are reused for the refusals that
 *   come from the vault (a missing file · a wide mode · a wrong
 *   fingerprint) and one code is added here.
 */
export const BACKUP_VAULT_CODES = Object.freeze({
  fingerprintMissing: 'backup_vault_fingerprint_missing',
});

/** ⭐⭐⭐ The name of the environment variable that holds the expected fingerprint of a key. */
export function fingerprintEnvOf(key: string): string {
  return `${key}_FINGERPRINT`;
}

/**
 * ⭐⭐⭐ The path of the vault of the run (null when no vault is configured).
 * ⭐ The explicit option wins, then the environment variable of the vault.
 */
export function vaultPathOf(options: {
  readonly vaultPath?: string | null;
  readonly env?: NodeJS.ProcessEnv;
}): string | null {
  const env = options.env ?? process.env;
  const raw = options.vaultPath ?? env[SECRET_VAULT_ENV] ?? null;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  return path.resolve(raw);
}

/** ⭐⭐⭐ The answer of the vault for one key. */
export interface VaultSecretAnswer {
  /** ⭐⭐ `vault` when the vault answered, `absent` when it does not hold the key. */
  readonly source: 'vault' | 'absent';
  /** ⭐⭐ The name of the key (never the value). */
  readonly key: string;
  /** ⭐⭐ The fingerprint of the value (never the value). */
  readonly fingerprint: string | null;
  /** ⭐⭐ The value itself (it never reaches a line, a log or a file). */
  readonly value: string | null;
}

/**
 * ⭐⭐⭐⭐ Read one key of the vault (rules ① · ② · ④ · ⑤).
 * ⛔ A broken vault is a VISIBLE REFUSAL: the tool never continues
 *   quietly with a vault that it could not read.
 * ⭐ A vault that does not hold the key leaves the old door open:
 *   the answer is `absent` and the caller falls back.
 */
export function resolveVaultSecret(options: {
  readonly key: string;
  readonly vaultPath?: string | null;
  readonly env?: NodeJS.ProcessEnv;
  readonly repoRoot?: string;
}): VaultSecretAnswer {
  const env = options.env ?? process.env;
  const repoRoot = options.repoRoot ?? ROOT;
  const vaultPath = vaultPathOf({ vaultPath: options.vaultPath, env });
  if (vaultPath === null) {
    return { source: 'absent', key: options.key, fingerprint: null, value: null };
  }
  // ⭐⭐⭐ Rule ⑤: the vault lives OUTSIDE the repository and the
  //   refusal comes before anything is read.
  assertOutsideRepository(vaultPath, repoRoot);
  // ⭐⭐⭐ Rule ②: the file is read and its shape is checked. A
  //   missing file, a wide mode or a broken shape raises here.
  const vault = loadVaultFile(vaultPath, { repoRoot });
  if (vault.secrets[options.key] === undefined) {
    // ⭐⭐ Rule ④: the vault does not hold this key ⇒ the old door.
    return { source: 'absent', key: options.key, fingerprint: null, value: null };
  }
  // ⭐⭐⭐⭐ Rule ①: the key is asked for BY ITS FINGERPRINT.
  const expectedEnv = fingerprintEnvOf(options.key);
  const expected = env[expectedEnv];
  if (typeof expected !== 'string' || expected.trim() === '') {
    throw new SecretVaultError(
      BACKUP_VAULT_CODES.fingerprintMissing,
      `${expectedEnv} is not set: the vault is read by the fingerprint of the value`,
    );
  }
  const loaded = loadSecret({
    vaultPath,
    key: options.key,
    expectedFingerprint: expected,
    repoRoot,
  });
  return { source: 'vault', key: loaded.key, fingerprint: loaded.fingerprint, value: loaded.value };
}

/** ⭐⭐⭐ The secret of the connection of the privileged role. */
export interface SuperuserSecret {
  /** ⭐⭐ `vault` · `environment` · `absent` (there is no password at all). */
  readonly source: 'vault' | 'environment' | 'absent';
  /** ⭐⭐ The name of the key (never the value). */
  readonly key: string;
  /** ⭐⭐ The fingerprint of the value (never the value). */
  readonly fingerprint: string | null;
  /** ⭐⭐ The value itself (it never reaches a line, a log or a file). */
  readonly value: string | null;
}

/** ⭐⭐⭐ The password that is written inside a URL (null when there is none). */
export function passwordOfUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.password === '') return null;
    return decodeURIComponent(parsed.password);
  } catch {
    return null;
  }
}

/**
 * ⭐⭐⭐⭐ The password of the privileged role (rules ① · ③ · ④).
 * ⭐ The vault answers when it holds the key.
 * ⭐ Without a vault the behaviour of today is kept: the password is
 *   the one that is written inside the URL of the environment.
 */
export function resolveSuperuserSecret(options: {
  readonly vaultPath?: string | null;
  readonly env?: NodeJS.ProcessEnv;
  readonly repoRoot?: string;
}): SuperuserSecret {
  const env = options.env ?? process.env;
  const fromVault = resolveVaultSecret({
    key: SUPERUSER_PASSWORD_KEY,
    vaultPath: options.vaultPath,
    env,
    repoRoot: options.repoRoot,
  });
  if (fromVault.source === 'vault' && fromVault.value !== null) {
    return {
      source: 'vault',
      key: fromVault.key,
      fingerprint: fromVault.fingerprint,
      value: fromVault.value,
    };
  }
  // ⭐⭐⭐ Rule ③: no vault ⇒ the old door (the URL of the environment).
  const url = env['WASL_PG_SUPERUSER_URL'] ?? DEFAULT_SUPERUSER_URL;
  const value = passwordOfUrl(url);
  return {
    source: value === null ? 'absent' : 'environment',
    key: SUPERUSER_PASSWORD_KEY,
    fingerprint: value === null ? null : vaultFingerprintOf(value),
    value,
  };
}

/** ⭐⭐⭐ The connection of the privileged role. */
export interface SuperuserConnection {
  /** ⭐⭐ The URL of the role (the password is stripped before the child). */
  readonly url: string;
  /** ⭐⭐ The secret of the connection (the value never leaves the process). */
  readonly secret: SuperuserSecret;
}

/** ⭐⭐⭐ Put a password inside a URL (the URL is a transport, never a log). */
export function urlWithPassword(url: string, password: string): string {
  const parsed = new URL(url);
  parsed.password = encodeURIComponent(password);
  return parsed.toString();
}

/**
 * ⭐⭐⭐⭐ The connection of the privileged role.
 * ⭐ The password of the vault is put inside the URL and the URL is
 *   stripped of it before the child process is started.
 */
export function resolveSuperuserConnection(options: {
  readonly vaultPath?: string | null;
  readonly env?: NodeJS.ProcessEnv;
  readonly repoRoot?: string;
}): SuperuserConnection {
  const env = options.env ?? process.env;
  const base = env['WASL_PG_SUPERUSER_URL'] ?? DEFAULT_SUPERUSER_URL;
  const secret = resolveSuperuserSecret(options);
  const url = secret.value === null ? base : urlWithPassword(base, secret.value);
  return { url, secret };
}

/**
 * ⭐⭐⭐ Rule ⑥: the lines that describe the secret of the connection.
 * ⛔ They carry the NAME of the key and the FINGERPRINT of the value.
 * ⛔ The value of the secret is never in them.
 */
export function describeSuperuserSecret(secret: SuperuserSecret): string[] {
  return [
    `connection secret: ${secret.source} (key ${secret.key})`,
    `connection secret fingerprint: ${secret.fingerprint ?? 'none'}`,
  ];
}

export interface BackupResult {
  readonly file: string;
  readonly manifestFile: string;
  readonly bytes: number;
  readonly manifest: BackupManifest;
  /** ⭐ The measured duration of the dump, in milliseconds. */
  readonly durationMs: number;
  /** ⭐ The measured size of the clear text dump, in bytes. */
  readonly plainBytes: number;
  /** ⭐ The artifact was read back and verified after it was published. */
  readonly verified: boolean;
  /** ⭐⭐ WAVE 05: the database the copy really read. */
  readonly sourceDatabase: string;
  /** ⭐⭐ WAVE 05: the copy read the live database (the operator said so). */
  readonly sourceIsLive: boolean;
  /** ⭐⭐ WAVE 05: the number of rows of every table of the copy. */
  readonly rowCounts: Readonly<Record<string, number>>;
  /** ⭐⭐⭐ WAVE 08 (w8-1): where the password of the privileged role came from. */
  readonly secretSource: 'vault' | 'environment' | 'absent';
  /** ⭐⭐⭐ WAVE 08 (w8-1): the name of the key of the password (never the value). */
  readonly secretKey: string;
  /** ⭐⭐⭐ WAVE 08 (w8-1): the fingerprint of the password (never the password). */
  readonly secretFingerprint: string | null;
  /** ⭐⭐⭐ WAVE 08 (w8-1): where the key of the encryption came from. */
  readonly keySource: string;
}

export interface BackupOptions {
  /**
   * ⭐⭐ A TEST SEAM: the backup throws once this many clear text bytes
   *   have been streamed. It reproduces a failure in the MIDDLE of the
   *   copy (a disk that fills up, a process that is killed) without
   *   touching the real code path.
   */
  readonly abortAfterBytes?: number;
  /**
   * ⭐⭐ A TEST SEAM: the backup throws right BEFORE the artifact is
   *   published. It reproduces a failure AFTER the copy is complete
   *   (the disk that fills up between the copy and the publication).
   */
  readonly failBeforePublish?: boolean;
  /**
   * ⭐⭐⭐ WAVE 05 (w5-4): the database the copy reads.
   * ⛔ A source that is NAMED is bound by the rules: the live
   *   database is refused unless `allowLive` is true.
   * ⭐ A source that is NOT named keeps the historical behaviour of
   *   the drill (the database of the application), because that is
   *   what a backup is for. ⭐ The command line never relies on it:
   *   it always names a source and the rules decide.
   */
  readonly sourceDatabase?: string;
  /**
   * ⭐⭐⭐ WAVE 05 (w5-4): the operator allowed the live database.
   */
  readonly allowLive?: boolean;
  /**
   * ⭐⭐⭐ WAVE 08 (w8-1): the connection of the privileged role.
   * ⭐ The caller may resolve it before the call (the command line
   *   does that ⇒ the refusal of a broken vault happens before a
   *   single byte is written). ⭐ The tool resolves it when it is absent.
   */
  readonly superuser?: SuperuserConnection;
}

export function backupDirectory(root: string = ROOT): string {
  return path.join(root, '.local', 'backups');
}

/** ⭐ The local key file (a synthetic local secret, never committed). */
export function backupKeyPath(root: string = ROOT): string {
  return path.join(root, '.local', 'backup.key');
}

/**
 * ⭐ Read the local backup key.
 * ⭐ The key comes from the local vault (the file that lives outside
 *   the repository and that the operator rotates), then from the
 *   environment (the operator), then from the local key file, which
 *   is created on demand with the mode 0600.
 * ⛔ The key is never written to a manifest and never committed.
 * ⭐⭐⭐ WAVE 08 (w8-1): the vault is asked for the key BY ITS
 *   FINGERPRINT, a broken vault is a visible refusal, and a vault
 *   that does not hold the key leaves the old doors open.
 */
export function readBackupKey(
  root: string = ROOT,
  options: { readonly env?: NodeJS.ProcessEnv } = {},
): { key: Buffer; source: string } {
  const env = options.env ?? process.env;
  const fromVault = resolveVaultSecret({
    key: BACKUP_ARTIFACT_KEY,
    env,
    repoRoot: root,
  });
  if (fromVault.source === 'vault' && fromVault.value !== null) {
    return { key: deriveKey(fromVault.value), source: 'vault' };
  }
  const fromEnv = env['WASL_BACKUP_KEY'];
  if (typeof fromEnv === 'string' && fromEnv !== '') {
    return { key: deriveKey(fromEnv), source: 'environment' };
  }
  const file = backupKeyPath(root);
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, 'utf8').trim();
    if (raw !== '') return { key: deriveKey(raw), source: 'local file' };
  }
  // ⭐ The local key is created on demand: it is a synthetic secret of
  //   the local machine, never a production credential.
  const generated = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${generated}\n`, { mode: 0o600 });
  return { key: deriveKey(generated), source: 'local file (created)' };
}

/** ⭐ Write every byte of the buffer to the descriptor. */
function writeAll(fd: number, data: Buffer): void {
  let offset = 0;
  while (offset < data.length) {
    offset += fs.writeSync(fd, data, offset, data.length - offset);
  }
}

/** ⭐ Remove a file and ignore the case where it is already gone. */
function removeQuietly(file: string): void {
  try {
    fs.rmSync(file, { force: true });
  } catch {
    // ⛔ The temporary file stays encrypted on the disk: it is never
    //   a clear text dump, so a failure here is not a leak.
  }
}

/**
 * ⭐⭐⭐ THE SOURCE OF THE COPY (WAVE 05, rules ① and ②).
 * ⭐ A source that is NAMED is bound by the rules.
 * ⭐ A source that is NOT named keeps the historical default of the
 *   drill (the database of the application).
 * ⛔ The command line always names a source, so the operator is
 *   bound by the rules at every entry point.
 */
export function resolveBackupSource(options: {
  readonly requested: string | undefined;
  readonly liveDatabase: string;
  readonly allowLive: boolean;
}): ResolvedSource {
  if (typeof options.requested === 'string' && options.requested !== '') {
    return resolveSourceDatabase({
      requested: options.requested,
      liveDatabase: options.liveDatabase,
      allowLive: options.allowLive,
    });
  }
  return { database: options.liveDatabase, isLive: true };
}

/**
 * ⭐⭐⭐ Take the backup: the dump is streamed, encrypted on the way and
 *   published atomically.
 * ⛔ Nothing but the encrypted bytes ever reach the disk.
 */
export async function runBackup(
  root: string = ROOT,
  options: BackupOptions = {},
): Promise<BackupResult> {
  // ⭐⭐ The dump runs with a PRIVILEGED connection. The tables have
  //   row level security FORCED, so a role that does not bypass RLS
  //   cannot read them without a tenant context: pg_dump would fail
  //   with "query would be affected by row-level security policy".
  // ⛔ The privileged password comes from the vault (WAVE 08) or from
  //     the environment, and it is never written to the repository.
  //   ⭐ In a real deployment this role is a dedicated backup role
  //     with BYPASSRLS, never the application role.
  // ⭐⭐⭐ WAVE 08 (w8-1): the secret of the connection is resolved
  //   BEFORE anything is written, so a broken vault stops the copy
  //   before the first byte touches the disk.
  const superuser =
    options.superuser ?? resolveSuperuserConnection({ env: process.env, repoRoot: root });
  const config = loadConfig(process.env, root, { requirePassword: false });
  // ⭐⭐ WAVE 05: the source of the copy is decided by the rules.
  const source = resolveBackupSource({
    requested: options.sourceDatabase,
    liveDatabase: config.databaseName,
    allowLive: options.allowLive === true,
  });
  const databaseUrl = withDatabase(superuser.url, source.database);
  const connection = childConnection(databaseUrl);
  const directory = backupDirectory(root);
  fs.mkdirSync(directory, { recursive: true });
  const createdAt = stamp();
  const artifactFile = path.join(directory, `wasl_local_${createdAt}.dump.enc`);
  const temporaryFile = `${artifactFile}.partial`;
  const manifestFile = manifestPathOf(artifactFile);
  const temporaryManifest = `${manifestFile}.partial`;

  const backupKey = readBackupKey(root);
  const key = backupKey.key;
  const encryptor = createArtifactEncryptor(key);
  const plainHash = crypto.createHash('sha256');
  const artifactHash = crypto.createHash('sha256');
  let plainBytes = 0;
  let artifactBytes = 0;

  // ⭐ The temporary file is created with the mode 0600 and the flag
  //   "wx": it never overwrites an existing file.
  const fd = fs.openSync(temporaryFile, 'wx', 0o600);
  let published = false;
  const started = Date.now();

  const cleanup = (): void => {
    try {
      fs.closeSync(fd);
    } catch {
      // the descriptor may already be closed
    }
    if (!published) removeQuietly(temporaryFile);
  };

  // ⭐⭐ An interruption removes the temporary file: the process is
  //   stopped, so nothing is left half written on the disk.
  const onSignal = (): void => {
    cleanup();
    process.exit(130);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    // ⭐⭐ WAVE 05: the rows of the source are measured BEFORE the
    //   copy. ⭐ The copy of a moving source is a snapshot, so the
    //   rows are measured again after it: when the two are the same,
    //   the manifest holds a promise the restore can hold it to.
    const rowCountsBefore = await readRowCounts(connection);

    // ⭐⭐ The header (the magic and the iv) opens the artifact: it is
    //   written before the content, so a reader knows the layout.
    artifactHash.update(encryptor.header);
    artifactBytes += encryptor.header.length;
    writeAll(fd, encryptor.header);

    // ⭐⭐ The dump goes to the standard output: no file is created by
    //   pg_dump, so no clear text dump ever touches the disk.
    // ⭐⭐ WAVE 05: the arguments hold NO secret (the secret is in the
    //   environment of the child).
    const child = spawn(
      'pg_dump',
      [
        `--dbname=${connection.url}`,
        '--format=custom',
        '--no-owner',
        '--no-privileges',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], env: connection.env },
    );

    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < 4000) stderr += chunk;
    });

    const failure = await new Promise<Error | null>((resolve, reject) => {
      let settled = false;
      const settle = (error: Error | null): void => {
        if (settled) return;
        settled = true;
        resolve(error);
      };
      child.on('error', (error: Error) => {
        settle(new Error(`pg_dump failed to start: ${redactSecrets(error.message)}`));
      });
      child.on('close', (code: number | null) => {
        if (code === 0) settle(null);
        else settle(new Error(`pg_dump failed with code ${String(code)}: ${redactSecrets(stderr.trim())}`));
      });

      // ⭐⭐ The stream of the dump is encrypted on the way: the chunks
      //   are never assembled in memory and never written in clear.
      child.stdout.on('data', (chunk: Buffer) => {
        try {
          plainHash.update(chunk);
          plainBytes += chunk.length;
          const encrypted = encryptor.update(chunk);
          artifactHash.update(encrypted);
          artifactBytes += encrypted.length;
          writeAll(fd, encrypted);
          if (
            options.abortAfterBytes !== undefined &&
            plainBytes >= options.abortAfterBytes
          ) {
            child.stdout.destroy();
            child.kill('SIGKILL');
            settle(new Error('backup_aborted_in_the_middle'));
          }
        } catch (error) {
          child.stdout.destroy();
          child.kill('SIGKILL');
          settle(error instanceof Error ? error : new Error(String(error)));
        }
      });
      child.stdout.on('error', (error: Error) => settle(error));
    });

    if (failure) throw failure;

    // ⭐ The cipher is closed: the last block and the authentication
    //   tag are written, so the artifact is complete.
    const tail = encryptor.finalize();
    artifactHash.update(tail);
    artifactBytes += tail.length;
    writeAll(fd, tail);

    // ⭐ The bytes are on the disk before the file is published.
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    const durationMs = Date.now() - started;

    const schemaVersion = await readSchemaVersion(connection);
    // ⭐⭐ WAVE 05: the number of rows of every table is measured while
    //   the dump is fresh, so the manifest can prove the copy later.
    const rowCountsAfter = await readRowCounts(connection);
    const rowCounts = rowCountsAfter ?? {};
    // ⭐⭐ The source is quiet when the rows measured before the copy
    //   are the rows measured after it.
    const rowCountsStable =
      rowCountsBefore !== null &&
      rowCountsAfter !== null &&
      sameRowCounts(rowCountsBefore, rowCountsAfter);
    const manifest = buildStreamingManifest({
      database: source.database,
      schemaVersion,
      plainSha256: plainHash.digest('hex'),
      artifactSha256: artifactHash.digest('hex'),
      plainBytes,
      artifactBytes,
      key,
      dumpDurationMs: durationMs,
      tableRowCounts: rowCounts,
      tableRowCountsStable: rowCountsStable,
    });

    // ⭐⭐ The publication is ATOMIC: the temporary file becomes the
    //   artifact with a single rename, so a reader never sees a half
    //   written artifact.
    if (options.failBeforePublish === true) {
      throw new Error('backup_failed_before_the_publication');
    }
    fs.renameSync(temporaryFile, artifactFile);
    published = true;

    // ⭐⭐ The manifest is published the same way.
    fs.writeFileSync(temporaryManifest, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temporaryManifest, manifestFile);

    // ⭐⭐ The published artifact is read back and verified: a backup
    //   that cannot be read back is not a success.
    await verifyBackupStreaming(artifactFile, manifestFile, key);

    return {
      file: artifactFile,
      manifestFile,
      bytes: artifactBytes,
      manifest,
      durationMs,
      plainBytes,
      verified: true,
      sourceDatabase: source.database,
      sourceIsLive: source.isLive,
      rowCounts,
      // ⭐⭐⭐ WAVE 08 (w8-1): the name of the key and the fingerprint
      //   of the secret of the connection — never the secret itself.
      secretSource: superuser.secret.source,
      secretKey: superuser.secret.key,
      secretFingerprint: superuser.secret.fingerprint,
      keySource: backupKey.source,
    };
  } catch (error) {
    cleanup();
    removeQuietly(temporaryManifest);
    throw error;
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
  }
}

/** ⭐ The version of the schema of the dumped database. */
async function readSchemaVersion(connection: ChildConnection): Promise<string | null> {
  const child = spawn(
    'psql',
    [`--dbname=${connection.url}`, '--tuples-only', '--no-align', '-c',
      'select version from wasl_schema_migrations order by applied_at desc limit 1'],
    { stdio: ['ignore', 'pipe', 'pipe'], env: connection.env },
  );
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    output += chunk;
  });
  const code = await new Promise<number | null>((resolve) => {
    child.on('error', () => resolve(null));
    child.on('close', (value: number | null) => resolve(value));
  });
  if (code !== 0) return null;
  const value = output.trim();
  return value === '' ? null : value;
}

/**
 * ⭐⭐ WAVE 05 (w5-4): the number of rows of every table of the copy.
 * ⭐ The count is EXACT (not the estimate of the statistics).
 * ⛔ The measurement never fails the backup: when it cannot be read,
 *   the result is null and the manifest simply holds no row counts.
 */
export async function readRowCounts(
  connection: ChildConnection,
): Promise<Record<string, number> | null> {
  const query = [
    'select t.table_name,',
    "  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t.table_name), false, true, '')))[1]::text::bigint",
    " from information_schema.tables t",
    " where t.table_schema = 'public' and t.table_type = 'BASE TABLE'",
    ' order by t.table_name',
  ].join(' ');
  const child = spawn(
    'psql',
    [`--dbname=${connection.url}`, '--tuples-only', '--no-align', '--field-separator=|', '-c', query],
    { stdio: ['ignore', 'pipe', 'pipe'], env: connection.env },
  );
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    output += chunk;
  });
  const code = await new Promise<number | null>((resolve) => {
    child.on('error', () => resolve(null));
    child.on('close', (value: number | null) => resolve(value));
  });
  if (code !== 0) return null;
  const counts: Record<string, number> = {};
  for (const line of output.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    const parts = trimmed.split('|');
    if (parts.length < 2) continue;
    const count = Number(parts[1]);
    if (!Number.isInteger(count) || count < 0) continue;
    counts[parts[0]!.trim()] = count;
  }
  return counts;
}

/**
 * ⭐⭐ WAVE 05 (w5-4): the number of rows of every table of a database.
 * ⭐ The count is EXACT (not the estimate of the statistics).
 * ⛔ The result is null when the measurement could not be made: the
 *   caller must not read an empty result as a database with no rows.
 */
export async function countRowsOfDatabase(url: string): Promise<Record<string, number> | null> {
  return readRowCounts(childConnection(url));
}

/**
 * ⭐⭐⭐ THE FACTS OF A MANIFEST (the promise of the backup).
 * ⭐ The key fingerprint is the fingerprint of the key the operator
 *   holds, never the key itself.
 */
export function manifestFactsOf(
  manifest: BackupManifest,
  key?: Buffer,
): ManifestFacts {
  return {
    manifest_version: manifest.manifest_version,
    cipher: manifest.cipher,
    plain_sha256: manifest.plain_sha256,
    artifact_sha256: manifest.artifact_sha256,
    plain_bytes: manifest.plain_bytes,
    artifact_bytes: manifest.artifact_bytes,
    key_fingerprint: key === undefined ? manifest.key_fingerprint : fingerprintOf(key),
  };
}

/**
 * ⭐⭐⭐ THE GATE OF THE MANIFEST (WAVE 05, rule ③).
 * ⭐ The manifest is read, its shape is checked and it is compared
 *   with the artifact and with the key of the operator.
 * ⛔ A missing manifest, a manifest of an unknown version or a
 *   difference is a REFUSAL: the caller writes nothing.
 * ⭐ The check is PURE: it reads no disk and opens no connection.
 */
export function checkManifestAgainstFacts(
  manifest: BackupManifest,
  actual: ManifestFacts,
): ManifestCheck {
  const facts = manifestFactsOf(manifest);
  return checkManifestFacts(facts, actual);
}

/**
 * ⭐⭐⭐ Read the manifest of an artifact and check it (rule ③).
 * ⛔ A missing manifest is a REFUSAL (never a silent fallback).
 * ⛔ A manifest of an unknown version is a REFUSAL.
 */
export function readManifestOf(artifactFile: string): NormalizedManifest {
  const manifestFile = manifestPathOf(artifactFile);
  if (!fs.existsSync(manifestFile)) throw new Error(SAFETY_CODES.manifestMissing);
  const parsed = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown;
  return normalizeManifest(parsed);
}

/**
 * ⭐⭐⭐ Verify an artifact against its manifest WITHOUT loading it.
 * ⭐ The artifact is read in chunks: the hash of the encrypted bytes
 *   and the hash of the clear text bytes are both measured while the
 *   file streams, so the memory use does not depend on the size of the
 *   backup.
 * ⛔ A mismatch raises: a corrupted or a replaced backup is refused
 *   before it is ever restored.
 */
export async function verifyBackupStreaming(
  artifactFile: string,
  manifestFile: string,
  key: Buffer,
): Promise<{ manifest: BackupManifest; plainBytes: number; artifactBytes: number }> {
  if (!fs.existsSync(artifactFile)) throw new Error('backup_artifact_missing');
  if (!fs.existsSync(manifestFile)) throw new Error(SAFETY_CODES.manifestMissing);
  const manifest = normalizeManifest(JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown);
  const fd = fs.openSync(artifactFile, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const head = Buffer.alloc(8);
    fs.readSync(fd, head, 0, 8, 0);
    const magic = head.toString('ascii');
    const artifactHash = crypto.createHash('sha256');
    const plainHash = crypto.createHash('sha256');
    let plainBytes = 0;

    const readAt = (position: number, length: number): Buffer => {
      const buffer = Buffer.alloc(length);
      const read = fs.readSync(fd, buffer, 0, length, position);
      return read === length ? buffer : buffer.subarray(0, read);
    };

    let iv: Buffer;
    let tag: Buffer;
    let bodyStart: number;
    let bodyEnd: number;
    if (magic === BACKUP_MAGIC_V2) {
      iv = readAt(8, 12);
      tag = readAt(size - 16, 16);
      bodyStart = 20;
      bodyEnd = size - 16;
    } else if (magic === BACKUP_MAGIC) {
      iv = readAt(8, 12);
      tag = readAt(20, 16);
      bodyStart = 36;
      bodyEnd = size;
    } else {
      throw new Error('backup_artifact_not_encrypted');
    }
    artifactHash.update(head);
    artifactHash.update(iv);
    if (magic === BACKUP_MAGIC) artifactHash.update(tag);

    const decryptor = createArtifactDecryptor(key, { iv, tag });
    const buffer = Buffer.alloc(CHUNK_LIMIT);
    let position = bodyStart;
    while (position < bodyEnd) {
      const wanted = Math.min(CHUNK_LIMIT, bodyEnd - position);
      const read = fs.readSync(fd, buffer, 0, wanted, position);
      if (read <= 0) break;
      const chunk = buffer.subarray(0, read);
      artifactHash.update(chunk);
      const plain = decryptor.update(chunk);
      plainHash.update(plain);
      plainBytes += plain.length;
      position += read;
    }
    if (magic === BACKUP_MAGIC_V2) {
      artifactHash.update(tag);
    }
    const last = decryptor.finalize();
    plainHash.update(last);
    plainBytes += last.length;

    if (artifactHash.digest('hex') !== manifest.artifact_sha256) {
      throw new Error('backup_artifact_hash_mismatch');
    }
    if (plainHash.digest('hex') !== manifest.plain_sha256) {
      throw new Error('backup_plain_hash_mismatch');
    }
    if (plainBytes !== manifest.plain_bytes) {
      throw new Error('backup_plain_size_mismatch');
    }
    return { manifest, plainBytes, artifactBytes: size };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * ⭐⭐ Verify an artifact against its manifest.
 * ⛔ A mismatch raises: a corrupted or a replaced backup is refused
 *   before it is ever restored.
 * ⭐ This is the BUFFER form: it is kept for the small artifacts and
 *   for the callers that need the plain bytes. The backup path uses
 *   the streaming verification above.
 */
export function verifyBackup(
  artifactFile: string,
  manifestFile: string,
  key: Buffer,
): { manifest: BackupManifest; plainBytes: number } {
  if (!fs.existsSync(artifactFile)) throw new Error('backup_artifact_missing');
  if (!fs.existsSync(manifestFile)) throw new Error(SAFETY_CODES.manifestMissing);
  const manifest = normalizeManifest(JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown);
  const artifact = fs.readFileSync(artifactFile);
  if (crypto.createHash('sha256').update(artifact).digest('hex') !== manifest.artifact_sha256) {
    throw new Error('backup_artifact_hash_mismatch');
  }
  const plain = decryptArtifactBuffer(artifact, key);
  if (crypto.createHash('sha256').update(plain).digest('hex') !== manifest.plain_sha256) {
    throw new Error('backup_plain_hash_mismatch');
  }
  return { manifest, plainBytes: plain.length };
}

/** ⭐ Decrypt a whole artifact that is held in memory. */
export function decryptArtifactBuffer(artifact: Buffer, key: Buffer): Buffer {
  const header = 8;
  if (artifact.length < header + 12 + 16) throw new Error('backup_artifact_truncated');
  const magic = artifact.subarray(0, header).toString('ascii');
  if (magic === BACKUP_MAGIC_V2) {
    const iv = artifact.subarray(header, header + 12);
    const tag = artifact.subarray(artifact.length - 16);
    const body = artifact.subarray(header + 12, artifact.length - 16);
    const decryptor = createArtifactDecryptor(key, { iv, tag });
    return Buffer.concat([decryptor.update(body), decryptor.finalize()]);
  }
  if (magic !== BACKUP_MAGIC) throw new Error('backup_artifact_not_encrypted');
  const iv = artifact.subarray(header, header + 12);
  const tag = artifact.subarray(header + 12, header + 12 + 16);
  const body = artifact.subarray(header + 12 + 16);
  const decryptor = createArtifactDecryptor(key, { iv, tag });
  return Buffer.concat([decryptor.update(body), decryptor.finalize()]);
}

/**
 * ⭐⭐ Decrypt an artifact into a file WITHOUT loading it in memory.
 * ⭐ The clear text is written to a private temporary file (the mode
 *   0600) that the caller removes right after the restore.
 * ⭐ The bytes are streamed, so the memory use does not depend on the
 *   size of the backup.
 * ⭐ The returned number is the size of the clear text that was written.
 */
export async function decryptArtifactToFile(
  artifactFile: string,
  key: Buffer,
  outFile: string,
): Promise<number> {
  const fdIn = fs.openSync(artifactFile, 'r');
  const fdOut = fs.openSync(outFile, 'wx', 0o600);
  try {
    const size = fs.fstatSync(fdIn).size;
    const head = Buffer.alloc(8);
    fs.readSync(fdIn, head, 0, 8, 0);
    const magic = head.toString('ascii');
    const readAt = (position: number, length: number): Buffer => {
      const buffer = Buffer.alloc(length);
      const read = fs.readSync(fdIn, buffer, 0, length, position);
      return read === length ? buffer : buffer.subarray(0, read);
    };
    let iv: Buffer;
    let tag: Buffer;
    let bodyStart: number;
    let bodyEnd: number;
    if (magic === BACKUP_MAGIC_V2) {
      iv = readAt(8, 12);
      tag = readAt(size - 16, 16);
      bodyStart = 20;
      bodyEnd = size - 16;
    } else if (magic === BACKUP_MAGIC) {
      iv = readAt(8, 12);
      tag = readAt(20, 16);
      bodyStart = 36;
      bodyEnd = size;
    } else {
      throw new Error('backup_artifact_not_encrypted');
    }
    const decryptor = createArtifactDecryptor(key, { iv, tag });
    const buffer = Buffer.alloc(CHUNK_LIMIT);
    let position = bodyStart;
    let plainBytes = 0;
    while (position < bodyEnd) {
      const wanted = Math.min(CHUNK_LIMIT, bodyEnd - position);
      const read = fs.readSync(fdIn, buffer, 0, wanted, position);
      if (read <= 0) break;
      const plain = decryptor.update(buffer.subarray(0, read));
      writeAll(fdOut, plain);
      plainBytes += plain.length;
      position += read;
    }
    const last = decryptor.finalize();
    writeAll(fdOut, last);
    plainBytes += last.length;
    fs.fsyncSync(fdOut);
    return plainBytes;
  } finally {
    fs.closeSync(fdIn);
    fs.closeSync(fdOut);
  }
}

/**
 * ⭐⭐⭐ Check the access permissions of a backup artifact.
 * ⛔ A file that anybody may read is refused: the dump holds the whole
 *   database.
 */
export function assertBackupPermissions(artifactFile: string): void {
  const mode = fs.statSync(artifactFile).mode & 0o777;
  if ((mode & 0o077) !== 0) {
    throw new Error(`backup_permissions_are_too_open: ${mode.toString(8)}`);
  }
}

/**
 * ⭐⭐⭐ The name of the live database of the operator (the rules need it).
 * ⭐ The rules are checked even when the configuration cannot be read.
 */
export function liveDatabaseName(root: string = ROOT): string {
  try {
    return loadConfig(process.env, root, { requirePassword: false }).databaseName;
  } catch {
    return process.env['WASL_PG_DATABASE'] ?? 'wasl_local';
  }
}

/** ⭐⭐⭐ The target of a copy: the rules decide (WAVE 05, rules ① and ②). */
export function resolveRestoreTarget(options: {
  readonly requested: string | null;
  readonly liveDatabase: string;
  readonly allowLive: boolean;
}): string {
  return resolveTargetDatabase(options);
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
  if (cli.help) {
    process.stdout.write(`${BACKUP_USAGE}\n`);
  } else if (cli.unknownFlags.length > 0) {
    process.stderr.write(`backup failed: unknown flag ${cli.unknownFlags.join(', ')}\n`);
    process.stderr.write(`${BACKUP_USAGE}\n`);
    process.exitCode = 1;
  } else {
    try {
      const live = liveDatabaseName(ROOT);
      // ⭐⭐ WAVE 05: the source is resolved BEFORE anything is done, so
      //   the refusal happens before a single byte is written.
      const source = resolveSourceDatabase({
        requested: cli.source,
        liveDatabase: live,
        allowLive: cli.allowLive,
      });
      // ⭐⭐⭐ WAVE 08 (w8-1): the secret of the connection is resolved
      //   BEFORE the copy starts, so a broken vault stops the command
      //   before anything is written.
      const superuser = resolveSuperuserConnection({ env: process.env, repoRoot: ROOT });
      const result = await runBackup(ROOT, {
        sourceDatabase: source.database,
        allowLive: cli.allowLive,
        superuser,
      });
      const lines = [
        `backup written: ${result.file} (${result.bytes} bytes)`,
        `manifest written: ${result.manifestFile}`,
        `source database: ${result.sourceDatabase}`,
        `key fingerprint: ${result.manifest.key_fingerprint}`,
        `dump duration: ${result.durationMs} ms`,
        `verified: ${result.verified}`,
        `tables measured: ${Object.keys(result.rowCounts).length}`,
        // ⭐⭐⭐ WAVE 08 (w8-1): the NAME of the key and the
        //   FINGERPRINT of the value — never the value itself.
        ...describeSuperuserSecret(superuser.secret),
        `backup key source: ${result.keySource}`,
      ];
      // ⭐⭐ WAVE 05 (rule ④): the guard proves that no secret is in the
      //   lines before they reach the terminal.
      // ⭐⭐⭐ WAVE 08 (w8-1): the value of the vault is guarded too.
      assertNoSecretInText(lines.join('\n'), [
        process.env['WASL_PG_PASSWORD'],
        superuser.secret.value,
      ]);
      process.stdout.write(`${lines.join('\n')}\n`);
    } catch (error) {
      const message = redactSecrets((error as Error).message);
      process.stderr.write(`backup failed: ${message}\n`);
      if ((error as Error).message === SAFETY_CODES.sourceIsLive) {
        process.stderr.write('the live database needs the flag --allow-live\n');
      }
      process.exitCode = 1;
    }
  }
}
