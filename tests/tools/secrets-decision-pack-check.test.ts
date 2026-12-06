// ============================================================
// WASL AI — wave 14 (w14-e3) — the test of the guard of the decision pack
// ------------------------------------------------------------
// WHAT THIS TEST PROVES
//   ① the two directions of the guard: the document that is delivered
//      passes with no defect, and every mutation that breaks one of the
//      rules is reported (a section that was dropped, a cell of the owner
//      that was filled, a number without a source, a number without a
//      date, a reference without a line, a cited file that is not on the
//      disk, a recommendation written in the document, and a value that
//      has the shape of a secret),
//   ② the exit code is the contract: 0 on the document of the tree, 1 on a
//      broken document, and 2 when the document cannot be read,
//   ③ the tree is never written: the bytes of the document are the same
//      before and after the run.
// LOCAL ONLY: no database, no server, no network.
// The test never writes a file of the tree: it mutates the TEXT in memory.
// usage: node --experimental-strip-types --test tests/tools/secrets-decision-pack-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { judge } from '../../tools/secrets-decision-pack-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'secrets-decision-pack-check.ts');
const DOCUMENT = path.join(ROOT, 'docs', 'secrets-pilot-package', 'secrets-decision-pack.md');

/** The text of the document that is delivered. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** The lines of the table of the numbers (the header and its rows). */
function numbersLinesOf(text: string): string[] {
  const lines = text.split('\n');
  const start = lines.findIndex(
    (line) => line.trim().startsWith('|') && line.includes('الرقم') && line.includes('المصدر'),
  );
  assert.ok(start !== -1, 'the document carries no table of the numbers');
  const out: string[] = [];
  for (let index = start; index < lines.length; index += 1) {
    const line = (lines[index] as string).trim();
    if (!line.startsWith('|')) break;
    out.push(lines[index] as string);
  }
  return out;
}

/** The first row of the table of the numbers (the row of the header is not one). */
function firstNumberRow(text: string): string {
  const lines = numbersLinesOf(text);
  const row = lines.find((line) => !/^\|[\s|:-]+\|$/.test(line.trim()) && !line.includes('الرقم'));
  assert.ok(row, 'the table of the numbers carries no row');
  return row as string;
}

/** The cell of a row of a table (the cells are counted from one). */
function cellOf(row: string, index: number): string {
  const parts = row.split('|');
  return (parts[index + 1] ?? '').trim();
}

/** The row of a table with one cell replaced. */
function withCell(row: string, index: number, value: string): string {
  const parts = row.split('|');
  parts[index + 1] = ` ${value} `;
  return parts.join('|');
}

/** The index of the column of a header (the cells are counted from one). */
function columnOf(header: string, needle: string): number {
  const parts = header.split('|');
  return parts.slice(1, parts.length - 1).findIndex((cell) => cell.includes(needle));
}

/** The run of the tool and its exit code. */
function runTool(args: readonly string[]): number {
  try {
    execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], { stdio: 'pipe' });
    return 0;
  } catch (error) {
    const status = (error as { status?: number }).status;
    return typeof status === 'number' ? status : 1;
  }
}

test('w14-e3 — the guard of the decision pack of the secrets (the two directions)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('the document of the tree passes with no defect', () => {
    const report = judge(deliveredText(), DOCUMENT, ROOT);
    assert.equal(
      report.ok,
      true,
      `the document of the tree has a defect: ${JSON.stringify(report.defects)}`,
    );
    assert.equal(report.sections, 8, 'the document does not carry the eight sections');
    assert.ok(report.numbers > 0, 'the document carries no number at all');
    assert.ok(report.owner_cells > 0, 'the document carries no cell of the owner');
    assert.ok(report.references > 0, 'the document cites no file');
  });

  await t.test('a section that was dropped is reported', () => {
    const text = deliveredText().replace('## ٥. ما الذي لن يعمل', '## ٥. عنوان آخر');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a document without a section');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_section_missing'),
      'the defect of the missing section was not reported',
    );
  });

  await t.test('a cell of the owner that was filled is reported', () => {
    const text = deliveredText().replace(/`____`/g, '`موافق`');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a filled cell of the owner');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_owner_cell_filled'),
      'the defect of the filled cell was not reported',
    );
  });

  await t.test('a number without a source is reported', () => {
    const row = firstNumberRow(deliveredText());
    const header = numbersLinesOf(deliveredText())[0] as string;
    const index = columnOf(header, 'المصدر');
    const text = deliveredText().replace(row, withCell(row, index, ''));
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a source');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_number_without_source'),
      'the defect of the missing source was not reported',
    );
  });

  await t.test('a number without a date is reported', () => {
    const row = firstNumberRow(deliveredText());
    const header = numbersLinesOf(deliveredText())[0] as string;
    const index = columnOf(header, 'التاريخ');
    const text = deliveredText().replace(row, withCell(row, index, ''));
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a date');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_number_without_date'),
      'the defect of the missing date was not reported',
    );
  });

  await t.test('a reference without a line is reported', () => {
    const text = deliveredText().replace('`server/config/secret-vault.ts:59`', '`server/config/secret-vault.ts`');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a reference without a line');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_code_reference_missing'),
      'the defect of the missing line was not reported',
    );
  });

  await t.test('a cited file that is not on the disk is reported', () => {
    const text = deliveredText().replace(
      '`server/config/secret-vault.ts:59`',
      '`server/config/a-file-that-does-not-exist.ts:59`',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a cited file that is not on the disk');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_source_file_missing'),
      'the defect of the missing file was not reported',
    );
  });

  await t.test('a recommendation written in the document is reported', () => {
    const report = judge(`${deliveredText()}\n\nوهو **الأفضل** للتجربة.\n`, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a recommendation');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_recommendation_written'),
      'the defect of the recommendation was not reported',
    );
  });

  await t.test('a value that has the shape of a secret is reported', () => {
    const shape = ['ghp', 'A'.repeat(36)].join('_');
    const report = judge(`${deliveredText()}\n\n${shape}\n`, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a value that has the shape of a secret');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_pack_secret_value_written'),
      'the defect of the secret was not reported',
    );
  });

  await t.test('the exit code of the tool is the contract', () => {
    assert.equal(runTool(['--root', ROOT]), 0, 'the tool did not accept the document of the tree');
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-decision-pack-'));
    try {
      const broken = path.join(scratch, 'secrets-decision-pack.md');
      fs.writeFileSync(broken, deliveredText().replace(/`____`/g, '`موافق`'), 'utf8');
      assert.equal(runTool(['--doc', broken]), 1, 'the tool did not refuse a broken document');
      const missing = path.join(scratch, 'a-document-that-is-not-there.md');
      assert.equal(runTool(['--doc', missing]), 2, 'the tool did not refuse a missing document');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('the tree is never written', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, 'the document of the tree changed');
  });
});
