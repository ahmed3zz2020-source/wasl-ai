// ============================================================
// WASL AI — wave 11 (w11-5) — the test of the guard of the shortlist
// ------------------------------------------------------------
// ⭐ WHAT THIS TEST PROVES
//   ① the two directions of the guard: the document that is delivered
//      passes with no finding, and every mutation that breaks one of
//      the four rules is reported (a category that disappears, a price
//      without a source, a price without a date, a cell of the owner
//      that is filled, and the phrase of the experimental system that is
//      gone or that points at the wrong lines),
//   ② the exit code is the contract: 0 on the document of the tree, and
//      2 when the document or the tree cannot be read,
//   ③ the tree is never written: the bytes of the document and of the
//      two sources of the repository are the same before and after.
// ⛔ Local files only (no database, no server, no network).
// ⛔ The test never writes a file: it mutates the TEXT in memory.
// ⭐ usage: node --experimental-strip-types --test tests/tools/identity-shortlist-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  EXPERIMENTAL_PHRASE,
  PASSWORD_FILE,
  REQUIREMENTS_FILE,
  SHORTLIST_EXIT_ERROR,
  SHORTLIST_EXIT_OK,
  checkCategories,
  checkExperimental,
  checkOwnerCells,
  checkPriceLines,
  extractRepoAlternatives,
  isSeparatorRow,
  piecesOf,
  runChecks,
  splitRow,
} from '../../tools/identity-shortlist-check.ts';

const TOOL = path.resolve(import.meta.dirname, '..', '..', 'tools', 'identity-shortlist-check.ts');
const DOCUMENT = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'docs',
  'hosting-pilot-package',
  'identity-shortlist.md',
);

/** ⭐ Does the folder hold the two sources that the guard reads? */
function holdsTheSources(root: string): boolean {
  return (
    fs.existsSync(path.join(root, REQUIREMENTS_FILE)) &&
    fs.existsSync(path.join(root, PASSWORD_FILE))
  );
}

/** ⭐⭐⭐ The root of the tree (the real one) — it is read and never written. */
function findRepoRoot(): string {
  const fromEnv = process.env['WASL_TEST_REPO_ROOT'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '' && holdsTheSources(path.resolve(fromEnv))) {
    return path.resolve(fromEnv);
  }
  let level = path.resolve(import.meta.dirname);
  for (let step = 0; step < 8; step += 1) {
    if (holdsTheSources(level)) return level;
    let names: string[] = [];
    try {
      names = fs.readdirSync(level);
    } catch {
      names = [];
    }
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const child = path.join(level, name);
      try {
        if (fs.statSync(child).isDirectory() && holdsTheSources(child)) return child;
      } catch {
        // a folder that cannot be read is not a candidate
      }
    }
    const parent = path.dirname(level);
    if (parent === level) break;
    level = parent;
  }
  if (holdsTheSources(path.resolve(process.cwd()))) return path.resolve(process.cwd());
  return '/workspace/wasl-ai';
}

const REPO = findRepoRoot();

const DOCUMENT_TEXT = fs.readFileSync(DOCUMENT, 'utf8');
const REQUIREMENTS_TEXT = fs.readFileSync(path.join(REPO, REQUIREMENTS_FILE), 'utf8');
const PASSWORD_TEXT = fs.readFileSync(path.join(REPO, PASSWORD_FILE), 'utf8');

/** ⭐ The digest of a file — the proof that it did not change. */
function digestOf(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** ⭐ Run the tool as a process ⇒ the exit code is observed and never assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd: REPO,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

/** ⭐ The codes of the findings of a list. */
function codesOf(findings: readonly { readonly code: string }[]): string[] {
  return findings.map((finding) => finding.code);
}

/** ⭐⭐⭐ Replaces the cell that carries the fragment (the text is not written). */
function replaceCell(text: string, fragment: string, replacement: string): string {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => line.trim().startsWith('|') && line.includes(fragment));
  assert.ok(index >= 0, `the fragment is not in a row of a table: ${fragment}`);
  const cells = lines[index]!.split('|');
  const cellIndex = cells.findIndex((cell) => cell.includes(fragment));
  assert.ok(cellIndex >= 0, `the fragment is not in a cell: ${fragment}`);
  cells[cellIndex] = ` ${replacement} `;
  lines[index] = cells.join('|');
  return lines.join('\n');
}

/** ⭐⭐⭐ Fills the cell of the owner in the first table that carries it. */
function fillOwnerCell(text: string, value: string): string {
  const lines = text.split('\n');
  const headerIndex = lines.findIndex(
    (line) => line.trim().startsWith('|') && line.includes('قرار المالك'),
  );
  assert.ok(headerIndex >= 0, 'the document has no column of the owner');
  const headerCells = lines[headerIndex]!.split('|');
  const ownerIndex = headerCells.findIndex((cell) => cell.includes('قرار المالك'));
  assert.ok(ownerIndex >= 0, 'the column of the owner is not in the header');
  let rowIndex = headerIndex + 1;
  while (rowIndex < lines.length) {
    const line = lines[rowIndex]!.trim();
    if (line.startsWith('|') && !isSeparatorRow(splitRow(line))) break;
    rowIndex += 1;
  }
  assert.ok(rowIndex < lines.length, 'the table of the owner has no row');
  const cells = lines[rowIndex]!.split('|');
  cells[ownerIndex] = ` ${value} `;
  lines[rowIndex] = cells.join('|');
  return lines.join('\n');
}

// ------------------------------------------------------------ the two directions

test('① the document that is delivered passes with no finding', () => {
  const report = runChecks(DOCUMENT_TEXT, REQUIREMENTS_TEXT, PASSWORD_TEXT);
  assert.deepEqual(
    report.findings.map((finding) => `${finding.code}@${finding.line}`),
    [],
  );
  assert.equal(report.categories, 3);
  assert.ok(report.priceRows > 0, 'the document carries no price row');
  assert.ok(report.ownerTables > 0, 'the document carries no column of the owner');
});

test('① the three categories of the repository are the ones of the document', () => {
  const alternatives = extractRepoAlternatives(REQUIREMENTS_TEXT);
  assert.equal(alternatives.length, 3);
  alternatives.forEach((alternative) => {
    assert.ok(piecesOf(alternative).length > 0, 'an alternative carries no piece');
  });
  assert.deepEqual(codesOf(checkCategories(DOCUMENT_TEXT, REQUIREMENTS_TEXT)), []);
});

test('② a category that disappears is reported', () => {
  const alternative = extractRepoAlternatives(REQUIREMENTS_TEXT)[0] ?? '';
  let mutated = DOCUMENT_TEXT;
  for (const piece of piecesOf(alternative)) {
    mutated = mutated.split(piece).join('');
  }
  const findings = checkCategories(mutated, REQUIREMENTS_TEXT);
  assert.ok(codesOf(findings).includes('category_missing'));
});

test('② a price without a source is reported', () => {
  const mutated = replaceCell(DOCUMENT_TEXT, 'https://workos.com/pricing.md', '—');
  const findings = checkPriceLines(mutated);
  assert.ok(codesOf(findings).includes('price_without_source'));
});

test('② a price without a date is reported', () => {
  const mutated = replaceCell(DOCUMENT_TEXT, '٢٩ نوفمبر ٢٠٢٦', '—');
  const findings = checkPriceLines(mutated);
  assert.ok(codesOf(findings).includes('price_without_date'));
});

test('② a cell of the owner that is filled is reported', () => {
  const mutated = fillOwnerCell(DOCUMENT_TEXT, 'الفئة الأولى');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_cell_filled'));
});

test('② a price that is written as unverified without a reason is reported', () => {
  const mutated = replaceCell(DOCUMENT_TEXT, '**السبب**: صفحة المزوّد', '');
  const findings = checkPriceLines(mutated);
  assert.ok(codesOf(findings).includes('unverified_without_reason'));
});

test('② the phrase of the experimental system that is gone is reported', () => {
  const mutated = DOCUMENT_TEXT.split(EXPERIMENTAL_PHRASE).join('حالة أخرى');
  const findings = checkExperimental(mutated, PASSWORD_TEXT);
  assert.ok(codesOf(findings).includes('experimental_not_stated'));
});

test('② a citation that points at the wrong lines is reported', () => {
  const mutated = DOCUMENT_TEXT.replace(
    'server/auth/password.ts:14-17',
    'server/auth/password.ts:200-299',
  );
  const findings = checkExperimental(mutated, PASSWORD_TEXT);
  assert.ok(codesOf(findings).includes('experimental_not_in_source'));
});

test('② a document without a column of the owner is reported', () => {
  const mutated = DOCUMENT_TEXT.split('قرار المالك').join('خانة أخرى');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_column_missing'));
});

// ------------------------------------------------------------ the contract of the exit code

test('③ the tool passes on the tree and prints the counts', () => {
  const run = runTool(['--root', REPO, '--doc', DOCUMENT]);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
  assert.match(run.stdout, /الفئات المقروءة من المستودع: \*\*3\*\*/);
  assert.match(run.stdout, /لا ملاحظة/);
});

test('③ the tool finds the document by itself when it is given no argument', () => {
  const run = runTool([]);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
});

test('③ the tool refuses a document that cannot be read', () => {
  const run = runTool(['--root', REPO, '--doc', path.join(REPO, 'docs', 'no-such-file.md')]);
  assert.equal(run.status, SHORTLIST_EXIT_ERROR);
});

test('③ the tool refuses a tree that does not hold the sources', () => {
  const run = runTool(['--root', path.join(REPO, 'docs')]);
  assert.equal(run.status, SHORTLIST_EXIT_ERROR);
});

test('③ the help of the tool is a success', () => {
  const run = runTool(['--help']);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
  assert.match(run.stdout, /usage: identity-shortlist-check/);
});

test('③ the tool fails with the code 1 on a document that is broken', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w115-shortlist-'));
  try {
    const broken = fillOwnerCell(DOCUMENT_TEXT, 'الفئة الأولى');
    const file = path.join(scratch, 'identity-shortlist.md');
    fs.writeFileSync(file, broken, 'utf8');
    const run = runTool(['--root', REPO, '--doc', file]);
    assert.equal(run.status, 1);
    assert.match(run.stdout, /owner_cell_filled/);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------ the tree is never written

test('③ the tree is never written by the run of the tool', () => {
  const before = {
    document: digestOf(DOCUMENT),
    requirements: digestOf(path.join(REPO, REQUIREMENTS_FILE)),
    password: digestOf(path.join(REPO, PASSWORD_FILE)),
  };
  const run = runTool(['--root', REPO, '--doc', DOCUMENT]);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
  assert.equal(digestOf(DOCUMENT), before.document);
  assert.equal(digestOf(path.join(REPO, REQUIREMENTS_FILE)), before.requirements);
  assert.equal(digestOf(path.join(REPO, PASSWORD_FILE)), before.password);
});
