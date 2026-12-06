// ============================================================
// WASL AI — wave 11 / w11-4 — the tests of the check of the brief
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The brief of the lawyer is a FORM: it carries four questions
//   that the lawyer answers in writing, and four fields that the
//   owner signs. ⭐⭐ A form that we filled ourselves is not a form
//   any more, and a form that lost one of its questions asks the
//   wrong question ⇒ so this file proves that the check has
//   TEETH in both directions:
//     ① the brief of the repository PASSES the check (no alarm);
//     ② a question that was reworded IS reported;
//     ③ an empty field that was filled IS reported;
//     ④ a sentence that attributes an opinion IS reported;
//     ⑤ an answer box that was filled IS reported;
//     ⑥ the command exits with 0, with 1, and with 2.
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ Every fixture lives in a scratch directory of the temporary
//   ⭐ directory, and the scratch is removed at the end.
// ⛔ This file NEVER writes inside the tree of the repository.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ANSWER_BOXES,
  ANSWER_LABEL,
  BLANK_FIELDS,
  DOC_RELATIVE,
  QUESTIONS,
  cellsOf,
  checkBrief,
  plain,
} from '../../tools/lawyer-brief-check.ts';

/** ⭐ The folder of this file. */
const HERE = import.meta.dirname;

/** ⭐ The tool under test. */
const TOOL = path.join(HERE, '..', '..', 'tools', 'lawyer-brief-check.ts');

/** ⭐⭐⭐ THE ROOT OF THE TREE — THE FOLDER THAT HOLDS THE BRIEF.
 *
 *  ⭐⭐ WHY THE BRIEF AND NOT THE `package.json`: the file must run
 *    in the tree of the repository AND in the folder of the delivery
 *    ⇒ and the delivery folder is a neighbour of the repository,
 *    not a child of it ⇒ so the walk goes UP from this file and
 *    stops at the first folder that holds the brief.
 */
function findRoot(start: string): string | null {
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(current, ...DOC_RELATIVE))) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

const ROOT = findRoot(HERE);

/** ⭐ The text of the brief of the repository (or of the delivery). */
function readBrief(): string {
  assert.ok(ROOT, 'the folder that holds the brief of the lawyer was not found');
  return fs.readFileSync(path.join(ROOT, ...DOC_RELATIVE), 'utf8');
}

/** ⭐⭐⭐ THE FIXTURES — EVERY MUTATION OF THE FORM.
 *
 *  ⭐⭐ WHY THE CELLS ARE REBUILT AND NOT THE TEXT: the mutation
 *    must change the VALUE of a cell and nothing else ⇒ and the
 *    label that carries the field is the only anchor that the tool
 *    itself uses.
 */
function fillCell(text: string, label: string, value: string): string {
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const cells = cellsOf(lines[index] ?? '');
    const at = cells.findIndex((cell) => plain(cell) === label);
    if (at < 0) continue;
    const next = [...cells];
    next[at + 1] = value;
    lines[index] = `| ${next.join(' | ')} |`;
    return lines.join('\n');
  }
  throw new Error(`the label "${label}" was not found in the brief`);
}

/** ⭐ The kinds of the violations that the check reports. */
function kinds(text: string): string[] {
  return checkBrief(text, 'fixture.md').violations.map((violation) => violation.kind);
}

/** ⭐ Runs the command of the tool on a file and gives its exit code. */
function runTool(doc: string): number {
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', TOOL, '--doc', doc],
    { encoding: 'utf8' },
  );
  return result.status ?? -1;
}

// ------------------------------------------------------------ the tests

test('W11-4) the check of the brief of the lawyer', async (t) => {
  await t.test('⭐⭐⭐ ① the brief of the repository passes the check', () => {
    const report = checkBrief(readBrief(), 'lawyer-brief.md');
    assert.deepEqual(
      report.violations.map((violation) => violation.kind),
      [],
      'the delivered brief must have no violation',
    );
    assert.equal(report.questionsPresent, QUESTIONS.length);
    assert.equal(report.fieldsBlank, BLANK_FIELDS.length);
    assert.equal(report.answerBoxesBlank, ANSWER_BOXES);
  });

  await t.test('⭐⭐⭐ ② a question that was reworded is reported', () => {
    const text = readBrief();
    const question = QUESTIONS[0]!;
    const broken = text.replace(question.text, 'هل WASL متحكّم أم معالِج؟');
    assert.notEqual(broken, text, 'the question was not found in the brief');
    const kindsFound = kinds(broken);
    assert.ok(
      kindsFound.includes('question-missing'),
      `the reworded question was not reported: ${kindsFound.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ③ a question that was written twice is reported', () => {
    const text = readBrief();
    const question = QUESTIONS[2]!;
    const broken = `${text}\n\n${question.text}\n`;
    assert.ok(
      kinds(broken).includes('question-repeated'),
      'the repeated question was not reported',
    );
  });

  await t.test('⭐⭐⭐ ④ an empty field that was filled is reported', () => {
    const text = readBrief();
    const field = BLANK_FIELDS[0]!;
    const broken = fillCell(text, field.label, 'مكتب المحاميين');
    const kindsFound = kinds(broken);
    assert.ok(
      kindsFound.includes('field-filled'),
      `the filled field was not reported: ${kindsFound.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ⑤ a field that was filled with a partial value is reported', () => {
    const text = readBrief();
    const field = BLANK_FIELDS[3]!;
    const broken = fillCell(text, field.label, '«قرار المالك» · موافق');
    assert.ok(
      kinds(broken).includes('field-filled'),
      'the field that carries a value beside its marker was not reported',
    );
  });

  await t.test('⭐⭐⭐ ⑥ a sentence that attributes an opinion is reported', () => {
    const text = readBrief();
    const broken = `${text}\n\nنجد أن WASL معالِج لبيانات مستأجريه.\n`;
    const kindsFound = kinds(broken);
    assert.ok(
      kindsFound.includes('opinion-attributed'),
      `the opinion was not reported: ${kindsFound.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ⑦ an answer box that was filled is reported', () => {
    const text = readBrief();
    const broken = fillCell(text, ANSWER_LABEL, 'الجواب: معالِج.');
    const kindsFound = kinds(broken);
    assert.ok(
      kindsFound.includes('answer-filled'),
      `the filled answer box was not reported: ${kindsFound.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ⑧ a brief without a question is reported', () => {
    const text = readBrief();
    const broken = text.replace(QUESTIONS[1]!.text, 'سؤال آخر');
    assert.ok(
      kinds(broken).includes('question-missing'),
      'the brief that lost a question was not reported',
    );
  });

  await t.test('⭐⭐⭐ ⑨ the command exits with 0, with 1, and with 2', () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-lawyer-brief-'));
    try {
      const sound = path.join(scratch, 'sound.md');
      fs.writeFileSync(sound, readBrief(), 'utf8');
      assert.equal(runTool(sound), 0, 'the sound brief must exit with 0');

      const broken = path.join(scratch, 'broken.md');
      fs.writeFileSync(broken, fillCell(readBrief(), 'اسم المحامي', 'مكتب'), 'utf8');
      assert.equal(runTool(broken), 1, 'the broken brief must exit with 1');

      const missing = path.join(scratch, 'missing.md');
      assert.equal(runTool(missing), 2, 'a brief that cannot be read must exit with 2');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑩ the scratch of the fixtures leaves nothing behind', () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-lawyer-brief-'));
    try {
      const fixture = path.join(scratch, 'fixture.md');
      fs.writeFileSync(fixture, readBrief(), 'utf8');
      assert.ok(fs.existsSync(fixture), 'the fixture was not written');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
    assert.equal(fs.existsSync(scratch), false, 'the scratch was not removed');
  });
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
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'lawyer-brief-check.ts'), ['--doc', path.join(W14C_REPO, 'docs', 'legal-pilot-package', 'lawyer-brief.md')]);
    const through = w14cRun(path.join(link, 'tools', 'lawyer-brief-check.ts'), ['--doc', path.join(link, 'docs', 'legal-pilot-package', 'lawyer-brief.md')]);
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
