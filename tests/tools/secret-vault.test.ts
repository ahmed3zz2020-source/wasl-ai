// ============================================================
// WASL AI — wave 7 (w7-4) — the local secret vault
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE SCRATCH VAULT IS LOADED: a vault of a temporary
//      folder inside the delivery folder is read, and the number
//      of its keys and the length of its fingerprint are known;
//   ② ⭐⭐⭐ THE FOUR REFUSALS: a missing file, a wide mode, a
//      missing key and a value of the wrong type are refused, and
//      each refusal names its own code;
//   ③ ⭐⭐⭐ A FINGERPRINT THAT DOES NOT MATCH IS REFUSED: the
//      loader asks for the hash of the value and it proves it;
//   ④ ⭐⭐⭐ THE ROTATION WRITES A NEW FINGERPRINT AND NEVER
//      WRITES THE OLD TEXT: not in the vault, not in the audit log
//      and not in the output of the command line;
//   ⑤ ⭐⭐⭐ THE VAULT IS REFUSED INSIDE THE REPOSITORY: the
//      writers never create it there;
//   ⑥ ⭐⭐⭐ THE COMMAND LINE WORKS: `init`, `check` and `rotate`
//      answer with their exit code, and the output never carries
//      the value of a secret.
// ⛔ Local files only (no database, no network, no server).
// ⭐⭐⭐ EVERY VALUE THAT THIS FILE WRITES IS FAKE: the characters
//   are invented and they exist nowhere else.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  FINGERPRINT_HEX_LENGTH,
  FINGERPRINT_LENGTH,
  SECRET_VAULT_ENV,
  SecretVaultError,
  VAULT_ERROR_CODES,
  auditLogPath,
  checkVault,
  createVault,
  fingerprintOf,
  isFingerprint,
  isInsideRepository,
  loadSecret,
  resolveSecret,
  rotateSecret,
} from '../../server/config/secret-vault.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.resolve(HERE, '..', '..', 'tools', 'secret-vault.ts');

/** ⭐⭐⭐ The scratch root: a temporary folder INSIDE the delivery folder. */
const SCRATCH_ROOT = path.join(HERE, '.scratch-vault');

/**
 * ⭐⭐⭐ The root that the rule "the vault lives outside the
 * repository" is proved with.
 * ⭐ It is a folder that is NOT an ancestor of the scratch vault,
 *   so the proof does not depend on where the delivery folder
 *   stands (it is proved in the delivery folder and in the tree of
 *   the project with the same lines).
 */
const PROOF_ROOT = path.join(SCRATCH_ROOT, 'not-the-repository');

/**
 * ⭐⭐⭐ The fake values of the drills (they say that they are not
 * secrets).
 * ⭐ The two values share no part: the proof that the old value is
 *   gone from a file needs two texts that cannot be confused.
 */
const FAKE_VALUE = 'first-fake-value-not-a-secret';
const FAKE_NEW_VALUE = 'second-fake-value-not-a-secret';
/** ⭐⭐⭐ The value of the second key (it shares no part with the first one). */
const FAKE_OTHER_VALUE = 'other-fake-value-not-a-secret';
const KEY_ONE = 'WASL_BACKUP_KEY';
const KEY_TWO = 'WASL_SESSION_KEY';

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ A scratch vault that the test creates and removes by itself. */
function withScratch(run: (dir: string) => void): void {
  fs.mkdirSync(SCRATCH_ROOT, { recursive: true, mode: 0o700 });
  const dir = fs.mkdtempSync(path.join(SCRATCH_ROOT, 'vault-'));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ A vault of a scratch folder, with its two fake keys. */
function makeVault(dir: string): string {
  const vaultPath = path.join(dir, 'vault.json');
  createVault({
    vaultPath,
    entries: { [KEY_ONE]: FAKE_VALUE, [KEY_TWO]: FAKE_OTHER_VALUE },
    repoRoot: PROOF_ROOT,
  });
  return vaultPath;
}

/** ⭐⭐⭐ The code of a refusal (the assertion reads the code, not the text). */
function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof SecretVaultError) return error.code;
    throw error;
  }
  throw new Error('the call was supposed to be refused');
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[], input = ''): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      code: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

// ------------------------------------------------------------ the tests

test('wave 7 (w7-4) the local secret vault', async (t) => {
  await t.test('⭐⭐⭐ ① the scratch vault is loaded', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      const loaded = loadSecret({ vaultPath, key: KEY_ONE, repoRoot: PROOF_ROOT });
      assert.equal(loaded.value, FAKE_VALUE, 'the value of the key is read');
      assert.equal(loaded.source, 'vault', 'the vault is the source');
      assert.equal(loaded.fingerprint, fingerprintOf(FAKE_VALUE), 'the fingerprint is the hash of the value');
      assert.ok(isFingerprint(loaded.fingerprint), 'the fingerprint has the declared shape');
      // ⭐⭐⭐ The length of the fingerprint (the number, never the text).
      assert.equal(loaded.fingerprint.length, FINGERPRINT_LENGTH, 'the fingerprint has the declared length');
      assert.equal(loaded.fingerprint.replace('sha256:', '').length, FINGERPRINT_HEX_LENGTH, 'the hash is sixty four characters');
      // ⭐⭐⭐ The number of the keys of the vault.
      const report = checkVault(vaultPath, { repoRoot: PROOF_ROOT });
      assert.equal(report.ok, true, 'the inspection of a healthy vault finds no refusal');
      assert.equal(report.keys, 2, 'the vault holds two keys');
      assert.equal(report.mode, '0600', 'the mode of the vault is 0600');
      assert.equal(report.errors.length, 0, 'there is no refusal');
      // ⭐⭐⭐ The mode of the file is really 0600 on the disk.
      assert.equal(fs.statSync(vaultPath).mode & 0o777, 0o600, 'the file carries the mode 0600');
    });
  });

  await t.test('⭐⭐⭐ ② the four refusals of the loader', () => {
    withScratch((dir) => {
      // ⭐⭐⭐ ① a missing file.
      assert.equal(
        codeOf(() => loadSecret({ vaultPath: path.join(dir, 'absent.json'), key: KEY_ONE, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.missing,
        'a missing file is refused',
      );
      // ⭐⭐⭐ ② a wide mode.
      const vaultPath = makeVault(dir);
      fs.chmodSync(vaultPath, 0o644);
      assert.equal(
        codeOf(() => loadSecret({ vaultPath, key: KEY_ONE, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.permissions,
        'a mode that is wider than 0600 is refused',
      );
      // ⭐⭐⭐ ③ a missing key.
      fs.chmodSync(vaultPath, 0o600);
      assert.equal(
        codeOf(() => loadSecret({ vaultPath, key: 'WASL_ABSENT_KEY', repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.keyMissing,
        'a key that is not in the vault is refused',
      );
      // ⭐⭐⭐ ④ a value of the wrong type.
      const typedPath = path.join(dir, 'typed.json');
      fs.writeFileSync(
        typedPath,
        JSON.stringify({
          version: 1,
          created_at: '2026-01-01T00:00:00.000Z',
          secrets: { [KEY_ONE]: { fingerprint: fingerprintOf(FAKE_VALUE), value: 42, rotated_at: null } },
        }),
        { mode: 0o600 },
      );
      assert.equal(
        codeOf(() => loadSecret({ vaultPath: typedPath, key: KEY_ONE, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.valueTypeInvalid,
        'a value that is not a string is refused',
      );
    });
  });

  await t.test('⭐⭐⭐ ③ a fingerprint that does not match is refused', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      // ⭐⭐⭐ The file is tampered: the value is not the one that was hashed.
      const parsed = JSON.parse(fs.readFileSync(vaultPath, 'utf8')) as {
        secrets: Record<string, { fingerprint: string; value: string; rotated_at: string | null }>;
      };
      parsed.secrets[KEY_ONE]!.value = 'another-fake-value';
      fs.writeFileSync(vaultPath, `${JSON.stringify(parsed, null, 2)}\n`, { mode: 0o600 });
      fs.chmodSync(vaultPath, 0o600);
      assert.equal(
        codeOf(() => loadSecret({ vaultPath, key: KEY_ONE, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.fingerprintMismatch,
        'a fingerprint that does not match its value is refused',
      );
      // ⭐⭐⭐ The caller that declares the fingerprint it expects.
      const good = makeVault(path.join(dir, 'second'));
      const loaded = loadSecret({
        vaultPath: good,
        key: KEY_ONE,
        expectedFingerprint: fingerprintOf(FAKE_VALUE),
        repoRoot: PROOF_ROOT,
      });
      assert.equal(loaded.fingerprint, fingerprintOf(FAKE_VALUE), 'the declared fingerprint is the one that is read');
      assert.equal(
        codeOf(() =>
          loadSecret({
            vaultPath: good,
            key: KEY_ONE,
            expectedFingerprint: fingerprintOf('another-fake-value'),
            repoRoot: PROOF_ROOT,
          }),
        ),
        VAULT_ERROR_CODES.fingerprintMismatch,
        'a fingerprint that is not the expected one is refused',
      );
    });
  });

  await t.test('⭐⭐⭐ ④ the rotation writes a new fingerprint and never the old text', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      const before = loadSecret({ vaultPath, key: KEY_ONE, repoRoot: PROOF_ROOT });
      const result = rotateSecret({
        vaultPath,
        key: KEY_ONE,
        newValue: FAKE_NEW_VALUE,
        repoRoot: PROOF_ROOT,
      });
      // ⭐⭐⭐ The new fingerprint is a new one.
      assert.notEqual(result.fingerprint, before.fingerprint, 'the fingerprint of the rotation is a new one');
      assert.equal(result.fingerprint, fingerprintOf(FAKE_NEW_VALUE), 'the new fingerprint is the hash of the new value');
      // ⭐⭐⭐ The file holds the new value and not the old one.
      const fileText = fs.readFileSync(vaultPath, 'utf8');
      assert.ok(!fileText.includes(FAKE_VALUE), 'the old value is not in the vault');
      assert.ok(fileText.includes(FAKE_NEW_VALUE), 'the new value is in the vault');
      // ⭐⭐⭐ The audit log holds the fingerprint and not the text.
      const auditPath = auditLogPath(vaultPath);
      const auditText = fs.readFileSync(auditPath, 'utf8');
      assert.ok(!auditText.includes(FAKE_VALUE), 'the old value is not in the audit log');
      assert.ok(!auditText.includes(FAKE_NEW_VALUE), 'the new value is not in the audit log');
      assert.ok(auditText.includes(result.fingerprint), 'the audit log holds the new fingerprint');
      assert.ok(!auditText.includes(before.fingerprint), 'the audit log does not hold the old fingerprint');
      // ⭐⭐⭐ The key that was not rotated did not move.
      const other = loadSecret({ vaultPath, key: KEY_TWO, repoRoot: PROOF_ROOT });
      assert.equal(other.value, FAKE_OTHER_VALUE, 'the other key kept its value');
      // ⭐⭐⭐ A rotation of a key that is not there is refused.
      assert.equal(
        codeOf(() => rotateSecret({ vaultPath, key: 'WASL_ABSENT_KEY', newValue: FAKE_NEW_VALUE, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.keyMissing,
        'a rotation of a key that is not there is refused',
      );
    });
  });

  await t.test('⭐⭐⭐ ⑤ the vault is refused inside the repository', () => {
    withScratch((dir) => {
      const vaultPath = path.join(dir, 'vault.json');
      // ⭐⭐⭐ The rule itself.
      assert.equal(isInsideRepository(vaultPath, dir), true, 'the rule finds the path inside the root');
      assert.equal(isInsideRepository(vaultPath, PROOF_ROOT), false, 'the rule lets the path outside the root pass');
      // ⭐⭐⭐ The writer refuses it.
      assert.equal(
        codeOf(() => createVault({ vaultPath, entries: { [KEY_ONE]: FAKE_VALUE }, repoRoot: dir })),
        VAULT_ERROR_CODES.insideRepository,
        'the vault is never created inside the repository',
      );
      assert.equal(fs.existsSync(vaultPath), false, 'no file was created');
    });
  });

  await t.test('⭐⭐⭐ ⑥ the command line works and never prints a value', () => {
    withScratch((dir) => {
      const vaultPath = path.join(dir, 'vault.json');
      const init = runTool([
        'init',
        '--vault',
        vaultPath,
        '--repo-root',
        PROOF_ROOT,
        '--key',
        `${KEY_ONE}=${FAKE_VALUE}`,
      ]);
      assert.equal(init.code, 0, 'the command init succeeds');
      assert.ok(!init.stdout.includes(FAKE_VALUE), 'the output of init carries no value');
      assert.match(init.stdout, /keys: 1/, 'the output of init names the number of the keys');
      // ⭐⭐⭐ The inspection of the vault that was written.
      const check = runTool(['check', '--vault', vaultPath, '--repo-root', PROOF_ROOT]);
      assert.equal(check.code, 0, 'the command check succeeds on a healthy vault');
      assert.match(check.stdout, /mode: 0600/, 'the output of check names the mode');
      assert.match(check.stdout, /errors: 0/, 'the output of check names the number of the refusals');
      // ⭐⭐⭐ The rotation.
      const rotate = runTool([
        'rotate',
        '--vault',
        vaultPath,
        '--repo-root',
        PROOF_ROOT,
        '--key',
        KEY_ONE,
        '--value',
        FAKE_NEW_VALUE,
      ]);
      assert.equal(rotate.code, 0, 'the command rotate succeeds');
      assert.ok(!rotate.stdout.includes(FAKE_VALUE), 'the output of rotate carries no old value');
      assert.ok(!rotate.stdout.includes(FAKE_NEW_VALUE), 'the output of rotate carries no new value');
      assert.match(rotate.stdout, /fingerprint: sha256:[0-9a-f]{64}/, 'the output of rotate carries the new fingerprint');
      // ⭐⭐⭐ The audit log of the command line.
      const auditText = fs.readFileSync(auditLogPath(vaultPath), 'utf8');
      assert.ok(!auditText.includes(FAKE_VALUE), 'the audit log carries no old value');
      assert.ok(!auditText.includes(FAKE_NEW_VALUE), 'the audit log carries no new value');
      // ⭐⭐⭐ A vault that is broken is refused with the code 1.
      fs.chmodSync(vaultPath, 0o644);
      const broken = runTool(['check', '--vault', vaultPath, '--repo-root', PROOF_ROOT]);
      assert.equal(broken.code, 1, 'the command check fails on a broken vault');
      assert.match(broken.stdout, /errors: 1/, 'the output names the refusal');
      // ⭐⭐⭐ A bad call is refused with the code 2.
      const bad = runTool(['check']);
      assert.equal(bad.code, 2, 'a call without a path is a bad call');
    });
  });

  await t.test('⭐⭐⭐ ⑦ the vault is the only source when it is configured', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      const env: NodeJS.ProcessEnv = { [SECRET_VAULT_ENV]: vaultPath, [KEY_ONE]: FAKE_VALUE };
      // ⭐⭐⭐ The vault answers when it is configured.
      const fromVault = resolveSecret({ key: KEY_ONE, env, repoRoot: PROOF_ROOT });
      assert.equal(fromVault.source, 'vault', 'the vault is the source');
      // ⭐⭐⭐ The environment answers when no vault is configured.
      const fromEnv = resolveSecret({ key: KEY_ONE, env: { [KEY_ONE]: FAKE_VALUE }, repoRoot: PROOF_ROOT });
      assert.equal(fromEnv.source, 'environment', 'the environment is the source');
      assert.equal(fromEnv.fingerprint, fingerprintOf(FAKE_VALUE), 'the environment answer carries a fingerprint too');
      // ⭐⭐⭐ A broken vault NEVER falls back to the environment.
      const brokenEnv: NodeJS.ProcessEnv = {
        [SECRET_VAULT_ENV]: path.join(dir, 'absent.json'),
        [KEY_ONE]: FAKE_VALUE,
      };
      assert.equal(
        codeOf(() => resolveSecret({ key: KEY_ONE, env: brokenEnv, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.missing,
        'a broken vault is a visible failure and never a quiet downgrade',
      );
      // ⭐⭐⭐ A secret that is nowhere is refused.
      assert.equal(
        codeOf(() => resolveSecret({ key: 'WASL_ABSENT_KEY', env: {}, repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.secretMissing,
        'a secret that is nowhere is refused',
      );
    });
  });

  // ⭐⭐⭐ The scratch root is removed at the end: the tree of the
  //   delivery holds no vault and no trace of one.
  fs.rmSync(SCRATCH_ROOT, { recursive: true, force: true });
});
