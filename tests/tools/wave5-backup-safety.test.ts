// ============================================================
// WASL AI — WAVE 05 (w5-4) — the safety of the backup path
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   The rules of the backup path are CODE and they hold without a
//   server and without a database:
//   ① The live database is REFUSED unless the operator passes
//     `--allow-live` out loud.
//   ② The default name of a copy is an independent one
//     (`wasl_backup_scratch`), never the live database.
//   ③ The manifest is CHECKED before anything is written: a missing
//     manifest, an unknown version or a difference is a refusal.
//   ④ No secret reaches a line: the secret of the connection never
//     enters the arguments of a child process and it is masked in
//     every message.
// ⭐ THE FILE IS HERMETIC
//   It reads the rules and the files of a scratch directory.
//   It opens NO connection and it starts NO server.
//   ⛔ It can run while the official measurement holds the database.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ALLOW_LIVE_FLAG,
  BACKUP_USAGE,
  DEFAULT_SCRATCH_DATABASE,
  PROTECTED_DATABASE_NAMES,
  SAFETY_CODES,
  assertNoSecretInText,
  checkManifestFacts,
  compareRowCounts,
  fingerprintOf,
  isKnownManifestVersion,
  judgeRowCounts,
  parseBackupCli,
  redactSecrets,
  resolveSourceDatabase,
  resolveTargetDatabase,
  sameRowCounts,
  type ManifestFacts,
} from '../../server/backup/safety.ts';
import {
  BACKUP_MANIFEST_VERSION,
  buildStreamingManifest,
  createArtifactEncryptor,
  normalizeManifest,
  sha256,
} from '../../server/backup/cipher.ts';
import { childConnection } from '../../tools/wasl-db-backup.ts';
import { gateManifest, runRestore } from '../../tools/wasl-db-restore.ts';

const LIVE = 'wasl_local';

/** ⭐⭐ The facts of a manifest that everybody agrees on. */
function facts(overrides: Partial<ManifestFacts> = {}): ManifestFacts {
  return {
    manifest_version: BACKUP_MANIFEST_VERSION,
    cipher: 'aes-256-gcm',
    plain_sha256: 'a'.repeat(64),
    artifact_sha256: 'b'.repeat(64),
    plain_bytes: 1024,
    artifact_bytes: 2048,
    key_fingerprint: '0123456789abcdef',
    ...overrides,
  };
}

// ------------------------------------------------------------ the arguments

test('WAVE 5) the safety of the backup path (w5-4)', async (t) => {
  await t.test('⭐⭐ W5-4a: the command line is read and an unknown flag is reported', () => {
    const plain = parseBackupCli([]);
    assert.equal(plain.allowLive, false, 'the live database is allowed without a flag');
    assert.equal(plain.source, null, 'a source was invented');
    assert.equal(plain.target, null, 'a target was invented');
    assert.deepEqual(plain.unknownFlags, [], 'a flag was reported out of nowhere');

    const allowed = parseBackupCli([ALLOW_LIVE_FLAG]);
    assert.equal(allowed.allowLive, true, 'the flag was not read');

    const named = parseBackupCli(['--source', 'scratch_db', '--target=other_db']);
    assert.equal(named.source, 'scratch_db', 'the source was not read');
    assert.equal(named.target, 'other_db', 'the target was not read');

    const positional = parseBackupCli(['artifact.dump.enc']);
    assert.deepEqual(positional.positional, ['artifact.dump.enc'], 'the artifact was lost');

    // ⭐ A typo must never be ignored: a misspelled flag that grants
    //   the permission would be a silent hole.
    const typo = parseBackupCli(['--allow-lve']);
    assert.deepEqual(typo.unknownFlags, ['--allow-lve'], 'a typo was ignored');
    assert.equal(typo.allowLive, false, 'a typo granted the permission');

    // ⭐ A flag without its value is a mistake, not an empty value.
    const empty = parseBackupCli(['--target']);
    assert.deepEqual(empty.unknownFlags, ['--target'], 'a flag without a value was accepted');
    assert.equal(empty.target, null, 'a target was invented');

    assert.ok(BACKUP_USAGE.includes(DEFAULT_SCRATCH_DATABASE), 'the usage does not name the scratch database');
  });

  // ------------------------------------------------------------ the live target

  await t.test('⭐⭐⭐ W5-4b: the live database is refused by default', () => {
    // ⛔ The target of a copy that names the live database.
    assert.throws(
      () => resolveTargetDatabase({ requested: LIVE, liveDatabase: LIVE, allowLive: false }),
      (error: Error) => error.message === SAFETY_CODES.targetIsLive,
      'the live target was accepted without the flag',
    );
    // ⛔ The source of a copy that names the live database.
    assert.throws(
      () => resolveSourceDatabase({ requested: LIVE, liveDatabase: LIVE, allowLive: false }),
      (error: Error) => error.message === SAFETY_CODES.sourceIsLive,
      'the live source was accepted without the flag',
    );
    // ⭐ With the flag the same name is allowed (the operator said so).
    assert.equal(
      resolveTargetDatabase({ requested: LIVE, liveDatabase: LIVE, allowLive: true }),
      LIVE,
      'the live target was refused even with the flag',
    );
    assert.equal(
      resolveSourceDatabase({ requested: LIVE, liveDatabase: LIVE, allowLive: true }).isLive,
      true,
      'the live source was refused even with the flag',
    );
  });

  await t.test('⭐⭐⭐ W5-4c: the default name is independent and the cluster is protected', () => {
    // ⭐⭐ The rule ②: the default target is never the live database.
    const target = resolveTargetDatabase({ requested: null, liveDatabase: LIVE, allowLive: false });
    assert.equal(target, DEFAULT_SCRATCH_DATABASE, 'the default target is the live database');
    assert.notEqual(target, LIVE, 'the default target is the live database');
    const source = resolveSourceDatabase({ requested: null, liveDatabase: LIVE, allowLive: false });
    assert.equal(source.database, DEFAULT_SCRATCH_DATABASE, 'the default source is the live database');
    assert.equal(source.isLive, false, 'the default source is the live database');

    // ⛔ The databases of the cluster are refused ALWAYS.
    for (const name of PROTECTED_DATABASE_NAMES) {
      assert.throws(
        () => resolveTargetDatabase({ requested: name, liveDatabase: LIVE, allowLive: true }),
        (error: Error) => error.message === SAFETY_CODES.targetIsProtected,
        `the protected database ${name} was accepted`,
      );
      assert.throws(
        () => resolveSourceDatabase({ requested: name, liveDatabase: LIVE, allowLive: true }),
        (error: Error) => error.message === SAFETY_CODES.sourceIsProtected,
        `the protected database ${name} was accepted`,
      );
    }

    // ⛔ A name that is not an identifier is refused.
    assert.throws(
      () => resolveTargetDatabase({ requested: 'not a name', liveDatabase: LIVE, allowLive: true }),
      (error: Error) => error.message === SAFETY_CODES.targetNameInvalid,
      'a name that is not an identifier was accepted',
    );
  });

  await t.test('⭐⭐⭐ W5-4d: the restore refuses the live target before it writes', async () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w5-4-'));
    try {
      const artifact = path.join(scratch, 'copy.dump.enc');
      fs.writeFileSync(artifact, 'not a real artifact', { mode: 0o600 });
      // ⛔ The target is the live database: the refusal must happen
      //   before the manifest is even read and before any connection.
      await assert.rejects(
        () => runRestore({ dumpFile: artifact, targetDatabase: LIVE, allowLive: false }),
        (error: Error) => error.message === SAFETY_CODES.targetIsLive,
        'the restore wrote into the live database',
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  // ------------------------------------------------------------ the manifest

  await t.test('⭐⭐⭐ W5-4e: the manifest is checked before anything is written', () => {
    const manifest = facts();
    const same = checkManifestFacts(manifest, facts());
    assert.equal(same.ok, true, 'the manifest was refused although everything agrees');
    assert.deepEqual(same.problems, [], 'a difference was invented');

    // ⛔ The hash of the clear text.
    const wrongPlain = checkManifestFacts(manifest, facts({ plain_sha256: 'c'.repeat(64) }));
    assert.equal(wrongPlain.ok, false, 'a wrong hash was accepted');
    assert.equal(wrongPlain.problems[0]?.field, 'plain_sha256', 'the wrong field was reported');

    // ⛔ The hash of the artifact.
    const wrongArtifact = checkManifestFacts(manifest, facts({ artifact_sha256: 'c'.repeat(64) }));
    assert.equal(wrongArtifact.ok, false, 'a wrong artifact hash was accepted');

    // ⛔ The size.
    const wrongSize = checkManifestFacts(manifest, facts({ plain_bytes: 7 }));
    assert.equal(wrongSize.ok, false, 'a wrong size was accepted');
    assert.equal(wrongSize.problems[0]?.field, 'plain_bytes', 'the wrong field was reported');

    // ⛔ The fingerprint of the key.
    const wrongKey = checkManifestFacts(manifest, facts({ key_fingerprint: 'fedcba9876543210' }));
    assert.equal(wrongKey.ok, false, 'a wrong key fingerprint was accepted');
    assert.equal(wrongKey.problems[0]?.field, 'key_fingerprint', 'the wrong field was reported');

    // ⛔ The cipher.
    const wrongCipher = checkManifestFacts(manifest, facts({ cipher: 'none' }));
    assert.equal(wrongCipher.ok, false, 'a wrong cipher was accepted');
  });

  await t.test('⭐⭐⭐ W5-4f: the rows of the copy are compared with the rows of the manifest', () => {
    const expected = { tenants: 3, users: 7, messages: 12 };
    const same = compareRowCounts(expected, { ...expected });
    assert.equal(same.ok, true, 'the rows were refused although they agree');
    assert.equal(same.compared, 3, 'the tables were not counted');
    assert.equal(same.skipped, false, 'the comparison was skipped');

    // ⛔ A table with another number of rows.
    const different = compareRowCounts(expected, { ...expected, users: 6 });
    assert.equal(different.ok, false, 'a wrong number of rows was accepted');
    assert.equal(different.problems[0]?.table, 'users', 'the wrong table was reported');

    // ⛔ A table that is missing.
    const missing = compareRowCounts(expected, { tenants: 3, users: 7 });
    assert.equal(missing.ok, false, 'a missing table was accepted');
    assert.equal(missing.problems[0]?.table, 'messages', 'the wrong table was reported');

    // ⭐ An old manifest (the version 1) holds no row counts: the
    //   comparison is skipped, not failed.
    const skipped = compareRowCounts({}, { tenants: 3 });
    assert.equal(skipped.ok, true, 'an old manifest was refused');
    assert.equal(skipped.skipped, true, 'the comparison was not skipped');
  });

  await t.test('⭐⭐ W5-4f2: a quiet source is a failure and a moving source is a warning', () => {
    const expected = { tenants: 3, users: 7 };
    const actual = { tenants: 3, users: 6 };

    // ⛔ The source did not move while the copy was made: a difference
    //   is a failure and the copy is refused.
    const quiet = judgeRowCounts({ expected, actual, strict: true });
    assert.equal(quiet.ok, false, 'a difference was accepted');
    assert.equal(quiet.strict, true, 'the quiet source was not strict');
    assert.equal(quiet.warnings.length, 1, 'the difference was not reported');
    assert.ok(quiet.warnings[0]?.includes('users'), 'the wrong table was reported');

    // ⭐ The source moved while the copy was made: the difference is a
    //   warning, because the drill of the live database must not fail
    //   for a reason that has nothing to do with the copy.
    const moving = judgeRowCounts({ expected, actual, strict: false });
    assert.equal(moving.ok, false, 'a difference was accepted');
    assert.equal(moving.strict, false, 'the moving source was strict');
    assert.equal(moving.warnings.length, 1, 'the difference was not reported');

    // ⭐ A copy that agrees with its manifest is always good.
    const good = judgeRowCounts({ expected, actual: { ...expected }, strict: true });
    assert.equal(good.ok, true, 'a sound copy was refused');
    assert.deepEqual(good.warnings, [], 'a difference was invented');

    // ⭐⭐ The backup measures the rows before the copy and after it.
    assert.equal(sameRowCounts({ a: 1, b: 2 }, { a: 1, b: 2 }), true, 'the same rows were not equal');
    assert.equal(sameRowCounts({ a: 1, b: 2 }, { a: 1, b: 3 }), false, 'different rows were equal');
    assert.equal(sameRowCounts({ a: 1 }, { a: 1, b: 2 }), false, 'different tables were equal');
  });

  await t.test('⭐⭐ W5-4g: the shape of the manifest is checked', () => {
    const manifest = buildStreamingManifest({
      database: 'wasl_backup_scratch',
      schemaVersion: '003_phase01_security',
      plainSha256: 'a'.repeat(64),
      artifactSha256: 'b'.repeat(64),
      plainBytes: 10,
      artifactBytes: 20,
      key: crypto.randomBytes(32),
      dumpDurationMs: 5,
      tableRowCounts: { tenants: 3, users: 7 },
    });
    assert.equal(manifest.manifest_version, BACKUP_MANIFEST_VERSION, 'the version of the manifest is wrong');
    assert.equal(manifest.total_rows, 10, 'the sum of the rows is wrong');
    assert.equal(manifest.table_row_counts?.['users'], 7, 'the rows of the users are wrong');

    // ⭐ A manifest of the version 1 is still READ (an old backup).
    const old = normalizeManifest({
      manifest_version: 1,
      created_at: '2026-01-01T00:00:00.000Z',
      database: 'wasl_local',
      schema_version: null,
      plain_sha256: 'a'.repeat(64),
      artifact_sha256: 'b'.repeat(64),
      plain_bytes: 10,
      artifact_bytes: 20,
      cipher: 'aes-256-gcm',
      key_fingerprint: '0123456789abcdef',
      dump_duration_ms: 1,
    });
    assert.equal(old.manifest_version, 1, 'the version of the old manifest was changed');
    assert.deepEqual(old.table_row_counts, {}, 'the old manifest grew row counts');
    assert.equal(old.total_rows, null, 'the old manifest grew a sum of rows');

    // ⛔ A manifest of an unknown version is REFUSED.
    assert.throws(
      () => normalizeManifest({ manifest_version: 99 }),
      (error: Error) => error.message === 'backup_manifest_version_unknown',
      'a manifest of an unknown version was accepted',
    );
    assert.equal(isKnownManifestVersion(99), false, 'an unknown version is known');
    assert.equal(isKnownManifestVersion(BACKUP_MANIFEST_VERSION), true, 'the current version is unknown');
  });

  await t.test('⭐⭐⭐ W5-4h: the gate of the tool refuses a copy that does not match', () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w5-4-'));
    try {
      const key = crypto.randomBytes(32);
      const artifact = path.join(scratch, 'copy.dump.enc');
      const content = Buffer.from('the content of the copy', 'utf8');
      // ⭐ The copy is a REAL encrypted artifact: the gate opens it.
      const encryptor = createArtifactEncryptor(key);
      const artifactBytes = Buffer.concat([
        encryptor.header,
        encryptor.update(content),
        encryptor.finalize(),
      ]);
      fs.writeFileSync(artifact, artifactBytes, { mode: 0o600 });
      const plainSha = sha256(content);
      const artifactSha = sha256(artifactBytes);
      const manifestOf = (overrides: Record<string, unknown> = {}) =>
        normalizeManifest({
          manifest_version: BACKUP_MANIFEST_VERSION,
          created_at: '2026-01-01T00:00:00.000Z',
          database: 'wasl_backup_scratch',
          schema_version: null,
          plain_sha256: plainSha,
          artifact_sha256: artifactSha,
          plain_bytes: content.length,
          artifact_bytes: artifactBytes.length,
          cipher: 'aes-256-gcm',
          key_fingerprint: fingerprintOf(key),
          dump_duration_ms: 1,
          table_row_counts: { tenants: 3 },
          total_rows: 3,
          ...overrides,
        });

      // ⛔ The fingerprint of the key of the operator is not the one of
      //   the manifest: the copy is refused.
      const wrongKey = gateManifest(artifact, manifestOf({ key_fingerprint: '0123456789abcdef' }), key);
      assert.equal(wrongKey.ok, false, 'a copy with another key was accepted');
      assert.equal(wrongKey.problems[0]?.field, 'key_fingerprint', 'the wrong field was reported');

      // ⛔ The hash of the clear text does not match the copy.
      const wrongPlain = gateManifest(artifact, manifestOf({ plain_sha256: 'c'.repeat(64) }), key);
      assert.equal(wrongPlain.ok, false, 'a copy with another hash was accepted');
      assert.equal(wrongPlain.problems[0]?.field, 'plain_sha256', 'the wrong field was reported');

      // ⛔ The hash of the encrypted bytes does not match the copy.
      const wrongArtifact = gateManifest(artifact, manifestOf({ artifact_sha256: 'd'.repeat(64) }), key);
      assert.equal(wrongArtifact.ok, false, 'a copy with another artifact hash was accepted');
      assert.equal(wrongArtifact.problems[0]?.field, 'artifact_sha256', 'the wrong field was reported');

      // ⛔ The size of the copy does not match the manifest.
      const wrongSize = gateManifest(artifact, manifestOf({ artifact_bytes: 3 }), key);
      assert.equal(wrongSize.ok, false, 'a copy with another size was accepted');
      assert.equal(wrongSize.problems[0]?.field, 'artifact_bytes', 'the wrong field was reported');

      // ⭐ A copy that agrees with its manifest passes the gate.
      const good = gateManifest(artifact, manifestOf(), key);
      assert.equal(good.ok, true, 'a sound copy was refused');
      assert.deepEqual(good.problems, [], 'a difference was invented');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  // ------------------------------------------------------------ the secrets

  await t.test('⭐⭐⭐ W5-4i: the secret of the database never reaches an output', () => {
    // ⭐ The secret of a connection string is masked.
    const masked = redactSecrets('postgresql://wasl_owner:example-secret@127.0.0.1:5432/wasl_local');
    assert.ok(!masked.includes('example-secret'), 'the secret survived the mask');
    assert.ok(masked.includes('127.0.0.1'), 'the mask threw the connection away');

    // ⭐ The value of a secret in a text is masked.
    const maskedEnv = redactSecrets('PGPASSWORD=example-secret wasl_owner');
    assert.ok(!maskedEnv.includes('example-secret'), 'the secret survived the mask');

    // ⭐⭐ The secret never enters the arguments of a child process:
    //   the arguments are visible to every user of the machine.
    const connection = childConnection('postgresql://wasl_owner:example-secret@127.0.0.1:5432/wasl_local');
    assert.ok(!connection.url.includes('example-secret'), 'the secret is in the arguments');
    assert.ok(!connection.url.includes('@127.0.0.1:5432') === false, 'the connection was thrown away');
    assert.equal(connection.env['PGPASSWORD'], 'example-secret', 'the secret did not travel in the environment');

    // ⭐ A connection without a secret stays without one.
    const anonymous = childConnection('postgresql://postgres@127.0.0.1:5432/postgres');
    assert.ok(!anonymous.url.includes('postgres:'), 'a secret was invented');
    assert.equal(anonymous.env['PGPASSWORD'], undefined, 'a secret was invented');

    // ⛔ The guard refuses a line that carries a secret.
    assert.throws(
      () => assertNoSecretInText('the secret is example-secret', ['example-secret']),
      (error: Error) => error.message === SAFETY_CODES.secretInOutput,
      'a secret was allowed in a line',
    );
    assert.doesNotThrow(
      () => assertNoSecretInText('the key fingerprint is 0123456789abcdef', ['example-secret']),
      'a clean line was refused',
    );
  });
});
