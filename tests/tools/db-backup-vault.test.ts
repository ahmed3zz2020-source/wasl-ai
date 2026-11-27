// ============================================================
// WASL AI — wave 8 (w8-1) — the vault inside the backup tool
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE VAULT ANSWERS: a scratch vault (the mode 0600) that
//      holds the password of the privileged role is read BY ITS
//      FINGERPRINT, and the name of the key and the fingerprint of
//      the value are known;
//   ② ⭐⭐⭐ THE FOUR REFUSALS: a missing file, a wide mode, a wrong
//      fingerprint and a missing fingerprint are refused, and each
//      refusal names its own code;
//   ③ ⭐⭐⭐ THE VAULT IS REFUSED INSIDE THE REPOSITORY: the reader
//      refuses to read it and the writer refuses to create it;
//   ④ ⭐⭐⭐ WITHOUT A VAULT NOTHING CHANGES: the variable of the
//      environment still works and the local key file is still read;
//   ⑤ ⭐⭐⭐ THE OUTPUT NEVER CARRIES THE VALUE: the lines of the
//      tool hold the name of the key and the fingerprint only;
//   ⑥ ⭐⭐⭐ THE KEY OF THE ENCRYPTION COMES FROM THE VAULT TOO.
//
// ⛔ Local files only (no database, no network, no server).
// ⛔ It can run while the official measurement holds the database.
//
// ⭐⭐⭐ EVERY VALUE THAT THIS FILE WRITES IS FAKE: the characters
//   are invented and they exist nowhere else.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BACKUP_ARTIFACT_KEY,
  BACKUP_VAULT_CODES,
  DEFAULT_SUPERUSER_URL,
  SUPERUSER_PASSWORD_KEY,
  childConnection,
  describeSuperuserSecret,
  fingerprintEnvOf,
  readBackupKey,
  resolveSuperuserConnection,
  resolveSuperuserSecret,
  resolveVaultSecret,
} from '../../tools/wasl-db-backup.ts';
import { deriveKey } from '../../server/backup/cipher.ts';
import {
  SECRET_VAULT_ENV,
  SecretVaultError,
  VAULT_ERROR_CODES,
  createVault,
  fingerprintOf,
} from '../../server/config/secret-vault.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ The scratch root: a temporary folder INSIDE the delivery folder. */
const SCRATCH_ROOT = path.join(HERE, '.scratch-db-backup-vault');

/**
 * ⭐⭐⭐ The root that the rule "the vault lives outside the repository"
 *   is proved with.
 * ⭐ It is a folder that is NOT an ancestor of the scratch vault, so the
 *   proof does not depend on where the delivery folder stands.
 */
const PROOF_ROOT = path.join(SCRATCH_ROOT, 'not-the-repository');

/** ⭐⭐⭐ The fake values of the drills (they say that they are not secrets). */
const FAKE_PASSWORD = 'fake-superuser-password-not-a-secret';
const FAKE_BACKUP_KEY = 'fake-backup-key-not-a-secret';

/** ⭐⭐⭐ The name of the variable that holds the expected fingerprint. */
const FINGERPRINT_ENV = fingerprintEnvOf(SUPERUSER_PASSWORD_KEY);

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ A scratch folder that the test creates and removes by itself. */
function withScratch(run: (dir: string) => void): void {
  fs.mkdirSync(SCRATCH_ROOT, { recursive: true, mode: 0o700 });
  const dir = fs.mkdtempSync(path.join(SCRATCH_ROOT, 'vault-'));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ A vault of a scratch folder, with the two fake keys. */
function makeVault(dir: string): string {
  const vaultPath = path.join(dir, 'vault.json');
  createVault({
    vaultPath,
    entries: {
      [SUPERUSER_PASSWORD_KEY]: FAKE_PASSWORD,
      [BACKUP_ARTIFACT_KEY]: FAKE_BACKUP_KEY,
    },
    repoRoot: PROOF_ROOT,
  });
  return vaultPath;
}

/** ⭐⭐⭐ The environment of a run that uses the vault. */
function vaultEnv(vaultPath: string, fingerprint: string = fingerprintOf(FAKE_PASSWORD)): NodeJS.ProcessEnv {
  return {
    [SECRET_VAULT_ENV]: vaultPath,
    [FINGERPRINT_ENV]: fingerprint,
    [fingerprintEnvOf(BACKUP_ARTIFACT_KEY)]: fingerprintOf(FAKE_BACKUP_KEY),
  };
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

// ------------------------------------------------------------ the tests

test('wave 8 (w8-1) the vault inside the backup tool', async (t) => {
  await t.test('⭐⭐⭐ ① the vault answers and the key is read by its fingerprint', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      // ⭐⭐⭐ The mode of the file on the disk.
      assert.equal(fs.statSync(vaultPath).mode & 0o777, 0o600, 'the vault carries the mode 0600');
      const env = vaultEnv(vaultPath);
      const secret = resolveSuperuserSecret({ env, repoRoot: PROOF_ROOT });
      assert.equal(secret.source, 'vault', 'the vault is the source');
      assert.equal(secret.key, SUPERUSER_PASSWORD_KEY, 'the name of the key is known');
      assert.equal(secret.value, FAKE_PASSWORD, 'the value of the key is read');
      assert.equal(secret.fingerprint, fingerprintOf(FAKE_PASSWORD), 'the fingerprint is the hash of the value');
      assert.match(String(secret.fingerprint), /^sha256:[0-9a-f]{64}$/, 'the fingerprint has the declared shape');
      // ⭐⭐⭐ The answer of the vault for the key of the encryption.
      const keyAnswer = resolveVaultSecret({ key: BACKUP_ARTIFACT_KEY, env, repoRoot: PROOF_ROOT });
      assert.equal(keyAnswer.source, 'vault', 'the vault holds the key of the encryption too');
      assert.equal(keyAnswer.fingerprint, fingerprintOf(FAKE_BACKUP_KEY), 'the fingerprint of the key is known');
    });
  });

  await t.test('⭐⭐⭐ ② the four refusals of the vault of the backup path', () => {
    withScratch((dir) => {
      // ⭐⭐⭐ ① a missing file.
      assert.equal(
        codeOf(() =>
          resolveSuperuserSecret({
            env: vaultEnv(path.join(dir, 'absent.json')),
            repoRoot: PROOF_ROOT,
          }),
        ),
        VAULT_ERROR_CODES.missing,
        'a missing vault file is refused',
      );
      // ⭐⭐⭐ ② a wide mode.
      const vaultPath = makeVault(dir);
      fs.chmodSync(vaultPath, 0o644);
      assert.equal(
        codeOf(() => resolveSuperuserSecret({ env: vaultEnv(vaultPath), repoRoot: PROOF_ROOT })),
        VAULT_ERROR_CODES.permissions,
        'a mode that is wider than 0600 is refused',
      );
      // ⭐⭐⭐ ③ a fingerprint that is not the expected one.
      fs.chmodSync(vaultPath, 0o600);
      assert.equal(
        codeOf(() =>
          resolveSuperuserSecret({
            env: vaultEnv(vaultPath, fingerprintOf('another-fake-value-not-a-secret')),
            repoRoot: PROOF_ROOT,
          }),
        ),
        VAULT_ERROR_CODES.fingerprintMismatch,
        'a fingerprint that does not match its value is refused',
      );
      // ⭐⭐⭐ ④ no fingerprint at all.
      const withoutFingerprint: NodeJS.ProcessEnv = { [SECRET_VAULT_ENV]: vaultPath };
      assert.equal(
        codeOf(() => resolveSuperuserSecret({ env: withoutFingerprint, repoRoot: PROOF_ROOT })),
        BACKUP_VAULT_CODES.fingerprintMissing,
        'a vault that is read without a fingerprint is refused',
      );
    });
  });

  await t.test('⭐⭐⭐ ③ the vault is refused inside the repository', () => {
    withScratch(() => {
      // ⭐⭐⭐ The reader refuses a path that is inside the tree.
      const inside = path.join(PROOF_ROOT, 'vault.json');
      assert.equal(
        codeOf(() =>
          resolveSuperuserSecret({
            env: vaultEnv(inside),
            repoRoot: PROOF_ROOT,
          }),
        ),
        VAULT_ERROR_CODES.insideRepository,
        'a vault inside the repository is refused by the reader',
      );
      // ⭐⭐⭐ The writer refuses to create it there.
      assert.equal(
        codeOf(() =>
          createVault({
            vaultPath: inside,
            entries: { [SUPERUSER_PASSWORD_KEY]: FAKE_PASSWORD },
            repoRoot: PROOF_ROOT,
          }),
        ),
        VAULT_ERROR_CODES.insideRepository,
        'a vault inside the repository is never written',
      );
      assert.equal(fs.existsSync(inside), false, 'no file was created');
    });
  });

  await t.test('⭐⭐⭐ ④ without a vault nothing changes', () => {
    withScratch((dir) => {
      // ⭐⭐⭐ The password of the URL of the environment is still read.
      const env: NodeJS.ProcessEnv = {
        WASL_PG_SUPERUSER_URL: `postgresql://postgres:${FAKE_PASSWORD}@127.0.0.1:5432/postgres`,
      };
      const secret = resolveSuperuserSecret({ env, repoRoot: PROOF_ROOT });
      assert.equal(secret.source, 'environment', 'the environment is still the source');
      assert.equal(secret.value, FAKE_PASSWORD, 'the value of the URL is still read');
      assert.equal(secret.fingerprint, fingerprintOf(FAKE_PASSWORD), 'the fingerprint of the value is known');
      // ⭐⭐⭐ The default URL carries no password at all.
      const withoutPassword = resolveSuperuserSecret({ env: {}, repoRoot: PROOF_ROOT });
      assert.equal(withoutPassword.source, 'absent', 'there is no password at all');
      assert.equal(withoutPassword.value, null, 'no value was invented');
      assert.equal(withoutPassword.fingerprint, null, 'no fingerprint was invented');
      // ⭐⭐⭐ The key of the encryption still comes from the environment.
      const keyFromEnv = readBackupKey(dir, { env: { WASL_BACKUP_KEY: FAKE_BACKUP_KEY } });
      assert.equal(keyFromEnv.source, 'environment', 'the environment is still the source of the key');
      assert.deepEqual(keyFromEnv.key, deriveKey(FAKE_BACKUP_KEY), 'the key of the environment is used');
      // ⭐⭐⭐ The key of the encryption still comes from the local file.
      const localFile = path.join(dir, '.local', 'backup.key');
      fs.mkdirSync(path.dirname(localFile), { recursive: true });
      fs.writeFileSync(localFile, `${FAKE_BACKUP_KEY}\n`, { mode: 0o600 });
      const keyFromFile = readBackupKey(dir, { env: {} });
      assert.equal(keyFromFile.source, 'local file', 'the local file is still the source of the key');
      assert.deepEqual(keyFromFile.key, deriveKey(FAKE_BACKUP_KEY), 'the key of the file is used');
    });
  });

  await t.test('⭐⭐⭐ ⑤ the output never carries the value of the secret', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      const env = vaultEnv(vaultPath);
      const connection = resolveSuperuserConnection({ env, repoRoot: PROOF_ROOT });
      // ⭐⭐⭐ The URL carries the password and the child does not.
      assert.ok(connection.url.includes(FAKE_PASSWORD), 'the URL carries the password to the child');
      const child = childConnection(connection.url);
      assert.ok(!child.url.includes(FAKE_PASSWORD), 'the arguments of the child carry no password');
      assert.equal(child.env['PGPASSWORD'], FAKE_PASSWORD, 'the password travels in the environment');
      // ⭐⭐⭐ The lines of the tool carry the name and the fingerprint.
      const lines = describeSuperuserSecret(connection.secret);
      const text = lines.join('\n');
      assert.ok(!text.includes(FAKE_PASSWORD), 'the output carries no value');
      assert.ok(text.includes(SUPERUSER_PASSWORD_KEY), 'the output names the key');
      assert.ok(text.includes(String(connection.secret.fingerprint)), 'the output carries the fingerprint');
      assert.match(text, /connection secret: vault/, 'the output names the source of the secret');
      // ⭐⭐⭐ The URL of the default carries no password at all.
      const withoutPassword = resolveSuperuserConnection({ env: {}, repoRoot: PROOF_ROOT });
      assert.equal(withoutPassword.url, DEFAULT_SUPERUSER_URL, 'the default URL is kept as it is');
    });
  });

  await t.test('⭐⭐⭐ ⑥ the key of the encryption comes from the vault', () => {
    withScratch((dir) => {
      const vaultPath = makeVault(dir);
      // ⭐⭐⭐ The root of the project is a folder that does NOT hold
      //   the vault: the vault lives outside the repository.
      const projectRoot = path.join(dir, 'project');
      fs.mkdirSync(projectRoot, { recursive: true });
      const env = vaultEnv(vaultPath);
      // ⭐⭐⭐ The key of the encryption is asked for by its fingerprint.
      const key = readBackupKey(projectRoot, { env });
      assert.equal(key.source, 'vault', 'the vault is the source of the key');
      assert.deepEqual(key.key, deriveKey(FAKE_BACKUP_KEY), 'the key of the vault is used');
      // ⭐⭐⭐ A vault that does not hold the key leaves the old door open.
      const onlyPassword = path.join(dir, 'only-password.json');
      createVault({
        vaultPath: onlyPassword,
        entries: { [SUPERUSER_PASSWORD_KEY]: FAKE_PASSWORD },
        repoRoot: PROOF_ROOT,
      });
      const other = readBackupKey(projectRoot, {
        env: {
          ...vaultEnv(onlyPassword),
          WASL_BACKUP_KEY: FAKE_BACKUP_KEY,
        },
      });
      assert.equal(other.source, 'environment', 'the environment answers for the key the vault does not hold');
    });
  });

  // ⭐⭐⭐ The scratch root is removed at the end: the tree of the
  //   delivery holds no vault and no trace of one.
  fs.rmSync(SCRATCH_ROOT, { recursive: true, force: true });
});
