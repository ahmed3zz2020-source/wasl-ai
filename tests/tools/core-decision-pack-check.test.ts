// ============================================================
// WASL AI — الموجة ١٤ (w14-e5) — اختبار حارس حزمة قرار النواة
// ------------------------------------------------------------
// اللي بييثبته هذا الاختبار:
//   ① اتجاهين الحارس: الوثيقة المسلَّمة بتعدّي من غير عيب،
//      وكل تعديل بيكسّر قاعدة من قواعدها بيتبلّغ بالاسم
//      (خانة مملوءة · قسم ناقص · بند ناقص · خيار ناقص ·
//      توصية ناقصة · استشهاد متزحلق · استشهاد لملف مش موجود ·
//      خانة مش معلنة)،
//   ② كل بند له خانات مستقلة: خانة بند ملؤها ما بتأثرش
//      على خانة البند التاني،
//   ③ رمز الخروج هو العقد: صفر على وثيقة الشجرة، وواحد على
//      وثيقة معطوبة، وواحد على وثيقة ناقصة، واتنين على نداء غلط،
//   ④ الشجرة ما بتتكتبش: بايتات الوثيقة زي ما هي قبل وبعد.
// ⛔ ملفات محلية بس: بلا شبكة، وبلا قاعدة بيانات، وبلا خادم.
// ⛔ الاختبار ما بيكتبش أي ملف جوه المستودع: التعديل بيتم
//    في الذاكرة، والملف الوحيد اللي بيتكتب في مجلد مؤقت
//    بره المستودع بيتشال في النهاية.
// التشغيل: node --experimental-strip-types --test tests/tools/core-decision-pack-check.test.ts
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { judge } from '../../tools/core-decision-pack-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.resolve(ROOT, 'tools', 'core-decision-pack-check.ts');
const DOCUMENT = path.resolve(ROOT, 'docs', 'core-pilot-package', 'core-decision-pack.md');
const WORKSPACE = path.resolve(ROOT, '..');
/** مجلد الفحص المؤقت — بره المستودع وبتتشال في النهاية. */
const SCRATCH = path.join(WORKSPACE, '.wasl-core-pack-probe');

/** النص اللي اتسلّم. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** تعديل داخل بلوك بند واحد بس — عشان كل بند يبقى مستقل. */
function replaceInItem(text: string, id: string, from: string, to: string): string {
  const start = text.indexOf(`CORE-ITEM:BEGIN ${id}`);
  const end = text.indexOf(`CORE-ITEM:END ${id}`);
  assert.ok(start !== -1 && end !== -1, 'الوثيقة مفيهاش بلوك للبند ده');
  const block = text.slice(start, end);
  assert.ok(block.includes(from), 'البلوك مفيهاش النص المتوقع');
  return text.slice(0, start) + block.replace(from, to) + text.slice(end);
}

/** يستبدل نص بلوك التوصية بتاع بند واحد. */
function replaceRecommendation(text: string, id: string, body: string): string {
  const begin = `<!-- RECOMMENDATION:BEGIN ${id} -->`;
  const end = `<!-- RECOMMENDATION:END ${id} -->`;
  const start = text.indexOf(begin);
  const stop = text.indexOf(end);
  assert.ok(start !== -1 && stop !== -1, 'الوثيقة مفيهاش بلوك توصية للبند ده');
  return text.slice(0, start + begin.length) + body + text.slice(stop);
}

/** تشغيل الأداة ورمز الخروج بتاعها. */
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

test('w14-e5 — حارس حزمة قرار النواة (الاتجاهين)', async (t) => {
  const before = crypto.createHash('sha256').update(deliveredText()).digest('hex');

  await t.test('الوثيقة المسلَّمة بتعدّي من غير عيب', () => {
    const report = judge(deliveredText(), DOCUMENT, ROOT);
    assert.equal(
      report.ok,
      true,
      `الوثيقة فيها عيب: ${JSON.stringify(report.defects)}`,
    );
    assert.equal(report.items, 2, 'الوثيقة فيها بندين');
    assert.equal(report.fields, 14, 'الوثيقة فيها ١٤ خانة للمالك');
    assert.ok(report.citations > 0, 'الوثيقة مفيهاش استشهاد واحد');
  });

  await t.test('خانة مملوءة للمالك بتتبعت', () => {
    const text = replaceInItem(
      deliveredText(),
      'pf-34',
      '| ١ | القرار في هذا البند | `____` |',
      '| ١ | القرار في هذا البند | `موافق` |',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل خانة مملوءة');
    const defect = report.defects.find((entry) => entry.code === 'owner-field-filled');
    assert.ok(defect, 'العيب بتاع الخانة المملوءة ماتبلّغش');
    assert.ok(
      defect.subject.startsWith('pf-34'),
      `العيب ده بيخص بند تاني: ${defect.subject}`,
    );
  });

  await t.test('خانة بند تاني ليها استقلال عن بند تاني', () => {
    const text = replaceInItem(
      deliveredText(),
      'pf-35',
      '| ٦ | التوقيع | `____` |',
      '| ٦ | التوقيع | `موقّع` |',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل خانة مملوءة في البند التاني');
    const defect = report.defects.find((entry) => entry.code === 'owner-field-filled');
    assert.ok(defect, 'العيب بتاع الخانة المملوءة ماتبلّغش');
    assert.ok(
      defect.subject.startsWith('pf-35'),
      `العيب ده بيخص بند تاني: ${defect.subject}`,
    );
    assert.equal(
      report.defects.filter((entry) => entry.code === 'owner-field-filled').length,
      1,
      'عدد الخانات المملوءة لازم يكون واحد',
    );
  });

  await t.test('قسم ناقص بيتبلّغ', () => {
    const text = deliveredText().replace(
      '## القسم ٦: الأرقام ومصادرها',
      '## القسم ٦: أرقام ومصادرها',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل قسم ناقص');
    assert.ok(
      report.defects.some((entry) => entry.code === 'section-missing'),
      'العيب بتاع القسم الناقص ماتبلّغش',
    );
  });

  await t.test('بلوك بند ناقص بيتبلّغ', () => {
    const text = deliveredText()
      .replace('<!-- CORE-ITEM:BEGIN pf-35 -->', '')
      .replace('<!-- CORE-ITEM:END pf-35 -->', '');
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل بند ناقص');
    assert.ok(
      report.defects.some((entry) => entry.code === 'item-missing'),
      'العيب بتاع البند الناقص ماتبلّغش',
    );
  });

  await t.test('خيار ناقص بيتبلّغ', () => {
    const text = replaceInItem(
      deliveredText(),
      'pf-34',
      '**الخيار (ج): فتح عام للنواة**',
      '**فرع بلا رقم**',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل خيار ناقص');
    assert.ok(
      report.defects.some((entry) => entry.code === 'option-missing'),
      'العيب بتاع الخيار الناقص ماتبلّغش',
    );
  });

  await t.test('توصية بلا عنوان بتتبعت', () => {
    const text = replaceRecommendation(
      deliveredText(),
      'pf-35',
      '\n\n### ملاحظة\n\n- لا يوجد في هذا البند غير الملاحظة.\n\n',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل توصية بلا عنوان');
    assert.ok(
      report.defects.some((entry) => entry.code === 'recommendation-unlabelled'),
      'العيب بتاع التوصية بلا عنوان ماتبلّغش',
    );
  });

  await t.test('توصية ما بتسمّيش خيار بتتبعت', () => {
    const text = replaceRecommendation(
      deliveredText(),
      'pf-34',
      '\n\n### التوصية (توصية لا قرار)\n\n- **التوصية: بلا خيار.**\n\n',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل توصية بلا خيار');
    assert.ok(
      report.defects.some((entry) => entry.code === 'recommendation-without-option'),
      'العيب بتاع التوصية بلا خيار ماتبلّغش',
    );
  });

  await t.test('بلوك التوصية الناقص بيتبلّغ', () => {
    const text = replaceInItem(
      deliveredText(),
      'pf-34',
      '<!-- RECOMMENDATION:BEGIN pf-34 -->',
      '<!-- ملاحظة بدل التوصية -->',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل بلوك توصية ناقص');
    assert.ok(
      report.defects.some((entry) => entry.code === 'recommendation-missing'),
      'العيب بتاع بلوك التوصية الناقص ماتبلّغش',
    );
  });

  await t.test('استشهاد متزحلق (سطر بره آخر الملف) بيتبلّغ', () => {
    const text = deliveredText().replace(
      '`tests/core-integrity.test.ts:41`',
      '`tests/core-integrity.test.ts:99999`',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل استشهاد متزحلق');
    assert.ok(
      report.defects.some((entry) => entry.code === 'citation-stale'),
      'العيب بتاع الاستشهاد المتزحلق ماتبلّغش',
    );
  });

  await t.test('استشهاد لملف مش موجود بيتبلّغ', () => {
    const text = deliveredText().replace(
      '`src/core/capability.ts:55`',
      '`src/core/not-a-file.ts:55`',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل استشهاد لملف ناقص');
    assert.ok(
      report.defects.some((entry) => entry.code === 'citation-missing'),
      'العيب بتاع الاستشهاد الناقص ماتبلّغش',
    );
  });

  await t.test('خانة مش معلنة في جدول المالك بتتبعت', () => {
    const text = replaceInItem(
      deliveredText(),
      'pf-34',
      '| ٧ | ملاحظات | `____` |',
      '| ٧ | ملاحظات | `____` |\n| ٨ | خانة زائدة | `____` |',
    );
    const report = judge(text, DOCUMENT, ROOT);
    assert.equal(report.ok, false, 'الحارس قبل خانة مش معلنة');
    assert.ok(
      report.defects.some((entry) => entry.code === 'owner-field-unexpected'),
      'العيب بتاع الخانة الزيادة ماتبلّغش',
    );
  });

  await t.test('رمز الخروج هو العقد', () => {
    assert.equal(
      runTool(['--doc', DOCUMENT]),
      0,
      'الأداة ما قبلتش وثيقة الشجرة',
    );
    assert.equal(
      runTool(['--doc', path.join(SCRATCH, 'missing-pack.md')]),
      1,
      'الأداة ما رفضتش وثيقة ناقصة',
    );
    assert.equal(
      runTool(['--wrong-argument']),
      2,
      'الأداة ما رفضتش نداء غلط',
    );
  });

  await t.test('وثيقة معطوبة على القرص بتخرج بالرمز واحد', () => {
    const broken = replaceInItem(
      deliveredText(),
      'pf-34',
      '| ٢ | الخيار المختار | `____` |',
      '| ٢ | الخيار المختار | `الخيار (ج)` |',
    );
    fs.rmSync(SCRATCH, { recursive: true, force: true });
    fs.mkdirSync(SCRATCH, { recursive: true });
    try {
      const file = path.join(SCRATCH, 'core-decision-pack.md');
      fs.writeFileSync(file, broken, 'utf8');
      assert.equal(
        runTool(['--doc', file, '--root', ROOT]),
        1,
        'الأداة ما خرجتش بالرمز واحد على وثيقة معطوبة',
      );
    } finally {
      fs.rmSync(SCRATCH, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
    }
  });

  await t.test('الشجرة ما بتتكتبش', () => {
    const after = crypto.createHash('sha256').update(deliveredText()).digest('hex');
    assert.equal(after, before, 'الوثيقة في الشجرة اتغيرت');
    assert.equal(fs.existsSync(SCRATCH), false, 'فاضل مجلد فحص على القرص');
  });
});
