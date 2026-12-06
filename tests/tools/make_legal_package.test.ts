// ============================================================
// الحزمة القانونية — اختبار الحارس (الموجة الرابعة عشرة · w14-c)
// ------------------------------------------------------------
// ما الذي يثبته هذا الملف
// الاتجاه الأول: السليم يمرّ. الحارس يبني الحزمة من المصدر
// (docs/LEGAL-PACKAGE.md) ثم يتحقق من أسئلته الثمانية عشر بالاسم.
// الاتجاهان: لو سؤال ضاع وسؤال آخر تكرّر، فالعدد ما زال ١٨،
// والعدّ وحده ينام، والحارس لازم يفشل ويسمّي السؤالين.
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
const SOURCE = 'docs/LEGAL-PACKAGE.md';

interface Result {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** تشغيل الأداة على شجرة مؤقتة (الأداة تقرأ من جنبها). */
function runTool(root: string, outDir: string): Result {
  const result = spawnSync(
    'python3',
    [path.join(root, 'tools', 'make_legal_package.py'), outDir],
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
    path.join(REPO, 'tools', 'make_legal_package.py'),
    path.join(root, 'tools', 'make_legal_package.py'),
  );
  fs.copyFileSync(path.join(REPO, SOURCE), path.join(root, SOURCE));
  return { root, source: path.join(root, SOURCE) };
}

test('الحزمة السليمة تبني وتقف على ثمانية عشر سؤالاً بالاسم', () => {
  const { root, source } = scratchTree('legal');
  try {
    const result = runTool(root, path.join(root, 'out'));
    assert.equal(result.status, 0, 'الحزمة السليمة لازم تبني: ' + result.stdout + result.stderr);
    assert.match(result.stdout, /أسئلة Q-L = 18/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('سؤال ضاع وسؤال تكرّر: العدد ما زال ١٨ والحارس لازم يفشل بالاسم', () => {
  const { root, source } = scratchTree('legal-drift');
  try {
    const original = fs.readFileSync(source, 'utf8');
    fs.writeFileSync(source, original.split('Q-L10').join('Q-L19'), 'utf8');
    const result = runTool(root, path.join(root, 'out'));
    assert.equal(result.status, 1, 'الحارس لازم يفشل: السؤال العاشر ضاع والتاسع عشر تكرّر');
    assert.match(result.stdout, /Q-L10/, 'الحارس لازم ينادي السؤال اللي ضاع');
    assert.match(result.stdout, /Q-L19/, 'الحارس لازم ينادي السؤال اللي زاد');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
