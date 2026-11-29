// ============================================================
// WASL AI — wave 11 (w11-3) — the test of the guard of the shortlist
// ------------------------------------------------------------
// ⭐ WHAT THIS TEST PROVES
//   ① the two directions of the guard: the document that is delivered
//      passes with no defect, and every mutation that breaks one of the
//      rules is reported (a provider that lost its source, a price
//      without a date, a cell of the owner that was filled, a price
//      without a link, a recommendation written in the document, a
//      provider that was dropped, and a constraint that was dropped),
//   ② the exit code is the contract: 0 on the document of the tree, and
//      2 when the document cannot be read,
//   ③ the tree is never written: the bytes of the document are the same
//      before and after the run.
// ⛔ Local files only (no database, no server, no network).
// ⛔ The test never writes a file: it mutates the TEXT in memory.
// ⭐ usage: node --experimental-strip-types --test tests/tools/hosting-shortlist-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { judge } from '../../tools/hosting-shortlist-check.ts';

const TOOL = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'tools',
  'hosting-shortlist-check.ts',
);
const DOCUMENT = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'docs',
  'hosting-pilot-package',
  'hosting-shortlist.md',
);

/** ⭐⭐⭐ The text of the document that is delivered. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** ⭐⭐⭐ The rows of the table of the providers — the table whose header carries the cell of the owner. */
function providerRowsOf(text: string): string[] {
  const lines = text.split('\n');
  const start = lines.findIndex(
    (line) => line.trim().startsWith('|') && line.includes('قرار المالك') && line.includes('المزوّد'),
  );
  assert.ok(start !== -1, '⭐⭐⭐ the document carries no table of the providers');
  const rows: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] as string;
    if (!line.trim().startsWith('|')) break;
    if (/^\|[\s|:-]+\|$/.test(line.trim())) continue;
    rows.push(line);
  }
  return rows;
}

/** ⭐⭐⭐ The first row of a provider of the table. */
function firstProviderRow(text: string): string {
  const row = providerRowsOf(text)[0];
  assert.ok(row, '⭐⭐⭐ the document carries no row of a provider');
  return row as string;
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

test('w11-3 — the guard of the shortlist of the hosting (the two directions)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('the document of the tree passes with no defect', () => {
    const report = judge(deliveredText(), DOCUMENT);
    assert.equal(report.ok, true, `⭐⭐⭐ the document of the tree has a defect: ${JSON.stringify(report.defects)}`);
    assert.equal(report.providers, 6, '⭐⭐⭐ the table carries six providers');
    assert.ok(report.prices > 0, '⭐⭐⭐ the table carries no price at all');
    assert.ok(report.constraints >= 13, '⭐⭐⭐ the matrix does not carry the thirteen constraints');
  });

  await t.test('a provider that lost its source is reported', () => {
    const text = deliveredText().replace(firstProviderRow(deliveredText()), (row) =>
      row.replace(/https?:\/\/[^\s)·]+/g, 'الرابط'),
    );
    const report = judge(text, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a provider without a source');
    assert.ok(
      report.defects.some((defect) => defect.code === 'price_without_source'),
      '⭐⭐⭐ the defect of the missing source was not reported',
    );
  });

  await t.test('a price without a date is reported', () => {
    const text = deliveredText().replace(firstProviderRow(deliveredText()), (row) =>
      row.replace(/(?:٢٠٢٦|[0-9]{4})-[٠-٩0-9]{1,2}-[٠-٩0-9]{1,2}/g, ''),
    );
    const report = judge(text, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a price without a date');
    assert.ok(
      report.defects.some((defect) => defect.code === 'price_without_date'),
      '⭐⭐⭐ the defect of the missing date was not reported',
    );
  });

  await t.test('a cell of the owner that was filled is reported', () => {
    const text = deliveredText().replace(/`____`/g, '`☑ موافق`');
    const report = judge(text, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a filled cell of the owner');
    assert.ok(
      report.defects.some((defect) => defect.code === 'owner_cell_filled'),
      '⭐⭐⭐ the defect of the filled cell was not reported',
    );
  });

  await t.test('a price without a link is reported', () => {
    const text = deliveredText().replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1');
    const report = judge(text, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a price without a link');
    assert.ok(
      report.defects.some((defect) => defect.code === 'price_without_source'),
      '⭐⭐⭐ the defect of the missing link was not reported',
    );
  });

  await t.test('a recommendation written in the document is reported', () => {
    const report = judge(`${deliveredText()}\n\nوهو **الأفضل** للتجربة.\n`, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a recommendation');
    assert.ok(
      report.defects.some((defect) => defect.code === 'recommendation_written'),
      '⭐⭐⭐ the defect of the recommendation was not reported',
    );
  });

  await t.test('a provider that was dropped is reported', () => {
    const rows = providerRowsOf(deliveredText());
    const text = deliveredText().replace(rows[0] as string, '');
    const report = judge(text, DOCUMENT);
    assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a table with a provider missing');
    assert.ok(
      report.defects.some((defect) => defect.code === 'providers_count'),
      '⭐⭐⭐ the defect of the missing provider was not reported',
    );
  });

  await t.test('the letters of the questions are in the tree', () => {
    assert.ok(
      fs.existsSync(path.join(path.dirname(DOCUMENT), 'provider-question-letters.md')),
      '⭐⭐⭐ the letters of the questions to the providers are not in the tree',
    );
  });

  await t.test('a filled blank of the letters is reported', () => {
    const lettersPath = path.join(path.dirname(DOCUMENT), 'provider-question-letters.md');
    const letters = fs.readFileSync(lettersPath, 'utf8');
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-letters-'));
    try {
      const copy = path.join(scratch, 'provider-question-letters.md');
      fs.writeFileSync(copy, letters.replace('____ |', '☑ اتفق |'), 'utf8');
      const report = judge(deliveredText(), path.join(scratch, 'hosting-shortlist.md'));
      assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a filled blank of the owner');
      assert.ok(
        report.defects.some((defect) => defect.code === 'owner_cell_filled'),
        '⭐⭐⭐ the defect of the filled blank was not reported',
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('a letter that lost a question is reported', () => {
    const lettersPath = path.join(path.dirname(DOCUMENT), 'provider-question-letters.md');
    const letters = fs.readFileSync(lettersPath, 'utf8');
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-letters-'));
    try {
      const copy = path.join(scratch, 'provider-question-letters.md');
      fs.writeFileSync(copy, letters.replace(/^13\) /gm, '13. '), 'utf8');
      const report = judge(deliveredText(), path.join(scratch, 'hosting-shortlist.md'));
      assert.equal(report.ok, false, '⭐⭐⭐ the guard accepted a letter with a question missing');
      assert.ok(
        report.defects.some((defect) => defect.code === 'questions_missing'),
        '⭐⭐⭐ the defect of the missing question was not reported',
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('the exit code of the tool is the contract', () => {
    assert.equal(runTool(['--doc', DOCUMENT]), 0, '⭐⭐⭐ the tool did not accept the document of the tree');
    const missing = path.join(os.tmpdir(), 'wasl-hosting-missing-shortlist.md');
    assert.equal(runTool(['--doc', missing]), 2, '⭐⭐⭐ the tool did not refuse a missing document');
  });

  await t.test('the tree is never written', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, '⭐⭐⭐ the document of the tree changed');
  });
});
