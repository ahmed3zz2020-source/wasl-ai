// ============================================================
// WASL AI — w7-5 — the guard of the periodic monitoring check
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 (nothing) · 1 (warning)
//      · 2 (critical) · 3 (the check itself failed) — and the
//      precedence is 3 ⇒ 2 ⇒ 1 ⇒ 0;
//   ② ⭐⭐⭐ THERE IS NO SILENT PASS: a corrupt line and an event
//      that cannot be classified BOTH give 3 — a line that is
//      skipped in silence is the failure this tool exists to stop;
//   ③ ⭐⭐⭐ THE CLASSIFICATION IS A PURE FUNCTION of the record and
//      of the rule ⇒ ⇒ ⇒ it is proved without a server, without a
//      database and without a network;
//   ④ ⭐⭐⭐ THE RULE LIVES IN A FILE: a rule of the owner changes
//      the verdict, and a rule that the tool cannot read is REFUSED
//      (never half-applied);
//   ⑤ ⭐⭐⭐ THE OUTPUT HOLDS NO SENSITIVE VALUE: it is proved by a
//      TEXTUAL COMPARISON — the value of every sensitive field of
//      the scrap is absent from the output, and the identifier and
//      the fingerprint are present;
//   ⑥ ⭐⭐⭐ THE TOOL SENDS NOTHING AND WRITES NOTHING: its source
//      holds no network API, no writing API and no database API.
//
// ⛔ NO DATABASE · NO SERVER · NO NETWORK.
// ⛔ Every scrap below is a LOCAL FILE of this folder.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  classify,
  countBy,
  defaultConfig,
  exitCodeFor,
  fingerprintOf,
  loadConfig,
  parseConfig,
  readSink,
  safeName,
  scrubText,
  EXIT_CRITICAL,
  EXIT_FAILED,
  EXIT_OK,
  EXIT_WARNING,
  type MonitorConfig,
  type MonitorEvent,
} from '../../tools/wasl-monitor-check.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'wasl-monitor-check.ts');
const FIXTURES = path.join(REPO, 'tests', 'tools', 'fixtures', 'monitor-check');

/** ⭐ The scrap of every case. */
const fixture = (name: string): string => path.join(FIXTURES, `${name}.jsonl`);

// ============================================================
// ⭐⭐⭐ The values that must NEVER reach the output
// ============================================================

/**
 * ⭐⭐⭐ THE SENSITIVE VALUES OF THE SCRAP — every one of them is a
 *   dummy value (the rule of the repository: no real secret in any
 *   file) and every one of them must be ABSENT from the output.
 */
const SENSITIVE_VALUES: readonly string[] = Object.freeze([
  'dummy-session-token-value',
  'dummy-api-key-value',
  'dummy-password-value',
  'owner@example.invalid',
  '+966 55 123 4567',
  'dummy-message-body-value',
  'dummy-free-text-value',
  'Bearer dummy-bearer-value',
  'dummy-customer-name-value',
]);

/**
 * ⭐⭐⭐ The helper of the process — the exit code is observed, never
 *   guessed.
 */
function runTool(
  args: readonly string[],
  env: Readonly<Record<string, string>> = {},
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd: REPO,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

/** ⭐ The number of the events of a scrap — it is COUNTED from the file. */
function countLines(file: string): number {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '').length;
}

/** ⭐ The one line of a list. */
function lineOf(events: readonly MonitorEvent[], number: number): MonitorEvent {
  const found = events.find((event) => event.line === number);
  assert.ok(found !== undefined, `the report has no line ${number}`);
  return found!;
}

// ============================================================
// ⭐⭐⭐ ① the exit code is the contract
// ============================================================

test('w7-5 — the periodic monitoring check', async (t) => {
  await t.test('⭐⭐⭐ ① the four codes of the contract', () => {
    const normal = readSink(fixture('normal'), defaultConfig(), null);
    assert.equal(normal.failure, null, '⭐⭐⭐ the scrap of the normal case failed');
    assert.equal(exitCodeFor(normal.events, normal.failure), EXIT_OK, '⭐⭐⭐ nothing is not 0');

    const warning = readSink(fixture('warning'), defaultConfig(), null);
    assert.equal(exitCodeFor(warning.events, warning.failure), EXIT_WARNING, '⭐⭐⭐ a warning is not 1');

    const critical = readSink(fixture('critical'), defaultConfig(), null);
    assert.equal(exitCodeFor(critical.events, critical.failure), EXIT_CRITICAL, '⭐⭐⭐ a critical is not 2');

    const corrupt = readSink(fixture('corrupt'), defaultConfig(), null);
    assert.equal(
      exitCodeFor(corrupt.events, corrupt.failure),
      EXIT_FAILED,
      '⭐⭐⭐ a corrupt line is not 3 — the check failed and it says so',
    );
  });

  await t.test('⭐⭐⭐ ① the precedence is 3 ⇒ 2 ⇒ 1 ⇒ 0', () => {
    const broken: MonitorEvent[] = [
      {
        line: 1,
        severity: 'unknown',
        identifier: '(not-json)',
        service: null,
        fingerprint: '000000000000',
        timestamp: null,
        status: null,
        durationMs: null,
        reason: 'monitor_line_not_json',
      },
      {
        line: 2,
        severity: 'critical',
        identifier: 'pool_error',
        service: 'wasl-local-api',
        fingerprint: '111111111111',
        timestamp: null,
        status: null,
        durationMs: null,
        reason: null,
      },
    ];
    assert.equal(
      exitCodeFor(broken, null),
      EXIT_FAILED,
      '⭐⭐⭐ a check that could not read everything does not say 3',
    );
    assert.equal(
      exitCodeFor(broken, 'monitor_sink_missing'),
      EXIT_FAILED,
      '⭐⭐⭐ a missing sink does not say 3',
    );
    const criticalOnly = broken.filter((event) => event.severity === 'critical');
    assert.equal(exitCodeFor(criticalOnly, null), EXIT_CRITICAL, '⭐⭐⭐ a critical is not 2');
    const empty: MonitorEvent[] = [];
    assert.equal(exitCodeFor(empty, null), EXIT_OK, '⭐⭐⭐ an empty log is not 0');
  });

  await t.test('⭐⭐⭐ ① the command gives the four codes', () => {
    assert.equal(runTool(['--sink', fixture('normal')]).status, EXIT_OK, '⭐⭐⭐ the normal scrap is not 0');
    assert.equal(runTool(['--sink', fixture('warning')]).status, EXIT_WARNING, '⭐⭐⭐ the warning scrap is not 1');
    assert.equal(runTool(['--sink', fixture('critical')]).status, EXIT_CRITICAL, '⭐⭐⭐ the critical scrap is not 2');
    assert.equal(runTool(['--sink', fixture('corrupt')]).status, EXIT_FAILED, '⭐⭐⭐ the corrupt scrap is not 3');
    assert.equal(runTool(['--sink', fixture('unknown')]).status, EXIT_FAILED, '⭐⭐⭐ the unknown scrap is not 3');
  });

  await t.test('⭐⭐⭐ ① the command refuses a missing sink and a wrong argument', () => {
    const missing = runTool(['--sink', fixture('does-not-exist')]);
    assert.equal(missing.status, EXIT_FAILED, '⭐⭐⭐ a missing sink is not 3');
    assert.match(missing.stdout, /monitor_sink_missing/, '⭐⭐⭐ the failure has no code');
    const unknown = runTool(['--nope']);
    assert.equal(unknown.status, EXIT_FAILED, '⭐⭐⭐ a wrong argument is not 3');
    assert.match(unknown.stderr, /monitor_check_unknown_argument/, '⭐⭐⭐ the refusal has no code');
    const noSink = runTool([]);
    assert.equal(noSink.status, EXIT_FAILED, '⭐⭐⭐ a command without a sink is not 3');
  });

  // ============================================================
  // ⭐⭐⭐ ② there is no silent pass
  // ============================================================

  await t.test('⭐⭐⭐ ② a corrupt line is counted and it is never skipped', () => {
    const read = readSink(fixture('corrupt'), defaultConfig(), null);
    assert.equal(read.events.length, countLines(fixture('corrupt')), '⭐⭐⭐ an event was skipped in silence');
    const broken = read.events.find((event) => event.severity === 'unknown');
    assert.ok(broken !== undefined, '⭐⭐⭐ the corrupt line was not reported');
    assert.equal(broken.reason, 'monitor_line_not_json', '⭐⭐⭐ the corrupt line has no reason');
    assert.equal(broken.identifier, '(not-json)', '⭐⭐⭐ the corrupt line has no identifier');
  });

  await t.test('⭐⭐⭐ ② an event that cannot be classified is `unknown` and it gives 3', () => {
    const read = readSink(fixture('unknown'), defaultConfig(), null);
    const reasons = read.events.map((event) => event.reason);
    assert.ok(reasons.includes('monitor_level_unknown'), '⭐⭐⭐ an unknown level was not reported');
    assert.ok(reasons.includes('monitor_level_missing'), '⭐⭐⭐ a missing level was not reported');
    const counts = countBy(read.events);
    assert.equal(counts.unknown, 2, '⭐⭐⭐ the count of the unknown events is wrong');
    assert.equal(exitCodeFor(read.events, read.failure), EXIT_FAILED, '⭐⭐⭐ an unknown event did not give 3');
  });

  await t.test('⭐⭐⭐ ② a line that is not an object is `unknown` too', () => {
    const read = readSink(fixture('corrupt'), defaultConfig(), null);
    const corrupt = read.events.find((event) => event.reason === 'monitor_line_not_json');
    assert.ok(corrupt !== undefined, '⭐⭐⭐ the corrupt line was not found');
    assert.match(corrupt.fingerprint, /^[0-9a-f]{12}$/, '⭐⭐⭐ the fingerprint is not a fingerprint');
  });

  // ============================================================
  // ⭐⭐⭐ ③ the classification is a pure function
  // ============================================================

  await t.test('⭐⭐⭐ ③ the vocabulary of the repository is classified', () => {
    const config = defaultConfig();
    // ⭐⭐⭐ The six real call sites of the logger of the server
    //   (`server/api/server.ts`) — the table of the report.
    assert.equal(classify({ level: 'info', event: 'http_request' }, config).severity, 'normal');
    assert.equal(classify({ level: 'debug', event: 'http_request' }, config).severity, 'normal');
    assert.equal(classify({ level: 'warn', event: 'http_request' }, config).severity, 'warning');
    assert.equal(classify({ level: 'error', event: 'http_request' }, config).severity, 'critical');
    assert.equal(classify({ level: 'error', event: 'pool_error' }, config).severity, 'critical');
    assert.equal(classify({ level: 'warn', event: 'login_failed' }, config).severity, 'warning');
    assert.equal(
      classify({ level: 'warn', event: 'login_platform_saturated' }, config).severity,
      'warning',
    );
    assert.equal(classify({ level: 'info', event: 'deletion_receipt' }, config).severity, 'normal');
  });

  await t.test('⭐⭐⭐ ③ an event without a level is `unknown` — never `normal`', () => {
    const verdict = classify({ event: 'http_request' }, defaultConfig());
    assert.equal(verdict.severity, 'unknown', '⭐⭐⭐ an event without a level was taken for a normal one');
    assert.equal(verdict.reason, 'monitor_level_missing', '⭐⭐⭐ the reason is wrong');
  });

  await t.test('⭐⭐⭐ ③ a slow request escalates', () => {
    const config = defaultConfig();
    assert.equal(
      classify({ level: 'info', event: 'http_request', duration_ms: 500 }, config).severity,
      'warning',
      '⭐⭐⭐ the warning threshold of the duration did not warn',
    );
    assert.equal(
      classify({ level: 'info', event: 'http_request', duration_ms: 2000 }, config).severity,
      'critical',
      '⭐⭐⭐ the critical threshold of the duration did not warn',
    );
    assert.equal(
      classify({ level: 'warn', event: 'http_request', duration_ms: 2500 }, config).severity,
      'critical',
      '⭐⭐⭐ a slow warning did not escalate',
    );
    assert.equal(
      classify({ level: 'info', event: 'http_request', duration_ms: 499 }, config).severity,
      'normal',
      '⭐⭐⭐ a fast request was warned',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ④ the rule lives in a file
  // ============================================================

  await t.test('⭐⭐⭐ ④ the rule of the owner wins over the level', () => {
    const config = defaultConfig();
    const withRule: MonitorConfig = {
      ...config,
      events: new Map([['login_failed', 'critical']]),
    };
    assert.equal(
      classify({ level: 'warn', event: 'login_failed' }, withRule).severity,
      'critical',
      '⭐⭐⭐ the rule of the owner did not win',
    );
    assert.equal(
      classify({ level: 'warn', event: 'http_request' }, withRule).severity,
      'warning',
      '⭐⭐⭐ the rule of the owner leaked on another event',
    );
  });

  await t.test('⭐⭐⭐ ④ a rule that the tool cannot read is REFUSED', () => {
    const unknownKey = parseConfig({ version: 1, levels: {}, what_is_this: {} });
    assert.equal(unknownKey.ok, false, '⭐⭐⭐ an unknown key was accepted');
    if (!unknownKey.ok) {
      assert.equal(unknownKey.code, 'monitor_config_unknown_key', '⭐⭐⭐ the code is wrong');
    }
    const badSeverity = parseConfig({ version: 1, events: { login_failed: 'severe' } });
    assert.equal(badSeverity.ok, false, '⭐⭐⭐ a severity that does not exist was accepted');
    const badVersion = parseConfig({ version: 2 });
    assert.equal(badVersion.ok, false, '⭐⭐⭐ a version that does not exist was accepted');
    const notOrdered = parseConfig({ version: 1, duration_ms: { warning: 2000, critical: 500 } });
    assert.equal(notOrdered.ok, false, '⭐⭐⭐ thresholds that are not ordered were accepted');
    const notJson = loadConfig(fixture('normal'));
    assert.equal(notJson.ok, false, '⭐⭐⭐ a file that is not JSON was accepted');
    if (!notJson.ok) {
      assert.equal(notJson.code, 'monitor_config_not_json', '⭐⭐⭐ the code is wrong');
    }
    const missing = loadConfig(path.join(FIXTURES, 'does-not-exist.json'));
    assert.equal(missing.ok, false, '⭐⭐⭐ a missing configuration file was accepted');
    if (!missing.ok) {
      assert.equal(missing.code, 'monitor_config_missing', '⭐⭐⭐ the code is wrong');
    }
  });

  await t.test('⭐⭐⭐ ④ the rule of the file changes the verdict of the command', () => {
    const withoutRule = runTool(['--sink', fixture('warning')]);
    assert.equal(withoutRule.status, EXIT_WARNING, '⭐⭐⭐ the scrap is not a warning');
    const withRule = runTool(['--sink', fixture('warning'), '--config', path.join(FIXTURES, 'config.json')]);
    assert.equal(withRule.status, EXIT_CRITICAL, '⭐⭐⭐ the rule of the file did not change the code');
    assert.match(withRule.stdout, /login_failed/, '⭐⭐⭐ the report does not name the event');
    const refused = runTool([
      '--sink',
      fixture('warning'),
      '--config',
      path.join(FIXTURES, 'config-invalid-severity.json'),
    ]);
    assert.equal(refused.status, EXIT_FAILED, '⭐⭐⭐ a refused rule did not give 3');
    assert.match(refused.stderr, /monitor_check_config_refused/, '⭐⭐⭐ the refusal has no code');
  });

  await t.test('⭐⭐⭐ ④ the file of the rule MERGES with the built-in defaults', () => {
    const loaded = loadConfig(path.join(FIXTURES, 'config.json'));
    assert.equal(loaded.ok, true, '⭐⭐⭐ the rule of the scrap was refused');
    if (!loaded.ok) return;
    assert.equal(
      loaded.config.levels.get('error'),
      'critical',
      '⭐⭐⭐ the built-in level was lost by the merge',
    );
    assert.equal(
      loaded.config.events.get('login_failed'),
      'critical',
      '⭐⭐⭐ the rule of the file was not read',
    );
    assert.equal(
      loaded.config.durationWarningMs,
      500,
      '⭐⭐⭐ the threshold of the warning was not read',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ⑤ the output holds no sensitive value
  // ============================================================

  await t.test('⭐⭐⭐ ⑤ the output holds NO value of a sensitive field', () => {
    const run = runTool(['--sink', fixture('sensitive')]);
    assert.equal(run.status, EXIT_CRITICAL, '⭐⭐⭐ the scrap of the sensitive case is not 2');
    for (const value of SENSITIVE_VALUES) {
      assert.ok(
        !run.stdout.includes(value),
        `⭐⭐⭐ the output holds the value of a sensitive field: ${value}`,
      );
    }
    assert.match(run.stdout, /pool_error/, '⭐⭐⭐ the output does not name the event');
    assert.match(run.stdout, /fp=[0-9a-f]{12}/, '⭐⭐⭐ the output does not carry a fingerprint');
  });

  await t.test('⭐⭐⭐ ⑤ the JSON output holds NO value of a sensitive field', () => {
    const run = runTool(['--sink', fixture('sensitive'), '--json']);
    assert.equal(run.status, EXIT_CRITICAL, '⭐⭐⭐ the scrap of the sensitive case is not 2');
    for (const value of SENSITIVE_VALUES) {
      assert.ok(
        !run.stdout.includes(value),
        `⭐⭐⭐ the JSON holds the value of a sensitive field: ${value}`,
      );
    }
    const parsed = JSON.parse(run.stdout) as { exit_code: number; events: { fingerprint: string }[] };
    assert.equal(parsed.exit_code, EXIT_CRITICAL, '⭐⭐⭐ the JSON carries the wrong exit code');
    assert.ok(parsed.events.length >= 1, '⭐⭐⭐ the JSON carries no event');
  });

  await t.test('⭐⭐⭐ ⑤ the fingerprint is stable and it does not reveal the line', () => {
    const line = '{"ts":"2026-11-27T08:00:00.000Z","level":"info","event":"http_request"}';
    const expected = crypto.createHash('sha256').update(line, 'utf8').digest('hex').slice(0, 12);
    assert.equal(fingerprintOf(line), expected, '⭐⭐⭐ the fingerprint is not the one of the rule');
    assert.equal(fingerprintOf(line), fingerprintOf(line), '⭐⭐⭐ the fingerprint is not stable');
    assert.notEqual(fingerprintOf(line), fingerprintOf(`${line} `), '⭐⭐⭐ two lines share a fingerprint');
    assert.ok(!fingerprintOf(line).includes('http_request'), '⭐⭐⭐ the fingerprint holds the line');
    const read = readSink(fixture('normal'), defaultConfig(), null);
    for (const event of read.events) {
      assert.match(event.fingerprint, /^[0-9a-f]{12}$/, '⭐⭐⭐ a fingerprint is not a fingerprint');
    }
  });

  await t.test('⭐⭐⭐ ⑤ the scrubber of the tool redacts the sensitive shapes', () => {
    assert.equal(scrubText('owner@example.invalid'), '[email]', '⭐⭐⭐ the e-mail was not redacted');
    assert.equal(scrubText('+966 55 123 4567'), '[phone]', '⭐⭐⭐ the phone was not redacted');
    assert.equal(scrubText('Bearer dummy-bearer-value'), '[redacted]', '⭐⭐⭐ the bearer was not redacted');
    assert.equal(safeName('http_request'), 'http_request', '⭐⭐⭐ a clean name was changed');
  });

  // ============================================================
  // ⭐⭐⭐ ⑥ the tool sends nothing and writes nothing
  // ============================================================

  await t.test('⭐⭐⭐ ⑥ the source holds NO network API and NO writing API', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    const forbidden = [
      'fetch(',
      'http.request',
      'https.request',
      'net.connect',
      'net.Socket',
      'XMLHttpRequest',
      'nodemailer',
      'twilio',
      'whatsapp',
      'smtp',
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'createWriteStream',
      'execSync',
      'execFileSync',
      'spawnSync',
      'from \'pg\'',
      'postgres',
      'psql',
    ];
    for (const api of forbidden) {
      assert.doesNotMatch(
        source,
        new RegExp(api.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
        `⭐⭐⭐ the tool holds a forbidden API: ${api}`,
      );
    }
  });

  await t.test('⭐⭐⭐ ⑥ the tool imports the built-ins of Node ONLY', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1] ?? '');
    assert.ok(imports.length >= 3, '⭐⭐⭐ the imports of the tool were not found');
    for (const name of imports) {
      assert.ok(
        name.startsWith('node:'),
        `⭐⭐⭐ the tool imports a package that is not a built-in: ${name}`,
      );
    }
  });

  // ============================================================
  // ⭐⭐⭐ ⑦ the numbers come from the file
  // ============================================================

  await t.test('⭐⭐⭐ ⑦ the counts come from the file and not from the eye', () => {
    for (const name of ['normal', 'warning', 'critical', 'corrupt', 'unknown']) {
      const read = readSink(fixture(name), defaultConfig(), null);
      assert.equal(
        read.events.length,
        countLines(fixture(name)),
        `⭐⭐⭐ the scrap "${name}" does not hold the events it holds`,
      );
      const counts = countBy(read.events);
      const total = counts.normal + counts.warning + counts.critical + counts.unknown;
      assert.equal(total, read.events.length, '⭐⭐⭐ the counts do not add up');
    }
  });

  await t.test('⭐⭐⭐ ⑦ the window keeps the old events out', () => {
    const since = Date.parse('2026-11-27T08:01:30.000Z');
    const read = readSink(fixture('normal'), defaultConfig(), since);
    assert.equal(read.events.length, 1, '⭐⭐⭐ the window did not keep the old events out');
    assert.equal(read.events[0]?.line, 3, '⭐⭐⭐ the window kept the wrong event');
  });

  await t.test('⭐⭐⭐ ⑦ the report of the command carries the counts and the code', () => {
    const run = runTool(['--sink', fixture('critical'), '--json']);
    const parsed = JSON.parse(run.stdout) as {
      exit_code: number;
      counts: { normal: number; warning: number; critical: number; unknown: number };
      rule: { levels: Record<string, string>; duration_warning_ms: number; duration_critical_ms: number };
    };
    assert.equal(parsed.exit_code, EXIT_CRITICAL, '⭐⭐⭐ the JSON carries the wrong exit code');
    assert.equal(parsed.counts.critical, 2, '⭐⭐⭐ the JSON carries the wrong count');
    assert.equal(parsed.counts.normal, 1, '⭐⭐⭐ the JSON carries the wrong count');
    assert.equal(parsed.rule.levels['error'], 'critical', '⭐⭐⭐ the JSON does not carry the rule');
    assert.equal(parsed.rule.duration_warning_ms, 500, '⭐⭐⭐ the JSON does not carry the threshold');
    assert.equal(parsed.rule.duration_critical_ms, 2000, '⭐⭐⭐ the JSON does not carry the threshold');
  });

  await t.test('⭐⭐⭐ ⑦ the human report names every event of the file', () => {
    const run = runTool(['--sink', fixture('critical')]);
    const read = readSink(fixture('critical'), defaultConfig(), null);
    for (const event of read.events) {
      assert.ok(
        run.stdout.includes(event.fingerprint),
        `⭐⭐⭐ the report does not carry the fingerprint of the line ${event.line}`,
      );
    }
    assert.match(run.stdout, /the exit code: 2/, '⭐⭐⭐ the report does not carry the exit code');
    assert.match(run.stdout, /the summary: 1 normal · 0 warning · 2 critical · 0 unknown/, '⭐⭐⭐ the summary is wrong');
  });
});
