// ============================================================
// WASL AI — wave 10 / w10-7 — the test of the guard of the ceilings
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE GUARD TELLS THE HEALTHY MODULE FROM THE BROKEN ONE:
//      a scratch tree in `os.tmpdir()` carries a module that keeps
//      the contract and a module that breaks it ⇒ and the guard
//      reports ONLY the broken one.
//   ② ⭐⭐⭐ EVERY DEFECT IS PROVED IN BOTH DIRECTIONS: the magic
//      number, the ceiling without a unit and the ceiling that the
//      table does not declare are found in the scratch tree ⇒
//      and the healthy shapes of the same rules are NOT reported ⇒
//      ⇒ and a guard that accused the healthy shapes would fail
//      here.
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: zero without a defect,
//      one with a defect, two for a bad call.
//   ④ ⭐⭐⭐ THE TOOL READS AND NEVER WRITES: the tree of the scratch
//      is the same before and after the run ⇒ and the tool opens
//      no database.
//   ⑤ ⭐⭐⭐ THE REAL MODULE KEEPS THE CONTRACT: the module of the
//      repository carries no magic number and no ceiling without a
//      unit ⇒ and the table of the tool holds every ceiling.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ The whole file writes a tree of scratch and reads it back.
//
// ⭐⭐ THE ROOT OF THE TREE
//   ⭐⭐ The tree of the scratch is built inside `os.tmpdir()` ⇒
//   ⭐⭐ the test never touches the repository of the project.
// ⭐⭐ The module of the repository is READ (never written) and it is
//   found through the root of the repository itself.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  analyse,
  formatReport,
  runGuard,
  scanRoot,
  segmentsOf,
  sourceOf,
  type RateLimitReport,
} from '../../tools/rate-limit-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE ROOT of the tree that holds this file. */
const TREE = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ THE FOLDER OF THE TOOLS — a constant, so that the guard of
 *  the constants of wave 4 reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐ The folder of the module inside the tree. */
const SERVER_DIR = 'server';

/** ⭐⭐ The file of the module inside the tree. */
const MODULE_FILE = 'rate-limit.ts';

/** ⭐⭐⭐ THE MODULE THAT KEEPS THE CONTRACT
 *   ⭐ the table holds every value;
 *   ⭐ the names carry their unit (`windowSeconds` · `…PerSecond` ·
 *   `…WaitMs`);
 *   ⭐ the only numbers outside the table are the declared zero.
 */
const HEALTHY = `
export interface RateLimitConfig {
  readonly maxAccountAttempts: number;
  readonly maxTenantAttempts: number;
  readonly windowSeconds: number;
  readonly globalRatePerSecond: number;
  readonly globalBurst: number;
  readonly degradedWaitMs: number;
  readonly maxWaitMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = Object.freeze({
  maxAccountAttempts: 5,
  maxTenantAttempts: 20,
  windowSeconds: 300,
  globalRatePerSecond: 20,
  globalBurst: 40,
  degradedWaitMs: 1000,
  maxWaitMs: 30_000,
});

export function isRefused(accountFailures: number, config: RateLimitConfig): boolean {
  const extraWaitMs = config.degradedWaitMs > 0 ? config.degradedWaitMs : 0;
  return accountFailures >= config.maxAccountAttempts && extraWaitMs >= 0;
}
`;

/** ⭐⭐⭐ THE MODULE WITH A MAGIC NUMBER
 *   ⭐ the bound `3` is a ceiling that no table declares.
 */
const WITH_MAGIC_NUMBER = `
export interface RateLimitConfig {
  readonly maxAccountAttempts: number;
  readonly maxTenantAttempts: number;
  readonly windowSeconds: number;
  readonly globalRatePerSecond: number;
  readonly globalBurst: number;
  readonly degradedWaitMs: number;
  readonly maxWaitMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = Object.freeze({
  maxAccountAttempts: 5,
  maxTenantAttempts: 20,
  windowSeconds: 300,
  globalRatePerSecond: 20,
  globalBurst: 40,
  degradedWaitMs: 1000,
  maxWaitMs: 30_000,
});

export function isRefused(accountFailures: number, config: RateLimitConfig): boolean {
  return accountFailures >= 3;
}
`;

/** ⭐⭐⭐ THE MODULE WITH A CEILING THAT CARRIES NO UNIT
 *   ⭐ `windowSize` names no unit of time ⇒ and the counts that
 *   it bounds lose their window with it.
 */
const WITHOUT_UNIT = `
export interface RateLimitConfig {
  readonly maxAccountAttempts: number;
  readonly maxTenantAttempts: number;
  readonly windowSize: number;
  readonly globalRatePerSecond: number;
  readonly globalBurst: number;
  readonly degradedWaitMs: number;
  readonly maxWaitMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = Object.freeze({
  maxAccountAttempts: 5,
  maxTenantAttempts: 20,
  windowSize: 300,
  globalRatePerSecond: 20,
  globalBurst: 40,
  degradedWaitMs: 1000,
  maxWaitMs: 30_000,
});

export function isRefused(accountFailures: number, config: RateLimitConfig): boolean {
  return accountFailures >= config.maxAccountAttempts;
}
`;

/** ⭐⭐⭐ THE MODULE WITH A CEILING THAT THE TABLE DOES NOT DECLARE
 *   ⭐ the field `maxIpAttempts` is in the configuration and it has no
 *   value in the table.
 */
const WITH_UNDECLARED_FIELD = `
export interface RateLimitConfig {
  readonly maxAccountAttempts: number;
  readonly maxTenantAttempts: number;
  readonly windowSeconds: number;
  readonly globalRatePerSecond: number;
  readonly globalBurst: number;
  readonly degradedWaitMs: number;
  readonly maxWaitMs: number;
  readonly maxIpAttempts: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = Object.freeze({
  maxAccountAttempts: 5,
  maxTenantAttempts: 20,
  windowSeconds: 300,
  globalRatePerSecond: 20,
  globalBurst: 40,
  degradedWaitMs: 1000,
  maxWaitMs: 30_000,
});

export function isRefused(accountFailures: number, config: RateLimitConfig): boolean {
  return accountFailures >= config.maxAccountAttempts;
}
`;

/** ⭐⭐⭐ THE MODULE THAT READS A CEILING THAT THE TABLE DOES NOT
 *   DECLARE — the code reads `config.maxIpAttempts` and neither the
 *   table nor the configuration declares it.
 */
const WITH_UNDECLARED_READ = `
export interface RateLimitConfig {
  readonly maxAccountAttempts: number;
  readonly maxTenantAttempts: number;
  readonly windowSeconds: number;
  readonly globalRatePerSecond: number;
  readonly globalBurst: number;
  readonly degradedWaitMs: number;
  readonly maxWaitMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = Object.freeze({
  maxAccountAttempts: 5,
  maxTenantAttempts: 20,
  windowSeconds: 300,
  globalRatePerSecond: 20,
  globalBurst: 40,
  degradedWaitMs: 1000,
  maxWaitMs: 30_000,
});

export function isRefused(accountFailures: number, config: RateLimitConfig): boolean {
  return accountFailures >= config.maxAccountAttempts && config.maxIpAttempts > 0;
}
`;

/** ⭐⭐ Build a tree of scratch and return its root. */
function makeTree(module: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w107-rate-'));
  const folder = path.join(root, SERVER_DIR, 'auth');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, MODULE_FILE), module, 'utf8');
  return root;
}

/** ⭐⭐ The digest of every file of a tree (the proof that nothing moved). */
function digestOfTree(root: string): string {
  const rows: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    )) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const digest = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      rows.push(`${path.relative(root, full)} ${digest}`);
    }
  };
  walk(root);
  return rows.join('\n');
}

/** ⭐⭐ The kinds of the defects of a report. */
function kindsOf(report: RateLimitReport): readonly string[] {
  return report.defects.map((defect) => defect.kind);
}

/** ⭐⭐⭐ THE ROOT OF THE REPOSITORY
 *   ⭐ The test reads the module of the repository ⇒ and it finds the
 *   repository itself (the tree that holds this file) or the sibling
 *   `wasl-ai` ⇒ the test works in the tree and in the wave.
 */
function findRepoRoot(): string | null {
  const override = process.env.WASL_REPO_ROOT;
  if (override && fs.existsSync(path.join(override, TOOLS_DIR))) return path.resolve(override);
  const looksLikeRepo = (folder: string): boolean =>
    fs.existsSync(path.join(folder, 'package.json')) && fs.existsSync(path.join(folder, TOOLS_DIR));

  let folder = TREE;
  for (;;) {
    if (looksLikeRepo(folder)) return folder;
    const parent = path.dirname(folder);
    if (parent === folder) break;
    folder = parent;
  }

  folder = TREE;
  for (;;) {
    const sibling = path.join(folder, 'wasl-ai');
    if (looksLikeRepo(sibling)) return sibling;
    const parent = path.dirname(folder);
    if (parent === folder) break;
    folder = parent;
  }

  return null;
}

/** ⭐⭐ Run the guard as a command and return its exit code. */
function runAsCommand(root: string, extra: readonly string[] = []): number {
  const tool = path.join(TREE, TOOLS_DIR, 'rate-limit-check.ts');
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', tool, '--root', root, ...extra],
    { encoding: 'utf8' },
  );
  return result.status ?? -1;
}

// ============================================================
// ① the healthy module and the broken ones
// ============================================================

test('W10-7 ① the healthy module: the guard reports no defect', () => {
  const root = makeTree(HEALTHY);
  const report = scanRoot(root);
  assert.equal(report.found, true, 'the guard did not find the module of the scratch tree');
  assert.deepEqual(
    [...kindsOf(report)],
    [],
    `the healthy module was reported: ${formatReport(report)}`,
  );
  // ⭐⭐ the table holds every ceiling and every ceiling carries its unit
  assert.equal(report.ceilings.length, 7, 'the table of the healthy module is not complete');
  for (const ceiling of report.ceilings) {
    assert.equal(ceiling.declared, true, `the ceiling ${ceiling.key} carries no unit`);
    assert.notEqual(ceiling.unit, null, `the ceiling ${ceiling.key} has no unit`);
  }
  const window = report.ceilings.find((ceiling) => ceiling.key === 'windowSeconds');
  assert.equal(window?.kind, 'window');
  assert.equal(window?.unit, 'seconds');
  const burst = report.ceilings.find((ceiling) => ceiling.key === 'globalBurst');
  assert.equal(burst?.kind, 'burst');
  assert.equal(burst?.unit, 'derivations (20 per second)');
  const budget = report.ceilings.find((ceiling) => ceiling.key === 'maxAccountAttempts');
  assert.equal(budget?.kind, 'budget');
  assert.equal(budget?.unit, 'attempts per window (300 seconds)');
});

test('W10-7 ② the magic number: the guard reports it and the healthy shape is not reported', () => {
  const broken = makeTree(WITH_MAGIC_NUMBER);
  const report = scanRoot(broken);
  const magic = report.defects.filter((defect) => defect.kind === 'magic-number');
  assert.equal(magic.length, 1, `the magic number was not reported: ${formatReport(report)}`);
  assert.equal(magic[0]?.subject, '3', 'the reported number is not the magic one');
  assert.ok((magic[0]?.line ?? 0) > 0, 'the defect carries no line');

  // ⭐⭐⭐ THE OTHER DIRECTION: the healthy module is NOT reported.
  const healthy = makeTree(HEALTHY);
  const healthyReport = scanRoot(healthy);
  assert.deepEqual(
    [...kindsOf(healthyReport)],
    [],
    'the healthy module was reported: the guard accuses a healthy shape',
  );
});

test('W10-7 ③ the ceiling without a unit: the guard reports it and the healthy shape is not reported', () => {
  const broken = makeTree(WITHOUT_UNIT);
  const report = scanRoot(broken);
  const units = report.defects.filter((defect) => defect.kind === 'unit-missing');
  assert.ok(units.length > 0, `the ceiling without a unit was not reported: ${formatReport(report)}`);
  assert.ok(
    units.some((defect) => defect.subject === 'windowSize'),
    'the window that carries no unit of time was not reported',
  );
  assert.ok(
    units.some((defect) => defect.subject === 'maxAccountAttempts'),
    'the count that lost its window was not reported',
  );

  // ⭐⭐⭐ THE OTHER DIRECTION: the healthy module is NOT reported.
  const healthy = makeTree(HEALTHY);
  assert.deepEqual([...kindsOf(scanRoot(healthy))], [], 'the healthy module was reported');
});

test('W10-7 ④ the ceiling that the table does not declare: the guard reports it', () => {
  const undeclaredField = scanRoot(makeTree(WITH_UNDECLARED_FIELD));
  assert.ok(
    undeclaredField.defects.some(
      (defect) => defect.kind === 'config-not-in-table' && defect.subject === 'maxIpAttempts',
    ),
    `the field that the table does not declare was not reported: ${formatReport(undeclaredField)}`,
  );

  const undeclaredRead = scanRoot(makeTree(WITH_UNDECLARED_READ));
  assert.ok(
    undeclaredRead.defects.some(
      (defect) => defect.kind === 'ceiling-not-in-table' && defect.subject === 'maxIpAttempts',
    ),
    `the ceiling that the code reads was not reported: ${formatReport(undeclaredRead)}`,
  );
});

test('W10-7 ⑤ the unit of a ceiling is read from its name', () => {
  assert.deepEqual([...segmentsOf('maxAccountAttempts')], ['max', 'account', 'attempts']);
  assert.deepEqual([...segmentsOf('windowSeconds')], ['window', 'seconds']);
  assert.deepEqual([...segmentsOf('globalRatePerSecond')], ['global', 'rate', 'per', 'second']);
  assert.deepEqual([...segmentsOf('maxWaitMs')], ['max', 'wait', 'ms']);
  // ⭐ the declared zero is a source and the number 42 is not.
  assert.notEqual(sourceOf(0, 'bound'), null, 'the zero has no declared source');
  assert.notEqual(sourceOf(500, 'status'), null, 'the status has no declared source');
  assert.equal(sourceOf(500, 'bound'), null, 'the status is a source for a bound');
  assert.equal(sourceOf(42, 'bound'), null, 'the number 42 has a source');
});

// ============================================================
// ② the contract of the exit code and the read without a write
// ============================================================

test('W10-7 ⑥ the exit code is the contract', () => {
  const healthy = makeTree(HEALTHY);
  assert.equal(runAsCommand(healthy), 0, 'the healthy module did not pass');

  const broken = makeTree(WITH_MAGIC_NUMBER);
  assert.equal(runAsCommand(broken), 1, 'the broken module did not fail');

  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w107-empty-'));
  assert.equal(runAsCommand(empty), 2, 'the missing module did not refuse the call');

  const missing = path.join(empty, 'no-such-root');
  assert.equal(runAsCommand(missing), 2, 'the missing root did not refuse the call');
});

test('W10-7 ⑦ the tool reads and never writes', () => {
  const root = makeTree(WITH_MAGIC_NUMBER);
  const before = digestOfTree(root);
  const report = scanRoot(root);
  const after = digestOfTree(root);
  assert.equal(before, after, 'the tool wrote in the tree that it read');
  assert.equal(report.defects.length, 1, 'the defect of the broken module is not the one that was expected');
});

// ============================================================
// ③ the module of the repository
// ============================================================

test('W10-7 ⑧ the module of the repository keeps the contract', () => {
  const root = findRepoRoot();
  assert.notEqual(root, null, 'the root of the repository was not found');
  const report = scanRoot(root!);
  assert.equal(report.found, true, 'the module of the repository was not found');
  assert.deepEqual(
    [...kindsOf(report)],
    [],
    `the module of the repository breaks the contract: ${formatReport(report)}`,
  );
  // ⭐⭐ the table of the repository holds every ceiling of its configuration
  assert.equal(report.ceilings.length, report.configFields.length, 'the table and the configuration differ');
  assert.ok(report.ceilings.length >= 11, 'the table of the repository is too short');
  for (const ceiling of report.ceilings) {
    assert.equal(ceiling.declared, true, `the ceiling ${ceiling.key} of the repository carries no unit`);
  }
});

test('W10-7 ⑨ the analysis of the module is PURE', () => {
  const first = analyse(HEALTHY);
  const second = analyse(HEALTHY);
  assert.deepEqual(
    first.ceilings.map((ceiling) => `${ceiling.key}=${ceiling.value}:${ceiling.unit}`),
    second.ceilings.map((ceiling) => `${ceiling.key}=${ceiling.value}:${ceiling.unit}`),
    'the analysis of the same text gave two answers',
  );
  assert.equal(runGuard(['--root', makeTree(HEALTHY)]), 0, 'the guard of the healthy module did not pass');
});
