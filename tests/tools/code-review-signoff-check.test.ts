// ============================================================
// WASL AI — wave 11 / w11-2 — the test of the sheet of the signature
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TEST PROVES
//   ① ⭐⭐⭐ THE POSITIVE HALF: the sheet that this wave delivers and
//      the list of the findings of the repository agree ⇒ and the
//      guard says so with its exit code 0 and with the same numbers
//      that the JSON of the report carries.
//   ② ⭐⭐⭐ THE NEGATIVE HALF: a sheet that names a finding twice, or
//      that drops a finding, or whose box is filled, or that loses one
//      of its three boxes, or that loses one of the three decisions,
//      or that carries an identifier the list does not carry ⇒ is
//      REFUSED with the exit code 1 and with the name of the defect.
//   ③ ⭐⭐⭐ A SHEET THAT CANNOT BE READ IS A BAD CALL: the exit code
//      2 ⇒ so a broken input never looks like a clean sheet.
//   ④ ⭐⭐⭐ THE TOOL NEVER WRITES: the tree is hashed before the run
//      and after it ⇒ and the hashes are equal.
//   ⑤ ⭐⭐⭐ THE TOOL READS NO DATABASE AND OPENS NO SOCKET: its own
//      source carries no client of a database and no call of the
//      network.
//   ⑥ ⭐⭐⭐ THE TOOL FINDS THE REPOSITORY BY ITSELF: the walk of the
//      root works from the folder of the delivery as well as from the
//      tree of the repository.
// ⛔ Local files only (no database, no server, no network).
// ⭐⭐⭐ EVERY VALUE OF THE FIXTURES IS FAKE: the identifiers are
//   invented ⇒ no real finding lives in a scratch tree.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CHOICE_LABELS,
  EMPTY_BOX,
  REQUIRED_DECISIONS,
  checkSignoffSheet,
  findRepositoryRoot,
  parseFindings,
} from '../../tools/code-review-signoff-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE FOLDER OF THE TOOLS — a constant, so that the guard of
 *  the constants of wave four reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐⭐ THE ROOT OF THIS DELIVERY (the tree that holds this file). */
const DELIVERY_ROOT = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ Does the directory hold the tree of the WASL repository? */
function looksLikeRepository(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, TOOLS_DIR)) &&
    fs.existsSync(path.join(directory, 'docs', 'wave3', 'code-review', 'findings.json'))
  );
}

/**
 * ⭐⭐⭐ THE ROOT OF THE REPOSITORY.
 * ⭐ The variable `WASL_TEST_REPO_ROOT` overrides the walk ⇒ and the
 *   walk goes UP and looks at the CHILDREN of every level ⇒ because
 *   the folder of the delivery sits BESIDE the repository ⇒ and the
 *   hidden folders are skipped ⇒ because a shadow of the tree is a
 *   copy that must never be measured.
 */
function findRepoRoot(): string {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && looksLikeRepository(override)) return path.resolve(override);
  let current = path.resolve(HERE);
  for (let level = 0; level < 8; level += 1) {
    if (looksLikeRepository(current)) return current;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const child = path.join(current, entry.name);
      if (looksLikeRepository(child)) return child;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('the root of the WASL repository was not found');
}

const REPO = findRepoRoot();

/** ⭐⭐⭐ THE TOOL — the copy of this delivery, or the one of the tree. */
const LOCAL_TOOL = path.join(DELIVERY_ROOT, TOOLS_DIR, 'code-review-signoff-check.ts');
const REPO_TOOL = path.join(REPO, TOOLS_DIR, 'code-review-signoff-check.ts');
const TOOL = fs.existsSync(LOCAL_TOOL) ? LOCAL_TOOL : REPO_TOOL;

/** ⭐⭐⭐ THE SHEET — the copy of this delivery, or the one of the tree. */
const LOCAL_SHEET = path.join(DELIVERY_ROOT, 'docs', 'quality-pilot-package', 'code-review-signoff.md');
const REPO_SHEET = path.join(REPO, 'docs', 'quality-pilot-package', 'code-review-signoff.md');
const SHEET = fs.existsSync(LOCAL_SHEET) ? LOCAL_SHEET : REPO_SHEET;

/** ⭐⭐⭐ THE LIST of the findings of the repository. */
const FINDINGS = path.join(REPO, 'docs', 'wave3', 'code-review', 'findings.json');

// ============================================================
// ⭐⭐⭐ THE RUN OF THE TOOL
// ============================================================

interface RunResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐⭐ Runs the tool as a process (and it never throws). */
function runTool(args: readonly string[]): RunResult {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? -1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

/** ⭐⭐⭐ The digest of a whole tree (the proof that nothing was written). */
function digestOf(root: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      hash.update(path.relative(root, full));
      hash.update(fs.readFileSync(full));
    }
  };
  walk(root);
  return hash.digest('hex');
}

// ============================================================
// ⭐⭐⭐ THE FIXTURES — every value of them is fake
// ============================================================

/** ⭐⭐⭐ The identifiers of the fake list. */
const FAKE_IDS = ['R9-01', 'R9-02'];

/** ⭐⭐⭐ The three boxes of the decision, as the tool writes them. */
const BOXES = CHOICE_LABELS.map((label) => `${EMPTY_BOX} ${label}`).join(' ');

/** ⭐⭐⭐ A sheet that holds every fake finding with its three boxes. */
function sheetOf(ids: readonly string[]): string {
  const rows = ids
    .map((id) => `| \`${id}\` | a source | what was found | who is touched | the fix | a severity | ${BOXES} | ____ |`)
    .join('\n');
  const decisions = REQUIRED_DECISIONS.map(
    (key) => `### ${key} — a decision\n\n- ${key} is written here with its options.\n`,
  ).join('\n');
  return [
    '# a scratch sheet',
    '',
    '| id | source | what | who | fix | severity | decision | note |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    rows,
    '',
    decisions,
  ].join('\n');
}

/** ⭐⭐⭐ The fake list of the findings. */
const FAKE_LIST = JSON.stringify(
  FAKE_IDS.map((id) => ({
    id,
    severity: 'medium',
    title: 'a fake title',
    file: 'a/fake.ts',
    line: 1,
    why: 'a fake reason',
    fix: 'a fake fix',
  })),
  null,
  2,
);

/** ⭐⭐⭐ Writes a scratch tree and gives the two paths back. */
function scratchTree(sheet: string): { root: string; sheet: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-signoff-'));
  const findingsDirectory = path.join(root, 'docs', 'wave3', 'code-review');
  const sheetDirectory = path.join(root, 'docs', 'quality-pilot-package');
  fs.mkdirSync(findingsDirectory, { recursive: true });
  fs.mkdirSync(sheetDirectory, { recursive: true });
  fs.mkdirSync(path.join(root, TOOLS_DIR), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"scratch","type":"module"}\n');
  fs.writeFileSync(path.join(findingsDirectory, 'findings.json'), FAKE_LIST);
  const sheetPath = path.join(sheetDirectory, 'code-review-signoff.md');
  fs.writeFileSync(sheetPath, sheet);
  return { root, sheet: sheetPath };
}

/** ⭐⭐⭐ Removes a scratch tree. */
function removeTree(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}

// ============================================================
// ⭐⭐⭐ ① THE POSITIVE HALF — the delivery agrees with the list
// ============================================================

test('the sheet of the delivery agrees with the list of the findings', () => {
  const run = runTool(['--root', REPO, '--doc', SHEET, '--json']);
  assert.equal(run.status, 0, `the guard refused the sheet of the delivery:\n${run.stdout}${run.stderr}`);
  const report = JSON.parse(run.stdout) as {
    ok: boolean;
    findings: number;
    defects: unknown[];
    decisions: { key: string; present: boolean }[];
  };
  assert.equal(report.ok, true);
  assert.deepEqual(report.defects, []);
  const list = parseFindings(fs.readFileSync(FINDINGS, 'utf8'));
  assert.equal(report.findings, list.length);
  assert.ok(report.findings > 0, 'the list of the findings is empty');
  for (const decision of report.decisions) {
    assert.equal(decision.present, true, `the decision ${decision.key} is not in the sheet`);
  }
});

test('the text of the report carries the same number as the JSON', () => {
  const run = runTool(['--root', REPO, '--doc', SHEET]);
  assert.equal(run.status, 0);
  const list = parseFindings(fs.readFileSync(FINDINGS, 'utf8'));
  assert.ok(
    run.stdout.includes(`${list.length} findings`),
    `the text of the report does not carry the number of the findings:\n${run.stdout}`,
  );
});

// ============================================================
// ⭐⭐⭐ ② THE NEGATIVE HALF — every defect is refused and named
// ============================================================

test('a finding that is written twice is refused and named', () => {
  const sheet = sheetOf(FAKE_IDS);
  const doubled = sheet.replace(
    /\| `R9-01`[^\n]*\n/,
    (row) => `${row}${row}`,
  );
  const scratch = scratchTree(doubled);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string; subject: string }[] };
    const defect = report.defects.find((entry) => entry.code === 'finding_duplicated');
    assert.ok(defect, `the duplication was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(scratch.root);
  }
});

test('a finding that was dropped is refused and named', () => {
  const sheet = sheetOf(FAKE_IDS);
  const dropped = sheet.replace(/\| `R9-02`[^\n]*\n/, '');
  const scratch = scratchTree(dropped);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string; subject: string }[] };
    const defect = report.defects.find((entry) => entry.code === 'finding_missing');
    assert.ok(defect, `the drop was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-02');
  } finally {
    removeTree(scratch.root);
  }
});

test('a filled box is refused — the signature belongs to the owner', () => {
  const sheet = sheetOf(FAKE_IDS);
  const filled = sheet.replace(EMPTY_BOX, '☑');
  assert.notEqual(filled, sheet, 'the fixture did not change');
  const scratch = scratchTree(filled);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string }[] };
    assert.ok(
      report.defects.some((entry) => entry.code === 'choice_box_filled'),
      `the filled box was not named:\n${run.stdout}`,
    );
  } finally {
    removeTree(scratch.root);
  }
});

test('a row that lost one of its three boxes is refused', () => {
  const sheet = sheetOf(FAKE_IDS);
  const broken = sheet.replace(` ${EMPTY_BOX} مرفوض`, '');
  assert.notEqual(broken, sheet, 'the fixture did not change');
  const scratch = scratchTree(broken);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string; subject: string }[] };
    const defect = report.defects.find((entry) => entry.code === 'choice_box_absent');
    assert.ok(defect, `the missing box was not named:\n${run.stdout}`);
    assert.ok(defect.subject.includes('مرفوض'));
  } finally {
    removeTree(scratch.root);
  }
});

test('a decision that was dropped is refused and named', () => {
  const sheet = sheetOf(FAKE_IDS);
  const dropped = sheet.replace(/### D-9[^\n]*\n\n- D-9[^\n]*\n/, '');
  assert.notEqual(dropped, sheet, 'the fixture did not change');
  const scratch = scratchTree(dropped);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string; subject: string }[] };
    const defect = report.defects.find((entry) => entry.code === 'decision_missing');
    assert.ok(defect, `the missing decision was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'D-9');
  } finally {
    removeTree(scratch.root);
  }
});

test('an identifier that the list does not carry is refused', () => {
  const sheet = sheetOf(FAKE_IDS);
  const invented = sheet.replace(
    '| `R9-02`',
    '| `R9-77`',
  );
  const scratch = scratchTree(invented);
  try {
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet, '--json']);
    assert.equal(run.status, 1);
    const report = JSON.parse(run.stdout) as { defects: { code: string; subject: string }[] };
    const defect = report.defects.find((entry) => entry.code === 'finding_unknown');
    assert.ok(defect, `the invented identifier was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-77');
  } finally {
    removeTree(scratch.root);
  }
});

// ============================================================
// ⭐⭐⭐ ③ A BAD CALL — an input that cannot be read
// ============================================================

test('a sheet that cannot be read is a bad call (the exit code 2)', () => {
  const scratch = scratchTree(sheetOf(FAKE_IDS));
  try {
    const run = runTool([
      '--root',
      scratch.root,
      '--doc',
      path.join(scratch.root, 'docs', 'quality-pilot-package', 'nothing-here.md'),
    ]);
    assert.equal(run.status, 2);
    assert.equal(run.stdout.trim(), '');
  } finally {
    removeTree(scratch.root);
  }
});

test('a list of the findings that cannot be read is a bad call (the exit code 2)', () => {
  const scratch = scratchTree(sheetOf(FAKE_IDS));
  try {
    fs.rmSync(path.join(scratch.root, 'docs', 'wave3', 'code-review', 'findings.json'));
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet]);
    assert.equal(run.status, 2);
  } finally {
    removeTree(scratch.root);
  }
});

// ============================================================
// ⭐⭐⭐ ④ THE TOOL NEVER WRITES
// ============================================================

test('the tool never writes the tree it reads', () => {
  const scratch = scratchTree(sheetOf(FAKE_IDS));
  try {
    const before = digestOf(scratch.root);
    const run = runTool(['--root', scratch.root, '--doc', scratch.sheet]);
    assert.equal(run.status, 0);
    const after = digestOf(scratch.root);
    assert.equal(after, before, 'the tool changed the tree it reads');
  } finally {
    removeTree(scratch.root);
  }
});

// ============================================================
// ⭐⭐⭐ ⑤ NO DATABASE AND NO SOCKET
// ============================================================

test('the tool reads no database and opens no socket', () => {
  const source = fs.readFileSync(TOOL, 'utf8');
  for (const forbidden of [
    /from\s+['"]pg['"]/,
    /import\(['"]pg['"]\)/,
    /\bnet\.connect\s*\(/,
    /\bfetch\s*\(/,
    /https?\.request\s*\(/,
    /spawnSync\s*\(/,
  ]) {
    assert.equal(forbidden.test(source), false, `the tool carries ${forbidden}`);
  }
});

// ============================================================
// ⭐⭐⭐ ⑥ THE ROOT IS FOUND BY ITSELF
// ============================================================

test('the tool finds the root of the repository by itself', () => {
  const found = findRepositoryRoot(path.dirname(TOOL));
  assert.ok(found, 'the root of the repository was not found');
  assert.equal(
    fs.existsSync(path.join(found, 'docs', 'wave3', 'code-review', 'findings.json')),
    true,
  );
});

test('the check of the sheet is pure — it takes the text and it returns the defects', () => {
  const list = parseFindings(FAKE_LIST);
  const clean = checkSignoffSheet(sheetOf(FAKE_IDS), list);
  assert.equal(clean.ok, true);
  assert.equal(clean.findings, 2);
  assert.deepEqual(clean.defects, []);
});
