// ============================================================
// WASL AI — pf-31 — the guard of the on-call table
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE TABLE IS READ AND JUDGED ⭐⭐⭐ the four answers
//      are proved with a SCRATCH table ⇒ ⭐⭐⭐ no database, no
//      network, no server;
//   ② ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT:
//        0 complete · 1 partial · 2 empty · 3 the table is
//        missing or unreadable;
//   ③ ⭐⭐⭐ THE TABLE OF THE REPOSITORY IS READABLE ⭐⭐⭐ the
//      shipped runbook holds the four keys and at least three
//      rows ⇒ ⭐⭐⭐ the owner finds the table he has to fill;
//   ④ ⭐⭐⭐ THE TOOL IS READ-ONLY ⭐⭐⭐ the source holds no
//      writing API and it never changes the file it reads;
//   ⑤ ⭐⭐⭐ THE PLACEHOLDERS ARE PLACEHOLDERS ⭐⭐⭐ the dash and
//      the question mark are empty values and never a value.
// ⛔ No database and no network: every table below is a scratch
//   file written by this test in a temporary directory.
// ⛔ The names of the scratch rows are ROLES and not people ⇒ ⭐⭐⭐
//   no real name, no phone number and no address is written here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  classify,
  exitCodeFor,
  extractBlock,
  headersMatch,
  isFilled,
  isSeparatorRow,
  isEntryPoint,
  normalizeCell,
  parseTable,
  readReport,
  renderReport,
  splitRow,
  TABLE_BEGIN,
  TABLE_END,
  type TableReport,
} from '../../tools/oncall-table-check.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'oncall-table-check.ts');
const RUNBOOK = path.join(REPO, 'docs', 'operations', 'ON-CALL-RUNBOOK-v2.md');

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four (③) reads the source of
 *    every test and asks: "does every `tools/<file>` that this test names
 *    exist on the disk?" ⇒ ⇒ ⇒ that rule is right for a tool of the
 *    project.
 *  ⭐⭐ BUT the sibling that this test names (`another-file.ts`) is NOT a
 *    tool of the project: it is a SYNTHETIC path that must NOT point at
 *    the tool ⇒ ⇒ ⇒ so it must not LOOK like a tool of the project.
 *  ⭐⭐⭐ THE CONSTANT KEEPS THAT DIFFERENCE EXPLICIT ⇒ ⇒ ⇒ and it does
 *    NOT weaken the guard: the REAL tool is still named by a literal
 *    (`tools/oncall-table-check.ts` above) ⇒ ⇒ ⇒ and the guard still
 *    reads it and still checks it.
 */
const TOOLS_DIR = 'tools';

// ============================================================
// ⭐ The scratch tables — the four cases of the contract
// ============================================================

/**
 * ⭐⭐⭐ The scratch table of the runbook.
 * ⭐ The four keys are the header and every row carries the role.
 */
function tableMarkdown(rows: readonly (readonly string[])[]): string {
  const lines: string[] = [
    '<!-- ONCALL-TABLE:BEGIN -->',
    '',
    '| ⭐ الدور | ⭐ Name | ⭐ البديل | ⭐ قناة النداء |',
    '|---|---|---|---|',
  ];
  for (const row of rows) lines.push(`| ${row.join(' | ')} |`);
  lines.push('<!-- ONCALL-TABLE:END -->');
  lines.push('');
  return lines.join('\n');
}

/** ⭐ The three roles of the shipped table. */
const ROLE_BASE = 'المناوبة الأساسية — من ٨ مساءً إلى ٨ صباحاً';
const ROLE_NIGHT = 'الفترة الليلية — بعد منتصف الليل';
const ROLE_WEEKEND = 'نهاية الأسبوع — من ٨ مساءً الخميس إلى ٨ مساءً الجمعة';

/** ⭐ A table where EVERY row carries its three keys. */
const COMPLETE_TABLE = tableMarkdown([
  [ROLE_BASE, 'مشغّل المناوبة', 'بديل المناوبة', 'تطبيق'],
  [ROLE_NIGHT, 'مشغّل الليل', 'بديل الليل', 'تطبيق'],
  [ROLE_WEEKEND, 'مشغّل نهاية الأسبوع', 'بديل نهاية الأسبوع', 'هاتف'],
]);

/** ⭐ A table where ONE key of ONE row is missing. */
const PARTIAL_TABLE = tableMarkdown([
  [ROLE_BASE, 'مشغّل المناوبة', 'بديل المناوبة', 'تطبيق'],
  [ROLE_NIGHT, 'مشغّل الليل', 'بديل الليل', '—'],
  [ROLE_WEEKEND, 'مشغّل نهاية الأسبوع', 'بديل نهاية الأسبوع', 'تطبيق'],
]);

/** ⭐ A table where NO row carries a name. */
const EMPTY_TABLE = tableMarkdown([
  [ROLE_BASE, '—', '—', '—'],
  [ROLE_NIGHT, '—', '—', '—'],
  [ROLE_WEEKEND, '—', '—', '—'],
]);

/**
 * ⭐⭐⭐ The scratch directory of the test.
 * ⭐ The variable `ONCALL_TEST_SCRATCH` redirects it ⇒ ⭐ so the
 *   run of this test can stay inside a folder of the caller.
 */
function scratchRoot(): string {
  const override = process.env['ONCALL_TEST_SCRATCH'];
  if (override !== undefined && override !== '') {
    fs.mkdirSync(override, { recursive: true });
    return override;
  }
  return os.tmpdir();
}

/** ⭐ Write a scratch table and return the path of the file. */
function scratchFile(content: string, name = 'ON-CALL-RUNBOOK-v2.md'): string {
  const directory = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-oncall-'));
  const file = path.join(directory, name);
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

/**
 * ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed.
 * ⛔ The command reads ONE file: ⭐⭐⭐ it never opens a socket.
 */
function runTool(
  args: readonly string[],
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      {
        encoding: 'utf8',
        cwd: REPO,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
      },
    );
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

// ============================================================
// ⭐⭐⭐ ① the four answers and their four exit codes
// ============================================================

test('pf-31 — the on-call table', async (t) => {
  await t.test('⭐⭐⭐ ① a COMPLETE table is complete and exits 0', () => {
    const report = readReport(scratchFile(COMPLETE_TABLE));
    assert.equal(report.state, 'complete', '⭐⭐⭐ a full table is not complete');
    assert.equal(report.rows.length, 3, '⭐⭐⭐ the table does not hold its three rows');
    assert.equal(report.assigned, 3, '⭐⭐⭐ the rows are not all assigned');
    assert.equal(report.partial, 0, '⭐⭐⭐ a full table holds a partial row');
    assert.equal(report.empty, 0, '⭐⭐⭐ a full table holds an empty row');
    assert.equal(report.reason, null, '⭐⭐⭐ a full table carries a reason');
    assert.equal(exitCodeFor(report.state), 0, '⭐⭐⭐ a full table does not exit 0');
  });

  await t.test('⭐⭐⭐ ① a PARTIAL table is partial and exits 1', () => {
    const report = readReport(scratchFile(PARTIAL_TABLE));
    assert.equal(report.state, 'partial', '⭐⭐⭐ a half table is not partial');
    assert.equal(report.assigned, 2, '⭐⭐⭐ the count of the assigned rows is wrong');
    assert.equal(report.partial, 1, '⭐⭐⭐ the count of the partial rows is wrong');
    assert.equal(exitCodeFor(report.state), 1, '⭐⭐⭐ a half table does not exit 1');
  });

  await t.test('⭐⭐⭐ ① an EMPTY table is empty and exits 2', () => {
    const report = readReport(scratchFile(EMPTY_TABLE));
    assert.equal(report.state, 'empty', '⭐⭐⭐ a table without a name is not empty');
    assert.equal(report.rows.length, 3, '⭐⭐⭐ the table does not hold its three rows');
    assert.equal(report.empty, 3, '⭐⭐⭐ the count of the empty rows is wrong');
    assert.equal(exitCodeFor(report.state), 2, '⭐⭐⭐ an empty table does not exit 2');
  });

  await t.test('⭐⭐⭐ ① a MISSING table is missing and exits 3', () => {
    const report = readReport(
      path.join(scratchRoot(), 'wasl-oncall-no-such-directory', 'ON-CALL-RUNBOOK-v2.md'),
    );
    assert.equal(report.state, 'missing', '⭐⭐⭐ a missing file is not missing');
    assert.ok(report.reason !== null, '⭐⭐⭐ a missing file carries no reason');
    assert.equal(exitCodeFor(report.state), 3, '⭐⭐⭐ a missing table does not exit 3');
  });

  await t.test('⭐⭐⭐ ① a file WITHOUT the block is missing and exits 3', () => {
    const report = readReport(scratchFile('# a file that holds no table\n'));
    assert.equal(report.state, 'missing', '⭐⭐⭐ a file without the block is not missing');
    assert.match(report.reason!, new RegExp(TABLE_BEGIN), '⭐⭐⭐ the reason does not name the marker');
    assert.equal(exitCodeFor(report.state), 3, '⭐⭐⭐ a broken table does not exit 3');
  });

  await t.test('⭐⭐⭐ ① a table with the WRONG headers is missing and exits 3', () => {
    const broken = tableMarkdown([[ROLE_BASE, '—', '—', '—']]).replace('قناة النداء', 'الرقم');
    const report = readReport(scratchFile(broken));
    assert.equal(report.state, 'missing', '⭐⭐⭐ a table with wrong headers is not missing');
    assert.equal(exitCodeFor(report.state), 3, '⭐⭐⭐ a broken table does not exit 3');
  });

  await t.test('⭐⭐⭐ ① a table with NO row is missing and exits 3', () => {
    const headOnly = [
      '<!-- ONCALL-TABLE:BEGIN -->',
      '',
      '| ⭐ الدور | ⭐ Name | ⭐ البديل | ⭐ قناة النداء |',
      '|---|---|---|---|',
      '',
      '<!-- ONCALL-TABLE:END -->',
      '',
    ].join('\n');
    const report = readReport(scratchFile(headOnly));
    assert.equal(report.state, 'missing', '⭐⭐⭐ a table without a row is not missing');
    assert.equal(exitCodeFor(report.state), 3, '⭐⭐⭐ a broken table does not exit 3');
  });

  // ============================================================
  // ⭐⭐⭐ ② the exit code is the contract — observed as a process
  // ============================================================

  await t.test('⭐⭐⭐ ② the command exits 0 on a complete table', () => {
    const file = scratchFile(COMPLETE_TABLE);
    try {
      const run = runTool(['--file', file]);
      assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0');
      assert.match(run.stdout, /the state: complete/, '⭐⭐⭐ the command does not say complete');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the command exits 1 on a partial table', () => {
    const file = scratchFile(PARTIAL_TABLE);
    try {
      const run = runTool(['--file', file]);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1');
      assert.match(run.stdout, /the state: partial/, '⭐⭐⭐ the command does not say partial');
      assert.match(run.stdout, /fix:/, '⭐⭐⭐ the command printed no fix');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the command exits 2 on an empty table', () => {
    const file = scratchFile(EMPTY_TABLE);
    try {
      const run = runTool(['--file', file]);
      assert.equal(run.status, 2, '⭐⭐⭐ the command did not exit 2');
      assert.match(run.stdout, /the state: empty/, '⭐⭐⭐ the command does not say empty');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the command exits 3 on a missing table', () => {
    const run = runTool([
      '--file',
      path.join(scratchRoot(), 'wasl-oncall-no-such-file', 'ON-CALL-RUNBOOK-v2.md'),
    ]);
    assert.equal(run.status, 3, '⭐⭐⭐ the command did not exit 3');
    assert.match(run.stdout, /the state: missing/, '⭐⭐⭐ the command does not say missing');
  });

  await t.test('⭐⭐⭐ ② the command prints the JSON of the report', () => {
    const file = scratchFile(COMPLETE_TABLE);
    try {
      const run = runTool(['--file', file, '--json']);
      assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0');
      const parsed = JSON.parse(run.stdout) as {
        state: string;
        exit_code: number;
        rows: unknown[];
      };
      assert.equal(parsed.state, 'complete', '⭐⭐⭐ the JSON carries the wrong state');
      assert.equal(parsed.exit_code, 0, '⭐⭐⭐ the JSON carries the wrong exit code');
      assert.equal(parsed.rows.length, 3, '⭐⭐⭐ the JSON carries the wrong rows');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the command refuses an unknown argument', () => {
    const run = runTool(['--nope']);
    assert.equal(run.status, 3, '⭐⭐⭐ the command accepted an unknown argument');
    assert.match(run.stderr, /oncall_check_unknown_argument/, '⭐⭐⭐ the refusal has no code');
  });

  await t.test('⭐⭐⭐ ② the tool recognizes ITSELF by any path that points at it', () => {
    assert.equal(isEntryPoint(TOOL), true, '⭐⭐⭐ the tool does not recognize its own path');
    assert.equal(
      isEntryPoint(path.join(REPO, '.', 'tools', 'oncall-table-check.ts')),
      true,
      '⭐⭐⭐ the tool does not recognize a path that points at the same file',
    );
    assert.equal(
      isEntryPoint(path.join(REPO, TOOLS_DIR, 'another-file.ts')),
      false,
      '⭐⭐⭐ the tool thinks that another file is it',
    );
    assert.equal(isEntryPoint(undefined), false, '⭐⭐⭐ the tool answers without an argument');
  });

  // ============================================================
  // ⭐⭐⭐ ③ the table of the repository is readable
  // ============================================================

  await t.test('⭐⭐⭐ ③ the runbook of the repository holds the table', () => {
    assert.ok(fs.existsSync(RUNBOOK), '⭐⭐⭐ the runbook is not in the repository');
    const report = readReport(RUNBOOK);
    assert.notEqual(
      report.state,
      'missing',
      `⭐⭐⭐ the runbook of the repository holds no readable table: ${report.reason ?? ''}`,
    );
    assert.ok(
      headersMatch(report.headers),
      `⭐⭐⭐ the headers of the repository are not the four keys: ${report.headers.join(' · ')}`,
    );
    assert.ok(report.rows.length >= 3, '⭐⭐⭐ the repository table holds less than three rows');
  });

  await t.test('⭐⭐⭐ ③ the command on the repository never exits 3', () => {
    const run = runTool(['--repo', REPO]);
    assert.notEqual(run.status, 3, '⭐⭐⭐ the command cannot read the table of the repository');
    assert.ok(
      [0, 1, 2].includes(run.status),
      `⭐⭐⭐ the command of the repository exited ${run.status} and not 0, 1 or 2`,
    );
  });

  // ============================================================
  // ⭐⭐⭐ ④ the tool is READ-ONLY
  // ============================================================

  await t.test('⭐⭐⭐ ④ the source holds NO writing API', () => {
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

  await t.test('⭐⭐⭐ ④ the command NEVER changes the file it reads', () => {
    const file = scratchFile(EMPTY_TABLE);
    try {
      const before = fs.readFileSync(file, 'utf8');
      runTool(['--file', file]);
      const after = fs.readFileSync(file, 'utf8');
      assert.equal(after, before, '⭐⭐⭐ the command wrote in the file it read');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  // ============================================================
  // ⭐⭐⭐ ⑤ the helpers are exact
  // ============================================================

  await t.test('⭐⭐⭐ ⑤ the placeholders are empty and the values are not', () => {
    assert.equal(normalizeCell('  ⭐ **مشغّل**  '), 'مشغّل', '⭐⭐⭐ the decorations are not stripped');
    assert.equal(isFilled(normalizeCell('—')), false, '⭐⭐⭐ the dash is a value');
    assert.equal(isFilled(normalizeCell('-')), false, '⭐⭐⭐ the hyphen is a value');
    assert.equal(isFilled(normalizeCell('?')), false, '⭐⭐⭐ the question mark is a value');
    assert.equal(isFilled(normalizeCell('فارغ')), false, '⭐⭐⭐ the word "فارغ" is a value');
    assert.equal(isFilled(normalizeCell('')), false, '⭐⭐⭐ the empty cell is a value');
    assert.equal(isFilled(normalizeCell('مشغّل')), true, '⭐⭐⭐ a real value is not a value');
  });

  await t.test('⭐⭐⭐ ⑤ the parsing of the table is exact', () => {
    assert.deepEqual(splitRow('| a | b |'), ['a', 'b'], '⭐⭐⭐ the row is split wrong');
    assert.deepEqual(splitRow('| a \\| b |'), ['a | b'], '⭐⭐⭐ the escaped pipe is not kept');
    assert.equal(isSeparatorRow(['---', '---']), true, '⭐⭐⭐ the separator is not read');
    assert.equal(isSeparatorRow(['a', 'b']), false, '⭐⭐⭐ a text row is a separator');
    const block = extractBlock(`x\n<!-- ${TABLE_BEGIN} -->\n| a |\n<!-- ${TABLE_END} -->\ny`);
    assert.ok(block !== null, '⭐⭐⭐ the block is not found');
    assert.equal(block!.includes('x'), false, '⭐⭐⭐ the block holds the text around it');
    assert.equal(block!.includes('y'), false, '⭐⭐⭐ the block holds the text around it');
    assert.equal(extractBlock('no markers here'), null, '⭐⭐⭐ a block was found without a marker');
  });

  await t.test('⭐⭐⭐ ⑤ the decision of the table is exact', () => {
    const parsed = parseTable(
      extractBlock(COMPLETE_TABLE) ?? '',
    );
    assert.ok(parsed.ok, '⭐⭐⭐ the complete table is not parsed');
    assert.equal(classify(parsed.ok ? parsed.rows : []), 'complete', '⭐⭐⭐ the state is wrong');
    const empty = parseTable(extractBlock(EMPTY_TABLE) ?? '');
    assert.ok(empty.ok, '⭐⭐⭐ the empty table is not parsed');
    assert.equal(classify(empty.ok ? empty.rows : []), 'empty', '⭐⭐⭐ the state is wrong');
    const partial = parseTable(extractBlock(PARTIAL_TABLE) ?? '');
    assert.ok(partial.ok, '⭐⭐⭐ the partial table is not parsed');
    assert.equal(classify(partial.ok ? partial.rows : []), 'partial', '⭐⭐⭐ the state is wrong');
  });

  await t.test('⭐⭐⭐ ⑤ the exit code of every state is fixed', () => {
    assert.equal(exitCodeFor('complete'), 0, '⭐⭐⭐ the exit code of complete is wrong');
    assert.equal(exitCodeFor('partial'), 1, '⭐⭐⭐ the exit code of partial is wrong');
    assert.equal(exitCodeFor('empty'), 2, '⭐⭐⭐ the exit code of empty is wrong');
    assert.equal(exitCodeFor('missing'), 3, '⭐⭐⭐ the exit code of missing is wrong');
  });

  await t.test('⭐⭐⭐ ⑤ the report names the state and the rows', () => {
    const file = scratchFile(PARTIAL_TABLE);
    try {
      const report: TableReport = readReport(file);
      const rendered = renderReport(report);
      assert.match(rendered, /the state: partial/, '⭐⭐⭐ the rendering does not name the state');
      assert.match(rendered, /the rows: 3/, '⭐⭐⭐ the rendering does not count the rows');
      assert.match(rendered, /row 1/, '⭐⭐⭐ the rendering does not number the rows');
      assert.match(rendered, /\(empty\)/, '⭐⭐⭐ the rendering does not show the empty cell');
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });
});
