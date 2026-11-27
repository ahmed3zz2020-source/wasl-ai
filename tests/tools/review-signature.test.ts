// ============================================================
// WASL AI — wave 9 / w9-8 — the test of the signature of the review list
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 when the signature is
//      valid (or when there is no signature yet) · 1 when the list
//      changed or the sheet is broken · 2 when the list cannot be read;
//   ② ⭐⭐⭐ THE OLD SIGNATURE IS REFUSED WHEN THE LIST CHANGES: a
//      scratch list of TWO findings is signed, then the list changes,
//      then the tool exits 1 and the sheet is marked as void;
//   ③ ⭐⭐⭐ THE TOOL NEVER CHOOSES: a sign without a verdict of the
//      owner writes a sheet with empty verdicts and exits 1;
//   ④ ⭐⭐⭐ THE ORDER OF THE LIST IS NOT ITS CONTENT: a list that is
//      only reordered keeps the signature valid;
//   ⑤ ⭐⭐⭐ THE TOOL WRITES ONE FILE: the scratch folder holds the
//      list and the sheet and nothing else;
//   ⑥ ⭐⭐⭐ THE LIST IS PRINTED: every finding shows its number, its
//      file, its line, its severity and its short fingerprint.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
// ⭐⭐⭐ THE FIXTURES ARE SYNTHETIC: the list of the test is written in a
//    temporary directory and it carries invented findings.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE TOOL (the path is the same in the deliverable and in the tree). */
const TOOL = path.join(HERE, '..', '..', 'tools', 'review-signature.ts');

interface Run {
  readonly status: number;
  readonly output: string;
}

/** ⭐⭐⭐ THE TOOL, run exactly the way the owner runs it. */
function runTool(args: readonly string[]): Run {
  const command = ['node', '--experimental-strip-types', TOOL, ...args];
  try {
    const output = execFileSync(command[0]!, command.slice(1), {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
    };
  }
}

/** ⭐⭐⭐ A SCRATCH FOLDER (it holds the list and the sheet of the test). */
function scratch(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-review-signature-'));
}

/** ⭐⭐⭐ THE LIST OF THE TEST (two invented findings). */
function scratchList(): unknown[] {
  return [
    {
      id: 'T-01',
      severity: 'high',
      file: 'server/api/server.ts',
      line: 1182,
      title: 'ملاحظة خِردة: نطاق الدور غير مطبَّق على مسار القراءة',
      why: 'سبب خِردة للاختبار.',
      fix: 'إصلاح خِردة للاختبار.',
      test_proposal: 'فحص خِردة للاختبار.',
    },
    {
      id: 'T-02',
      severity: 'low',
      file: 'server/config.ts',
      line: 299,
      title: 'ملاحظة خِردة: سرّ افتراضي منشور في ملف البداية',
      why: 'سبب خِردة للاختبار.',
      fix: 'إصلاح خِردة للاختبار.',
      test_proposal: 'فحص خِردة للاختبار.',
    },
  ];
}

/** ⭐⭐⭐ THE SHEET OF THE TEST, as the tool wrote it. */
function readSheet(file: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** ⭐⭐⭐ THE DECISIONS OF THE SHEET. */
function decisionsOf(sheet: Record<string, unknown>): { id: string; verdict: string }[] {
  const rows = sheet['decisions'];
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const entry = row as Record<string, unknown>;
    return { id: String(entry['id'] ?? ''), verdict: String(entry['verdict'] ?? '') };
  });
}

test('the tool prints every finding with its short fingerprint', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const run = runTool(['--list', '--findings', list, '--out', path.join(folder, 'sheet.json')]);
  assert.equal(run.status, 0, run.output);
  assert.match(run.output, /T-01/);
  assert.match(run.output, /server\/api\/server\.ts:1182/);
  assert.match(run.output, /high/);
  assert.match(run.output, /T-02/);
  assert.match(run.output, /server\/config\.ts:299/);
  assert.match(run.output, /low/);
  // ⭐⭐⭐ the short fingerprint is twelve hexadecimal characters.
  assert.match(run.output, /fp=[0-9a-f]{12}/);
});

test('the tool never chooses: a sign without a verdict writes empty verdicts', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const run = runTool(['--sign', sheet, '--findings', list, '--out', sheet]);
  assert.equal(run.status, 1, run.output);
  assert.ok(fs.existsSync(sheet), 'the sheet of the decision must be written');
  const written = readSheet(sheet);
  const rows = decisionsOf(written);
  assert.equal(rows.length, 2);
  for (const row of rows) assert.equal(row.verdict, '', 'no verdict is chosen by the tool');
});

test('the signature of the owner is sealed and the verification accepts it', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const signed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-27',
  ]);
  assert.equal(signed.status, 0, signed.output);
  const written = readSheet(sheet);
  assert.equal(written['schema'], 'wasl.review.signature.v1');
  assert.equal(written['signed_by'], 'owner@example.invalid');
  assert.match(String(written['list_fingerprint']), /^[0-9a-f]{64}$/);
  assert.match(String(written['signature']), /^[0-9a-f]{64}$/);
  const rows = decisionsOf(written);
  assert.equal(rows.find((row) => row.id === 'T-01')?.verdict, 'accepted');
  assert.equal(rows.find((row) => row.id === 'T-02')?.verdict, 'rejected');

  const verified = runTool(['--findings', list, '--out', sheet]);
  assert.equal(verified.status, 0, verified.output);
  assert.match(verified.output, /accepted {4}1/);
  assert.match(verified.output, /rejected {4}1/);
});

test('the old signature is refused when the list changes', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const signed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-27',
  ]);
  assert.equal(signed.status, 0, signed.output);
  const before = readSheet(sheet);
  const fingerprintBefore = String(before['list_fingerprint']);

  // ⭐⭐⭐ THE LIST CHANGES: the text of the first finding is edited.
  const changed = scratchList();
  const first = changed[0] as Record<string, unknown>;
  first['title'] = 'ملاحظة خِردة: العنوان تغيّر بعد التوقيع';
  fs.writeFileSync(list, JSON.stringify(changed, null, 2), 'utf8');

  const verified = runTool(['--findings', list, '--out', sheet]);
  assert.equal(verified.status, 1, verified.output);
  assert.match(verified.output, /fingerprint of the list changed/);

  // ⭐⭐⭐ THE SHEET IS VOID: the old fingerprint stays as the evidence.
  const after = readSheet(sheet);
  assert.equal(after['valid'], false);
  assert.equal(after['list_fingerprint'], fingerprintBefore);
  assert.notEqual(after['current_fingerprint'], fingerprintBefore);
  assert.match(String(after['invalidated_reason']), /list changed/);
  assert.notEqual(after['invalidated_at'], '');

  // ⭐⭐⭐ THE VOID SIGNATURE STAYS VOID (the tool does not accept it again).
  const again = runTool(['--findings', list, '--out', sheet]);
  assert.equal(again.status, 1, again.output);
});

test('the owner signs the list of today and the signature is valid again', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const signed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-27',
  ]);
  assert.equal(signed.status, 0, signed.output);

  const changed = scratchList();
  const first = changed[0] as Record<string, unknown>;
  first['title'] = 'ملاحظة خِردة: العنوان تغيّر بعد التوقيع';
  fs.writeFileSync(list, JSON.stringify(changed, null, 2), 'utf8');

  // ⭐⭐⭐ THE SIGN OF THE OLD LIST IS REFUSED (the owner must sign again).
  const refused = runTool(['--sign', sheet, '--findings', list, '--out', sheet]);
  assert.equal(refused.status, 1, refused.output);
  assert.match(refused.output, /list changed/);

  // ⭐⭐⭐ THE OWNER SIGNS THE LIST OF TODAY.
  const resealed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-28',
  ]);
  assert.equal(resealed.status, 0, resealed.output);
  const verified = runTool(['--findings', list, '--out', sheet]);
  assert.equal(verified.status, 0, verified.output);
});

test('the order of the list is not its content: a reorder keeps the signature', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const signed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-27',
  ]);
  assert.equal(signed.status, 0, signed.output);

  const reordered = scratchList().reverse();
  fs.writeFileSync(list, JSON.stringify(reordered, null, 2), 'utf8');
  const verified = runTool(['--findings', list, '--out', sheet]);
  assert.equal(verified.status, 0, verified.output);
});

test('the tool writes the sheet and nothing else', () => {
  const folder = scratch();
  const list = path.join(folder, 'list.json');
  const sheet = path.join(folder, 'sheet.json');
  fs.writeFileSync(list, JSON.stringify(scratchList(), null, 2), 'utf8');
  const signed = runTool([
    '--sign',
    sheet,
    '--findings',
    list,
    '--out',
    sheet,
    '--accept',
    'T-01',
    '--reject',
    'T-02',
    '--signed-by',
    'owner@example.invalid',
    '--signed-at',
    '2026-11-27',
  ]);
  assert.equal(signed.status, 0, signed.output);
  const files = fs.readdirSync(folder).sort();
  assert.deepEqual(files, ['list.json', 'sheet.json']);
});

test('a list that cannot be read is an error of the tool', () => {
  const folder = scratch();
  const run = runTool([
    '--findings',
    path.join(folder, 'missing.json'),
    '--out',
    path.join(folder, 'sheet.json'),
  ]);
  assert.equal(run.status, 2, run.output);
});
