// ============================================================
// WASL AI — wave 14 (w14-e1) — the test of the guard of the decision pack
// ------------------------------------------------------------
// WHAT THIS TEST PROVES
//   ① the two directions of the guard: the pack that is delivered passes
//      with no defect, and every mutation that breaks one of the rules is
//      reported (a cell of the owner that was filled, a number that lost
//      its source, a number that lost its date, a section that was
//      dropped, an option that was dropped, a claim of the tree that lost
//      its line, a source that is not in the tree, a line that is outside
//      the file, a decision written in the pack, a mark of a box, and a
//      table of what will not work that was emptied),
//   ② the exit code is the contract: 0 on the document of the tree, and
//      2 when the document cannot be read,
//   ③ the source of the guard names the document of the pack — so the
//      tool of the review packet sees that the file is covered,
//   ④ the tree is never written: the bytes of the document are the same
//      before and after the run.
// ⛔ Local files only (no database, no server, no network).
// ⛔ The test never writes a file: it mutates the TEXT in memory.
// ⭐ usage: node --experimental-strip-types --test tests/tools/channel-decision-pack-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { judge, parseCli } from '../../tools/channel-decision-pack-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'channel-decision-pack-check.ts');
const DOCUMENT = path.join(ROOT, 'docs', 'channel-pilot-package', 'channel-decision-pack.md');

/** ⭐⭐⭐ The text of the pack that is delivered. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** ⭐⭐⭐ The cells of one line of a table. */
function cellsOf(line: string): string[] {
  const parts = line.split('|');
  return parts.slice(1, parts.length - 1).map((cell) => cell.trim());
}

/** ⭐⭐⭐ One line of a table with one cell changed. */
function withCell(line: string, index: number, value: string): string {
  const cells = cellsOf(line);
  cells[index] = value;
  return '| ' + cells.join(' | ') + ' |';
}

/** ⭐⭐⭐ The first line of the data of the table whose header carries the needles. */
function firstDataRow(text: string, ...needles: readonly string[]): string {
  const lines = text.split('\n');
  const start = lines.findIndex(
    (line) => line.trim().startsWith('|') && needles.every((needle) => line.includes(needle)),
  );
  assert.ok(start !== -1, 'the pack carries no table with this header');
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] as string;
    if (!line.trim().startsWith('|')) break;
    if (/^\|[\s|:-]+\|$/.test(line.trim())) continue;
    return line;
  }
  throw new Error('the table carries no row of data');
}

/** ⭐⭐⭐ The run of the tool and its exit code. */
function runTool(args: readonly string[]): number {
  try {
    execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      stdio: 'pipe',
    });
    return 0;
  } catch (error) {
    const status = (error as { status?: number }).status;
    return typeof status === 'number' ? status : 1;
  }
}

test('w14-e1 — the guard of the decision pack of the channel (the two directions)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('the pack of the tree passes with no defect', () => {
    const report = judge(deliveredText(), DOCUMENT, ROOT);
    assert.equal(report.ok, true, 'the pack of the tree has a defect: ' + JSON.stringify(report.defects));
    assert.equal(report.sections, 8, 'the pack carries the eight sections');
    assert.equal(report.options, 3, 'the pack carries the three options');
    assert.ok(report.numbers >= 8, 'the pack carries too few numbers');
    assert.ok(report.citations > 0, 'the pack carries no line of the repository');
    assert.ok(report.ownerCells > 0, 'the pack carries no blank of the owner');
  });

  await t.test('a cell of the owner that was filled is reported', () => {
    const text = deliveredText().replace(/`____`/g, '`موافق على الخيار (أ)`');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a filled cell of the owner');
    assert.ok(
      report.defects.some((defect) => defect.code === 'owner_cell_filled'),
      'the defect of the filled cell was not reported',
    );
  });

  await t.test('a number that lost its source is reported', () => {
    const row = firstDataRow(deliveredText(), 'القيمة', 'المصدر', 'تاريخ');
    const text = deliveredText().replace(row, withCell(row, 3, 'لا مصدر'));
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a source');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number_without_source'),
      'the defect of the missing source was not reported',
    );
  });

  await t.test('a number that lost its date is reported', () => {
    const row = firstDataRow(deliveredText(), 'القيمة', 'المصدر', 'تاريخ');
    const text = deliveredText().replace(row, withCell(row, 4, 'بلا تاريخ'));
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a date');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number_without_date'),
      'the defect of the missing date was not reported',
    );
  });

  await t.test('a section that was dropped is reported', () => {
    const text = deliveredText().replace(/^## ٥\..*$/gm, '');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a pack without a section');
    assert.ok(
      report.defects.some((defect) => defect.code === 'section_missing'),
      'the defect of the missing section was not reported',
    );
  });

  await t.test('an option that was dropped is reported', () => {
    const text = deliveredText().replace(/^### ٣-ج\./gm, '#### ٣-ج.');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a pack with an option missing');
    assert.ok(
      report.defects.some((defect) => defect.code === 'options_count'),
      'the defect of the missing option was not reported',
    );
  });

  await t.test('a claim of the tree that lost its line is reported', () => {
    const row = firstDataRow(deliveredText(), 'الحالة', 'الدليل');
    const text = deliveredText().replace(row, withCell(row, 3, 'بدون دليل'));
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a claim without a line');
    assert.ok(
      report.defects.some((defect) => defect.code === 'claim_without_source'),
      'the defect of the missing line was not reported',
    );
  });

  await t.test('a source that is not in the tree is reported', () => {
    const text = deliveredText().replace(
      'src/core/envelope.ts:69',
      'src/core/not-in-the-tree.ts:69',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a source that is not in the tree');
    assert.ok(
      report.defects.some((defect) => defect.code === 'source_missing'),
      'the defect of the missing source was not reported',
    );
  });

  await t.test('a line that is outside the file is reported', () => {
    const text = deliveredText().replace('src/core/envelope.ts:69', 'src/core/envelope.ts:99999');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a line outside the file');
    assert.ok(
      report.defects.some((defect) => defect.code === 'source_line_out_of_range'),
      'the defect of the line outside the file was not reported',
    );
  });

  await t.test('a decision written in the pack is reported', () => {
    const report = judge(deliveredText() + '\n\nالخيار المختار هو الخيار (أ).\n', DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a decision written in the pack');
    assert.ok(
      report.defects.some((defect) => defect.code === 'decision_written'),
      'the defect of the decision was not reported',
    );
  });

  await t.test('a mark of a box written in the pack is reported', () => {
    const report = judge(deliveredText() + '\n\n\u2611\n', DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a mark of a box');
    assert.ok(
      report.defects.some((defect) => defect.code === 'box_written'),
      'the defect of the mark of the box was not reported',
    );
  });

  await t.test('the table of what will not work that was emptied is reported', () => {
    const text = deliveredText().replace('| # | ما لن يعمل | السبب | الدليل |', '| # | البند | الحكم | الدليل |');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a pack without what will not work');
    assert.ok(
      report.defects.some((defect) => defect.code === 'wont_work_missing'),
      'the defect of the missing table was not reported',
    );
  });

  await t.test('the document that is named is read and not the one of the tree', () => {
    const named = path.join(ROOT, 'docs', 'channel-pilot-package', 'other.md');
    const withBoth = parseCli(['--doc', named, '--root', ROOT]);
    assert.ok(!('error' in withBoth), 'the reading of the arguments failed');
    assert.equal(withBoth.doc, named, 'the root overwrote the document that was named');
    const withRootOnly = parseCli(['--root', ROOT]);
    assert.ok(!('error' in withRootOnly), 'the reading of the arguments failed');
    assert.equal(
      withRootOnly.doc,
      path.join(ROOT, 'docs', 'channel-pilot-package', 'channel-decision-pack.md'),
      'the document of the tree is not the default',
    );
  });

  await t.test('the source of the guard names the document of the pack', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    assert.ok(
      source.includes('docs/channel-pilot-package/channel-decision-pack.md'),
      'the source of the guard does not name the document of the pack',
    );
  });

  await t.test('the exit code of the tool is the contract', () => {
    assert.equal(runTool(['--root', ROOT]), 0, 'the tool did not accept the pack of the tree');
    const missing = path.join(os.tmpdir(), 'wasl-channel-decision-pack-missing.md');
    assert.equal(runTool(['--doc', missing]), 2, 'the tool did not refuse a missing document');
  });

  await t.test('the tree is never written', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, 'the document of the tree changed');
  });
});
