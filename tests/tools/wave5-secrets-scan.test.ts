// ============================================================
// WASL AI — wave 5 (w5-6) — the guard of the secrets and of the logs
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE DEMO MAP IS FOUND: the fake secret of the fixture
//      is reported with its file and its line;
//   ② ⭐⭐⭐ THE VALUE IS NEVER PRINTED: not the whole value, and
//      not one character of it in the strict mode (`--no-mask`);
//   ③ ⭐⭐⭐ THE CLEAN FILE IS SILENT: a file that holds no secret
//      produces no hit and the exit code is zero;
//   ④ ⭐⭐⭐ THE WHOLE WORK TREE IS SCANNED: every kind of file of
//      the policy (`.ts` · `.js` · `.json` · `.md` · `.yml` ·
//      `.yaml` · `.html` · `.env*`) is read and the secret in it is
//      found;
//   ⑤ ⭐⭐⭐ THE EXCEPTION LIST IS EXPLICIT: the demo maps are left
//      alone, the report names them, and `--no-default-allow`
//      switches the list off;
//   ⑥ ⭐⭐⭐ THE LOG NEVER PRINTS A SECRET: no message of a
//      customer, no password, no token, no phone and no e-mail ever
//      reach a log line.
// ⛔ Local files only (no database, no network, no provider).
// ⭐⭐⭐ EVERY VALUE THAT THIS FILE WRITES IS FAKE: the characters
//   are invented and they exist nowhere else.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_ALLOWED_PATHS,
  GUARDED_EXTENSIONS,
  PROJECT_DEMO_SEEDS,
  isCredentialName,
  isProjectDemoSeed,
  isSelfReference,
  maskValue,
  matchesAllowedPath,
  scanPath,
  type RuleId,
} from '../../tools/secrets_scan.ts';

import { createLogger, fingerprint, preview, scrubText } from '../../server/log.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'secrets_scan.ts');
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'secrets');
const DEMO_FILE = 'demo-secret.txt';
const CLEAN_FILE = 'clean.txt';

// ------------------------------------------------------------ the fake values

/** ⭐⭐⭐ The seed of every fake value (invented characters · no secret). */
const SEED = 'Zx8Kq2Lm7Np4Rt9Vw3Yb6Hd1Sf0Gj5';

/** ⭐⭐⭐ Build a fake value of the wanted length. */
function fake(length: number): string {
  let out = '';
  while (out.length < length) out += SEED[out.length % SEED.length]!;
  return out.slice(0, length);
}

/** ⭐⭐⭐ The fake token of the demo map (the one of the fixture file). */
const DEMO_TOKEN = `ghp_${fake(36)}`;

/** ⭐⭐⭐ The fake password of the demo map. */
const DEMO_PASSWORD = fake(20);

/** ⭐⭐⭐ The text of the fixture that holds the fake values. */
const DEMO_TEXT = fs.readFileSync(path.join(FIXTURES, DEMO_FILE), 'utf8');

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ A temporary directory that the test creates and removes by itself. */
function withTempDir(run: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-wave5-secrets-'));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[], cwd: string): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'pipe'] },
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

test('wave5 (w5-6) the guard of the secrets and of the logs', async (t) => {
  await t.test('⭐⭐⭐ ① the demo map is found with its file and its line', () => {
    const report = scanPath(FIXTURES, { useDefaultAllowed: false });
    const hits = report.hits.filter((hit) => hit.file === DEMO_FILE);
    assert.ok(hits.length >= 1, 'the demo map is reported');
    const token = hits.find((hit) => hit.rule === ('github-token' as RuleId));
    assert.ok(token !== undefined, 'the fake token is reported');
    assert.equal(token.line, DEMO_TEXT.split('\n').findIndex((line) => line.includes('demo_token')) + 1);
    const password = hits.find((hit) => hit.rule === ('credential-assignment' as RuleId));
    assert.ok(password !== undefined, 'the fake password is reported');
    assert.equal(password.length, DEMO_PASSWORD.length, 'the length of the value is reported');
  });

  await t.test('⭐⭐⭐ ② the value of the secret is never printed', () => {
    withTempDir((dir) => {
      fs.writeFileSync(path.join(dir, DEMO_FILE), DEMO_TEXT);
      const masked = runTool([dir], dir);
      assert.equal(masked.code, 1, 'the exit code is not zero when a secret is found');
      assert.match(masked.stdout, /demo-secret\.txt:\d+/, 'the line names the file and the line');
      assert.match(masked.stdout, /github-token/, 'the line names the rule');
      assert.ok(!masked.stdout.includes(DEMO_TOKEN), 'the whole token never appears');
      assert.ok(!masked.stdout.includes(DEMO_PASSWORD), 'the whole password never appears');
      assert.ok(!masked.stderr.includes(DEMO_TOKEN), 'the whole token never appears in the errors');
      assert.ok(
        masked.stdout.includes(maskValue(DEMO_TOKEN.slice('ghp_'.length))),
        'the mask of the token is the only form of the value that is written',
      );
      // ⭐⭐⭐ The strict mode writes the path, the line and the rule only.
      const strict = runTool(['--no-mask', dir], dir);
      assert.equal(strict.code, 1, 'the strict mode fails too');
      assert.ok(!strict.stdout.includes(DEMO_TOKEN), 'the whole token never appears');
      assert.ok(!strict.stdout.includes(DEMO_PASSWORD), 'the whole password never appears');
      assert.ok(!strict.stdout.includes(DEMO_TOKEN.slice(0, 8)), 'no character of the token appears');
      assert.ok(!strict.stdout.includes(DEMO_PASSWORD.slice(0, 4)), 'no character of the password appears');
      assert.ok(!strict.stdout.includes(maskValue(DEMO_TOKEN.slice('ghp_'.length))), 'not even the mask');
      assert.match(strict.stdout, /demo-secret\.txt:\d+\s+github-token/, 'the path, the line and the rule');
      // ⭐⭐⭐ The JSON of the strict mode carries no value at all.
      const json = runTool(['--json', '--no-mask', dir], dir);
      assert.ok(!json.stdout.includes(DEMO_TOKEN), 'the JSON never carries the value');
      assert.ok(!json.stdout.includes(DEMO_PASSWORD), 'the JSON never carries the value');
      const parsed = JSON.parse(json.stdout) as { hits: { masked: string | null }[] };
      assert.equal(parsed.hits[0]!.masked, null, 'the JSON carries no masked value in the strict mode');
    });
  });

  await t.test('⭐⭐⭐ ③ the clean file is silent', () => {
    withTempDir((dir) => {
      fs.copyFileSync(path.join(FIXTURES, CLEAN_FILE), path.join(dir, CLEAN_FILE));
      const report = scanPath(dir, { useDefaultAllowed: false });
      assert.equal(report.hits.length, 0, 'the clean file produces no hit');
      const run = runTool([dir], dir);
      assert.equal(run.code, 0, 'the exit code is zero on a clean tree');
    });
  });

  await t.test('⭐⭐⭐ ④ every kind of file of the policy is read', () => {
    const secret = `ghp_${fake(36)}`;
    const kinds = ['a.ts', 'a.js', 'a.json', 'a.md', 'a.yml', 'a.yaml', 'a.html', '.env', '.env.local'];
    withTempDir((dir) => {
      for (const name of kinds) {
        fs.writeFileSync(path.join(dir, name), `const demo_value = "${secret}";\n`);
      }
      const report = scanPath(dir, { useDefaultAllowed: false });
      const found = new Set(report.hits.map((hit) => hit.file));
      for (const name of kinds) {
        assert.ok(found.has(name), `the file ${name} is read and the secret in it is found`);
      }
      // ⭐⭐⭐ The policy names the kinds that the guard covers.
      for (const extension of GUARDED_EXTENSIONS) {
        assert.ok(
          kinds.some((name) => name.endsWith(extension)),
          `the kind ${extension} is in the proof`,
        );
      }
      // ⭐⭐⭐ The family of the environment files is covered too.
      assert.ok(kinds.includes('.env'), 'the .env family is in the proof');
    });
  });

  await t.test('⭐⭐⭐ ⑤ the exception list of the demo maps is explicit', () => {
    // ⭐⭐⭐ Every entry carries its reason and the list is not empty.
    assert.ok(DEFAULT_ALLOWED_PATHS.length > 0, 'the exception list is not empty');
    for (const entry of DEFAULT_ALLOWED_PATHS) {
      assert.ok(entry.reason.length > 10, `the exception ${entry.id} carries its reason`);
      assert.ok(entry.fragment.length > 0, `the exception ${entry.id} carries its fragment`);
    }
    // ⭐⭐⭐ The demo map of this test is in the list.
    const relative = path.join('tests', 'tools', 'fixtures', 'secrets', DEMO_FILE);
    assert.ok(
      DEFAULT_ALLOWED_PATHS.some((entry) => matchesAllowedPath(relative, entry.fragment)),
      'the demo map of this test is in the exception list',
    );
    // ⭐⭐⭐ The list leaves the file alone and the report names it.
    //   The scan of the root of the repository is the real case: the
    //   path of the file is then the one that the list names.
    const report = scanPath(REPO);
    assert.ok(report.skippedAllowed > 0, 'the report counts the files it left alone');
    assert.ok(
      report.allowedFiles.some((file) => file.endsWith(path.join('secrets', DEMO_FILE))),
      'the report names the file it left alone',
    );
    assert.equal(
      report.hits.filter((hit) => hit.file.endsWith(path.join('secrets', DEMO_FILE))).length,
      0,
      'the exception list leaves the demo map alone',
    );
    // ⭐⭐⭐ The list can be switched off.
    const strict = scanPath(FIXTURES, { useDefaultAllowed: false });
    assert.ok(strict.hits.length >= 1, 'without the list the demo map is reported');
  });

  await t.test('⭐⭐⭐ ⑥ the values that are not secrets are not secrets', () => {
    assert.equal(isProjectDemoSeed(PROJECT_DEMO_SEEDS[0]!), true, 'the synthetic seed is known');
    assert.equal(isProjectDemoSeed(fake(20)), false, 'a real value is not a seed');
    assert.equal(isCredentialName('pass'), true, 'the name of a credential is a name');
    assert.equal(isCredentialName(fake(20)), false, 'a real value is not a name');
    assert.equal(isSelfReference('SESSION_KEY', 'wasl_session_v1'), true, 'the value repeats the key');
    assert.equal(isSelfReference('token', fake(20)), false, 'a real value is not the key');
  });

  await t.test('⭐⭐⭐ ⑦ the log never prints a message, a password or a token', () => {
    const lines: string[] = [];
    const logger = createLogger({
      level: 'debug',
      service: 'wasl-local-api',
      write: (line) => lines.push(line),
    });
    const passcode = fake(24);
    const message = 'the message of the customer: my invoice is 4471 and my card is 4111';
    const token = `wsl.tenant.session.${fake(16)}`;
    // ⭐⭐⭐ The line of a healthy request carries only the safe fields.
    logger.info('http_request', {
      request_id: 'req_1',
      method: 'POST',
      path: '/api/conversations/conv_1/replies',
      status: 201,
      duration_ms: 12,
      tenant_id: 'tnt_alpha',
      user_id: 'usr_alpha',
      code: 'reply_created',
    });
    const safe = JSON.parse(lines[0]!) as Record<string, unknown>;
    assert.equal(safe['request_id'], 'req_1', 'the request id is written');
    assert.equal(safe['status'], 201, 'the status is written');
    assert.equal(safe['tenant_id'], 'tnt_alpha', 'the tenant is written');
    // ⭐⭐⭐ The line of a call site that tries to write a secret.
    lines.length = 0;
    logger.info('http_request', {
      request_id: 'req_2',
      passcode,
      token,
      body: message,
      authorization: `Bearer ${fake(20)}`,
      phone: '+966 55 123 4567',
      email: 'customer@example.invalid',
      detail: message,
    });
    const unsafe = lines[0]!;
    assert.ok(!unsafe.includes(passcode), 'the passcode never reaches the log');
    assert.ok(!unsafe.includes(token), 'the token never reaches the log');
    assert.ok(!unsafe.includes(message), 'the message of the customer never reaches the log');
    assert.ok(!unsafe.includes('4111'), 'the number inside the message never reaches the log');
    assert.ok(!unsafe.includes('966'), 'the phone number never reaches the log');
    assert.ok(!unsafe.includes('customer@example.invalid'), 'the e-mail never reaches the log');
    const dropped = (JSON.parse(unsafe) as { dropped: string[] }).dropped;
    assert.ok(dropped.includes('passcode'), 'the name of the dropped field is reported');
    assert.ok(dropped.includes('body'), 'the name of the dropped field is reported');
    assert.ok(!dropped.includes('request_id'), 'a field that is written is not reported as dropped');
    // ⭐⭐⭐ A free text is written as a fingerprint and never as it is.
    const detail = (JSON.parse(unsafe) as { detail: string }).detail;
    assert.ok(detail.startsWith('[text len='), 'the free text is written as a fingerprint');
    assert.ok(!detail.includes('4111'), 'the free text carries no part of the message');
    // ⭐⭐⭐ A value that has the shape of a token is redacted.
    lines.length = 0;
    logger.info('http_request', { request_id: token });
    assert.ok(lines[0]!.includes('[redacted]'), 'the value of a token is redacted');
    assert.ok(!lines[0]!.includes('wsl.tenant'), 'no character of the token is written');
    // ⭐⭐⭐ The helpers of the contract.
    assert.ok(scrubText('my mail is customer@example.invalid').includes('[email]'), 'the e-mail is scrubbed');
    assert.ok(scrubText('call +966 55 123 4567').includes('[phone]'), 'the phone is scrubbed');
    assert.equal(fingerprint('abc').length, 12, 'the fingerprint is twelve characters');
    assert.equal(preview('abcdefgh', 4), 'abcd...(len 8)', 'the preview holds four characters');
  });
});
