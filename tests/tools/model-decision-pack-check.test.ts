// ============================================================
// WASL AI — wave 14 (w14-e2) — the test of the guard of the pack of the model
// ------------------------------------------------------------
// WHAT THIS TEST PROVES
//   (1) the two directions of the guard: the document that is delivered
//       passes with no defect, and every mutation that breaks one of
//       the rules is reported (a section that was dropped, an option
//       that was dropped, a signed limit that was reworded, a filled
//       blank of the owner, a number without a source, a number
//       without a date, a number in the prose without a source, a
//       recommendation written in the document, a name of a model
//       written in the document, a citation that moved away, and a
//       document that does not name its guard),
//   (2) the exit code is the contract: 0 on the document of the tree,
//       and 2 when the document cannot be read,
//   (3) the source of the guard names the document of the tree,
//   (4) the tree is never written: the bytes of the document are the
//       same before and after the run.
// LOCAL FILES ONLY (no database, no server, no network).
// The test never writes a file: it mutates the TEXT in memory.
// usage: node --experimental-strip-types --test tests/tools/model-decision-pack-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { forbiddenNames, judge } from '../../tools/model-decision-pack-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'model-decision-pack-check.ts');
const DOCUMENT = path.join(ROOT, 'docs', 'model-pilot-package', 'model-decision-pack.md');

/** The text of the document that is delivered. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** The run of the tool and its exit code. */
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

test('w14-e2 — the guard of the pack of the model (the two directions)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('the document of the tree passes with no defect', () => {
    const report = judge(deliveredText(), DOCUMENT, ROOT);
    assert.equal(
      report.ok,
      true,
      'the document of the tree has a defect: ' + JSON.stringify(report.defects),
    );
    assert.equal(report.sections, 10, 'the document does not carry the ten sections');
    assert.equal(report.options, 3, 'the document does not carry the three options');
    assert.equal(report.limits, 2, 'the document does not carry the two signed limits');
    assert.equal(report.owner_fields, 6, 'the document does not carry the six blanks of the owner');
    assert.equal(report.owner_fields_empty, 6, 'a blank of the owner is not empty');
    assert.ok(report.numbers > 0, 'the table of the numbers is empty');
    assert.ok(report.citations > 0, 'the document carries no citation at all');
  });

  await t.test('a section that was dropped is reported', () => {
    const text = deliveredText().replace('## ٥. الخيارات الثلاثة ومقايضاتها', '## ٥. شيء آخر');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a document without a section');
    assert.ok(
      report.defects.some((defect) => defect.code === 'section_missing'),
      'the defect of the missing section was not reported',
    );
  });

  await t.test('an option that was dropped is reported', () => {
    const text = deliveredText().replace(/نموذج محلي/g, 'خيار آخر');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a document without an option');
    assert.ok(
      report.defects.some((defect) => defect.code === 'option_missing'),
      'the defect of the missing option was not reported',
    );
  });

  await t.test('a signed limit that was reworded is reported', () => {
    const text = deliveredText().replace(/الردود بشرية بلا أتمتة/g, 'الردود بشرية أحياناً');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a reworded signed limit');
    assert.ok(
      report.defects.some((defect) => defect.code === 'limit_missing'),
      'the defect of the reworded limit was not reported',
    );
  });

  await t.test('a filled blank of the owner is reported', () => {
    const text = deliveredText().replace(/`____`/g, '`☑ موافق`');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a filled blank of the owner');
    assert.ok(
      report.defects.some((defect) => defect.code === 'owner_field_filled'),
      'the defect of the filled blank was not reported',
    );
  });

  await t.test('a number of the table without a source is reported', () => {
    const text = deliveredText().replace(
      '| ٢ | ٥٢ من ٧٥ | نسبة الإنجاز المنشورة | نفس أمر القياس · ومصدره `docs/completion-board.json` | ٢٠٢٦-١٢-٠٦ |',
      '| ٢ | ٥٢ من ٧٥ | نسبة الإنجاز المنشورة | بلا مصدر | ٢٠٢٦-١٢-٠٦ |',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a source');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number_without_source'),
      'the defect of the missing source was not reported',
    );
  });

  await t.test('a number of the table without a date is reported', () => {
    const text = deliveredText().replace(
      '| ٢ | ٥٢ من ٧٥ | نسبة الإنجاز المنشورة | نفس أمر القياس · ومصدره `docs/completion-board.json` | ٢٠٢٦-١٢-٠٦ |',
      '| ٢ | ٥٢ من ٧٥ | نسبة الإنجاز المنشورة | نفس أمر القياس · ومصدره `docs/completion-board.json` | بلا تاريخ |',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a date');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number_without_date'),
      'the defect of the missing date was not reported',
    );
  });

  await t.test('a number in the prose without a source is reported', () => {
    const text = deliveredText() + '\n\nوهذا رقم بلا مصدر: ٤٢٤٢.\n\n';
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a number without a source in the prose');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number_without_source'),
      'the defect of the number without a source was not reported',
    );
  });

  await t.test('a recommendation written in the document is reported', () => {
    const report = judge(deliveredText() + '\n\nوهو **الأفضل** للتجربة.\n', DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a recommendation');
    assert.ok(
      report.defects.some((defect) => defect.code === 'recommendation_written'),
      'the defect of the recommendation was not reported',
    );
  });

  await t.test('a name of a model written in the document is reported', () => {
    const names = forbiddenNames(ROOT);
    assert.ok(names.length > 0, 'the tree carries no list of the names that may not be written');
    const name = names[0] as string;
    const report = judge(deliveredText() + '\n\nوالنموذج المستخدم هو ' + name + '.\n', DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a document that names a model');
    assert.ok(
      report.defects.some((defect) => defect.code === 'model_name_written'),
      'the defect of the name of the model was not reported',
    );
  });

  await t.test('a citation that moved away is reported', () => {
    const text = deliveredText().replace(
      '`docs/pilot-scope/pilot-scope-document.md:115`',
      '`docs/pilot-scope/pilot-scope-document.md:99999`',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a citation that does not resolve');
    assert.ok(
      report.defects.some((defect) => defect.code === 'citation_stale'),
      'the defect of the stale citation was not reported',
    );
  });

  await t.test('a document that does not name its guard is reported', () => {
    // ⭐⭐ The replacement names a REAL tool that is not this guard ⇒ so the
// ⭐⭐ document no longer names its own guard ⇒ and the invariant of the
// ⭐⭐ suite (every tool a test names exists on the disk) stays true.
    const text = deliveredText().replace(/tools\/model-decision-pack-check\.ts/g, 'tools/hosting-shortlist-check.ts');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'the guard accepted a document that does not name it');
    assert.ok(
      report.defects.some((defect) => defect.code === 'guard_not_named'),
      'the defect of the missing name of the guard was not reported',
    );
  });

  await t.test('the source of the guard names the document of the tree', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    assert.ok(
      source.includes('docs/model-pilot-package/model-decision-pack.md'),
      'the source of the guard does not name the document of the tree',
    );
  });

  await t.test('the exit code of the tool is the contract', () => {
    assert.equal(runTool(['--root', ROOT]), 0, 'the tool did not accept the document of the tree');
    const missing = path.join(os.tmpdir(), 'wasl-model-missing-pack.md');
    assert.equal(runTool(['--doc', missing]), 2, 'the tool did not refuse a missing document');
  });

  await t.test('the tool exits with 1 on a document that has a defect', () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-model-pack-'));
    try {
      const copy = path.join(scratch, 'model-decision-pack.md');
      fs.writeFileSync(copy, deliveredText().replace('`____`', '`☑ موافق`'), 'utf8');
      assert.equal(
        runTool(['--doc', copy, '--root', ROOT]),
        1,
        'the tool did not fail on a document that has a defect',
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('the tree is never written', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, 'the document of the tree changed');
  });
});
