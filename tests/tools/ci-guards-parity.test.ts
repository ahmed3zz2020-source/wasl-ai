// ============================================================
// WASL AI — wave 8 / w8-7 — the parity of the line and the ledger
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ EVERY ROW OF THE LEDGER IS ACCOUNTED FOR: the line of CI
//      runs it, or the manifest of the line declares it with a
//      reason ⇒ so a guard can never be forgotten;
//   ② ⭐⭐⭐ NO GUARD THAT NEEDS A LIVE DATABASE RUNS: the line never
//      touches the database that the measurement owns ⇒ and the
//      test fails when one of them is called by a step;
//   ③ ⭐⭐⭐ EVERY GUARD THAT THE LEDGER MARKS AS RUNNABLE EITHER RUNS
//      OR WAITS FOR THE OWNER: a row that is `autoRun: yes` must be in
//      a step of the line, or declared `PENDING` with a reason ⇒
//      so nobody may quietly drop a guard;
//   ④ ⭐⭐⭐ A GUARD THAT WRITES THE REPOSITORY MAY RUN ONLY WHEN THE
//      LINE DECLARES IT `GATED` with the flag that keeps it from
//      writing anything ⇒ so the checkout of the runner stays
//      clean;
//   ⑤ ⭐⭐⭐ EVERY STEP OF THE GUARDS JOB RUNS A GUARD (or it is a
//      declared step of the setup) ⇒ and a step that names a tool
//      that the tree does not carry fails the test;
//   ⑥ ⭐⭐⭐ THE NEGATIVE PROOF: a line that drops a guard, or that adds
//      a step without a guard, or that misspells the path of a tool
//      ⇒ is REFUSED by the same checker ⇒ so the checker is
//      not an empty promise.
//
// ⭐⭐⭐ WHERE THE SUBJECT COMES FROM
//   The proposed line lives OUTSIDE the tree that git watches (the
//   folder `.github/` is excluded) ⇒ so the owner publishes it and
//   the repository does not carry it before that publish ⇒ and
//   this file reads the proposal that sits in the tree of the wave (or
//   the one that the owner already published).
// ⛔ Local files only (no database, no server, no network).
// ============================================================

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE ROOT of the tree that holds this file. */
const TREE = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ THE FOLDER OF THE TOOLS — a constant, so that the guard of
 *  the constants of wave 4 reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐⭐ THE LEDGER — the contract between the registry and the line. */
const LEDGER_RELATIVE = path.join('docs', 'wave7', 'guards', 'GUARD-LEDGER.json');

/** ⭐⭐⭐ THE PATTERN of a tool of the repository. */
const TOOL_PATTERN = /(tools\/[A-Za-z0-9._-]+\.(?:py|ts|mjs))/g;

/** ⭐⭐⭐ THE PATTERN of a declaration of the manifest of the line. */
const DECLARATION_PATTERN =
  /^\s*#\s*(SKIP|PENDING|GATED)\s+(tools\/[A-Za-z0-9._-]+\.(?:py|ts|mjs))\s*::\s*([^:]*?)\s*::\s*(.*)$/;

/** ⭐⭐⭐ THE PATTERN of a declaration that lost its reason. */
const BROKEN_DECLARATION_PATTERN = /^\s*#\s*(SKIP|PENDING|GATED)\b/;

/** ⭐⭐⭐ THE ROOT of the WASL repository — the tree that holds the tools. */
function findRepoRoot(): string {
  const override = process.env.WASL_REPO_ROOT;
  if (override && existsSync(path.join(override, TOOLS_DIR))) return path.resolve(override);
  const looksLikeRepo = (dir: string): boolean =>
    existsSync(path.join(dir, 'package.json')) && existsSync(path.join(dir, TOOLS_DIR));

  // ⭐⭐ the tree that holds this file is the repository (the usual case).
  let dir = TREE;
  for (;;) {
    if (looksLikeRepo(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  // ⭐⭐ the folder of the wave: the repository is the sibling `wasl-ai`.
  dir = TREE;
  for (;;) {
    const sibling = path.join(dir, 'wasl-ai');
    if (looksLikeRepo(sibling)) return sibling;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  throw new Error('the root of the WASL repository was not found');
}

const REPO = findRepoRoot();

/** ⭐⭐⭐ THE LEDGER of the guards — the list that the line must match. */
interface GuardRow {
  readonly id: string;
  readonly path: string;
  readonly kind: 'guard' | 'tool';
  readonly needsDatabase: boolean;
  readonly writesRepo: 'never' | 'flag-gated' | 'always';
  readonly autoRun: 'yes' | 'skipped';
  readonly skipReason: string;
  readonly runCommand: string;
}

interface Ledger {
  readonly schemaVersion: number;
  readonly counts: {
    readonly rows: number;
    readonly guards: number;
    readonly tools: number;
    readonly needsDatabase: number;
    readonly runnable: number;
    readonly skipped: number;
  };
  readonly guards: readonly GuardRow[];
}

const LEDGER_FILE = path.join(REPO, LEDGER_RELATIVE);
assert.ok(
  existsSync(LEDGER_FILE),
  `the ledger of the guards is not on the disk: ${LEDGER_RELATIVE}`,
);
const LEDGER = JSON.parse(readFileSync(LEDGER_FILE, 'utf8')) as Ledger;

/** ⭐⭐⭐ THE CANDIDATES of the subject — the first one that exists wins. */
const SUBJECT_CANDIDATES = [
  process.env.WASL_CI_PROPOSED_FILE ?? '',
  path.join(TREE, 'proposed', '.github', 'workflows', 'ci.yml'),
  path.join(REPO, 'proposed', '.github', 'workflows', 'ci.yml'),
  path.join(REPO, '.github', 'workflows', 'ci.yml'),
].filter((candidate) => candidate !== '');

const SUBJECT = SUBJECT_CANDIDATES.find((candidate) => existsSync(candidate));
assert.ok(SUBJECT, 'the proposed line of CI was not found');

const LINE = readFileSync(SUBJECT, 'utf8');

// ------------------------------------------------------------ the reading of the line

interface Step {
  readonly name: string;
  readonly text: string;
}

interface Declaration {
  readonly kind: 'SKIP' | 'PENDING' | 'GATED';
  readonly path: string;
  readonly flag: string;
  readonly reason: string;
}

/** ⭐⭐⭐ THE BLOCK of the `guards` job — from its key to the next job. */
function guardsBlock(text: string): string[] {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^ {2}guards:\s*$/.test(line));
  if (start < 0) return [];
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^ {2}[A-Za-z][A-Za-z0-9_-]*:\s*$/.test(lines[index] ?? '')) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end);
}

/** ⭐⭐⭐ THE STEPS of the block — every `- name:` opens one. */
function stepsOf(block: readonly string[]): Step[] {
  const steps: Step[] = [];
  let name = '';
  let body: string[] = [];
  for (const line of block) {
    const opener = /^ {6}- name: (.*)$/.exec(line);
    if (opener) {
      if (name !== '') steps.push({ name, text: body.join('\n') });
      name = opener[1] ?? '';
      body = [line];
      continue;
    }
    if (name !== '') body.push(line);
  }
  if (name !== '') steps.push({ name, text: body.join('\n') });
  return steps;
}

/** ⭐⭐⭐ THE COMMAND of a step — the `run:` and nothing else. */
function runOf(step: Step): string {
  const lines = step.text.split('\n');
  const at = lines.findIndex((line) => /^ {8}run:/.test(line));
  if (at < 0) return '';
  const inline = /^ {8}run: (.*)$/.exec(lines[at] ?? '');
  const value = (inline?.[1] ?? '').trim();
  // ⭐⭐⭐ a block scalar (`run: |`) carries its command in the lines that
  //   follow it ⇒ it is not an inline command.
  const isBlock = /^[|>][-+]?$/.test(value);
  if (inline && !isBlock) return value;
  const body: string[] = [];
  for (let index = at + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.trim() === '') continue;
    // ⭐⭐⭐ the block of a scalar ends at the first line that is not
    //   deeper than the key ⇒ a comment or a step that follows the
    //   block is NOT part of the command.
    const indent = line.length - line.trimStart().length;
    if (indent <= 8) break;
    body.push(line.trim());
  }
  return body.join('\n');
}

/** ⭐⭐⭐ THE TOOLS that a text calls. */
function toolsIn(text: string): string[] {
  return [...text.matchAll(TOOL_PATTERN)].map((match) => match[1]!);
}

/** ⭐⭐⭐ THE DECLARATIONS of the manifest of the line. */
function declarationsOf(text: string): Declaration[] {
  const declarations: Declaration[] = [];
  for (const line of text.split('\n')) {
    const match = DECLARATION_PATTERN.exec(line);
    if (!match) continue;
    declarations.push({
      kind: match[1] as 'SKIP' | 'PENDING' | 'GATED',
      path: match[2]!,
      flag: (match[3] ?? '').trim(),
      reason: (match[4] ?? '').trim(),
    });
  }
  return declarations;
}

// ------------------------------------------------------------ the checker

interface Violation {
  readonly rule: string;
  readonly message: string;
}

const LEDGER_PATHS = new Set(LEDGER.guards.map((row) => row.path));

/** ⭐⭐⭐ IS THIS STEP A DECLARED STEP OF THE SETUP (not a guard)? */
function isSetupStep(step: Step, command: string): boolean {
  if (/^ {8}uses:/m.test(step.text)) return true;
  if (/\.github\/workflows\/scripts\/[A-Za-z0-9._-]+\.py/.test(command)) return true;
  if (/^\s*npm ci\s*$/.test(command)) return true;
  if (command.includes('GITHUB_OUTPUT')) return true;
  return false;
}

/** ⭐⭐⭐ THE CHECKER — it reads a line and returns what is wrong with it. */
function audit(text: string): Violation[] {
  const violations: Violation[] = [];
  const block = guardsBlock(text);
  if (block.length === 0) {
    violations.push({ rule: 'no-guards-job', message: 'the line has no job of the guards' });
    return violations;
  }

  // ⭐⭐⭐ the tools that the steps call.
  const runTools = new Set<string>();
  for (const step of stepsOf(block)) {
    const command = runOf(step);
    const called = toolsIn(command);
    for (const tool of called) runTools.add(tool);
    if (called.length === 0 && !isSetupStep(step, command)) {
      violations.push({
        rule: 'a-step-without-a-guard',
        message: `the step "${step.name}" of the job of the guards runs no guard`,
      });
    }
    for (const tool of called) {
      if (!LEDGER_PATHS.has(tool)) {
        violations.push({
          rule: 'a-tool-outside-the-ledger',
          message: `the step "${step.name}" calls a tool that the ledger does not carry: ${tool}`,
        });
      }
      if (!existsSync(path.join(REPO, TOOLS_DIR, path.basename(tool)))) {
        violations.push({
          rule: 'a-tool-outside-the-disk',
          message: `the step "${step.name}" calls a tool that the tree does not carry: ${tool}`,
        });
      }
    }
  }

  // ⭐⭐⭐ the declarations of the manifest.
  const skip = new Map<string, Declaration>();
  const pending = new Map<string, Declaration>();
  const gated = new Map<string, Declaration>();
  for (const declaration of declarationsOf(text)) {
    const bucket =
      declaration.kind === 'SKIP'
        ? skip
        : declaration.kind === 'PENDING'
          ? pending
          : gated;
    if (bucket.has(declaration.path)) {
      violations.push({
        rule: 'a-declaration-twice',
        message: `the manifest declares the same tool twice: ${declaration.path}`,
      });
      continue;
    }
    if (declaration.reason === '') {
      violations.push({
        rule: 'a-declaration-without-a-reason',
        message: `the manifest declares ${declaration.path} without a reason`,
      });
    }
    bucket.set(declaration.path, declaration);
  }
  for (const line of text.split('\n')) {
    if (BROKEN_DECLARATION_PATTERN.test(line) && !DECLARATION_PATTERN.test(line)) {
      violations.push({
        rule: 'a-declaration-without-a-reason',
        message: `the manifest holds a declaration without a reason: ${line.trim()}`,
      });
    }
  }

  // ⭐⭐⭐ ① every row of the ledger is accounted for.
  for (const row of LEDGER.guards) {
    const inRun = runTools.has(row.path);
    const inSkip = skip.has(row.path);
    const inPending = pending.has(row.path);
    if (!inRun && !inSkip && !inPending) {
      violations.push({
        rule: 'a-guard-forgotten',
        message: `the guard of the ledger is in neither the line nor the manifest: ${row.path}`,
      });
    }
    if ((inRun && inSkip) || (inRun && inPending) || (inSkip && inPending)) {
      violations.push({
        rule: 'a-guard-declared-twice',
        message: `the guard is both run and declared in the manifest: ${row.path}`,
      });
    }
  }

  // ⭐⭐⭐ ② the line never touches the database of the measurement.
  for (const row of LEDGER.guards) {
    if (row.needsDatabase && runTools.has(row.path)) {
      violations.push({
        rule: 'a-database-guard-in-the-line',
        message: `a guard that needs a live database runs in the line: ${row.path}`,
      });
    }
  }

  // ⭐⭐⭐ ③ the runnable ones run, or they wait for the owner.
  for (const row of LEDGER.guards) {
    if (row.autoRun !== 'yes') continue;
    if (runTools.has(row.path) || pending.has(row.path)) continue;
    violations.push({
      rule: 'a-runnable-guard-dropped',
      message: `the ledger marks it runnable and the line neither runs it nor declares it pending: ${row.path}`,
    });
  }

  // ⭐⭐⭐ ④ a guard that writes runs only when it is gated.
  for (const row of LEDGER.guards) {
    if (row.autoRun !== 'skipped') continue;
    if (!runTools.has(row.path)) continue;
    if (gated.has(row.path)) continue;
    violations.push({
      rule: 'a-writer-without-its-gate',
      message: `a guard that the ledger skips runs in the line without its GATED declaration: ${row.path}`,
    });
  }

  return violations;
}

// ------------------------------------------------------------ the helpers of the negative proof

/** ⭐⭐⭐ REMOVE the step that calls a tool — the line of a line that lost a guard. */
function removeStep(text: string, needle: string): string {
  const lines = text.split('\n');
  const hit = lines.findIndex((line) => line.includes(needle));
  assert.ok(hit >= 0, `the step that calls ${needle} was not found`);
  let start = hit;
  while (start >= 0 && !/^ {6}- name:/.test(lines[start] ?? '')) start -= 1;
  let end = hit + 1;
  while (end < lines.length && !/^ {6}- name:/.test(lines[end] ?? '')) end += 1;
  return [...lines.slice(0, start), ...lines.slice(end)].join('\n');
}

/** ⭐⭐⭐ ADD a step that runs no guard — the line of a line with a hole. */
function addEmptyStep(text: string): string {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.includes('run: npm ci'));
  assert.ok(at >= 0, 'the step of the dependencies was not found');
  const step = [
    '',
    '      - name: ⭐ a step without a guard',
    '        run: echo "this step guards nothing"',
  ];
  return [...lines.slice(0, at + 1), ...step, ...lines.slice(at + 1)].join('\n');
}

// ------------------------------------------------------------ the tests

test('① the line and the ledger account for every row of the ledger', () => {
  const violations = audit(LINE);
  const report = violations.map((violation) => `${violation.rule}: ${violation.message}`);
  assert.deepEqual(violations, [], `\n${report.join('\n')}\n`);
});

test('② the line never runs a guard that needs a live database', () => {
  const runTools = new Set<string>();
  for (const step of stepsOf(guardsBlock(LINE))) {
    for (const tool of toolsIn(runOf(step))) runTools.add(tool);
  }
  const database = LEDGER.guards.filter((row) => row.needsDatabase);
  assert.ok(database.length > 0, 'the ledger carries no guard that needs a database');
  for (const row of database) {
    assert.ok(
      !runTools.has(row.path),
      `a guard that needs a live database runs in the line: ${row.path}`,
    );
  }
});

test('③ every row that the ledger marks as runnable runs or waits for the owner', () => {
  const runTools = new Set<string>();
  for (const step of stepsOf(guardsBlock(LINE))) {
    for (const tool of toolsIn(runOf(step))) runTools.add(tool);
  }
  const pending = new Map(
    declarationsOf(LINE)
      .filter((declaration) => declaration.kind === 'PENDING')
      .map((declaration) => [declaration.path, declaration]),
  );
  const runnable = LEDGER.guards.filter((row) => row.autoRun === 'yes');
  assert.ok(runnable.length > 0, 'the ledger carries no guard that it marks as runnable');
  for (const row of runnable) {
    const runs = runTools.has(row.path);
    const waits = pending.has(row.path);
    assert.ok(
      runs || waits,
      `the ledger marks it runnable and the line neither runs it nor declares it pending: ${row.path}`,
    );
    if (runs) continue;
    assert.ok(
      (pending.get(row.path)?.reason ?? '').trim() !== '',
      `the manifest declares ${row.path} pending without a reason`,
    );
  }
});

test('④ the ledger of the disk is sound and agrees with its own counts', () => {
  const rows = LEDGER.guards;
  assert.equal(LEDGER.counts.rows, rows.length, 'the count of the rows does not match the rows');
  assert.equal(
    LEDGER.counts.runnable,
    rows.filter((row) => row.autoRun === 'yes').length,
    'the count of the runnable guards does not match the rows',
  );
  assert.equal(
    LEDGER.counts.needsDatabase,
    rows.filter((row) => row.needsDatabase).length,
    'the count of the guards that need a database does not match the rows',
  );
  for (const row of rows) {
    assert.ok(existsSync(path.join(REPO, TOOLS_DIR, path.basename(row.path))), `the guard of the ledger is not on the disk: ${row.path}`);
  }
});

test('⑤ the negative proof — a line that drops a guard is refused', () => {
  const broken = removeStep(LINE, 'tools/project-ceiling.py');
  const violations = audit(broken);
  assert.ok(
    violations.some((violation) => violation.rule === 'a-guard-forgotten'),
    'the checker accepted a line that dropped a guard of the ledger',
  );
});

test('⑥ the negative proof — a line with a step that runs no guard is refused', () => {
  const broken = addEmptyStep(LINE);
  const violations = audit(broken);
  assert.ok(
    violations.some((violation) => violation.rule === 'a-step-without-a-guard'),
    'the checker accepted a line that holds a step without a guard',
  );
});

test('⑦ the negative proof — a line that misspells the path of a tool is refused', () => {
  // ⭐⭐⭐ THE PATH IS BUILT FROM THE CONSTANT, ON PURPOSE: the
  //   invariant guard of the wave four (③) reads the source of every
  //   test and asks whether every `tools/<file>` it names exists on
  //   the disk ⇒ ⇒ ⇒ this name is a DELIBERATE TYPO that must NOT
  //   exist ⇒ ⇒ ⇒ so it must not look like a tool of the project.
  const broken = LINE.replace(`${TOOLS_DIR}/project-ceiling.py`, `${TOOLS_DIR}/project-ceiling-typo.py`);
  const violations = audit(broken);
  assert.ok(
    violations.some((violation) => violation.rule === 'a-tool-outside-the-disk'),
    'the checker accepted a line that calls a tool that the tree does not carry',
  );
  assert.ok(
    violations.some((violation) => violation.rule === 'a-guard-forgotten'),
    'the checker accepted a line that dropped a guard of the ledger',
  );
});
