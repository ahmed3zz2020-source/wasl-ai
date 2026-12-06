// ============================================================
// خطاب المحامي — اختبار الحارس (الموجة الرابعة عشرة · w14-c)
// ------------------------------------------------------------
// ما الذي يثبته هذا الملف
// الاتجاه الأول: السليم يمرّ. الحارس يبني نسخة الخطاب من المصدر
// (docs/LEGAL-ENGAGEMENT-LETTER.md) ويشيل الأقسام الداخلية اللي
// موسومة في المصدر إنها لا تُرسَل.
// الاتجاهان: لو العلامة نفسها اتغيّرت في المصدر، فالنسخة اللي
// تطلع تحمل ملاحظات داخلية، والحارس لازم يفشل ويسمّي العلامة.
// ممنوع: مفيش شبكة ولا قاعدة بيانات ولا شراء ولا نشر.
// النسخة المؤقتة جوه شجرة المستودع (المجلد .local/test-scratch)
// وبتتشال في آخر الاختبار.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const SCRATCH = path.join(REPO, '.local', 'test-scratch');
const SOURCE = 'docs/LEGAL-ENGAGEMENT-LETTER.md';
const MARKER = 'ملاحظات قبل الإرسال';

interface Result {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** تشغيل الأداة على شجرة مؤقتة (الأداة تقرأ من جنبها). */
function runTool(root: string, outDir: string): Result {
  const result = spawnSync(
    'python3',
    [path.join(root, 'tools', 'make_letter_docx.py'), outDir],
    { encoding: 'utf8', timeout: 600000, cwd: root },
  );
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** شجرة مؤقتة فيها الأداة والمصدر. */
function scratchTree(name: string): { root: string; source: string } {
  fs.mkdirSync(SCRATCH, { recursive: true });
  const root = fs.mkdtempSync(path.join(SCRATCH, 'w14c-' + name + '-'));
  fs.mkdirSync(path.join(root, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.copyFileSync(
    path.join(REPO, 'tools', 'make_letter_docx.py'),
    path.join(root, 'tools', 'make_letter_docx.py'),
  );
  fs.copyFileSync(path.join(REPO, SOURCE), path.join(root, SOURCE));
  return { root, source: path.join(root, SOURCE) };
}

test('الخطاب السليم يتبني وما فيهوش قسم داخلي', () => {
  const { root, source } = scratchTree('letter');
  try {
    const result = runTool(root, path.join(root, 'out'));
    assert.equal(result.status, 0, 'الخطاب السليم لازم يتبني: ' + result.stdout + result.stderr);
    assert.match(result.stdout, /الأقسام الداخلية في النسخة = لا شيء/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('العلامة الداخلية اتغيّرت: الحارس لازم يفشل ويسمّي العلامة', () => {
  const { root, source } = scratchTree('letter-marker');
  try {
    const original = fs.readFileSync(source, 'utf8');
    fs.writeFileSync(source, original.split(MARKER).join('ملاحظات داخلية'), 'utf8');
    const result = runTool(root, path.join(root, 'out'));
    assert.equal(result.status, 1, 'الحارس لازم يفشل: العلامة الداخلية ضاعت من المصدر');
    assert.match(result.stdout, /فقد العلامة/, 'الحارس لازم يقول إن العلامة ضاعت');
    assert.match(result.stdout, /ملاحظات قبل الإرسال/, 'الحارس لازم يسمّي العلامة الضايعة');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
