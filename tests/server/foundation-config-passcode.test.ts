// ============================================================
// WASL AI — WAVE 13 (R2-04) — the passcode of the staging profile
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE STAGING PROFILE ACCEPTS THE VARIABLE: when
//      `WASL_TEST_PASSCODE` is there, the configuration is accepted
//      and the passcode IS the value of the variable;
//   ② ⭐⭐⭐ THE STAGING PROFILE REFUSES THE BOOT WITHOUT IT: the
//      refusal is a `ConfigError` with the DECLARED code
//      `test_passcode_missing` ⇒ ⇒ ⇒ ⇒ ⇒ and the published default
//      is NEVER taken silently ⇒ ⇒ ⇒ ⇒ ⇒ (this is the NEGATIVE
//      PROOF: with the old code the function would return a
//      configuration ⇒ ⇒ ⇒ ⇒ ⇒ and the test below would FAIL);
//   ③ ⭐⭐⭐ THE LOCAL PROFILES ARE UNTOUCHED: `development` and
//      `test` keep the declared fixture of the repository;
//   ④ ⭐⭐⭐ THE FIRST REFUSAL OF THE STAGING PROFILE IS STILL THE
//      BIND HOST ⇒ ⇒ ⇒ ⇒ ⇒ the code `server_host_required` does not
//      change;
//   ⑤ ⭐⭐⭐ THE MESSAGE OF THE REFUSAL HOLDS NO VALUE of the
//      environment.
// ⛔ NO DATABASE, NO SERVER, NO NETWORK: the file reads the code and
//   nothing else ⇒ ⇒ ⇒ ⇒ ⇒ so it belongs to the group `unit`.
// ⛔ The password of the database is NOT the subject of this file ⇒
//   ⇒ ⇒ ⇒ ⇒ and it is switched off (`requirePassword: false`) so the
//   ⇒ ⇒ ⇒ ⇒ ⇒ refusal measured here is the one of the passcode and
//   ⇒ ⇒ ⇒ ⇒ ⇒ never the one of the database.
// ============================================================

import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';

import { ConfigError, loadConfig, PROFILE_DEFAULTS } from '../../server/config.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐ The published default of the repository: the value of the seed. */
const PUBLISHED_DEFAULT = 'wasl-local-test';

/** ⭐ The secret of the operator: it is NOT the published default. */
const OPERATOR_SECRET = 'the-secret-of-the-operator-of-this-file';

/** ⭐ The environment of the staging profile with its bind host. */
function stagingEnv(extra: Record<string, string> = {}): Record<string, string> {
  return { WASL_ENV: 'staging', WASL_SERVER_HOST: '127.0.0.1', ...extra };
}

test('⭐⭐⭐ ① R2-04: the staging profile ACCEPTS the variable and takes ITS value', () => {
  const config = loadConfig(
    stagingEnv({ WASL_TEST_PASSCODE: OPERATOR_SECRET }),
    ROOT,
    { requirePassword: false },
  );
  assert.equal(config.profile, 'staging', '⭐ the profile is not the staging one');
  assert.equal(
    config.testPasscode,
    OPERATOR_SECRET,
    '⭐ the passcode is not the value of the variable of the operator',
  );
  assert.notEqual(
    config.testPasscode,
    PUBLISHED_DEFAULT,
    '⭐ the staging profile took the published default of the repository',
  );
});

test('⭐⭐⭐ ② R2-04: the staging profile REFUSES the boot without the variable', () => {
  // ⭐ The outcome is captured so the proof says WHAT happened.
  let refused = false;
  let code = 'none';
  let message = '';
  try {
    loadConfig(stagingEnv(), ROOT, { requirePassword: false });
  } catch (error) {
    refused = true;
    code = error instanceof ConfigError ? error.code : 'unknown';
    message = error instanceof Error ? error.message : '';
  }
  // ⭐⭐⭐ THE NEGATIVE PROOF: with the old code the call would have
  //   RETURNED a configuration that carries the published default ⇒
  //   ⇒ ⇒ ⇒ ⇒ so this assertion is the one that fails if the fix
  //   ⇒ ⇒ ⇒ ⇒ ⇒ comes back.
  assert.equal(
    refused,
    true,
    '⭐ the staging profile accepted a configuration without the variable of the operator',
  );
  assert.equal(
    code,
    'test_passcode_missing',
    `⭐ the refusal does not carry the declared code: ${code}`,
  );
  assert.ok(
    !message.includes(PUBLISHED_DEFAULT),
    '⭐ the message of the refusal carries the published default',
  );
});

test('⭐⭐⭐ ③ R2-04: the local profiles KEEP the declared fixture of the repository', () => {
  for (const profile of ['development', 'test'] as const) {
    const config = loadConfig({ WASL_ENV: profile }, ROOT, { requirePassword: false });
    assert.equal(
      config.testPasscode,
      PUBLISHED_DEFAULT,
      `⭐ the local profile ${profile} stopped accepting the declared fixture`,
    );
  }
});

test('⭐⭐⭐ ③ R2-04: the local profiles KEEP taking the variable of the operator', () => {
  for (const profile of ['development', 'test'] as const) {
    const config = loadConfig(
      { WASL_ENV: profile, WASL_TEST_PASSCODE: OPERATOR_SECRET },
      ROOT,
      { requirePassword: false },
    );
    assert.equal(
      config.testPasscode,
      OPERATOR_SECRET,
      `⭐ the local profile ${profile} ignored the variable of the operator`,
    );
  }
});

test('⭐⭐⭐ ④ R2-04: the first refusal of the staging profile is STILL the bind host', () => {
  // ⭐ The order is a contract of the file: the host comes first ⇒
  //   ⇒ ⇒ ⇒ ⇒ ⇒ and the code of the first refusal does not change.
  let code = 'none';
  try {
    loadConfig(
      { WASL_ENV: 'staging', WASL_SERVER_HOST: '', WASL_TEST_PASSCODE: OPERATOR_SECRET },
      ROOT,
      { requirePassword: false },
    );
  } catch (error) {
    code = error instanceof ConfigError ? error.code : 'unknown';
  }
  assert.equal(
    code,
    'server_host_required',
    `⭐ the first refusal of the staging profile is not the bind host: ${code}`,
  );
});

test('⭐⭐⭐ ④ R2-04: an EMPTY variable is refused in the staging profile', () => {
  // ⭐ A blank is not a secret ⇒ ⇒ ⇒ ⇒ ⇒ and it is refused with the
  //   ⇒ ⇒ ⇒ ⇒ ⇒ same declared code.
  assert.throws(
    () =>
      loadConfig(
        stagingEnv({ WASL_TEST_PASSCODE: '   ' }),
        ROOT,
        { requirePassword: false },
      ),
    (error: unknown) => {
      assert.ok(error instanceof ConfigError, '⭐ the refusal is not a ConfigError');
      assert.equal(error.code, 'test_passcode_missing', '⭐ the code of the refusal is wrong');
      return true;
    },
  );
});

test('⭐⭐⭐ ⑤ R2-04: the message of the refusal holds NO value of the environment', () => {
  // ⭐ The rule of the file: a refusal never prints a value ⇒ ⇒ ⇒ ⇒
  //   ⇒ ⇒ ⇒ ⇒ ⇒ and the value of the operator is not in the message.
  try {
    loadConfig(stagingEnv(), ROOT, { requirePassword: false });
    assert.fail('⭐ the configuration was accepted');
  } catch (error) {
    assert.ok(error instanceof ConfigError, '⭐ the refusal is not a ConfigError');
    assert.ok(!error.message.includes(OPERATOR_SECRET), '⭐ the message carries the secret');
    assert.ok(!error.message.includes(PUBLISHED_DEFAULT), '⭐ the message carries the default');
  }
});

test('⭐⭐⭐ ⑥ R2-04: the refusal is DECLARED in the table of the profiles', () => {
  // ⭐⭐ The data says it too ⇒ ⇒ ⇒ ⇒ ⇒ and not only the branch of
  //   ⇒ ⇒ ⇒ ⇒ ⇒ the code that reads the data.
  assert.equal(
    PROFILE_DEFAULTS.staging.acceptsDefaultTestPasscode,
    false,
    '⭐ the staging profile declares that it accepts the published default',
  );
  assert.equal(
    PROFILE_DEFAULTS.development.acceptsDefaultTestPasscode,
    true,
    '⭐ the local profile development declares that it refuses the published default',
  );
  assert.equal(
    PROFILE_DEFAULTS.test.acceptsDefaultTestPasscode,
    true,
    '⭐ the local profile test declares that it refuses the published default',
  );
});
