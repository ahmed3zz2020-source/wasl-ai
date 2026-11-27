// ============================================================
// WASL AI — wave 7 (w7-4) — the command line of the secret vault
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It is the operator side of the local vault: it creates the
//   vault file, it rotates the value of a key and it inspects the
//   file, its mode, its keys and its fingerprints.
//
// ⭐⭐ THE THREE COMMANDS
//   ① `init`   creates the vault file (OUTSIDE the repository)
//               with the mode 0600 and the keys that are given;
//   ② `rotate` replaces the value of one key and writes its NEW
//               fingerprint;
//   ③ `check`  reads the file and reports the mode, the number of
//               the keys, the length of the fingerprints and every
//               refusal that it found.
//
// ⭐⭐ THE OUTPUT NEVER SHOWS A SECRET
//   Every line of the output carries a name, a number or a
//   fingerprint (the hash of a value). ⛔ The value of a secret is
//   never printed, not in the success and not in the failure.
//   ⭐ The guard is a THROWN ERROR: a line that carries a secret
//     never reaches the terminal.
//
// ⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the command did what it was asked · 1 = a refusal (a
//   broken vault, a missing key, a bad mode) · 2 = a bad call (a
//   missing option, an unknown argument).
//
// ⭐⭐ NO EXTERNAL SERVICE AND NO PURCHASE
//   The vault is a file on the machine of the operator.
//
// ⛔ It never opens a network and it never opens a database.
// ⛔ It uses the built-ins of Node only (no dependency).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import {
  FINGERPRINT_ALGORITHM,
  FINGERPRINT_HEX_LENGTH,
  SECRET_VAULT_ENV,
  SecretVaultError,
  VAULT_ERROR_CODES,
  appendAuditLine,
  auditLogPath,
  checkVault,
  createVault,
  rotateSecret,
  type VaultCheckReport,
} from '../server/config/secret-vault.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

/** ⭐⭐ The usage of the tool (no secret and no name of a person). */
export const SECRET_VAULT_USAGE = [
  'usage:',
  '  secret-vault init   --vault <path> (--key <name=value> | --key-env <name> | --key-stdin <name>)',
  '  secret-vault rotate --vault <path> --key <name> (--value <text> | --value-env <name> | --value-stdin)',
  '  secret-vault check  --vault <path>',
  '',
  `the path of the vault comes from --vault or from ${SECRET_VAULT_ENV}`,
  'the vault must live outside the repository',
  'the mode of the vault file is 0600',
  'the output carries the fingerprints, never the values',
].join('\n');

/**
 * ⭐⭐⭐ Guard the output: refuse to print a secret.
 * ⛔ The guard is a THROWN ERROR: a line that carries a secret
 *   never reaches the terminal and never reaches the audit log.
 */
export function assertNoSecretInText(
  text: string,
  secrets: readonly (string | undefined | null)[],
): void {
  for (const secret of secrets) {
    if (typeof secret !== 'string') continue;
    if (secret.length < 4) continue;
    if (text.includes(secret)) {
      throw new SecretVaultError(
        VAULT_ERROR_CODES.invalid,
        'the output would carry a secret (the command was stopped)',
      );
    }
  }
}

/** ⭐⭐ One value that the operator asked for (it is never printed). */
interface SecretInput {
  readonly name: string;
  readonly value: string;
}

/** ⭐⭐ Read one line of the standard input (the safest way to give a value). */
function readStdinLine(): string {
  let text: string;
  try {
    text = fs.readFileSync(0, 'utf8');
  } catch {
    throw new SecretVaultError(VAULT_ERROR_CODES.valueEmpty, 'the standard input cannot be read');
  }
  const line = text.split('\n')[0] ?? '';
  if (line.trim() === '') {
    throw new SecretVaultError(VAULT_ERROR_CODES.valueEmpty, 'the standard input is empty');
  }
  return line;
}

/** ⭐⭐ The options of the three commands. */
interface Options {
  readonly command: string;
  readonly vaultPath: string | null;
  readonly repoRoot: string;
  readonly json: boolean;
  readonly keys: readonly SecretInput[];
  readonly key: string | null;
  readonly value: SecretInput | null;
}

/** ⭐⭐⭐ Read the arguments of the command line. */
export function parseArguments(argv: readonly string[]): Options {
  const command = argv[0] ?? '';
  let vaultPath: string | null = null;
  let repoRoot = ROOT;
  let json = false;
  let key: string | null = null;
  const keys: SecretInput[] = [];
  let value: SecretInput | null = null;
  for (let index = 1; index < argv.length; index += 1) {
    const argument = argv[index]!;
    const next = (): string => {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new SecretVaultError(VAULT_ERROR_CODES.badCall, `${argument} needs a value`);
      }
      index += 1;
      return value;
    };
    if (argument === '--vault') {
      vaultPath = next();
      continue;
    }
    if (argument === '--repo-root') {
      repoRoot = path.resolve(next());
      continue;
    }
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--key') {
      const raw = next();
      if (command === 'init') {
        // ⭐⭐ The form `name=value` (the value stays in the list of
        //   the processes ⇔ it is the form that the documentation
        //   asks the operator to avoid).
        const separator = raw.indexOf('=');
        if (separator <= 0) {
          throw new SecretVaultError(VAULT_ERROR_CODES.valueEmpty, '--key needs the form <name>=<value>');
        }
        keys.push({ name: raw.slice(0, separator), value: raw.slice(separator + 1) });
        continue;
      }
      // ⭐⭐ The command `rotate` takes the NAME of the key only.
      key = raw;
      continue;
    }
    if (argument === '--key-env') {
      const name = next();
      const fromEnv = process.env[name];
      if (typeof fromEnv !== 'string' || fromEnv === '') {
        throw new SecretVaultError(VAULT_ERROR_CODES.secretMissing, `the environment variable ${name} is not set`);
      }
      keys.push({ name, value: fromEnv });
      continue;
    }
    if (argument === '--key-stdin') {
      const name = next();
      keys.push({ name, value: readStdinLine() });
      continue;
    }
    if (argument === '--value') {
      value = { name: key ?? '', value: next() };
      continue;
    }
    if (argument === '--value-env') {
      const name = next();
      const fromEnv = process.env[name];
      if (typeof fromEnv !== 'string' || fromEnv === '') {
        throw new SecretVaultError(VAULT_ERROR_CODES.secretMissing, `the environment variable ${name} is not set`);
      }
      value = { name: key ?? '', value: fromEnv };
      continue;
    }
    if (argument === '--value-stdin') {
      value = { name: key ?? '', value: readStdinLine() };
      continue;
    }
    throw new SecretVaultError(VAULT_ERROR_CODES.badCall, `unknown argument \`${argument}\``);
  }
  return { command, vaultPath, repoRoot, json, keys, key, value };
}

/** ⭐⭐⭐ The path of the vault of the run (the flag wins, then the environment). */
function vaultPathOf(options: Options): string {
  const raw = options.vaultPath ?? process.env[SECRET_VAULT_ENV] ?? '';
  if (raw.trim() === '') {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.badCall,
      `no vault path: pass --vault or set ${SECRET_VAULT_ENV}`,
    );
  }
  return path.resolve(raw);
}

/** ⭐⭐⭐ The command `init`: create the vault file. */
function runInit(options: Options): number {
  const vaultPath = vaultPathOf(options);
  if (options.keys.length === 0) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.badCall,
      'no key was given: use --key <name=value>, --key-env <name> or --key-stdin <name>',
    );
  }
  const entries: Record<string, string> = {};
  for (const item of options.keys) {
    if (item.name === '') {
      throw new SecretVaultError(VAULT_ERROR_CODES.keyMissing, 'a key without a name was given');
    }
    entries[item.name] = item.value;
  }
  const vault = createVault({ vaultPath, entries, repoRoot: options.repoRoot });
  const auditPath = auditLogPath(vaultPath);
  const creationId = `init_${Date.now().toString(16)}`;
  // ⭐⭐ One audit line per key and the fingerprint only.
  for (const name of Object.keys(vault.secrets).sort()) {
    appendAuditLine(auditPath, {
      ts: vault.created_at,
      event: 'secret_vault_created',
      key: name,
      fingerprint: vault.secrets[name]!.fingerprint,
      rotation_id: creationId,
    });
  }
  const keys = Object.keys(vault.secrets).sort();
  const lines = [
    'secret-vault: the vault is written',
    `vault: ${vaultPath}`,
    'mode: 0600',
    `keys: ${keys.length}`,
  ];
  for (const name of keys) {
    lines.push(`key ${name}: ${FINGERPRINT_ALGORITHM} fingerprint, ${FINGERPRINT_HEX_LENGTH} hexadecimal characters`);
  }
  lines.push(`audit: ${auditPath}`);
  assertNoSecretInText(lines.join('\n'), Object.values(entries));
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: true,
          command: 'init',
          vault: vaultPath,
          mode: '0600',
          keys: keys.length,
          key_names: keys,
          fingerprint_algorithm: FINGERPRINT_ALGORITHM,
          fingerprint_length: FINGERPRINT_HEX_LENGTH,
          audit: auditPath,
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  return 0;
}

/** ⭐⭐⭐ The command `rotate`: replace the value of one key. */
function runRotate(options: Options): number {
  const vaultPath = vaultPathOf(options);
  if (options.key === null || options.key === '') {
    throw new SecretVaultError(VAULT_ERROR_CODES.badCall, 'no key was named: use --key <name>');
  }
  if (options.value === null) {
    throw new SecretVaultError(
      VAULT_ERROR_CODES.badCall,
      'no new value was given: use --value, --value-env or --value-stdin',
    );
  }
  const result = rotateSecret({
    vaultPath,
    key: options.key,
    newValue: options.value.value,
    repoRoot: options.repoRoot,
  });
  const lines = [
    'secret-vault: the key is rotated',
    `vault: ${vaultPath}`,
    'mode: 0600',
    `key: ${result.key}`,
    `fingerprint: ${result.fingerprint}`,
    `rotated at: ${result.rotated_at}`,
    `audit: ${result.audit_path}`,
  ];
  assertNoSecretInText(lines.join('\n'), [options.value.value]);
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: true,
          command: 'rotate',
          vault: vaultPath,
          mode: '0600',
          key: result.key,
          fingerprint: result.fingerprint,
          fingerprint_length: result.fingerprint.replace('sha256:', '').length,
          rotated_at: result.rotated_at,
          audit: result.audit_path,
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  return 0;
}

/** ⭐⭐⭐ The command `check`: read the vault and report what it found. */
function runCheck(options: Options): number {
  const vaultPath = vaultPathOf(options);
  const report: VaultCheckReport = checkVault(vaultPath, { repoRoot: options.repoRoot });
  const lines = [
    `secret-vault: ${report.ok ? 'ok' : 'failed'}`,
    `vault: ${report.vault_path}`,
    `mode: ${report.mode}`,
    `keys: ${report.keys}`,
    `errors: ${report.errors.length}`,
  ];
  for (const entry of report.entries) {
    lines.push(
      `key ${entry.key}: ${
        entry.fingerprint_ok
          ? `fingerprint ok (${FINGERPRINT_ALGORITHM}, ${entry.fingerprint_length} hexadecimal characters)`
          : `fingerprint failed (${entry.value_type})`
      }`,
    );
  }
  for (const error of report.errors) {
    lines.push(`error: ${error.code}${error.key === null ? '' : ` (${error.key})`}`);
  }
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: report.ok,
          command: 'check',
          vault: report.vault_path,
          mode: report.mode,
          mode_ok: report.mode_ok,
          keys: report.keys,
          errors: report.errors.length,
          error_codes: report.errors.map((error) => error.code),
          fingerprint_algorithm: FINGERPRINT_ALGORITHM,
          fingerprint_length: FINGERPRINT_HEX_LENGTH,
          entries: report.entries.map((entry) => ({
            key: entry.key,
            fingerprint_ok: entry.fingerprint_ok,
            fingerprint_length: entry.fingerprint_length,
            value_type: entry.value_type,
          })),
        },
        null,
        2,
      )}\n`,
    );
    return report.ok ? 0 : 1;
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  return report.ok ? 0 : 1;
}

/** ⭐⭐ Run the tool as a command and return the exit code. */
export function runVaultTool(argv: readonly string[]): number {
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
    process.stdout.write(`${SECRET_VAULT_USAGE}\n`);
    return argv.length === 0 ? 2 : 0;
  }
  const options = parseArguments(argv);
  if (options.command === 'init') return runInit(options);
  if (options.command === 'rotate') return runRotate(options);
  if (options.command === 'check') return runCheck(options);
  process.stderr.write(`secret-vault: unknown command \`${options.command}\`\n`);
  process.stderr.write(`${SECRET_VAULT_USAGE}\n`);
  return 2;
}

/** ⭐⭐ Is this file the one that was called? */
export function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

if (isMainModule()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  try {
    process.exitCode = runVaultTool(process.argv.slice(2));
  } catch (error) {
    const code = error instanceof SecretVaultError ? error.code : 'unexpected';
    // ⭐⭐⭐ The message of the refusal never carries a value.
    process.stderr.write(`secret-vault: ${code}\n`);
    if (error instanceof SecretVaultError) {
      process.stderr.write(`${error.message}\n`);
    }
    // ⭐⭐ A bad call (a missing option, an unknown argument) is
    //   the code 2; a refusal (a broken vault) is the code 1.
    process.exitCode = code === VAULT_ERROR_CODES.badCall ? 2 : 1;
  }
}
