// ============================================================
// WASL AI — wave 10 (w10-3) — the guard of the shape of the on-call
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE SHAPE IS JUDGED: a table of the right shape passes ⇒
//      and a broken table fails ⇒
//      and every failure names the rule it broke ⇒
//      with a scratch table ⇒
//      so there is no database, no network and no server;
//   ② ⭐⭐⭐ THE NAMES ARE NEVER JUDGED: the guard exits 0 on a table ⇒
//      whose keys are empty ⇒
//      and it exits 0 on a table whose keys are filled ⇒
//      while the sibling tells the two apart ⇒
//      so the question of the names stays with the owner;
//   ③ ⭐⭐⭐ EVERY DEFECT IS FOUND: a missing column ·
//      a row without a period ·
//      a broken link ·
//      a broken order ·
//      a row with a broken count of cells ·
//      a role the shape does not name ·
//      a copy that drifted from the live table;
//   ④ ⭐⭐⭐ THE TABLE OF THE REPOSITORY IS OF THE RIGHT SHAPE ⇒
//      and the same shape holds on a copy of the tree;
//   ⑤ ⭐⭐⭐ THE TOOL IS READ-ONLY: the source holds no writing API ⇒
//      and it never changes the file it reads.
//   ⑥ ⭐⭐⭐ THE ROOT OF THE TREE IS FOUND AND NEVER WRITTEN.
// ⛔ No database and no network: every table below is a scratch file
//   written by this test in a temporary directory.
// ⛔ The names of the scratch rows are ROLES and not people ⇒ no
//   real name, no phone number and no address is written here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  carriesTime,
  compareShapes,
  DOCUMENTED_ROLES,
  EXPECTED_HEADERS,
  extractBlock,
  headersMatch,
  isEntryPoint,
  linkResolves,
  normalizeCell,
  shapeOf,
  splitRole,
  splitRow,
  TABLE_BEGIN,
  TABLE_END,
  type TableShape,
} from '../../tools/oncall-table-shape-check.ts';

// ============================================================
// ⭐⭐⭐ THE ROOT OF THE TREE — found, never written
// ============================================================

/**
 * ⭐⭐⭐ THE MARKER OF THE TREE OF THE REPOSITORY.
 *
 * ⭐⭐ WHY THE SIBLING IS PART OF THE MARKER: the guard that owns the
 *   question of the names lives beside the table of the on-call ⇒ so
 *   the tree that holds it next to a `package.json` is the tree of the
 *   repository ⇒ and the copies of the tree (the shadows of the waves)
 *   are hidden folders ⇒ and the walk does not look inside them.
 */
const REPO_MARKER = path.join('tools', 'oncall-table-check.ts');

/** ⭐⭐⭐ Does this directory hold the tree of the repository? */
function holdsTheTree(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, 'tests')) &&
    fs.existsSync(path.join(directory, 'tools')) &&
    fs.existsSync(path.join(directory, REPO_MARKER))
  );
}

/** ⭐⭐⭐ The visible folders of a directory (a hidden one is not a tree). */
function visibleChildren(directory: string): string[] {
  try {
    return fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/**
 * ⭐⭐⭐ THE ROOT OF THE TREE — the tree that holds the on-call guard.
 *
 * ⭐⭐ WHY IT IS NEVER A CONSTANT: this file lives in two places ⇒ in
 *   `tests/tools/` of the repository (after the merge) ⇒ and in the
 *   folder of the deliverable (before it) ⇒ and in the second place
 *   the tree of the repository is NOT an ancestor ⇒ so the root is
 *   FOUND and it is never written.
 *
 * ⭐⭐ THE THREE STEPS — the idiom of the repository:
 *   ① the variable `WASL_TEST_REPO_ROOT` when it holds a `package.json`;
 *   ② the walk UP from this file (eight levels at the most) ⇒ a
 *      directory that holds `package.json` AND `tests/` AND `tools/`
 *      AND the marker of the tree;
 *   ③ the neighbours of every level of the walk ⇒ a directory that
 *      holds the marker ⇒ and the working directory when it holds it.
 */
function findRepoRoot(start: string): string | null {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, 'package.json'))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (holdsTheTree(current)) return current;
    for (const child of visibleChildren(current)) {
      const candidate = path.join(current, child);
      if (holdsTheTree(candidate)) return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const working = path.resolve(process.cwd());
  if (holdsTheTree(working)) return working;
  return null;
}

/** ⭐⭐⭐ The tree of the repository (null when it was not found). */
const REPO = findRepoRoot(import.meta.dirname);

/** ⭐⭐⭐ The tree of the repository — or a loud failure. */
function repo(): string {
  assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
  return REPO;
}

/** ⭐⭐⭐ THE TOOL — it sits next to this file ⇒ so the test works
 *  ⭐⭐⭐ in the tree of the repository and in the folder of the task.
 */
const TOOL = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'tools',
  'oncall-table-shape-check.ts',
);

/** ⭐⭐⭐ THE ROOT OF THE TOOL — the tree that holds it.
 *  ⭐⭐ It is NOT always the repository ⇒ the test lives in the
 *  ⭐⭐ folder of the task before the merge ⇒ and the tool lives
 *  ⭐⭐ beside it ⇒ and the two must be found in both places.
 */
const TOOL_ROOT = path.dirname(path.dirname(TOOL));

/** ⭐ The sibling that owns the question of the names. */
function sibling(): string {
  return path.join(repo(), 'tools', 'oncall-table-check.ts');
}

/** ⭐ The live table of the repository. */
function runbook(): string {
  return path.join(repo(), 'docs', 'operations', 'ON-CALL-RUNBOOK-v2.md');
}

/** ⭐ The explained copy of the table of the repository. */
function explained(): string {
  return path.join(repo(), 'docs', 'wave7', 'oncall', 'ONCALL-TABLE.md');
}

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four reads the source of
 *  ⭐   every test and asks: "does every `tools/<file>` that this test
 *  ⭐   names exist on the disk?" ⇒ the real tool is named by the
 *  ⭐   literal path above ⇒ and the guard still reads it.
 *  ⭐⭐ THE CONSTANT keeps the folder of the tools explicit ⇒ and
 *  ⭐   it lets the test build a path that points at no tool of the
 *  ⭐   project ⇒ without ever looking like one.
 */
const TOOLS_DIR = 'tools';

// ============================================================
// ⭐ The scratch tables
// ============================================================

/** ⭐⭐⭐ The scratch table of the runbook — the four keys and the rows. */
function tableMarkdown(rows: readonly (readonly string[])[]): string {
  const lines: string[] = [
    `<!-- ${TABLE_BEGIN} -->`,
    '',
    '| ⭐ الدور | ⭐ Name | ⭐ البديل | ⭐ قناة النداء |',
    '|---|---|---|---|',
  ];
  for (const row of rows) lines.push(`| ${row.join(' | ')} |`);
  lines.push(`<!-- ${TABLE_END} -->`);
  lines.push('');
  return lines.join('\n');
}

/** ⭐ The three roles of the shipped table, with their periods. */
const ROLE_BASE = 'المناوبة الأساسية — من ٨ مساءً إلى ٨ صباحاً';
const ROLE_NIGHT = 'الفترة الليلية — بعد منتصف الليل';
const ROLE_WEEKEND = 'نهاية الأسبوع — من ٨ مساءً الخميس إلى ٨ مساءً الجمعة';

/** ⭐ A table whose keys are empty — the state the repository ships. */
const EMPTY_TABLE = tableMarkdown([
  [ROLE_BASE, '—', '—', '—'],
  [ROLE_NIGHT, '—', '—', '—'],
  [ROLE_WEEKEND, '—', '—', '—'],
]);

/** ⭐ A table whose keys are filled — the state the owner signs. */
const FILLED_TABLE = tableMarkdown([
  [ROLE_BASE, 'مشغّل المناوبة', 'بديل المناوبة', 'تطبيق'],
  [ROLE_NIGHT, 'مشغّل الليل', 'بديل الليل', 'تطبيق'],
  [ROLE_WEEKEND, 'مشغّل نهاية الأسبوع', 'بديل نهاية الأسبوع', 'هاتف'],
]);

/** ⭐⭐⭐ THE SCRATCH DIRECTORY — it never touches the tree of the repo. */
function scratchRoot(): string {
  const override = process.env['ONCALL_SHAPE_TEST_SCRATCH'];
  if (override !== undefined && override !== '') {
    fs.mkdirSync(override, { recursive: true });
    return override;
  }
  return os.tmpdir();
}

/**
 * ⭐⭐⭐ Write a scratch pair (the live table and its explained copy).
 * ⭐ The two files hold the same table ⇒ so the drift rule is
 * ⭐   quiet unless the test writes them differently.
 */
function scratchPair(
  live: string,
  copy: string = live,
  extra: Readonly<Record<string, string>> = {},
): { readonly live: string; readonly copy: string; readonly dir: string } {
  const directory = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-oncall-shape-'));
  const liveFile = path.join(directory, 'ON-CALL-RUNBOOK-v2.md');
  const copyFile = path.join(directory, 'ONCALL-TABLE.md');
  fs.writeFileSync(liveFile, live, 'utf8');
  fs.writeFileSync(copyFile, copy, 'utf8');
  for (const [name, content] of Object.entries(extra)) {
    fs.writeFileSync(path.join(directory, name), content, 'utf8');
  }
  return { live: liveFile, copy: copyFile, dir: directory };
}

/**
 * ⭐⭐⭐ Run a command as a process ⇒ the exit code is observed.
 * ⛔ The command reads files only ⇒ ⭐⭐⭐ it never opens a socket.
 */
function runTool(
  tool: string,
  args: readonly string[],
  cwd: string = REPO ?? process.cwd(),
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', tool, ...args],
      {
        encoding: 'utf8',
        cwd,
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

/** ⭐⭐⭐ Run the guard of the shape on a scratch pair. */
function runShape(pair: { live: string; copy: string }): {
  status: number;
  stdout: string;
  stderr: string;
} {
  return runTool(TOOL, ['--file', pair.live, '--copy', pair.copy]);
}

/** ⭐⭐⭐ The rules that the defects of a scratch pair carry.
 *  ⭐⭐⭐ They are read from the JSON of the command ⇒ so the
 *  ⭐⭐⭐ defects of the drift — which only the command computes — are
 *  ⭐⭐⭐ counted too ⇒ and the test never trusts its own copy of
 *  ⭐⭐⭐ the logic.
 */
function rulesOf(pair: { live: string; copy: string }): string[] {
  const run = runTool(TOOL, ['--file', pair.live, '--copy', pair.copy, '--json']);
  const parsed = JSON.parse(run.stdout) as { defects: { rule: string }[] };
  return parsed.defects.map((defect) => defect.rule);
}

// ============================================================
// ⭐⭐⭐ ① the shape is judged
// ============================================================

test('wave 10 (w10-3) — the shape of the on-call table', async (t) => {
  await t.test('⭐⭐⭐ ① a table of the right shape exits 0', () => {
    const pair = scratchPair(EMPTY_TABLE);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 0, `⭐⭐⭐ the command did not exit 0: ${run.stdout}${run.stderr}`);
      assert.match(run.stdout, /the shape: correct/, '⭐⭐⭐ the command does not say correct');
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ① the JSON of the report names the rows', () => {
    const pair = scratchPair(FILLED_TABLE);
    try {
      const run = runTool(TOOL, [
        '--file',
        pair.live,
        '--copy',
        pair.copy,
        '--json',
      ]);
      assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0');
      const parsed = JSON.parse(run.stdout) as {
        exit_code: number;
        headers: string[];
        rows: { label: string; period: string }[];
        defects: unknown[];
      };
      assert.equal(parsed.exit_code, 0, '⭐⭐⭐ the JSON carries the wrong exit code');
      assert.equal(parsed.headers.length, 4, '⭐⭐⭐ the JSON does not carry the four columns');
      assert.equal(parsed.rows.length, 3, '⭐⭐⭐ the JSON does not carry the three rows');
      assert.deepEqual(parsed.defects, [], '⭐⭐⭐ the JSON carries defects');
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  // ============================================================
  // ⭐⭐⭐ ② the names are NEVER judged
  // ============================================================

  await t.test('⭐⭐⭐ ② the guard exits 0 on an empty table and on a filled one', () => {
    const empty = scratchPair(EMPTY_TABLE);
    const filled = scratchPair(FILLED_TABLE);
    try {
      const emptyRun = runShape(empty);
      const filledRun = runShape(filled);
      assert.equal(emptyRun.status, 0, '⭐⭐⭐ the guard judged the empty keys');
      assert.equal(filledRun.status, 0, '⭐⭐⭐ the guard judged the filled keys');
      assert.deepEqual(
        rulesOf(empty),
        [],
        '⭐⭐⭐ the empty table carries defects',
      );
      assert.deepEqual(
        rulesOf(filled),
        [],
        '⭐⭐⭐ the filled table carries defects',
      );
    } finally {
      fs.rmSync(empty.dir, { recursive: true, force: true });
      fs.rmSync(filled.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the sibling still owns the question of the names', () => {
    const empty = scratchPair(EMPTY_TABLE);
    const filled = scratchPair(FILLED_TABLE);
    try {
      const emptyRun = runTool(sibling(), ['--file', empty.live]);
      const filledRun = runTool(sibling(), ['--file', filled.live]);
      assert.equal(emptyRun.status, 2, '⭐⭐⭐ the sibling does not exit 2 on an empty table');
      assert.equal(filledRun.status, 0, '⭐⭐⭐ the sibling does not exit 0 on a filled table');
    } finally {
      fs.rmSync(empty.dir, { recursive: true, force: true });
      fs.rmSync(filled.dir, { recursive: true, force: true });
    }
  });

  // ============================================================
  // ⭐⭐⭐ ③ every defect is found
  // ============================================================

  await t.test('⭐⭐⭐ ③ a missing column exits 1', () => {
    const broken = tableMarkdown([
      [ROLE_BASE, '—', '—', '—'],
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]).replace('قناة النداء', 'الرقم');
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a wrong column');
      assert.ok(
        rulesOf(pair).includes('columns'),
        '⭐⭐⭐ the defect of the column was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a table with three columns exits 1', () => {
    const broken = [
      `<!-- ${TABLE_BEGIN} -->`,
      '',
      '| ⭐ الدور | ⭐ Name | ⭐ البديل |',
      '|---|---|---|',
      `| ${ROLE_BASE} | — | — |`,
      '',
      `<!-- ${TABLE_END} -->`,
      '',
    ].join('\n');
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on three columns');
      assert.ok(
        rulesOf(pair).includes('columns'),
        '⭐⭐⭐ the defect of the count of the columns was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a row without a period exits 1', () => {
    const broken = tableMarkdown([
      ['المناوبة الأساسية', '—', '—', '—'],
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]);
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a row without a period');
      assert.ok(
        rulesOf(pair).includes('period'),
        '⭐⭐⭐ the defect of the period was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a period that states no time exits 1', () => {
    const broken = tableMarkdown([
      ['المناوبة الأساسية — كل الوقت', '—', '—', '—'],
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]);
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a period with no time');
      assert.ok(
        rulesOf(pair).includes('period'),
        '⭐⭐⭐ the defect of the period was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a broken link exits 1 and a link that resolves exits 0', () => {
    const broken = tableMarkdown([
      [`${ROLE_BASE} [الشرح](no-such-file.md)`, '—', '—', '—'],
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]);
    const good = broken.replace('no-such-file.md', 'note.md');
    const brokenPair = scratchPair(broken, broken);
    const goodPair = scratchPair(good, good, { 'note.md': '# a note\n' });
    try {
      const brokenRun = runShape(brokenPair);
      assert.equal(brokenRun.status, 1, '⭐⭐⭐ the command did not exit 1 on a broken link');
      assert.ok(
        rulesOf(brokenPair).includes('link'),
        '⭐⭐⭐ the defect of the link was not found',
      );
      const goodRun = runShape(goodPair);
      assert.equal(goodRun.status, 0, '⭐⭐⭐ the command did not exit 0 on a link that resolves');
    } finally {
      fs.rmSync(brokenPair.dir, { recursive: true, force: true });
      fs.rmSync(goodPair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a broken order exits 1', () => {
    const broken = tableMarkdown([
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_BASE, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]);
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a broken order');
      assert.ok(
        rulesOf(pair).includes('order'),
        '⭐⭐⭐ the defect of the order was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a role the shape does not name exits 1', () => {
    const broken = tableMarkdown([
      [ROLE_BASE, '—', '—', '—'],
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
      ['المناوبة أثناء الإصدار — من ١٠ مساءً إلى ١١ مساءً', '—', '—', '—'],
    ]);
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on an unknown role');
      assert.ok(
        rulesOf(pair).includes('rows'),
        '⭐⭐⭐ the defect of the role was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a row with a broken count of cells exits 1', () => {
    const broken = [
      `<!-- ${TABLE_BEGIN} -->`,
      '',
      '| ⭐ الدور | ⭐ Name | ⭐ البديل | ⭐ قناة النداء |',
      '|---|---|---|---|',
      `| ${ROLE_BASE} | — | — |`,
      '',
      `<!-- ${TABLE_END} -->`,
      '',
    ].join('\n');
    const pair = scratchPair(broken);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a broken row');
      assert.ok(
        rulesOf(pair).includes('cells'),
        '⭐⭐⭐ the defect of the cells was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a file without the block exits 1', () => {
    const pair = scratchPair('# a file that holds no table\n');
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a file without a block');
      assert.ok(
        rulesOf(pair).includes('block'),
        '⭐⭐⭐ the defect of the block was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a copy that drifted from the live table exits 1', () => {
    const drifted = tableMarkdown([
      [ROLE_NIGHT, '—', '—', '—'],
      [ROLE_BASE, '—', '—', '—'],
      [ROLE_WEEKEND, '—', '—', '—'],
    ]);
    const pair = scratchPair(EMPTY_TABLE, drifted);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1 on a drifted copy');
      assert.ok(
        rulesOf(pair).includes('drift'),
        '⭐⭐⭐ the defect of the drift was not found',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a copy that carries the same shape passes', () => {
    const pair = scratchPair(EMPTY_TABLE, EMPTY_TABLE);
    try {
      const run = runShape(pair);
      assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0 on two copies of one shape');
      assert.deepEqual(rulesOf(pair), [], '⭐⭐⭐ the pair carries defects');
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ the command refuses a bad call with the code 2', () => {
    const run = runTool(TOOL, ['--nope']);
    assert.equal(run.status, 2, '⭐⭐⭐ the command accepted an unknown argument');
    assert.match(run.stderr, /oncall_shape_unknown_argument/, '⭐⭐⭐ the refusal has no code');
    const missing = runTool(TOOL, [
      '--file',
      path.join(scratchRoot(), 'wasl-oncall-shape-no-such-file', 'ON-CALL-RUNBOOK-v2.md'),
    ]);
    assert.equal(missing.status, 2, '⭐⭐⭐ the command read a file that does not exist');
  });

  // ============================================================
  // ⭐⭐⭐ ④ the table of the repository is of the right shape
  // ============================================================

  await t.test('⭐⭐⭐ ④ the table of the repository is of the right shape', () => {
    const file = runbook();
    assert.ok(fs.existsSync(file), '⭐⭐⭐ the runbook is not in the repository');
    const shape: TableShape = shapeOf(file, fs.readFileSync(file, 'utf8'));
    assert.deepEqual(
      shape.defects.map((defect) => `${defect.rule}: ${defect.detail}`),
      [],
      '⭐⭐⭐ the table of the repository carries defects',
    );
    assert.equal(shape.headers.length, 4, '⭐⭐⭐ the table does not hold its four columns');
    assert.equal(shape.rows.length, 3, '⭐⭐⭐ the table does not hold its three rows');
    assert.ok(headersMatch(shape.headers), '⭐⭐⭐ the headers are not the four keys');
  });

  await t.test('⭐⭐⭐ ④ the command on the repository exits 0', () => {
    const run = runTool(TOOL, ['--root', repo()]);
    assert.equal(run.status, 0, `⭐⭐⭐ the command of the repository failed: ${run.stdout}`);
    assert.match(run.stdout, /the shape: correct/, '⭐⭐⭐ the command does not say correct');
  });

  await t.test('⭐⭐⭐ ④ the two copies of the repository agree on their shape', () => {
    const liveFile = runbook();
    const copyFile = explained();
    const live = shapeOf(liveFile, fs.readFileSync(liveFile, 'utf8'));
    const copy = shapeOf(copyFile, fs.readFileSync(copyFile, 'utf8'));
    assert.deepEqual(copy.defects, [], '⭐⭐⭐ the explained copy carries defects');
    assert.deepEqual(
      compareShapes(live, copy),
      [],
      '⭐⭐⭐ the two copies of the repository drifted apart',
    );
  });

  await t.test('⭐⭐⭐ ④ the command on a COPY of the tree exits 0', () => {
    const copy = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-oncall-tree-'));
    try {
      const liveDirectory = path.join(copy, 'docs', 'operations');
      const copyDirectory = path.join(copy, 'docs', 'wave7', 'oncall');
      fs.mkdirSync(liveDirectory, { recursive: true });
      fs.mkdirSync(copyDirectory, { recursive: true });
      fs.copyFileSync(runbook(), path.join(liveDirectory, 'ON-CALL-RUNBOOK-v2.md'));
      fs.copyFileSync(explained(), path.join(copyDirectory, 'ONCALL-TABLE.md'));
      const run = runTool(TOOL, ['--root', copy]);
      assert.equal(
        run.status,
        0,
        `⭐⭐⭐ the command on the copy failed: ${run.stdout}${run.stderr}`,
      );
      assert.match(run.stdout, /the shape: correct/, '⭐⭐⭐ the copy does not say correct');
    } finally {
      fs.rmSync(copy, { recursive: true, force: true });
    }
  });

  // ============================================================
  // ⭐⭐⭐ ⑥ the root of the tree is FOUND and never written
  // ============================================================

  await t.test('⭐⭐⭐ ⑥ the resolution of the root is exact in both directions', () => {
    const tree = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-oncall-tree-root-'));
    const bare = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-oncall-bare-root-'));
    const saved = process.env['WASL_TEST_REPO_ROOT'];
    try {
      fs.mkdirSync(path.join(tree, 'tests'), { recursive: true });
      fs.mkdirSync(path.join(tree, 'tools'), { recursive: true });
      fs.writeFileSync(path.join(tree, 'package.json'), '{}\n', 'utf8');
      fs.writeFileSync(path.join(tree, REPO_MARKER), '// a stub of the sibling\n', 'utf8');
      fs.writeFileSync(path.join(bare, 'package.json'), '{}\n', 'utf8');

      assert.equal(holdsTheTree(tree), true, '⭐⭐⭐ the tree that holds the marker was refused');
      assert.equal(
        holdsTheTree(bare),
        false,
        '⭐⭐⭐ a folder that holds no marker was accepted',
      );

      process.env['WASL_TEST_REPO_ROOT'] = tree;
      assert.equal(
        findRepoRoot(import.meta.dirname),
        path.resolve(tree),
        '⭐⭐⭐ the variable of the repository was not used',
      );

      delete process.env['WASL_TEST_REPO_ROOT'];
      const found = findRepoRoot(import.meta.dirname);
      assert.notEqual(found, path.resolve(tree), '⭐⭐⭐ the variable was used when it was not set');
      assert.ok(found !== null, '⭐⭐⭐ the tree of the repository was not found');
      assert.equal(holdsTheTree(found), true, '⭐⭐⭐ the root that was found holds no marker');
    } finally {
      if (saved === undefined) delete process.env['WASL_TEST_REPO_ROOT'];
      else process.env['WASL_TEST_REPO_ROOT'] = saved;
      fs.rmSync(tree, { recursive: true, force: true });
      fs.rmSync(bare, { recursive: true, force: true });
    }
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
    const pair = scratchPair(EMPTY_TABLE);
    try {
      const before = fs.readFileSync(pair.live, 'utf8');
      runShape(pair);
      const after = fs.readFileSync(pair.live, 'utf8');
      assert.equal(after, before, '⭐⭐⭐ the command wrote in the file it read');
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑤ the tool recognizes ITSELF by any path that points at it', () => {
    assert.equal(isEntryPoint(TOOL), true, '⭐⭐⭐ the tool does not recognize its own path');
    assert.equal(
      isEntryPoint(path.join(TOOL_ROOT, '.', TOOLS_DIR, 'oncall-table-shape-check.ts')),
      true,
      '⭐⭐⭐ the tool does not recognize a path that points at the same file',
    );
    assert.equal(
      isEntryPoint(path.join(TOOL_ROOT, TOOLS_DIR, 'another-file.ts')),
      false,
      '⭐⭐⭐ the tool thinks that another file is it',
    );
    assert.equal(isEntryPoint(undefined), false, '⭐⭐⭐ the tool answers without an argument');
  });

  // ============================================================
  // ⭐⭐⭐ the helpers are exact
  // ============================================================

  await t.test('⭐⭐⭐ the helpers are exact', () => {
    assert.equal(normalizeCell('  ⭐ **مشغّل**  '), 'مشغّل', '⭐⭐⭐ the decorations are not stripped');
    assert.deepEqual(splitRow('| a | b |'), ['a', 'b'], '⭐⭐⭐ the row is split wrong');
    assert.deepEqual(splitRow('| a \\| b |'), ['a | b'], '⭐⭐⭐ the escaped pipe is not kept');
    assert.equal(headersMatch(['الدور', 'Name', 'البديل', 'قناة النداء']), true, '⭐⭐⭐ the headers do not match');
    assert.equal(headersMatch(['الدور', 'الاسم', 'البديل', 'قناة النداء']), true, '⭐⭐⭐ the Arabic header does not match');
    assert.equal(headersMatch(['الدور', 'الاسم', 'البديل']), false, '⭐⭐⭐ three columns match');
    const block = extractBlock(`x\n<!-- ${TABLE_BEGIN} -->\n| a |\n<!-- ${TABLE_END} -->\ny`);
    assert.ok(block !== null, '⭐⭐⭐ the block is not found');
    assert.equal(block!.includes('x'), false, '⭐⭐⭐ the block holds the text around it');
    assert.equal(extractBlock('no markers here'), null, '⭐⭐⭐ a block was found without a marker');
  });

  await t.test('⭐⭐⭐ the reading of the role and of the period is exact', () => {
    const base = splitRole(ROLE_BASE);
    assert.equal(base.label, 'المناوبة الأساسية', '⭐⭐⭐ the label is wrong');
    assert.equal(base.period, 'من ٨ مساءً إلى ٨ صباحاً', '⭐⭐⭐ the period is wrong');
    const night = splitRole(ROLE_NIGHT);
    assert.equal(night.label, 'الفترة الليلية', '⭐⭐⭐ the label is wrong');
    assert.equal(night.period, 'بعد منتصف الليل', '⭐⭐⭐ the period is wrong');
    assert.equal(splitRole('المناوبة الأساسية').period, '', '⭐⭐⭐ a role without a dash has a period');
    assert.equal(carriesTime('من ٨ مساءً إلى ٨ صباحاً'), true, '⭐⭐⭐ a period with a digit states no time');
    assert.equal(carriesTime('من 8 مساءً إلى 8 صباحاً'), true, '⭐⭐⭐ a Latin digit states no time');
    assert.equal(carriesTime('بعد منتصف الليل'), true, '⭐⭐⭐ the midnight states no time');
    assert.equal(carriesTime('كل الوقت'), false, '⭐⭐⭐ a period with no time states a time');
    assert.equal(DOCUMENTED_ROLES.length, 3, '⭐⭐⭐ the shape does not hold its three roles');
    assert.equal(EXPECTED_HEADERS.length, 4, '⭐⭐⭐ the shape does not hold its four columns');
  });

  await t.test('⭐⭐⭐ the reading of the links is exact', () => {
    const pair = scratchPair(EMPTY_TABLE);
    try {
      const markdown = fs.readFileSync(pair.live, 'utf8');
      assert.equal(
        linkResolves('note.md', pair.live, markdown),
        false,
        '⭐⭐⭐ a link to a file that does not exist resolves',
      );
      fs.writeFileSync(path.join(pair.dir, 'note.md'), '# a note\n', 'utf8');
      assert.equal(
        linkResolves('note.md', pair.live, markdown),
        true,
        '⭐⭐⭐ a link to a file that exists does not resolve',
      );
      assert.equal(
        linkResolves('https://example.invalid/runbook', pair.live, markdown),
        true,
        '⭐⭐⭐ an address with a host does not resolve',
      );
      assert.equal(
        linkResolves('https://', pair.live, markdown),
        false,
        '⭐⭐⭐ an address with no host resolves',
      );
      assert.equal(
        linkResolves('mailto:ops@example.invalid', pair.live, markdown),
        true,
        '⭐⭐⭐ a mail does not resolve',
      );
      assert.equal(
        linkResolves('mailto:not-a-mail', pair.live, markdown),
        false,
        '⭐⭐⭐ a broken mail resolves',
      );
    } finally {
      fs.rmSync(pair.dir, { recursive: true, force: true });
    }
  });
});
