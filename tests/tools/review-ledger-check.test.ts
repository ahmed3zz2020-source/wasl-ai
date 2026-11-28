// ============================================================
// WASL AI — W10-2 — the check mode of the tool of the review ledger
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL · no database ·
//      no server · no network):
//   ① ⭐⭐⭐ THE CHECK MODE READS THE LEDGER AND WRITES NOTHING: the
//      flag `--check` prints the summary of the run ⇒ and the sheet
//      is not written even when `--emit` asks for it ⇒ and the file of
//      the ledger keeps its digest ⇒ and the tree of the repository is
//      the same before and after.
//   ② ⭐⭐⭐ THE CHECK MODE BUILDS THE WHOLE RESULT: the report of
//      the check mode and the report of the writing mode are the same
//      bytes ⇒ and the number of the lines of the sheet that the check
//      mode announces is the number of the lines of the sheet of the
//      writing run ⇒ so the sheet is BUILT in memory and not skipped.
//   ③ ⭐⭐⭐ THE DEFAULT BEHAVIOUR IS UNCHANGED: without the flag the
//      sheet is written when `--emit` asks for it ⇒ and the two
//      columns of the signature stay empty.
//   ④ ⭐⭐⭐ THE EXIT CODE CONTRACT HOLDS: the code 0 on a sound
//      ledger ⇒ the code 1 on a ledger with a missing evidence
//      ⇒ and
//      the code 2 on a ledger that cannot be read ⇒ in BOTH modes
//      ⇒ so
//      the flag does not touch the contract of the tool.
//
// ⛔ THE TOOL IS EXERCISED FROM THE TREE THAT HOLDS THIS FILE ⇒ so
//    the proof runs against the copy that is delivered.
// ⛔ THE LEDGER OF THE REPOSITORY IS READ ONLY ⇒ and every sheet of
//    the proof goes to a scratch folder ⇒ so nothing is written outside
//    the scratch.
// ⛔ NO DATABASE AND NO NETWORK.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

/** ⭐⭐ THE FOLDER of the tools — a constant ⇒ so the guard of the
 *  constants of wave 4 reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐ THE NAME of the tool of this wave. */
const TOOL_NAME = 'review-ledger.ts';

/** ⭐⭐ THE TREE of this file (the folder that holds `tests/` and `tools/`). */
const TREE = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐ THE TOOL of the tree of this file (the copy under the proof). */
const TOOL = path.join(TREE, TOOLS_DIR, TOOL_NAME);

/**
* ⭐⭐⭐ THE REPOSITORY of the run: the folder that holds `package.json`
*   and the tools ⇒ it is found by walking UP from this file
*   ⇒ and the
*   sibling `wasl-ai` is the second answer (the folder of the wave and
*   the repository are siblings).
*/
function findRepository(start: string): string {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, TOOLS_DIR))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'package.json')) &&
      fs.existsSync(path.join(current, 'tests')) &&
      fs.existsSync(path.join(current, TOOLS_DIR))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  current = path.resolve(start);
  for (;;) {
    const sibling = path.join(current, 'wasl-ai');
    if (
      fs.existsSync(path.join(sibling, 'package.json')) &&
      fs.existsSync(path.join(sibling, TOOLS_DIR))
    ) {
      return sibling;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('⭐⭐⭐ the repository of the run was not found');
}

/** ⭐⭐ THE REPOSITORY of the run (read only). */
const REPOSITORY = findRepository(TREE);

/** ⭐⭐ THE LEDGER of the repository (the sheet that closes `pf-24`). */
const LEDGER = path.join(REPOSITORY, 'docs', 'wave6', 'review-ledger', 'REVIEW-LEDGER.json');

/**
* ⭐⭐ THE ROOT of the scratch of the proof: the ignored folder of the
*   repository when the tree IS the repository ⇒ and the scratch of the
*   delivery folder otherwise ⇒ so the proof never dirties the tree.
*/
const SCRATCH_ROOT = fs.existsSync(path.join(TREE, 'package.json'))
  ? path.join(TREE, '.local', 'w10-2-scratch')
  : path.join(TREE, '.scratch', 'w10-2-scratch');

/** ⭐⭐ ONE RUN of the tool (the code of the exit is read, not raised). */
interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐ The tool, run exactly the way the owner runs it. */
function runTool(args: readonly string[]): Run {
  const result = spawnSync('node', ['--experimental-strip-types', TOOL, ...args], {
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** ⭐⭐ The state of the tree of the repository (the porcelain of git). */
function gitStatus(): string {
  const result = spawnSync('git', ['-C', REPOSITORY, 'status', '--porcelain'], {
    encoding: 'utf8',
  });
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the state of the repository could not be read: ${result.stderr ?? ''}`,
  );
  return result.stdout ?? '';
}

/** ⭐⭐ The digest of a file (the proof of the byte). */
function digest(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** ⭐⭐ A scratch folder of the proof (it is removed at the end). */
function scratch(name: string): string {
  const folder = path.join(SCRATCH_ROOT, name);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  return folder;
}

/** ⭐⭐ THE NUMBER of the lines of a text (the way the tool counts them). */
function lineCount(text: string): number {
  return text.split('\n').length;
}

/** ⭐⭐ ONE ROW of a ledger of the proof (with the two empty columns). */
function row(id: string, evidencePath: string): Record<string, unknown> {
  return {
    id,
    group: 'G1',
    title: `سطر خردة ${id}`,
    severity: null,
    status_in_source: null,
    source_doc: 'README.md',
    source_line: 1,
    evidence: [{ path: evidencePath, line: 1 }],
    verify: 'افتح الدليل وتأكد أنه موجود',
    reviewer: '',
    verdict: '',
    note: '',
  };
}

/** ⭐⭐ A whole ledger that holds the given rows. */
function ledgerOf(rows: readonly unknown[]): Record<string, unknown> {
  return {
    schema: 'wasl.review-ledger/1',
    ledger: {
      item: 'pf-24',
      title: 'دفتر خردة',
      purpose: 'دفتر خردة للاختبار',
      item_closes_by: 'توقيع',
      verdict_values: ['مقبول', 'مرفوض', 'مؤجَّل'],
      sources: [{ doc: 'README.md', role: 'خردة' }],
    },
    groups: [{ id: 'G1', title: 'مجموعة خردة', source_doc: 'README.md', source_line: 1 }],
    rows,
  };
}

/** ⭐⭐ Write a ledger into the scratch and return its path. */
function writeLedger(folder: string, rows: readonly unknown[]): string {
  const file = path.join(folder, 'REVIEW-LEDGER.json');
  fs.writeFileSync(file, `${JSON.stringify(ledgerOf(rows), null, 2)}\n`, 'utf8');
  return file;
}

// ============================================================
// ⭐⭐⭐ THE CHECKS
// ============================================================

/**
* ⭐⭐⭐ ① the check mode reads the ledger and writes nothing.
*/
export function checkTheCheckModeWritesNothing(): void {
  const folder = scratch('check-writes-nothing');
  try {
    const ledgerBefore = digest(LEDGER);
    const statusBefore = gitStatus();
    const result = runTool(['--root', REPOSITORY, '--check']);
    assert.equal(
      result.status,
      0,
      `⭐⭐⭐ the check mode refused the ledger of the repository: ${result.stderr || result.stdout}`,
    );
    assert.match(result.stdout, /REVIEW LEDGER OK/, '⭐⭐⭐ the check mode did not read the ledger');
    assert.match(result.stdout, /nothing was written/, '⭐⭐⭐ the check mode does not say that it wrote nothing');
    assert.equal(digest(LEDGER), ledgerBefore, '⭐⭐⭐ the check mode changed the ledger of the repository');
    assert.equal(gitStatus(), statusBefore, '⭐⭐⭐ the check mode changed the tree of the repository');
    // ⭐⭐⭐ THE SHEET IS NOT WRITTEN EVEN WHEN `--emit` ASKS FOR IT.
    const sheet = path.join(folder, 'never-created', 'never-written.md');
    const emitted = runTool(['--root', REPOSITORY, '--emit', sheet, '--check']);
    assert.equal(emitted.status, 0, `⭐⭐⭐ the check mode refused the ledger: ${emitted.stderr}`);
    assert.ok(!fs.existsSync(sheet), '⭐⭐⭐ the check mode wrote the sheet of the signature');
    assert.ok(
      !fs.existsSync(path.join(folder, 'never-created')),
      '⭐⭐⭐ the check mode created the folder of the sheet',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ② the check mode builds the whole result.
*/
export function checkTheCheckModeBuildsTheWholeResult(): void {
  const folder = scratch('check-builds-the-result');
  try {
    const checked = runTool(['--root', REPOSITORY, '--json', '--check']);
    assert.equal(checked.status, 0, `⭐⭐⭐ the check mode refused the ledger: ${checked.stderr}`);
    const written = runTool(['--root', REPOSITORY, '--json']);
    assert.equal(written.status, 0, `⭐⭐⭐ the writing run refused the ledger: ${written.stderr}`);
    assert.equal(
      checked.stdout,
      written.stdout,
      '⭐⭐⭐ the report of the check mode is not the report of the writing run',
    );
    // ⭐⭐⭐ THE SUMMARY IS THE SUMMARY OF THE LEDGER OF THE DISK.
    const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8')) as {
      rows: unknown[];
      groups: unknown[];
    };
    const report = JSON.parse(checked.stdout) as {
      summary: { rows: number; groups: number; missing_evidence: number; fatal: number };
    };
    assert.equal(report.summary.rows, ledger.rows.length, '⭐⭐⭐ the rows of the summary');
    assert.equal(report.summary.groups, ledger.groups.length, '⭐⭐⭐ the groups of the summary');
    assert.equal(report.summary.missing_evidence, 0, '⭐⭐⭐ the ledger carries a missing evidence');
    assert.equal(report.summary.fatal, 0, '⭐⭐⭐ the ledger carries a defect');
    // ⭐⭐⭐ THE SHEET IS BUILT IN MEMORY: the number of the lines that
    // ⭐⭐⭐ the check mode announces is the number of the lines of the
    // ⭐⭐⭐ sheet of the writing run.
    const sheet = path.join(folder, 'sheet.md');
    const emitted = runTool(['--root', REPOSITORY, '--emit', sheet, '--check']);
    assert.equal(emitted.status, 0, `⭐⭐⭐ the check mode refused the ledger: ${emitted.stderr}`);
    const found = emitted.stdout.match(/the lines of the sheet: (\d+)/);
    assert.ok(found, '⭐⭐⭐ the check mode does not announce the sheet it built');
    const writtenSheet = path.join(folder, 'written.md');
    const other = runTool(['--root', REPOSITORY, '--emit', writtenSheet]);
    assert.equal(other.status, 0, `⭐⭐⭐ the writing run refused the ledger: ${other.stderr}`);
    assert.equal(
      Number(found[1]),
      lineCount(fs.readFileSync(writtenSheet, 'utf8')),
      '⭐⭐⭐ the sheet that the check mode built is not the sheet of the writing run',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ③ the default behaviour is unchanged (the sheet is written).
*/
export function checkTheDefaultBehaviourStillWrites(): void {
  const folder = scratch('default-writes');
  try {
    const sheet = path.join(folder, 'sheet.md');
    const result = runTool(['--root', REPOSITORY, '--emit', sheet]);
    assert.equal(result.status, 0, `⭐⭐⭐ the writing run refused the ledger: ${result.stderr}`);
    assert.ok(fs.existsSync(sheet), '⭐⭐⭐ the writing run did not write the sheet of the signature');
    const text = fs.readFileSync(sheet, 'utf8');
    const line = text
      .split('\n')
      .find((candidate) => candidate.startsWith('|') && candidate.includes('RV-'));
    assert.ok(line, '⭐⭐⭐ the sheet carries no row of the ledger');
    assert.match(line, /\|\s*\|\s*\|\s*\|$/, '⭐⭐⭐ the row of the sheet carries a signature already');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ④ the exit code contract holds in both modes (0 · 1 · 2).
*/
export function checkTheExitCodeContractHolds(): void {
  const folder = scratch('exit-code');
  try {
    // ⭐⭐⭐ THE CODE 0: the ledger of the repository is sound.
    const good = runTool(['--root', REPOSITORY, '--check']);
    assert.equal(good.status, 0, `⭐⭐⭐ the check mode refused the real ledger: ${good.stderr}`);
    const goodWrite = runTool(['--root', REPOSITORY]);
    assert.equal(goodWrite.status, 0, `⭐⭐⭐ the writing run refused the real ledger: ${goodWrite.stderr}`);
    // ⭐⭐⭐ THE CODE 1: a row whose evidence is not on the disk.
    fs.writeFileSync(path.join(folder, 'README.md'), '# خردة\n', 'utf8');
    const missing = path.join('docs', 'does-not-exist-on-the-disk.ts');
    const broken = writeLedger(folder, [row('RV-001', missing)]);
    const badCheck = runTool(['--root', folder, '--ledger', broken, '--check']);
    assert.equal(badCheck.status, 1, '⭐⭐⭐ the check mode accepted a missing evidence');
    assert.match(badCheck.stdout, /evidence_path_missing/, '⭐⭐⭐ the refusal is not clear');
    const badWrite = runTool(['--root', folder, '--ledger', broken]);
    assert.equal(badWrite.status, 1, '⭐⭐⭐ the writing run accepted a missing evidence');
    // ⭐⭐⭐ THE CODE 2: a ledger that cannot be read at all.
    const unreadable = path.join(folder, 'unreadable.json');
    fs.writeFileSync(unreadable, '{ this is not json', 'utf8');
    const brokenCheck = runTool(['--root', folder, '--ledger', unreadable, '--check']);
    assert.equal(brokenCheck.status, 2, '⭐⭐⭐ the check mode did not refuse a broken file');
    const brokenWrite = runTool(['--root', folder, '--ledger', unreadable]);
    assert.equal(brokenWrite.status, 2, '⭐⭐⭐ the writing run did not refuse a broken file');
    // ⭐⭐⭐ THE REFUSAL WRITES NOTHING.
    const sheet = path.join(folder, 'never-written.md');
    const refused = runTool(['--root', folder, '--ledger', broken, '--emit', sheet, '--check']);
    assert.equal(refused.status, 1, '⭐⭐⭐ the check mode accepted a missing evidence');
    assert.ok(!fs.existsSync(sheet), '⭐⭐⭐ the check mode wrote the sheet although the guard failed');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ⑤ the repository did not change by a single byte.
*/
export function checkTheRepositoryDidNotChange(): void {
  const statusBefore = gitStatus();
  const ledgerBefore = digest(LEDGER);
  const result = runTool(['--root', REPOSITORY, '--check']);
  assert.equal(result.status, 0, `⭐⭐⭐ the check mode refused the ledger: ${result.stderr}`);
  assert.equal(gitStatus(), statusBefore, '⭐⭐⭐ the tree of the repository changed');
  assert.equal(digest(LEDGER), ledgerBefore, '⭐⭐⭐ the ledger of the repository changed');
}

// ============================================================
// ⭐⭐⭐ THE REGISTRATION (the last block of the file)
// ============================================================

test('W10-2 — the check mode of the tool of the review ledger', async (t) => {
  await t.test('⭐⭐⭐ ① the check mode reads the ledger and writes nothing', () => {
    checkTheCheckModeWritesNothing();
  });

  await t.test('⭐⭐⭐ ② the check mode builds the whole result', () => {
    checkTheCheckModeBuildsTheWholeResult();
  });

  await t.test('⭐⭐⭐ ③ the default behaviour is unchanged (the sheet is written)', () => {
    checkTheDefaultBehaviourStillWrites();
  });

  await t.test('⭐⭐⭐ ④ the exit code contract holds in both modes (0 · 1 · 2)', () => {
    checkTheExitCodeContractHolds();
  });

  await t.test('⭐⭐⭐ ⑤ the repository did not change by a single byte', () => {
    checkTheRepositoryDidNotChange();
  });
});
