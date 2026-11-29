// ============================================================
// WASL AI — wave 11 — the guard of the cost ceiling worksheet
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE WORKSHEET OF THE DELIVERY IS READY: the guard
//      reads the worksheet that is delivered and it finds NO
//      break ⇒ ⭐⭐⭐ the seven rules hold on the real file;
//   ② ⭐⭐⭐ THE GUARD FAILS WHEN IT MUST: every break of every
//      rule is proved with a SCRATCH worksheet ⇒ ⭐⭐⭐ a missing
//      item, a signed cell, a price without a source, a number
//      without a source, a recovery number that is not the number
//      of the proposal file, a channel that is not an option of
//      the monitoring file, and a copied on-call table;
//   ③ ⭐⭐⭐ THE GUARD FAILS CLOSED: when a source cannot be read
//      the answer is NOT "ready" ⇒ ⭐⭐⭐ the exit code is 2;
//   ④ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 ready · 1 broken ·
//      2 unreadable;
//   ⑤ ⭐⭐⭐ THE TOOL IS READ-ONLY: the source holds no writing
//      API and the command never changes the file it reads.
// ⛔ No database and no network: every worksheet below is a
//   scratch file written by this test in a temporary directory.
// ⛔ No secret and no real name: the names below are roles and
//   not people ⇒ ⭐⭐⭐ no real name, no phone number and no
//   address is written here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  checkWorksheet,
  exitCodeFor,
  isEmptyCell,
  isUnverified,
  normalizeCell,
  parseFormTable,
  readChannels,
  readRecoveryValues,
  readTemplate,
  resolveRepoRoot,
  scanTables,
  valueOf,
  type CheckReport,
} from '../../tools/cost-ceiling-worksheet-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four reads the source of
 *    every test and asks: "does every `tools/<file>` that this test
 *    names exist on the disk?" ⇒ that rule is right for a tool
 *    of the project.
 *  ⭐⭐ BUT the sibling that this test names is NOT a tool of the
 *    project: it is a SYNTHETIC path that must NOT point at the tool
 *    ⇒ so it must not LOOK like a tool of the project.
 *  ⭐⭐⭐ THE CONSTANT KEEPS THAT DIFFERENCE EXPLICIT ⇒ and the
 *    REAL tool is still named by the literal above ⇒ and the
 *    guard still reads it and still checks it.
 */
const TOOLS_DIR = 'tools';

/** ⭐ The tool that is judged — it lives beside this file in the tree. */
const TOOL = path.join(HERE, '..', '..', TOOLS_DIR, 'cost-ceiling-worksheet-check.ts');

/** ⭐ The worksheet that is delivered — the same relative path. */
const WORKSHEET = path.join(
  HERE,
  '..',
  '..',
  'docs',
  'ops-pilot-package',
  'cost-ceiling-worksheet.md',
);

/**
 * ⭐⭐⭐ The root of the tree that holds the sources of the truth.
 * ⭐⭐⭐ It is FOUND and it is never written ⇒ so the test works
 *   inside the tree and in a delivery folder that sits beside it.
 */
const REPO = resolveRepoRoot(HERE);

// ============================================================
// ⭐ The scratch worksheets — the broken ones of the contract
// ============================================================

/** ⭐ The worksheet that is delivered (it is the base of every break). */
const BASE = fs.readFileSync(WORKSHEET, 'utf8');

/**
 * ⭐⭐⭐ Write a scratch worksheet and return the path of the file.
 * ⭐⭐⭐ The directory of the scratch is created and it is removed by
 *   the caller ⇒ so the tree of the repository is never touched.
 */
function scratchWorksheet(content: string): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-cost-ceiling-'));
  const file = path.join(directory, 'cost-ceiling-worksheet.md');
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

/** ⭐⭐⭐ Replace a line of the worksheet and keep everything else. */
function replaceLine(content: string, needle: string, replacement: string): string {
  assert.ok(content.includes(needle), `⭐⭐⭐ the line is not in the worksheet: ${needle}`);
  return content.replace(needle, replacement);
}

/**
 * ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed.
 * ⛔ The command reads files and prints: it never opens a socket.
 */
function runTool(
  args: readonly string[],
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd: HERE,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

/** ⭐ The findings of a rule inside a report. */
function findingsOf(report: CheckReport, rule: string): string[] {
  return report.findings.filter((finding) => finding.rule === rule).map((f) => f.detail);
}

// ============================================================
// ⭐⭐⭐ ① the worksheet of the delivery is ready
// ============================================================

test('wave 11 — the guard of the cost ceiling worksheet', async (t) => {
  await t.test('⭐⭐⭐ ① the worksheet that is delivered passes every rule', () => {
    const report = checkWorksheet({ file: WORKSHEET, repoRoot: REPO ?? undefined });
    assert.equal(
      report.state,
      'ready',
      `⭐⭐⭐ the worksheet of the delivery is broken: ${JSON.stringify(report.findings, null, 2)}`,
    );
    assert.equal(report.findings.length, 0, '⭐⭐⭐ the worksheet of the delivery carries a finding');
    assert.equal(report.reason, null, '⭐⭐⭐ the worksheet of the delivery carries a reason');
    assert.equal(exitCodeFor(report.state), 0, '⭐⭐⭐ a ready worksheet does not exit 0');
  });

  await t.test('⭐⭐⭐ ① the command exits 0 on the worksheet of the delivery', () => {
    const run = runTool(['--file', WORKSHEET, '--repo', REPO ?? '.']);
    assert.equal(run.status, 0, `⭐⭐⭐ the command did not exit 0: ${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /the state: ready/, '⭐⭐⭐ the command does not say ready');
  });

  await t.test('⭐⭐⭐ ① the command prints the JSON of the report', () => {
    const run = runTool(['--file', WORKSHEET, '--repo', REPO ?? '.', '--json']);
    assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0');
    const parsed = JSON.parse(run.stdout) as { state: string; exit_code: number; findings: unknown[] };
    assert.equal(parsed.state, 'ready', '⭐⭐⭐ the JSON carries the wrong state');
    assert.equal(parsed.exit_code, 0, '⭐⭐⭐ the JSON carries the wrong exit code');
    assert.equal(parsed.findings.length, 0, '⭐⭐⭐ the JSON carries findings');
  });

  // ============================================================
  // ⭐⭐⭐ ② the guard fails when it must — the seven rules
  // ============================================================

  await t.test('⭐⭐⭐ ② a MISSING item of the template is reported', () => {
    const broken = replaceLine(
      BASE,
      '| 3 | `backup_storage` |',
      '| 3 | `backup_storage_removed` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a worksheet without an item is not broken');
    const items = findingsOf(report, 'items');
    assert.ok(
      items.some((detail) => detail.includes('backup_storage')),
      `⭐⭐⭐ the missing item is not named: ${items.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a CHANGED quantity of an item is reported', () => {
    const broken = replaceLine(
      BASE,
      '| 2 | `database` | قاعدة البيانات المُدارة | `database` | شهر | 1 |',
      '| 2 | `database` | قاعدة البيانات المُدارة | `database` | شهر | 5 |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a worksheet with a wrong quantity is not broken');
    const items = findingsOf(report, 'items');
    assert.ok(
      items.some((detail) => detail.includes('الكمية')),
      `⭐⭐⭐ the wrong quantity is not reported: ${items.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a SIGNED ceiling is reported', () => {
    const broken = replaceLine(
      BASE,
      '| السقف الشهري | `EGP` | `____` | `____` | `____` |',
      '| السقف الشهري | `EGP` | 1000 | 2026-11-29 | `____` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a signed ceiling is not broken');
    const owner = findingsOf(report, 'owner-cells');
    assert.ok(owner.length >= 2, `⭐⭐⭐ the signed ceiling is not reported: ${owner.join(' · ')}`);
  });

  await t.test('⭐⭐⭐ ② a SIGNED name of the on-call is reported', () => {
    const broken = replaceLine(
      BASE,
      '| `____` | `____` | `____` |\n\n<!-- ONCALL:END -->',
      '| مشغّل المناوبة | `____` | `____` |\n\n<!-- ONCALL:END -->',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a signed name is not broken');
    const owner = findingsOf(report, 'owner-cells');
    assert.ok(
      owner.some((detail) => detail.includes('المستجيب')),
      `⭐⭐⭐ the signed name is not reported: ${owner.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a CHOSEN channel is reported', () => {
    const broken = replaceLine(
      BASE,
      '| ب | بريد أو رسالة من مُشغّل | `____` |',
      '| ب | بريد أو رسالة من مُشغّل | مُشغّل |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a chosen channel is not broken');
    const owner = findingsOf(report, 'owner-cells');
    assert.ok(
      owner.some((detail) => detail.includes('الاختيار')),
      `⭐⭐⭐ the chosen channel is not reported: ${owner.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② an APPROVED recovery value is reported', () => {
    const broken = replaceLine(
      BASE,
      '| `RPO` | 1 ساعة | `docs/ops-pilot-package/rpo-rto-proposal.md` §٥ | مقترح — غير معتمد | `____` | `____` |',
      '| `RPO` | 1 ساعة | `docs/ops-pilot-package/rpo-rto-proposal.md` §٥ | مقترح — غير معتمد | 6 ساعات | `____` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ an approved value is not broken');
    const owner = findingsOf(report, 'owner-cells');
    assert.ok(
      owner.some((detail) => detail.includes('المعتمدة')),
      `⭐⭐⭐ the approved value is not reported: ${owner.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a PRICE without a source is reported twice', () => {
    const broken = replaceLine(
      BASE,
      '| 1 | `hosting_server` | خادم التطبيق (استضافة) | `hosting` | شهر | 1 | غير متحقق | غير متحقق | غير متحقق | `____` |',
      '| 1 | `hosting_server` | خادم التطبيق (استضافة) | `hosting` | شهر | 1 | 300 | غير متحقق | غير متحقق | `____` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a price without a source is not broken');
    const prices = findingsOf(report, 'prices');
    assert.ok(
      prices.some((detail) => detail.includes('بلا مصدر')),
      `⭐⭐⭐ the price without a source is not reported: ${prices.join(' · ')}`,
    );
    const numbers = findingsOf(report, 'no-number-without-source');
    assert.ok(
      numbers.length >= 1,
      `⭐⭐⭐ the number without a source is not reported: ${numbers.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a SOURCE that hangs on no price is reported', () => {
    const broken = replaceLine(
      BASE,
      '| 1 | `hosting_server` | خادم التطبيق (استضافة) | `hosting` | شهر | 1 | غير متحقق | غير متحقق | غير متحقق | `____` |',
      '| 1 | `hosting_server` | خادم التطبيق (استضافة) | `hosting` | شهر | 1 | غير متحقق | https://example.invalid/quote | 2026-11-29 | `____` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a source on no price is not broken');
    const prices = findingsOf(report, 'prices');
    assert.ok(
      prices.some((detail) => detail.includes('معلَّق عليه مصدر')),
      `⭐⭐⭐ the source on no price is not reported: ${prices.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a RECOVERY number that is not the number of the file is reported', () => {
    const broken = replaceLine(
      BASE,
      '| `RTO` | 60 دقيقة |',
      '| `RTO` | 30 دقيقة |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a wrong recovery number is not broken');
    const recovery = findingsOf(report, 'recovery-numbers');
    assert.ok(
      recovery.some((detail) => detail.includes('30 دقيقة')),
      `⭐⭐⭐ the wrong recovery number is not reported: ${recovery.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a CHANNEL that is not an option of the file is reported', () => {
    const broken = replaceLine(
      BASE,
      '| د | خدمة مراقبة مُدارة | `____` |',
      '| د | قناة لا وجود لها | `____` |',
    );
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a wrong channel is not broken');
    const channels = findingsOf(report, 'channels');
    assert.ok(
      channels.some((detail) => detail.includes('القناة')),
      `⭐⭐⭐ the wrong channel is not reported: ${channels.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a COPIED on-call table is reported', () => {
    const runbook = fs.readFileSync(
      path.join(REPO ?? '.', 'docs', 'operations', 'ON-CALL-RUNBOOK-v2.md'),
      'utf8',
    );
    const start = runbook.indexOf('| ⭐ الدور |');
    const end = runbook.indexOf('\n\n', start);
    const copied = runbook.slice(start, end);
    assert.ok(copied.includes('قناة النداء'), '⭐⭐⭐ the table of the runbook was not found');
    const broken = `${BASE}\n${copied}\n`;
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a copied table is not broken');
    const copiedFindings = findingsOf(report, 'no-copied-table');
    assert.ok(
      copiedFindings.some((detail) => detail.includes('مُنسخ')),
      `⭐⭐⭐ the copied table is not reported: ${copiedFindings.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a worksheet without the REFERENCE of the runbook is reported', () => {
    const broken = BASE.replaceAll('docs/operations/ON-CALL-RUNBOOK-v2.md', 'another file');
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a worksheet without the reference is not broken');
    const copied = findingsOf(report, 'no-copied-table');
    assert.ok(
      copied.some((detail) => detail.includes('لا مرجع')),
      `⭐⭐⭐ the missing reference is not reported: ${copied.join(' · ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a worksheet with a MISSING block is reported', () => {
    const broken = BASE.replace('<!-- CEILING:BEGIN -->', '<!-- CEILING-REMOVED:BEGIN -->');
    const report = checkWorksheet({ file: scratchWorksheet(broken), repoRoot: REPO ?? undefined });
    assert.equal(report.state, 'broken', '⭐⭐⭐ a worksheet without a block is not broken');
    const items = findingsOf(report, 'items');
    assert.ok(
      items.some((detail) => detail.includes('CEILING')),
      `⭐⭐⭐ the missing block is not reported: ${items.join(' · ')}`,
    );
  });

  // ============================================================
  // ⭐⭐⭐ ③ the guard fails closed
  // ============================================================

  await t.test('⭐⭐⭐ ③ a tree without the template is UNREADABLE and exits 2', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-cost-ceiling-empty-'));
    try {
      const report = checkWorksheet({ file: WORKSHEET, repoRoot: empty });
      assert.equal(report.state, 'unreadable', '⭐⭐⭐ a tree without the template is not unreadable');
      assert.ok(report.reason !== null, '⭐⭐⭐ the unreadable tree carries no reason');
      assert.equal(exitCodeFor(report.state), 2, '⭐⭐⭐ the unreadable tree does not exit 2');
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a MISSING worksheet is UNREADABLE and exits 2', () => {
    const report = checkWorksheet({
      file: path.join(os.tmpdir(), 'wasl-cost-ceiling-no-such-file.md'),
      repoRoot: REPO ?? undefined,
    });
    assert.equal(report.state, 'unreadable', '⭐⭐⭐ a missing worksheet is not unreadable');
    assert.equal(exitCodeFor(report.state), 2, '⭐⭐⭐ a missing worksheet does not exit 2');
  });

  await t.test('⭐⭐⭐ ③ the root of the tree is FOUND and it is never a guess', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the root of the tree was not found');
    assert.ok(
      fs.existsSync(path.join(REPO!, 'docs', 'ops-pilot-package', 'cost-config.example.json')),
      '⭐⭐⭐ the root that was found holds no template',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ④ the exit code is the contract
  // ============================================================

  await t.test('⭐⭐⭐ ④ the exit code of every state is fixed', () => {
    assert.equal(exitCodeFor('ready'), 0, '⭐⭐⭐ the exit code of ready is wrong');
    assert.equal(exitCodeFor('broken'), 1, '⭐⭐⭐ the exit code of broken is wrong');
    assert.equal(exitCodeFor('unreadable'), 2, '⭐⭐⭐ the exit code of unreadable is wrong');
  });

  await t.test('⭐⭐⭐ ④ the command exits 1 on a broken worksheet', () => {
    const broken = replaceLine(
      BASE,
      '| السقف الشهري | `EGP` | `____` | `____` | `____` |',
      '| السقف الشهري | `EGP` | 1000 | 2026-11-29 | `____` |',
    );
    const file = scratchWorksheet(broken);
    try {
      const run = runTool(['--file', file, '--repo', REPO ?? '.']);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a broken worksheet');
      assert.match(run.stdout, /the state: broken/, '⭐⭐⭐ the command does not say broken');
      assert.match(run.stdout, /⛔/, '⭐⭐⭐ the command printed no finding');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ④ the command refuses an unknown argument', () => {
    const run = runTool(['--nope']);
    assert.notEqual(run.status, 0, '⭐⭐⭐ the command accepted an unknown argument');
    assert.match(run.stderr, /cost_ceiling_check_unknown_argument/, '⭐⭐⭐ the refusal has no code');
  });

  // ============================================================
  // ⭐⭐⭐ ⑤ the tool is READ-ONLY
  // ============================================================

  await t.test('⭐⭐⭐ ⑤ the source holds NO writing API', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    const forbidden = [
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'copyFileSync',
      'truncateSync',
      'chmodSync',
      'createWriteStream',
      'execSync',
      'execFileSync',
      'spawnSync',
      'createDatabase',
      'dropDatabase',
      'alterTable',
    ];
    for (const api of forbidden) {
      assert.doesNotMatch(
        source,
        new RegExp(api),
        `⭐⭐⭐ the tool holds a writing API: ${api}`,
      );
    }
  });

  await t.test('⭐⭐⭐ ⑤ the command NEVER changes the file it reads', () => {
    const file = scratchWorksheet(BASE);
    try {
      const before = fs.readFileSync(file, 'utf8');
      runTool(['--file', file, '--repo', REPO ?? '.']);
      const after = fs.readFileSync(file, 'utf8');
      assert.equal(after, before, '⭐⭐⭐ the command wrote in the file it read');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  // ============================================================
  // ⭐⭐⭐ ⑥ the readers of the tool are exact
  // ============================================================

  await t.test('⭐⭐⭐ ⑥ the normalizer keeps the identifiers and drops the marks', () => {
    assert.equal(normalizeCell('`hosting_server`'), 'hosting_server', '⭐⭐⭐ the identifier is lost');
    assert.equal(normalizeCell('⭐ **الوحدة**'), 'الوحدة', '⭐⭐⭐ the decorations are not stripped');
    assert.equal(normalizeCell('`____`'), '____', '⭐⭐⭐ the mark is not kept');
    assert.equal(valueOf('⭐ **60 دقيقة** (على خادم آخر)'), '60 دقيقة', '⭐⭐⭐ the bold group is wrong');
    assert.equal(valueOf('1 ساعة'), '1 ساعة', '⭐⭐⭐ the plain cell is wrong');
  });

  await t.test('⭐⭐⭐ ⑥ the marks of an empty cell are empty', () => {
    assert.equal(isEmptyCell('`____`'), true, '⭐⭐⭐ the mark is not empty');
    assert.equal(isEmptyCell('—'), true, '⭐⭐⭐ the dash is not empty');
    assert.equal(isEmptyCell(''), true, '⭐⭐⭐ the empty cell is not empty');
    assert.equal(isEmptyCell('مشغّل'), false, '⭐⭐⭐ a real value is empty');
    assert.equal(isUnverified('غير متحقق'), true, '⭐⭐⭐ the mark of the unverified price is wrong');
    assert.equal(isUnverified('300'), false, '⭐⭐⭐ a price is unverified');
  });

  await t.test('⭐⭐⭐ ⑥ the scanner reads the tables of a file', () => {
    const tables = scanTables('| a | b |\n|---|---|\n| 1 | 2 |\n\ntext\n');
    assert.equal(tables.length, 1, '⭐⭐⭐ the scanner did not find the table');
    assert.deepEqual([...tables[0]!.headers], ['a', 'b'], '⭐⭐⭐ the headers are wrong');
    assert.equal(tables[0]!.rows.length, 1, '⭐⭐⭐ the rows are wrong');
  });

  await t.test('⭐⭐⭐ ⑥ the form table refuses a column that is missing', () => {
    const parsed = parseFormTable('| a | b |\n|---|---|\n| 1 | 2 |\n', [
      { key: 'one', headers: ['a'] },
      { key: 'two', headers: ['b'] },
      { key: 'three', headers: ['c'] },
    ]);
    assert.equal(parsed.ok, false, '⭐⭐⭐ a table without a column was accepted');
  });

  await t.test('⭐⭐⭐ ⑥ the sources of the truth are read', () => {
    const root = REPO;
    assert.ok(root !== null, '⭐⭐⭐ the root of the tree was not found');
    const items = readTemplate(
      path.join(root!, 'docs', 'ops-pilot-package', 'cost-config.example.json'),
    );
    assert.ok(items !== null, '⭐⭐⭐ the template cannot be read');
    assert.equal(items!.length, 7, '⭐⭐⭐ the template does not hold seven items');
    const proposal = readRecoveryValues(
      fs.readFileSync(path.join(root!, 'docs', 'ops-pilot-package', 'rpo-rto-proposal.md'), 'utf8'),
    );
    assert.ok(proposal !== null, '⭐⭐⭐ the recovery values cannot be read');
    assert.equal(proposal!.get('RPO'), '1 ساعة', '⭐⭐⭐ the RPO of the file is wrong');
    assert.equal(proposal!.get('RTO'), '60 دقيقة', '⭐⭐⭐ the RTO of the file is wrong');
    const channels = readChannels(
      fs.readFileSync(
        path.join(root!, 'docs', 'ops-pilot-package', 'monitoring-design.md'),
        'utf8',
      ),
    );
    assert.ok(channels !== null, '⭐⭐⭐ the channels cannot be read');
    assert.equal(channels!.length, 4, '⭐⭐⭐ the monitoring file does not hold four channels');
    assert.equal(channels![0]!.channel, 'ملف sink محلي', '⭐⭐⭐ the first channel is wrong');
  });
});
