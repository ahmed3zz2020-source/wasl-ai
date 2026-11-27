// ============================================================
// WASL AI — the guard of the shadow numbers
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ A SHADOW NUMBER IS CAUGHT: a document that publishes a
//      test total as the CURRENT one while the published total is
//      another number => the guard refuses it and prints the file,
//      the line and the number;
//   ② ⭐⭐⭐ THE HISTORY IS NOT FLAGGED: a number that belongs to a
//      dated round (a report of an old wave) stays legal => the guard
//      says OK on the same tree;
//   ③ ⭐⭐⭐ THE ARABIC-INDIC DIGITS ARE READ: the same shadow written
//      with the Arabic digits is caught as well;
//   ④ ⭐⭐⭐ THE SHADOW POINTER IS CAUGHT: a passage that publishes the
//      current numbers beside the log of ANOTHER round is refused.
// ⛔ Local files only (no database, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = join(REPO, 'tools', 'shadow_numbers_audit.py');

// ⭐⭐ The marker that the tool reads (the machine-readable truth).
const MARKER = /<!--\s*wasl:current-total\s+(\d+)\s*=\s*(\d+)\s+pass\s*\+\s*(\d+)\s+fail\s*\+\s*(\d+)\s+skipped\s*-->/;

/** ⭐⭐ The Arabic-Indic digits (the documents write the numbers this way). */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function toArabicDigits(value: number): string {
  return String(value)
    .split('')
    .map((digit) => ARABIC_DIGITS[Number(digit)])
    .join('');
}

// ============================================================
// the tree of the proof ⭐⭐ a miniature of the published repository
// ============================================================
const CURRENT_STATE = [
  '# ⭐ CURRENT-STATE — مصدر الحالة الأساسي لمشروع WASl AI',
  '',
  '<!-- wasl:current-partition 672 + 294 + 127 + 16 = 1109 -->',
  '',
  '## ٠.٠-هـ ⭐ الموجة الثانية (٢٦ نوفمبر ٢٠٢٦)',
  '',
  '<!-- wasl:current-total 1109 = 1108 pass + 0 fail + 1 skipped -->',
  '',
  '> **الاختبارات (مقيسة)**: **1109 اختباراً => 1108 ناجحاً - 0 فاشل - 1 متخطّى**',
  '> **السجل**: **`logs/2026-11-26-wave2-npm-test.log`** => **والـSHA المقيس: `e9385cb11f15148d63e3fc89f420c3b7ff5a3dd5`**.',
  '',
].join('\n');

const STATUS = [
  '# حالة المشروع — WASl AI',
  '',
  '> ⓘ **هذا الملف عرض مشتق** من [`CURRENT-STATE.md`](CURRENT-STATE.md) — ⭐ **المصدر الأساسي للحالة**.',
  '',
  '## المرحلة: **٠ — التأسيس** ✅ · ⭐⭐ **آخر ردّ مُنفَّذ = #61 (٢٦ نوفمبر ٢٠٢٦ · جولة D-085)** · ⭐ **الاختبارات 1109 ⇒ 1108 ناجح · 0 فاشل · 1 متخطّى** · ⭐ **والحالة الحيّة الكاملة = [`CURRENT-STATE.md`](CURRENT-STATE.md) (المصدر الأساسي)**',
  '',
].join('\n');

const REQUEST = [
  '# ⭐⭐ طلب المالك — موجة الجاهزية (ردّ #٦١ · ٢٦ نوفمبر ٢٠٢٦)',
  '',
  '<!-- wasl:current-total 1109 = 1108 pass + 0 fail + 1 skipped -->',
  '',
  '> ⭐ **الاختبارات**: ⭐ **1109 اختباراً ⇒ 1108 ناجحاً · 0 فاشل · 1 متخطّى** · ⭐ **والقسم 672 + 294 + 127 + 16 = 1109**',
  '> ⭐ **والسجل**: ⭐ **`logs/2026-11-26-wave2-npm-test.log`** ⇒ ⭐ **والسجلات الأربعة للمجموعات: `logs/2026-11-26-wave2-npm-test-group-*.log`**.',
  '',
].join('\n');

// ⭐⭐ a report of an OLD round ⇒ its numbers are a record, not a shadow
const OLD_ROUND = [
  '# ⭐ تقرير جولة قديمة',
  '',
  '## ⭐ ١. الجولة',
  '',
  '> ⭐ **جولة M116..M120 (٩ نوفمبر ٢٠٢٦)**: ⭐ **الاختبارات (مقيسة)**: ⭐ **981 ⇒ 980 ناجح · 0 فاشل · 1 متخطّى** ⇒ ⭐ **والقسم 601 + 237 + 127 + 16 = 981**.',
  '',
].join('\n');

/** ⭐⭐ A copy of the tree of the proof in a temporary directory. */
function makeTree(): string {
  const root = mkdtempSync(join(tmpdir(), 'wasl-shadow-'));
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'CURRENT-STATE.md'), CURRENT_STATE, 'utf8');
  writeFileSync(join(root, 'STATUS.md'), STATUS, 'utf8');
  writeFileSync(join(root, 'docs', 'GPT-REVIEW-061-REQUEST.md'), REQUEST, 'utf8');
  writeFileSync(join(root, 'docs', 'OLD-ROUND.md'), OLD_ROUND, 'utf8');
  return root;
}

/** ⭐⭐ The result of the tool on a tree (never throws). */
function runTool(root: string): { code: number; output: string } {
  try {
    const output = execFileSync('python3', [TOOL, '--root', root], { encoding: 'utf8', cwd: REPO });
    return { code: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      code: failure.status ?? 1,
      output: (failure.stdout ?? '') + (failure.stderr ?? ''),
    };
  }
}

/** ⭐⭐ The totals that the tree declares RIGHT NOW (read ⇒ never written by hand). */
function readTotals(text: string): { total: number; passed: number } {
  const found = MARKER.exec(text);
  assert.ok(found, 'the tree does not carry the current-total marker');
  return { total: Number(found[1]), passed: Number(found[2]) };
}

test('FOUNDATION 3 bis 3) the guard of the shadow numbers', async (t) => {
  await t.test('⭐⭐⭐ the clean tree: the history is NOT a shadow', () => {
    const root = makeTree();
    try {
      const result = runTool(root);
      assert.equal(result.code, 0, `the tool refused a clean tree:\n${result.output}`);
      assert.match(result.output, /SHADOW NUMBERS AUDIT OK/);
      // ⭐⭐ the number of the old round is legal ⇒ it is never printed
      assert.doesNotMatch(result.output, /981/, 'the tool flagged the number of an old round');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the negative proof: a shadow total is refused', () => {
    const root = makeTree();
    try {
      const path = join(root, 'STATUS.md');
      const text = readFileSync(path, 'utf8');
      // ⭐⭐ the planted shadow is DERIVED from the marker that the tree
      // ⭐⭐ carries right now ⇒ the proof keeps working whatever the
      // ⭐⭐ published numbers become.
      const totals = readTotals(readFileSync(join(root, 'CURRENT-STATE.md'), 'utf8'));
      const shadow = totals.total - 75;
      const planted = text.replace(
        'الاختبارات 1109 ⇒ 1108 ناجح',
        `الاختبارات ${shadow} ⇒ ${shadow - 1} ناجح`,
      );
      assert.notEqual(planted, text, 'the tree did not carry the text to plant into');
      writeFileSync(path, planted, 'utf8');
      const result = runTool(root);
      assert.notEqual(result.code, 0, 'the tool accepted a shadow total');
      assert.match(result.output, /STATUS\.md:\d+/, 'the tool did not print the file and the line');
      assert.match(result.output, new RegExp(`the shadow total ${shadow}`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the negative proof: the same shadow in the Arabic digits is refused', () => {
    const root = makeTree();
    try {
      const path = join(root, 'STATUS.md');
      const text = readFileSync(path, 'utf8');
      const totals = readTotals(readFileSync(join(root, 'CURRENT-STATE.md'), 'utf8'));
      const shadow = totals.total - 75;
      const planted = text.replace(
        'الاختبارات 1109 ⇒ 1108 ناجح',
        `الاختبارات ${toArabicDigits(shadow)} ⇒ ${toArabicDigits(shadow - 1)} ناجح`,
      );
      assert.notEqual(planted, text, 'the tree did not carry the text to plant into');
      writeFileSync(path, planted, 'utf8');
      const result = runTool(root);
      assert.notEqual(result.code, 0, 'the tool accepted a shadow written in the Arabic digits');
      assert.match(result.output, new RegExp(`the shadow total ${shadow}`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the negative proof: a shadow pointer is refused', () => {
    const root = makeTree();
    try {
      const path = join(root, 'docs', 'GPT-REVIEW-061-REQUEST.md');
      const text = readFileSync(path, 'utf8');
      const planted = text.replace(
        'logs/2026-11-26-wave2-npm-test-group-*.log',
        'logs/2026-11-26-wave1-npm-test-group-*.log',
      );
      assert.notEqual(planted, text, 'the tree did not carry the path to plant into');
      writeFileSync(path, planted, 'utf8');
      const result = runTool(root);
      assert.notEqual(result.code, 0, 'the tool accepted a pointer to the log of another round');
      assert.match(result.output, /the shadow pointer/);
      assert.match(result.output, /wave1-npm-test-group/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
