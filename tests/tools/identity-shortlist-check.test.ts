// ============================================================
// WASL AI — wave 12 (w12-2) — the test of the guard of the signed shortlist
// ------------------------------------------------------------
// ⭐ WHAT THIS TEST PROVES
//   ① the two directions of the guard: the signed paper that is delivered
//      passes with no finding (one signed cell, on the category (٢), with
//      the date, and the twelve rows of §٨ still empty), and every paper
//      that breaks the new contract is reported (two signed cells, a
//      signature on the category (١), a signature on a row of §٨, a
//      signature without a date, a text in another cell, a signed cell that
//      does not name the internal local system, and a paper without a column
//      of the owner),
//   ② the three old checks are not weakened: a category that disappears, a
//      price without a source, a price without a date, and the phrase of
//      the experimental system that is gone or that points at the wrong
//      lines are still reported,
//   ③ the exit code is the contract: 0 on the paper of the tree, 1 on a
//      broken paper, and 2 when the paper or the tree cannot be read,
//   ④ the tree is never written: the bytes of the paper and of the two
//      sources of the repository are the same before and after.
// ⛔ Local files only (no database, no server, no network).
// ⛔ The test never writes in the tree: it mutates the TEXT in memory.
// ⭐ usage: node --experimental-strip-types --test tests/tools/identity-shortlist-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  INTERNAL_SYSTEM_MARK,
  OWNER_CELL_ALLOWED,
  OWNER_SIGNED_DATE,
  PASSWORD_FILE,
  REQUIREMENTS_FILE,
  SHORTLIST_EXIT_ERROR,
  SHORTLIST_EXIT_FINDINGS,
  SHORTLIST_EXIT_OK,
  SIGNED_MARK,
  checkCategories,
  checkExperimental,
  checkOwnerCells,
  checkPriceLines,
  extractRepoAlternatives,
  formatReport,
  isSeparatorRow,
  main,
  normalizeArabic,
  ownerTables,
  parseTables,
  piecesOf,
  renderReport,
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

/** ⭐ The marker of the table of the three categories (§٣). */
const CATEGORIES_MARKER = 'البديل';

/** ⭐ The marker of the table of the twelve rows (§٨). */
const SIGNING_MARKER = 'المطلوب';

/** ⭐ The writing of the signature that the owner put in the cell. */
const SIGNATURE_TEXT = `☑ **الفئة (٢) — نظام داخلي محلّي** · ${OWNER_SIGNED_DATE}`;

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

/** ⭐ The line of the header of the table that carries the marker and the column of the owner. */
function headerLineOf(text: string, marker: string): number {
  const index = text
    .split('\n')
    .findIndex((line) => line.trim().startsWith('|') && line.includes(marker) && line.includes('قرار المالك'));
  assert.ok(index >= 0, `the document has no table of "${marker}"`);
  return index;
}

/** ⭐⭐⭐ The cell of the owner in the n-th row of the table of the marker. */
function ownerCellOf(text: string, marker: string, rowNumber: number): string {
  const lines = text.split('\n');
  const headerIndex = headerLineOf(text, marker);
  const ownerIndex = splitRow(lines[headerIndex]!).findIndex((cell) =>
    normalizeArabic(cell).includes('قرار المالك'),
  );
  assert.ok(ownerIndex >= 0, 'the column of the owner is not in the header');
  let index = headerIndex + 1;
  let seen = 0;
  while (index < lines.length) {
    const line = lines[index]!.trim();
    if (!line.startsWith('|')) break;
    if (!isSeparatorRow(splitRow(line))) {
      seen += 1;
      if (seen === rowNumber) {
        const cells = splitRow(line);
        return normalizeArabic(cells[ownerIndex] ?? '');
      }
    }
    index += 1;
  }
  assert.fail(`the table of "${marker}" has no row number ${rowNumber}`);
}

/** ⭐⭐⭐ Writes the cell of the owner in the n-th row of the table of the marker. */
function setOwnerCell(text: string, marker: string, rowNumber: number, value: string): string {
  const lines = text.split('\n');
  const headerIndex = headerLineOf(text, marker);
  const ownerIndex = splitRow(lines[headerIndex]!).findIndex((cell) =>
    normalizeArabic(cell).includes('قرار المالك'),
  );
  assert.ok(ownerIndex >= 0, 'the column of the owner is not in the header');
  let index = headerIndex + 1;
  let seen = 0;
  while (index < lines.length) {
    const line = lines[index]!.trim();
    if (!line.startsWith('|')) break;
    if (!isSeparatorRow(splitRow(line))) {
      seen += 1;
      if (seen === rowNumber) {
        const cells = splitRow(line);
        cells[ownerIndex] = ` ${value} `;
        lines[index] = `| ${cells.join(' | ')} |`;
        return lines.join('\n');
      }
    }
    index += 1;
  }
  assert.fail(`the table of "${marker}" has no row number ${rowNumber}`);
}

// ------------------------------------------------------------ the first direction

test('① the signed paper of the tree passes with no finding', () => {
  const report = runChecks(DOCUMENT_TEXT, REQUIREMENTS_TEXT, PASSWORD_TEXT);
  assert.deepEqual(
    report.findings.map((finding) => `${finding.code}@${finding.line}`),
    [],
  );
  assert.equal(report.categories, 3);
  assert.ok(report.priceRows > 0, 'the paper carries no price row');
  assert.equal(report.ownerTables, 2);
  assert.equal(report.signedCells, 1);
});

test('① the signed cell is the cell of the category (٢) of the table of the three categories', () => {
  assert.deepEqual(codesOf(checkOwnerCells(DOCUMENT_TEXT)), []);
  assert.ok(
    ownerCellOf(DOCUMENT_TEXT, CATEGORIES_MARKER, 2).includes(SIGNED_MARK),
    'the cell of the category (٢) carries no signature',
  );
  assert.ok(
    ownerCellOf(DOCUMENT_TEXT, CATEGORIES_MARKER, 2).includes(INTERNAL_SYSTEM_MARK),
    'the cell of the category (٢) does not name the internal local system',
  );
});

test('① the twelve rows of §٨ are all empty', () => {
  for (let row = 1; row <= 12; row += 1) {
    const value = ownerCellOf(DOCUMENT_TEXT, SIGNING_MARKER, row);
    assert.ok(
      OWNER_CELL_ALLOWED.includes(value),
      `the row ${row} of §٨ carries "${value}" ⇒ it must stay empty`,
    );
  }
});

test('① the rows of the category (١) and the category (٣) are still empty', () => {
  assert.equal(ownerCellOf(DOCUMENT_TEXT, CATEGORIES_MARKER, 1), '____');
  assert.equal(ownerCellOf(DOCUMENT_TEXT, CATEGORIES_MARKER, 3), '____');
});

test('① the three categories are still read from the repository', () => {
  const alternatives = extractRepoAlternatives(REQUIREMENTS_TEXT);
  assert.equal(alternatives.length, 3);
  alternatives.forEach((alternative) => {
    assert.ok(piecesOf(alternative).length > 0, 'an alternative carries no piece');
  });
  assert.deepEqual(codesOf(checkCategories(DOCUMENT_TEXT, REQUIREMENTS_TEXT)), []);
});

test('① a price without a source is still reported', () => {
  const mutated = replaceCell(DOCUMENT_TEXT, 'https://workos.com/pricing.md', '—');
  assert.ok(codesOf(checkPriceLines(mutated)).includes('price_without_source'));
});

test('① a price without a date is still reported', () => {
  const mutated = replaceCell(DOCUMENT_TEXT, '٢٩ نوفمبر ٢٠٢٦', '—');
  assert.ok(codesOf(checkPriceLines(mutated)).includes('price_without_date'));
});

test('① a category that disappears is still reported', () => {
  const alternative = extractRepoAlternatives(REQUIREMENTS_TEXT)[0] ?? '';
  let mutated = DOCUMENT_TEXT;
  for (const piece of piecesOf(alternative)) {
    mutated = mutated.split(piece).join('');
  }
  assert.ok(codesOf(checkCategories(mutated, REQUIREMENTS_TEXT)).includes('category_missing'));
});

test('① the phrase of the experimental system that is gone is still reported', () => {
  const mutated = DOCUMENT_TEXT.split('مُعلَّنة تجريبية').join('حالة أخرى');
  assert.ok(codesOf(checkExperimental(mutated, PASSWORD_TEXT)).includes('experimental_not_stated'));
});

test('① a citation that points at the wrong lines is still reported', () => {
  const mutated = DOCUMENT_TEXT.replace(
    'server/auth/password.ts:14-17',
    'server/auth/password.ts:200-299',
  );
  assert.ok(codesOf(checkExperimental(mutated, PASSWORD_TEXT)).includes('experimental_not_in_source'));
});

// ------------------------------------------------------------ the second direction

test('② two signed cells are reported', () => {
  const mutated = setOwnerCell(DOCUMENT_TEXT, SIGNING_MARKER, 1, SIGNATURE_TEXT);
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_multiple_signed'));
});

test('② a signature on the category (١) is reported', () => {
  let mutated = setOwnerCell(DOCUMENT_TEXT, CATEGORIES_MARKER, 1, SIGNATURE_TEXT);
  mutated = setOwnerCell(mutated, CATEGORIES_MARKER, 2, '____');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_signed_wrong_category'));
});

test('② a signature on a row of §٨ is reported', () => {
  let mutated = setOwnerCell(DOCUMENT_TEXT, SIGNING_MARKER, 1, SIGNATURE_TEXT);
  mutated = setOwnerCell(mutated, CATEGORIES_MARKER, 2, '____');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_signed_outside_categories'));
});

test('② a signature without a date is reported', () => {
  const mutated = setOwnerCell(
    DOCUMENT_TEXT,
    CATEGORIES_MARKER,
    2,
    `☑ **الفئة (٢) — ${INTERNAL_SYSTEM_MARK} محلّي**`,
  );
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_signed_without_date'));
});

test('② a text in another cell of the column is reported', () => {
  const mutated = setOwnerCell(DOCUMENT_TEXT, SIGNING_MARKER, 3, 'نصّ ما يملؤه المالك');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_cell_filled'));
});

test('② a signed cell that does not name the internal local system is reported', () => {
  const mutated = setOwnerCell(
    DOCUMENT_TEXT,
    CATEGORIES_MARKER,
    2,
    `☑ **الفئة (١) — مزوّد هوية مُدار** · ${OWNER_SIGNED_DATE}`,
  );
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_signed_not_internal'));
});

test('② a paper without a column of the owner is reported', () => {
  const mutated = DOCUMENT_TEXT.split('قرار المالك').join('خانة أخرى');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_column_missing'));
});

test('② a paper with no signature at all is reported', () => {
  const mutated = setOwnerCell(DOCUMENT_TEXT, CATEGORIES_MARKER, 2, '____');
  const findings = checkOwnerCells(mutated);
  assert.ok(codesOf(findings).includes('owner_not_signed'));
});

// ------------------------------------------------------------ the contract of the exit code

test('③ the tool passes on the tree and prints the counts', () => {
  const run = runTool(['--root', REPO, '--doc', DOCUMENT]);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
  assert.match(run.stdout, /الفئات المقروءة من المستودع: \*\*3\*\*/);
  assert.match(run.stdout, /الخانات الموقّعة: \*\*1\*\*/);
  assert.match(run.stdout, /لا ملاحظة/);
});

test('③ the tool finds the document by itself when it is given no argument', () => {
  const run = runTool([]);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
});

test('③ the tool fails with the code 1 on a paper that is broken', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w122-shortlist-'));
  try {
    let broken = setOwnerCell(DOCUMENT_TEXT, CATEGORIES_MARKER, 1, SIGNATURE_TEXT);
    broken = setOwnerCell(broken, CATEGORIES_MARKER, 2, '____');
    const file = path.join(scratch, 'identity-shortlist.md');
    fs.writeFileSync(file, broken, 'utf8');
    const run = runTool(['--root', REPO, '--doc', file]);
    assert.equal(run.status, SHORTLIST_EXIT_FINDINGS);
    assert.match(run.stdout, /owner_signed_wrong_category/);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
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

test('③ an unknown argument is a refusal', () => {
  const run = runTool(['--not-an-argument']);
  assert.equal(run.status, SHORTLIST_EXIT_ERROR);
});

test('③ the json form carries the counts of the run', () => {
  const run = runTool(['--root', REPO, '--doc', DOCUMENT, '--json']);
  assert.equal(run.status, SHORTLIST_EXIT_OK);
  const report = JSON.parse(run.stdout) as {
    findings: unknown[];
    categories: number;
    signedCells: number;
  };
  assert.deepEqual(report.findings, []);
  assert.equal(report.categories, 3);
  assert.equal(report.signedCells, 1);
});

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

test('③ the module keeps the names of the old guard', () => {
  assert.equal(typeof checkOwnerCells, 'function');
  assert.equal(typeof formatReport, 'function');
  assert.equal(typeof renderReport, 'function');
  assert.equal(typeof main, 'function');
  assert.equal(typeof parseTables, 'function');
  assert.equal(typeof ownerTables, 'function');
});

// ============================================================
// نقطة الدخول — إصلاح الموجة الرابعة عشرة (w14-c)
// ------------------------------------------------------------
// ما الذي يثبته هذا البلوك
// الحارس يبقى شغّالاً لما الأمر يناديه بمسار بيعدّي على رابط.
// والسبب إن المسارين بيتقارنوا بعد المسار الحقيقي لكل واحد فيهم.
// وليه الموضوع مهم: حارس ما بيشتغلش بيطبع ولا حاجة وبيرجع صفر،
// والقارئ بيحسب ده نجاح، والشجرة ممكن تتكسر في حالها.
// ممنوع: مفيش قاعدة بيانات ولا شبكة ولا سيرفر.
// النسخة المؤقتة جوه شجرة المستودع (المجلد .local/test-scratch)
// وبتتشال في آخر الاختبار.
// ============================================================

const W14C_REPO = path.resolve(import.meta.dirname, '..', '..');
const W14C_SCRATCH = path.join(W14C_REPO, '.local', 'test-scratch');

function w14cRun(tool: string, args: readonly string[]): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', tool, ...args], {
    encoding: 'utf8',
    timeout: 180000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

test('الحارس يبقى شغّالاً لما يتنادى عن طريق رابط', () => {
  fs.mkdirSync(W14C_SCRATCH, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(W14C_SCRATCH, 'w14c-link-'));
  const link = path.join(scratch, 'repo-link');
  fs.symlinkSync(W14C_REPO, link, 'dir');
  try {
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'identity-shortlist-check.ts'), ['--root', W14C_REPO]);
    const through = w14cRun(path.join(link, 'tools', 'identity-shortlist-check.ts'), ['--root', link]);
    assert.notEqual(
      through.stdout.trim(),
      '',
      'الحارس مطبعش حاجة، يعني هو ما اشتغلش، وده نجاح صامت',
    );
    assert.equal(
      through.status,
      direct.status,
      'إجابة الحارس اتغيّرت لما اتنادى عن طريق رابط',
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
