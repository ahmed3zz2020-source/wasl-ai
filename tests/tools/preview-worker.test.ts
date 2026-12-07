// ============================================================
// WASl AI — واجهة المعاينة: الغلاف واللوحة والتنسيق (موجود في القياس)
// ------------------------------------------------------------
// ⭐⭐⭐ ليه الملف ده موجود
//   ⭐ واجهة المشروع (الغلاف + لوحة النسب + قائمة الناقص) هي حاجة
//   ⭐Owner بيحكم عليها ⇒ ⇒ ⇒ فلازم تتبرهن، مش بس تشتغل.
//   ⭐ والدليل اتجاهين:
//   ⭐ ① موجب: شجرة سليمة ⇒ الغلاف بيرسم كل حاجة (75 صف في اللوحة).
//   ⭐ ② سالب: داتا ناقصة ⇒ الغلاف ما بيخترعش سبب، وبيقول
//   ⭐    إن مفيش تفصيل (السبب المزعوم بيبان كده).
//   ⭐ ③ والتنسيق: لازم يكون فيه مقاس موبايل وتابلت ولاب توب.
//   ⭐ ④ واللقطة (snapshot) في المستودع لازم تطابق مخرج الأداة.
// ⛔ مفيش قاعدة بيانات · مفيش شبكة · مفيش ملف من شجرة المشروع بيتغير.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { dashboardHtml } from '../../deploy/preview-worker/dashboard.js';
import { shellHtml } from '../../deploy/preview-worker/shell.js';
import { SHELL_CSS } from '../../deploy/preview-worker/shell-style.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

const BOARD = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs', 'completion-board.json'), 'utf8'),
) as {
  readonly areas: readonly { readonly id: string; readonly name: string }[];
  readonly items: readonly {
    readonly id: string;
    readonly area: string;
    readonly title: string;
    readonly done: boolean;
    readonly evidence: string;
  }[];
};

const OPEN_ITEMS = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs', 'open-items', 'open-items.json'), 'utf8'),
) as {
  readonly items: readonly {
    readonly id: string;
    readonly missing_exactly: string;
    readonly smallest_next_step: string;
    readonly exists_in_repo: { readonly verdict: string; readonly evidence: readonly string[] };
  }[];
};

// ------------------------------------------------------------ the tests

test('① the shell draws the whole interface and the dashboard of the project', () => {
  const html = shellHtml(BOARD, OPEN_ITEMS);
  assert.ok(html.includes('WASL AI'), 'the shell has no title');
  assert.ok(html.includes('dashboard'), 'the shell does not know the dashboard');
  assert.ok(!html.includes('__DASHBOARD__'), 'the shell kept an unreplaced placeholder');
  assert.ok(html.includes('صندوق الوارد'), 'the screens of the product are missing');
  assert.ok(html.includes('الفوترة'), 'the missing screens are missing');
  const rows = (dashboardHtml(BOARD, OPEN_ITEMS).match(/class="row"/g) ?? []);
  assert.equal(
    rows.length,
    BOARD.items.length,
    'the checklist does not carry one row per board item',
  );
  assert.ok(html.includes('dash-grid'), 'the dashboard is not inside the shell');
});

test('② the dashboard carries the reason of every item that is not done', () => {
  const html = dashboardHtml(BOARD, OPEN_ITEMS);
  const open = BOARD.items.filter((item) => !item.done);
  assert.ok(open.length > 0, 'the board has no open item to check');
  for (const item of open) {
    const detail = OPEN_ITEMS.items.find((entry) => entry.id === item.id);
    assert.ok(detail, 'the open item has no detail in the output of the tool');
    assert.ok(
      html.includes(detail.missing_exactly),
      'the reason of the item is missing: ' + item.id,
    );
  }
});

test('③ the dashboard does not invent a reason it does not have', () => {
  const broken = {
    ...BOARD,
    items: [...BOARD.items, { id: 'zz-999', area: 'platform', title: 'بند مش موجود', done: false, evidence: '' }],
  } as typeof BOARD;
  const html = dashboardHtml(broken, OPEN_ITEMS);
  assert.ok(html.includes('zz-999'), 'the unknown item is missing');
  assert.ok(
    !/اخترع|invented|zz-999.*قيد التنفيذ/.test(html),
    'the dashboard wrote a reason for an item it knows nothing about',
  );
});

test('④ the stylesheet has a width for the phone, the tablet and the laptop', () => {
  const queries = (SHELL_CSS.match(/@media[^{]+/g) ?? []).join(' ');
  assert.ok(queries.length > 0, 'the stylesheet has no media queries');
  assert.match(queries, /min-width:\s*720px/, 'the tablet width is missing');
  assert.match(queries, /min-width:\s*1180px/, 'the laptop width is missing');
  // ⭐ الموبايل: القائمة الجانبية مخفية لحد ما تفتح ⇒ ولازم في زرار.
  assert.ok(SHELL_CSS.includes('.nav-toggle'), 'the phone has no toggle for the navigation');
  assert.match(SHELL_CSS, /body\.nav-open/, 'the phone has no way to open the navigation');
  // ⭐ هدف اللمس على الموبايل.
  assert.match(SHELL_CSS, /min-height:\s*(4[4-9]|[5-9][0-9])px/, 'the tap target is too small');
  // ⭐ مفيش مورد من برّه.
  assert.ok(!/https?:\/\//.test(SHELL_CSS), 'the stylesheet loads something from the network');
});

test('⑤ the snapshot of the open items is what the tool writes', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-open-items-'));
  try {
    execFileSync('python3', [path.join(ROOT, 'tools', 'build-open-items.py')], {
      cwd: ROOT,
      env: { ...process.env, WASL_OPEN_ITEMS_OUT: scratch },
      stdio: 'pipe',
    });
    const written = fs.readFileSync(path.join(scratch, 'open-items.json'), 'utf8');
    const committed = fs.readFileSync(
      path.join(ROOT, 'docs', 'open-items', 'open-items.json'),
      'utf8',
    );
    assert.equal(
      written,
      committed,
      'the snapshot of the open items is not what the tool writes today',
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
