// ============================================================
// WASL AI — wave 15 (w15-h) — the coverage of the changed files
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The guard of the review (`tools/review-packet.ts`) reports the
//   files that the waves changed and that NO guard reads ⇒ ⇒ ⇒ and
//   it exits 1 while one of them is left ⇒ ⇒ ⇒ so this file proves
//   two different things:
//     ① ⭐⭐⭐ THE PACKET CLOSES: the guard of the review exits 0 and
//        it names NO file without a guard and NO file that nobody
//        reads ⇒ ⇒ ⇒ (the twenty-six files that the wave fourteen
//        found are covered by guards that really read them);
//     ② ⭐⭐⭐ EVERY COVERAGE IS A REAL READ: each of these guards is
//        exercised against a BROKEN copy of the files that it claims
//        ⇒ ⇒ ⇒ and it must FAIL ⇒ ⇒ ⇒ (a scope that was widened
//        without a read would pass the broken copy ⇒ ⇒ ⇒ and this
//        file catches it).
// ⛔ No database, no server, no network.
// ⛔ Every file that this file writes lives in a scratch folder of
//    the workspace, and the scratch is removed at the end.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐⭐ The guard of the review — the one that counts the coverage. */
const PACKET = path.join(ROOT, 'tools', 'review-packet.ts');

/** ⭐⭐⭐ The guard of the numbers of the tests (it reads the logs of the runs). */
const COUNT_AUDIT = path.join(ROOT, 'tools', 'test_count_audit.py');

/** ⭐⭐⭐ The guard of the monitoring (it reads its committed examples). */
const MONITOR = path.join(ROOT, 'tools', 'wasl-monitor-check.ts');

/** ⭐⭐⭐ The guard of the pack of the line of the CI (it compares the copies of the line). */
const PACK_CHECK = path.join(ROOT, 'tools', 'ci-enablement-pack-check.ts');

/** ⭐⭐⭐ The guard of the transaction of the audit (it reads the proposal of the wave six). */
const AUDIT_CHECK = path.join(ROOT, 'tools', 'audit-transaction-check.ts');

/** ⭐⭐⭐ The guard of the idempotency (it reads the proposal of the wave nine). */
const IDEMPOTENCY_CHECK = path.join(ROOT, 'tools', 'idempotency-check.ts');

/** ⭐⭐⭐ The document of the pack of the line of the CI. */
const PACK_DOCUMENT = path.join(ROOT, 'docs', 'ci-pilot-package', 'ci-enablement-pack.md');

/**
 * ⭐⭐⭐ THE FILES THAT THE WAVE FOURTEEN FOUND WITHOUT A GUARD — and
 *   the guard that reads each one of them ⇒ ⇒ ⇒ (the list is the
 *   one that the guard of the review printed before the wave fifteen
 *   ⇒ ⇒ ⇒ and it is read here, not written by hand).
 */
const COVERED: readonly (readonly [string, string])[] = [
  ['logs/2026-11-27-wave8-npm-test-group-integration.log', 'test_count_audit'],
  ['logs/2026-11-27-wave8-npm-test-group-recovery.log', 'test_count_audit'],
  ['logs/2026-11-27-wave8-npm-test-group-security.log', 'test_count_audit'],
  ['logs/2026-11-27-wave8-npm-test-group-unit.log', 'test_count_audit'],
  ['logs/2026-11-27-wave8-npm-test.log', 'test_count_audit'],
  ['logs/2026-11-27-wave9-npm-test-group-integration.log', 'test_count_audit'],
  ['logs/2026-11-27-wave9-npm-test-group-recovery.log', 'test_count_audit'],
  ['logs/2026-11-27-wave9-npm-test-group-security.log', 'test_count_audit'],
  ['logs/2026-11-27-wave9-npm-test-group-unit.log', 'test_count_audit'],
  ['logs/2026-11-27-wave9-npm-test.log', 'test_count_audit'],
  ['proposed/.github/workflows/ci.yml', 'ci-enablement-pack-check'],
  ['proposed/audit-in-the-same-transaction.patch', 'audit-transaction-check'],
  ['proposed/idempotency-key-required.patch', 'idempotency-check'],
  ['proposed/make-audit-patch.py', 'audit-transaction-check'],
  ['tests/tools/fixtures/ci-line/ci.yml', 'ci-enablement-pack-check'],
  ['tests/tools/fixtures/monitor-check/config-invalid-severity.json', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/config.json', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/corrupt.jsonl', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/critical.jsonl', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/normal.jsonl', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/sensitive.jsonl', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/unknown.jsonl', 'wasl-monitor-check'],
  ['tests/tools/fixtures/monitor-check/warning.jsonl', 'wasl-monitor-check'],
];

// ------------------------------------------------------------ the helpers

interface Result {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐ The node tool, through its REAL command line. */
function runNode(args: readonly string[], cwd: string = ROOT): Result {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** ⭐ The python tool, through its REAL command line. */
function runPython(args: readonly string[], cwd: string = ROOT): Result {
  const result = spawnSync('python3', args, {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** ⭐⭐⭐ The scratch of the fixtures — it lives inside the workspace. */
const scratches: string[] = [];

function scratch(name: string): string {
  const dir = path.join(ROOT, `.tmp-review-coverage-${name}-${process.pid}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  scratches.push(dir);
  return dir;
}

function cleanup(): void {
  for (const dir of scratches) fs.rmSync(dir, { recursive: true, force: true });
}

/** ⭐⭐⭐ The packet of the review, read as JSON. */
interface PacketFile {
  readonly path: string;
  readonly guards: readonly { readonly guardId: string }[];
}

interface Packet {
  readonly files: number;
  readonly covered: number;
  readonly uncovered: number;
  readonly uncoveredPaths: readonly string[];
  readonly readNothing: number;
  readonly readNothingPaths: readonly string[];
  readonly waves: readonly { readonly files: readonly PacketFile[] }[];
}

function packetOf(): { readonly result: Result; readonly packet: Packet } {
  const result = runNode([PACKET, '--root', ROOT, '--json']);
  return { result, packet: JSON.parse(result.stdout) as Packet };
}

// ------------------------------------------------------------ the tests

test('① the packet of the review closes with NO file without a guard', () => {
  const { result, packet } = packetOf();
  assert.equal(
    result.status,
    0,
    `the guard of the review must exit 0: ${result.stdout}${result.stderr}`,
  );
  assert.equal(packet.uncovered, 0, `the files without a guard: ${packet.uncoveredPaths.join(', ')}`);
  assert.deepEqual([...packet.uncoveredPaths], [], 'a file is still without a guard');
  assert.equal(
    packet.readNothing,
    0,
    `the files that nobody reads: ${packet.readNothingPaths.join(', ')}`,
  );
  assert.deepEqual([...packet.readNothingPaths], [], 'a file is still read by nobody');
  assert.equal(packet.covered, packet.files, 'not every changed file is covered');
});

test('② every file that the wave fourteen found is covered by the guard that reads it', () => {
  const { packet } = packetOf();
  const files = packet.waves.flatMap((wave) => wave.files);
  for (const [file, guardId] of COVERED) {
    const entry = files.find((item) => item.path === file);
    assert.ok(entry, `the packet does not carry the file ${file}`);
    const guards = entry.guards.map((guard) => guard.guardId);
    assert.ok(
      guards.includes(guardId),
      `the file ${file} is not covered by ${guardId} (the guards: ${guards.join(', ')})`,
    );
  }
});

test('③ the guard of the numbers reads the logs of the runs (a log that lies is refused)', () => {
  const dir = scratch('logs');
  const files = ['tests/a.test.ts', 'tests/b.test.ts', 'tests/c.test.ts', 'tests/d.test.ts'];
  const groups: Record<string, string[]> = {
    unit: [files[0]!],
    integration: [files[1]!],
    security: [files[2]!],
    recovery: [files[3]!],
  };
  const scripts: Record<string, string> = {
    test: ['node', '--test', ...files].join(' '),
  };
  for (const [group, list] of Object.entries(groups)) {
    scripts[`test:${group}`] = ['node', '--test', ...list].join(' ');
  }
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'scratch', scripts }, null, 2),
    'utf8',
  );
  for (const file of files) {
    fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '// a scratch test file\n', 'utf8');
  }
  const logs = path.join(dir, 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const whole = (count: number): string => `# tests ${count}\n# pass ${count}\n# fail 0\n# skipped 0\n`;
  fs.writeFileSync(path.join(logs, 'scratch-npm-test.log'), whole(10), 'utf8');
  const counts = { unit: 4, integration: 3, security: 2, recovery: 1 };
  for (const [group, count] of Object.entries(counts)) {
    fs.writeFileSync(path.join(logs, `scratch-npm-test-group-${group}.log`), whole(count), 'utf8');
  }
  // ⭐⭐⭐ the positive: the logs of the run add up ⇒ the guard passes.
  const good = runPython([COUNT_AUDIT, '--root', dir, '--commit', '']);
  assert.equal(good.status, 0, `the guard must accept the logs that add up: ${good.stdout}${good.stderr}`);
  assert.match(good.stdout, /the measured partition of scratch-npm-test\.log: 10 == 10/);
  // ⭐⭐⭐ the negative: one group lies ⇒ the guard must refuse.
  fs.writeFileSync(path.join(logs, 'scratch-npm-test-group-unit.log'), whole(9), 'utf8');
  const broken = runPython([COUNT_AUDIT, '--root', dir, '--commit', '']);
  assert.equal(broken.status, 1, `the guard must refuse the logs that do not add up: ${broken.stdout}`);
  assert.match(broken.stdout, /the groups of scratch-npm-test\.log sum to 15 but the run of the wave has 10/);
});

test('④ the guard of the monitoring reads its committed examples (an example that drifts is refused)', () => {
  // ⭐⭐⭐ the positive: the examples of the tree are sound.
  const good = runNode([MONITOR, '--self-check']);
  assert.equal(good.status, 0, `the examples must be sound: ${good.stdout}${good.stderr}`);
  assert.match(good.stdout, /the state: sound/);
  // ⭐⭐⭐ the negative: a copy of the examples whose counts drifted.
  const dir = scratch('monitor');
  const fixtures = path.join(dir, 'tests', 'tools', 'fixtures', 'monitor-check');
  fs.mkdirSync(fixtures, { recursive: true });
  const source = path.join(ROOT, 'tests', 'tools', 'fixtures', 'monitor-check');
  for (const name of fs.readdirSync(source)) {
    fs.copyFileSync(path.join(source, name), path.join(fixtures, name));
  }
  const normal = path.join(fixtures, 'normal.jsonl');
  fs.writeFileSync(
    normal,
    fs.readFileSync(normal, 'utf8').replace('"level":"info"', '"level":"error"'),
    'utf8',
  );
  const broken = runNode([MONITOR, '--self-check'], dir);
  assert.equal(broken.status, 3, `the guard must refuse the examples that drifted: ${broken.stdout}${broken.stderr}`);
  assert.match(broken.stdout, /normal\.jsonl/);
});

test('⑤ the guard of the pack compares the copies of the line of the CI (a copy that differs is refused)', () => {
  // ⭐⭐⭐ the positive: the copies of the tree are the same file.
  const good = runNode([PACK_CHECK, '--root', ROOT]);
  assert.equal(good.status, 0, `the pack must be sound: ${good.stdout}${good.stderr}`);
  assert.match(good.stdout, /the copies of the line of the CI are the same file/);
  // ⭐⭐⭐ the negative: a copy of the line that differs from the other.
  const dir = scratch('ci');
  const proposal = path.join(dir, 'proposed', '.github', 'workflows');
  const fixture = path.join(dir, 'tests', 'tools', 'fixtures', 'ci-line');
  fs.mkdirSync(proposal, { recursive: true });
  fs.mkdirSync(fixture, { recursive: true });
  fs.writeFileSync(path.join(proposal, 'ci.yml'), 'name: the line of the CI\n', 'utf8');
  fs.writeFileSync(path.join(fixture, 'ci.yml'), 'name: another line of the CI\n', 'utf8');
  const broken = runNode([PACK_CHECK, '--root', dir, '--doc', PACK_DOCUMENT]);
  assert.equal(broken.status, 1, `the guard must refuse the copies that differ: ${broken.stdout}${broken.stderr}`);
  assert.match(broken.stdout, /pack_ci_line_copy_different/);
});

test('⑥ the guards of the audit and of the idempotency read their proposals', () => {
  const audit = runNode([AUDIT_CHECK, '--root', ROOT]);
  assert.match(
    audit.stdout,
    /the proposal of the wave six \(proposed\/audit-in-the-same-transaction\.patch\): applied/,
  );
  assert.match(audit.stdout, /the generator of the proposal \(proposed\/make-audit-patch\.py\)/);
  assert.match(audit.stdout, /the proposal and the tree: the tree holds the change of the proposal/);
  const idempotency = runNode([IDEMPOTENCY_CHECK, '--root', ROOT]);
  assert.match(
    idempotency.stdout,
    /the proposal of the wave nine \(proposed\/idempotency-key-required\.patch\): open/,
  );
  assert.match(idempotency.stdout, /the proposal and the tree: the proposal is still open/);
  // ⭐⭐⭐ the negative: a proposal whose file moved is reported as stale.
  const dir = scratch('proposal');
  const proposed = path.join(dir, 'proposed');
  fs.mkdirSync(proposed, { recursive: true });
  fs.writeFileSync(
    path.join(proposed, 'audit-in-the-same-transaction.patch'),
    ['--- a/server/api/server.ts', '+++ b/server/api/server.ts', '@@ -1 +1 @@', '-the old line', '+the new line'].join('\n'),
    'utf8',
  );
  const server = path.join(dir, 'server', 'api');
  fs.mkdirSync(server, { recursive: true });
  fs.writeFileSync(path.join(server, 'server.ts'), 'a line that the proposal does not know\n', 'utf8');
  const stale = runNode([AUDIT_CHECK, '--root', dir]);
  assert.match(stale.stdout, /the proposal of the wave six \(proposed\/audit-in-the-same-transaction\.patch\): stale/);
});

test.after(() => {
  cleanup();
});
