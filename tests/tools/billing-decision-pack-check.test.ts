// ============================================================
// WASL AI — الموجة ١٤ (w14-E4) — اختبار حارس حزمة قرار الفوترة
// ------------------------------------------------------------
// ما الذي يثبته هذا الاختبار:
//   ① اتجاها الحارس: الوثيقة المسلَّمة تمرّ بلا عيب، وكل تعديل
//      يكسر قاعدةً يُبلَّغ عنه (خانة مالك مملوءة، رقم بلا مصدر، رقم
//      بلا تاريخ، ترجيح مكتوب، قسم ناقص، عمود ناقص، مسار غير موجود
//      على القرص، بند بلا سطر دليل، ومصدر الحارس بلا مسار الوثيقة)،
//   ② رمز الخروج هو العقد: صفر على وثيقة الشجرة، وواحد على وثيقة
//      معطوبة، واثنان على وثيقة لا تُقرأ،
//   ③ الشجرة لا تُكتب: بايتات الوثيقة قبل التشغيل وبعده واحد.
//
// ⛔ ملفات محلية فقط: بلا قاعدة بيانات ولا خادم ولا شبكة.
// ⛔ الاختبار لا يكتب أي ملف خارج مساحة الشجرة.
// الاستعمال: node --experimental-strip-types --test tests/tools/billing-decision-pack-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  DOC_RELATIVE,
  judge,
  readOwnSource,
} from '../../tools/billing-decision-pack-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'billing-decision-pack-check.ts');
const DOCUMENT = path.join(ROOT, ...DOC_RELATIVE.split('/'));

/** مجلد الخربشة — داخل الشجرة ويُحذف في نهاية الاختبار. */
const SCRATCH = path.join(ROOT, '.local', 'billing-pack-scratch');

/** نص الوثيقة المسلَّمة. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** نص الوثيقة بعد تعديل واحد. */
function mutated(replace: (text: string) => string): string {
  return replace(deliveredText());
}

/** تشغيل الأداة وإرجاع رمز الخروج. */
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

test('w14-E4 — حارس حزمة قرار الفوترة (الاتجاهان)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('الوثيقة في الشجرة تمرّ بلا عيب', () => {
    const report = judge(deliveredText(), DOCUMENT, { root: ROOT });
    assert.equal(
      report.ok,
      true,
      `الوثيقة فيها عيب: ${JSON.stringify(report.defects, null, 2)}`,
    );
    assert.equal(report.blocks, 8, 'الكتل المقروءة ثمانٍ');
    assert.ok(report.numbers >= 19, 'جدول الأرقام ناقص');
  });

  await t.test('خانة مالك مملوءة في جدول الخيارات تُبلَّغ', () => {
    const text = mutated((value) => value.replace('| `____` |', '| `موقّع` |'));
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل خانة مالك مملوءة');
    assert.ok(
      report.defects.some((defect) => defect.code === 'owner-cells'),
      'عيب خانة المالك لم يُبلَّغ',
    );
  });

  await t.test('خانة مالك مملوءة في جدول التوقيع تُبلَّغ', () => {
    const text = mutated((value) => value.replace('| `____` | `____` | `____` |', '| `موقّع` | `____` | `____` |'));
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل خانة توقيع مملوءة');
    assert.ok(
      report.defects.some((defect) => defect.code === 'owner-cells'),
      'عيب خانة التوقيع لم يُبلَّغ',
    );
  });

  await t.test('رقم بلا مصدر في صفّه يُبلَّغ', () => {
    const text = mutated((value) =>
      value.replace(
        '| عدد ملفات الهجرات | `9` | `ls server/db/migrations/*.sql` | `2026-12-06` |',
        '| عدد ملفات الهجرات | `9` |  | `2026-12-06` |',
      ),
    );
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل رقماً بلا مصدر');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number-without-source'),
      'عيب غياب المصدر لم يُبلَّغ',
    );
  });

  await t.test('رقم بلا تاريخ في صفّه يُبلَّغ', () => {
    const text = mutated((value) =>
      value.replace(
        '| عدد ملفات الهجرات | `9` | `ls server/db/migrations/*.sql` | `2026-12-06` |',
        '| عدد ملفات الهجرات | `9` | `ls server/db/migrations/*.sql` |  |',
      ),
    );
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل رقماً بلا تاريخ');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number-without-date'),
      'عيب غياب التاريخ لم يُبلَّغ',
    );
  });

  await t.test('تاريخ غير تاريخ يُبلَّغ', () => {
    const text = mutated((value) =>
      value.replace(
        '| عدد ملفات الهجرات | `9` | `ls server/db/migrations/*.sql` | `2026-12-06` |',
        '| عدد ملفات الهجرات | `9` | `ls server/db/migrations/*.sql` | `أمس` |',
      ),
    );
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل تاريخ غير تاريخ');
    assert.ok(
      report.defects.some((defect) => defect.code === 'number-without-date'),
      'عيب التاريخ غير التاريخ لم يُبلَّغ',
    );
  });

  await t.test('ترجيح مكتوب في الوثيقة يُبلَّغ', () => {
    const report = judge(`${deliveredText()}\n\nوهو **الأفضل** للتجربة.\n`, DOCUMENT, {
      root: ROOT,
    });
    assert.equal(report.ok, false, 'الحارس قبل ترجيحاً مكتوباً');
    assert.ok(
      report.defects.some((defect) => defect.code === 'recommendation-written'),
      'عيب الترجيح المكتوب لم يُبلَّغ',
    );
  });

  await t.test('قسم ناقص يُبلَّغ', () => {
    const text = mutated((value) => value.replaceAll('ما الذي لن يعمل اليوم', 'ما لا يعمل'));
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل وثيقة ناقصة قسم');
    assert.ok(
      report.defects.some((defect) => defect.code === 'structure'),
      'عيب النقص في البنية لم يُبلَّغ',
    );
  });

  await t.test('عمود ناقص في جدول الخيارات يُبلَّغ', () => {
    const text = mutated((value) =>
      value.replace(
        '| # | الخيار | ما يضيفه | ما يكلّفه | ما يعطّله في المستودع اليوم | خانة المالك |',
        '| # | الخيار | ما يضيفه | ما يكلّفه | ما يعطّله في المستودع اليوم |',
      ),
    );
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل جدول ناقص عمود');
    assert.ok(
      report.defects.some((defect) => defect.code === 'structure'),
      'عيب العمود الناقص لم يُبلَّغ',
    );
  });

  await t.test('مسار مذكور وملفه غير موجود يُبلَّغ', () => {
    const text = mutated((value) =>
      value.replace('docs/completion-board.json:578', 'docs/board-that-does-not-exist.json:578'),
    );
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل مسار غير موجود');
    assert.ok(
      report.defects.some((defect) => defect.code === 'path-missing'),
      'عيب المسار الناقص لم يُبلَّغ',
    );
  });

  await t.test('بند بلا سطر دليل يُبلَّغ', () => {
    const text = mutated((value) => value.replaceAll('docs/wave14/PLAN.md:41', 'docs/wave14/PLAN.md'));
    const report = judge(text, DOCUMENT, { root: ROOT });
    assert.equal(report.ok, false, 'الحارس قبل بند بلا سطر');
    assert.ok(
      report.defects.some((defect) => defect.code === 'evidence-missing'),
      'عيب غياب سطر الدليل لم يُبلَّغ',
    );
  });

  await t.test('مصدر الحارس بلا مسار الوثيقة يُبلَّغ', () => {
    const report = judge(deliveredText(), DOCUMENT, {
      root: ROOT,
      sourceText: 'export const NOTHING = 1;\n',
    });
    assert.equal(report.ok, false, 'الحارس قبل مصدر لا يذكر مسار الوثيقة');
    assert.ok(
      report.defects.some((defect) => defect.code === 'doc-path'),
      'عيب غياب مسار الوثيقة من المصدر لم يُبلَّغ',
    );
  });

  await t.test('مصدر الحارس يذكر مسار الوثيقة صراحةً', () => {
    const source = readOwnSource();
    assert.ok(source !== null, 'مصدر الحارس لم يُقرأ');
    assert.ok(
      (source as string).includes(DOC_RELATIVE),
      'مصدر الحارس لا يذكر مسار الوثيقة',
    );
  });

  await t.test('رمز الخروج هو العقد', () => {
    assert.equal(runTool(['--root', ROOT]), 0, 'الأداة لم تقبل وثيقة الشجرة');
    const missing = path.join(ROOT, 'docs', 'billing-pilot-package', 'no-such-pack.md');
    assert.equal(runTool(['--doc', missing]), 2, 'الأداة لم ترفض وثيقة لا تُقرأ');
    fs.mkdirSync(SCRATCH, { recursive: true });
    const broken = path.join(SCRATCH, 'broken-pack.md');
    try {
      fs.writeFileSync(broken, deliveredText().replace('| `____` |', '| `موقّع` |'), 'utf8');
      assert.equal(runTool(['--doc', broken]), 1, 'الأداة لم ترفض وثيقة معطوبة');
    } finally {
      fs.rmSync(SCRATCH, { recursive: true, force: true });
    }
  });

  await t.test('الشجرة لا تُكتب', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, 'الوثيقة في الشجرة تغيّرت');
  });
});
