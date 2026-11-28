// ============================================================
// WASL AI — W10-2 — the check mode of the tool of the open items
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL · no database ·
//      no server · no network):
//   ① ⭐⭐⭐ THE CHECK MODE BUILDS THE RESULT AND WRITES NOTHING:
//      the flag `--check` prints the whole result of the run ⇒ and
//      the folder of the output is not even created ⇒ and the tree
//      of the repository is the same before and after (the state of
//      `git status --porcelain` is compared byte by byte).
//   ② ⭐⭐⭐ THE CHECK MODE PRINTS THE SAME NUMBERS: the block of the
//      numbers of the check run is BYTE-IDENTICAL to the block of the
//      numbers of the writing run ⇒ and the bytes and the lines that
//      the check mode announces are the bytes and the lines of the two
//      files of the writing run ⇒ so the result is BUILT and not
//      skipped.
//   ③ ⭐⭐⭐ THE DEFAULT BEHAVIOUR IS UNCHANGED: without the flag the
//      two files are written ⇒ and two runs give the same bytes
//      ⇒ and
//      the numbers that are printed are the numbers of the payload.
//   ④ ⭐⭐⭐ THE EXIT CODE DOES NOT CHANGE: the code 0 on the board of
//      the repository and the code 1 on a drifted board ⇒ in BOTH
//      modes ⇒ and the refusal writes nothing in either mode.
//
// ⛔ THE TOOL IS EXERCISED FROM THE TREE THAT HOLDS THIS FILE ⇒ so
//    the proof runs against the copy that is delivered.
// ⛔ THE BOARD AND THE CONTRACT ARE READ FROM THE REPOSITORY (read
//    only) ⇒ and the output of the writing run goes to a scratch
//    folder ⇒ so the repository is never written.
// ⛔ NO DATABASE AND NO NETWORK.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

/** ⭐⭐ THE FOLDER of the tools — a constant ⇒ so the guard of the
 *  constants of wave 4 reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐ THE NAME of the tool of this wave. */
const TOOL_NAME = 'build-open-items.py';

/** ⭐⭐ THE TREE of this file (the folder that holds `tests/` and `tools/`). */
const TREE = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐ THE TOOL of the tree of this file (the copy under the proof). */
const TOOL = path.join(TREE, TOOLS_DIR, TOOL_NAME);

/**
* ⭐⭐⭐ THE REPOSITORY of the run: the folder that holds `package.json`
*   and the tools ⇒ it is found by walking UP from this file
*   ⇒ and the
*   sibling `wasl-ai` is the second answer (the folder of the wave and
*   the repository are siblings).
*/
function findRepository(start: string): string {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, TOOLS_DIR))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'package.json')) &&
      fs.existsSync(path.join(current, 'tests')) &&
      fs.existsSync(path.join(current, TOOLS_DIR))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  current = path.resolve(start);
  for (;;) {
    const sibling = path.join(current, 'wasl-ai');
    if (
      fs.existsSync(path.join(sibling, 'package.json')) &&
      fs.existsSync(path.join(sibling, TOOLS_DIR))
    ) {
      return sibling;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('⭐⭐⭐ the repository of the run was not found');
}

/** ⭐⭐ THE REPOSITORY of the run (read only). */
const REPOSITORY = findRepository(TREE);

/** ⭐⭐ THE BOARD of the run (the single source of the truth). */
const BOARD = path.join(REPOSITORY, 'docs', 'completion-board.json');

/** ⭐⭐ THE CONTRACT of the keys of the owner (the registry of wave 7). */
const CONTRACT = path.join(REPOSITORY, 'server', 'config', 'owner-decisions.ts');

/** ⭐⭐ THE DEFAULT folder of the output of the tool (the one of the tree). */
const DEFAULT_OUT = path.join(TREE, '.local', 'open-items');

/**
* ⭐⭐ THE ROOT of the scratch of the proof: the ignored folder of the
*   repository when the tree IS the repository ⇒ and the scratch of the
*   delivery folder otherwise ⇒ so the proof never dirties the tree.
*/
const SCRATCH_ROOT = fs.existsSync(path.join(TREE, 'package.json'))
  ? path.join(TREE, '.local', 'w10-2-scratch')
  : path.join(TREE, '.scratch', 'w10-2-scratch');

/** ⭐⭐ ONE RUN of the tool (the code of the exit is read, not raised). */
interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐ The tool, run exactly the way the owner runs it. */
function runTool(args: readonly string[], extra: Record<string, string> = {}): Run {
  const result = spawnSync('python3', [TOOL, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      WASL_BOARD_INVENTORY: BOARD,
      WASL_DECISION_KEYS_CONTRACT: CONTRACT,
      ...extra,
    },
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** ⭐⭐ The state of the tree of the repository (the porcelain of git). */
function gitStatus(): string {
  const result = spawnSync('git', ['-C', REPOSITORY, 'status', '--porcelain'], {
    encoding: 'utf8',
  });
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the state of the repository could not be read: ${result.stderr ?? ''}`,
  );
  return result.stdout ?? '';
}

/** ⭐⭐ The digest of a file (the proof of the byte). */
function digest(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
* ⭐⭐ THE FOLDER of the output, as it is on the disk: the name of every
*   file and its digest ⇒ or null when the folder does not exist.
*/
function snapshot(folder: string): string[] | null {
  if (!fs.existsSync(folder)) return null;
  const found: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      found.push(`${path.relative(folder, full)} ${digest(full)}`);
    }
  };
  walk(folder);
  return found.sort();
}

/** ⭐⭐ A scratch folder of the proof (it is removed at the end). */
function scratch(name: string): string {
  const folder = path.join(SCRATCH_ROOT, name);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  return folder;
}

/**
* ⭐⭐⭐ THE BLOCK OF THE NUMBERS of a run: the lines that are printed
*   before the line that names the written files ⇒ so the block of the
*   check run and the block of the writing run are compared.
*/
function numbersBlock(output: string): string[] {
  const lines = output.split('\n');
  const cut = lines.findIndex(
    (line) => line.startsWith('=== written:') || line.startsWith('=== the check mode'),
  );
  assert.ok(cut > 0, '⭐⭐⭐ the numbers of the run are not printed');
  return lines.slice(0, cut);
}

/** ⭐⭐ THE NUMBERS of the board, as the tool prints them. */
function boardNumbers(output: string): {
  readonly done: number;
  readonly total: number;
  readonly percent: number;
  readonly open: number;
} {
  const found = output.match(/the board: (\d+)\/(\d+) = ([\d.]+)%.*open: (\d+)/);
  assert.ok(found, `⭐⭐⭐ the numbers of the board are not printed: ${output}`);
  return {
    done: Number(found[1]),
    total: Number(found[2]),
    percent: Number(found[3]),
    open: Number(found[4]),
  };
}

/** ⭐⭐ A number that the check mode announces (the bytes · the lines). */
function announced(output: string, pattern: RegExp): number {
  const found = output.match(pattern);
  assert.ok(found, `⭐⭐⭐ the number is not announced: ${pattern.source}`);
  return Number(found[1]);
}

/** ⭐⭐ THE NUMBER of the lines of a text (the last empty line counts). */
function countLines(text: string): number {
  return text.split('\n').length - 1;
}

// ============================================================
// ⭐⭐⭐ THE CHECKS
// ============================================================

/**
* ⭐⭐⭐ ① the check mode builds the result and writes nothing.
*/
export function checkTheCheckModeWritesNothing(): void {
  const folder = scratch('check-writes-nothing');
  try {
    const before = snapshot(DEFAULT_OUT);
    const statusBefore = gitStatus();
    const result = runTool(['--check']);
    assert.equal(
      result.status,
      0,
      `⭐⭐⭐ the check mode refused the board of the repository: ${result.stderr || result.stdout}`,
    );
    assert.match(result.stdout, /nothing was written/, '⭐⭐⭐ the check mode does not say that it wrote nothing');
    assert.deepEqual(
      snapshot(DEFAULT_OUT),
      before,
      '⭐⭐⭐ the check mode touched the folder of the output of the tool',
    );
    assert.equal(gitStatus(), statusBefore, '⭐⭐⭐ the check mode changed the tree of the repository');
    // ⭐⭐⭐ The folder of the output is not even CREATED.
    const never = path.join(folder, 'never-created');
    const second = runTool(['--check'], { WASL_OPEN_ITEMS_OUT: never });
    assert.equal(second.status, 0, '⭐⭐⭐ the check mode refused the board of the repository');
    assert.ok(!fs.existsSync(never), '⭐⭐⭐ the check mode created the folder of the output');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ② the check mode prints the same numbers as the writing run.
*/
export function checkTheCheckModePrintsTheSameNumbers(): void {
  const folder = scratch('check-same-numbers');
  try {
    const checked = runTool(['--check'], { WASL_OPEN_ITEMS_OUT: path.join(folder, 'check') });
    assert.equal(checked.status, 0, `⭐⭐⭐ the check mode refused the board: ${checked.stderr}`);
    const written = runTool([], { WASL_OPEN_ITEMS_OUT: path.join(folder, 'written') });
    assert.equal(written.status, 0, `⭐⭐⭐ the writing run refused the board: ${written.stderr}`);
    assert.deepEqual(
      numbersBlock(checked.stdout),
      numbersBlock(written.stdout),
      '⭐⭐⭐ the numbers of the check mode are not the numbers of the writing run',
    );
    assert.ok(
      !numbersBlock(checked.stdout).join('\n').includes('=== written:'),
      '⭐⭐⭐ the check mode says that it wrote the files',
    );
    // ⭐⭐⭐ THE RESULT IS BUILT: the bytes and the lines that the check
    // ⭐⭐⭐ mode announces are the ones of the files of the writing run.
    const payload = path.join(folder, 'written', 'open-items.json');
    const table = path.join(folder, 'written', 'items-table.md');
    assert.ok(fs.existsSync(payload), '⭐⭐⭐ the writing run did not write the payload');
    assert.ok(fs.existsSync(table), '⭐⭐⭐ the writing run did not write the table');
    assert.equal(
      announced(checked.stdout, /the bytes of the payload: (\d+)/),
      fs.statSync(payload).size,
      '⭐⭐⭐ the bytes that the check mode announces are not the bytes of the payload',
    );
    assert.equal(
      announced(checked.stdout, /the lines of the table: (\d+)/),
      countLines(fs.readFileSync(table, 'utf8')),
      '⭐⭐⭐ the lines that the check mode announces are not the lines of the table',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ③ the default behaviour is unchanged (the two files are written).
*/
export function checkTheDefaultBehaviourStillWrites(): void {
  const folder = scratch('default-writes');
  try {
    const first = path.join(folder, 'first');
    const second = path.join(folder, 'second');
    const one = runTool([], { WASL_OPEN_ITEMS_OUT: first });
    assert.equal(one.status, 0, `⭐⭐⭐ the writing run refused the board: ${one.stderr}`);
    assert.match(one.stdout, /=== written:/, '⭐⭐⭐ the writing run does not name the file it wrote');
    const payload = path.join(first, 'open-items.json');
    const table = path.join(first, 'items-table.md');
    assert.ok(fs.existsSync(payload), '⭐⭐⭐ the writing run did not write the payload');
    assert.ok(fs.existsSync(table), '⭐⭐⭐ the writing run did not write the table');
    // ⭐⭐⭐ THE PRINTED NUMBERS ARE THE NUMBERS OF THE PAYLOAD.
    const parsed = JSON.parse(fs.readFileSync(payload, 'utf8')) as {
      items: { id: string }[];
      totals: {
        board_done: number;
        board_total_items: number;
        board_open: number;
        board_percent: number;
      };
    };
    const numbers = boardNumbers(one.stdout);
    assert.equal(parsed.totals.board_done, numbers.done, '⭐⭐⭐ the done of the payload');
    assert.equal(parsed.totals.board_total_items, numbers.total, '⭐⭐⭐ the total of the payload');
    assert.equal(parsed.totals.board_open, numbers.open, '⭐⭐⭐ the open of the payload');
    assert.equal(parsed.totals.board_percent, numbers.percent, '⭐⭐⭐ the ratio of the payload');
    assert.equal(parsed.items.length, numbers.open, '⭐⭐⭐ the payload holds not every open item');
    // ⭐⭐⭐ TWO RUNS GIVE THE SAME BYTES.
    const other = runTool([], { WASL_OPEN_ITEMS_OUT: second });
    assert.equal(other.status, 0, `⭐⭐⭐ the second run refused the board: ${other.stderr}`);
    assert.equal(
      fs.readFileSync(payload).toString('utf8'),
      fs.readFileSync(path.join(second, 'open-items.json')).toString('utf8'),
      '⭐⭐⭐ the payload is not deterministic',
    );
    assert.equal(
      fs.readFileSync(table).toString('utf8'),
      fs.readFileSync(path.join(second, 'items-table.md')).toString('utf8'),
      '⭐⭐⭐ the table is not deterministic',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ④ the exit code does not change (0 on the board · 1 on a drifted one).
*/
export function checkTheExitCodeDoesNotChange(): void {
  const folder = scratch('exit-code');
  try {
    const good = runTool(['--check'], { WASL_OPEN_ITEMS_OUT: path.join(folder, 'good-check') });
    assert.equal(good.status, 0, `⭐⭐⭐ the check mode refused the board: ${good.stderr}`);
    const goodWrite = runTool([], { WASL_OPEN_ITEMS_OUT: path.join(folder, 'good-write') });
    assert.equal(goodWrite.status, 0, `⭐⭐⭐ the writing run refused the board: ${goodWrite.stderr}`);
    // ⭐⭐⭐ A BOARD THAT DRIFTED: a closed item is opened ⇒ the analysis
    // ⭐⭐⭐ does not cover it ⇒ the tool refuses with the code 1.
    const board = JSON.parse(fs.readFileSync(BOARD, 'utf8')) as {
      items: { id: string; done: boolean }[];
    };
    const closed = board.items.find((item) => item.done === true);
    assert.ok(closed, '⭐⭐⭐ the board holds no closed item');
    closed.done = false;
    const drifted = path.join(folder, 'drifted-board.json');
    fs.writeFileSync(drifted, JSON.stringify(board), 'utf8');
    const badCheck = runTool(['--check'], {
      WASL_BOARD_INVENTORY: drifted,
      WASL_OPEN_ITEMS_OUT: path.join(folder, 'bad-check'),
    });
    assert.equal(badCheck.status, 1, '⭐⭐⭐ the check mode did not refuse the drifted board');
    assert.match(badCheck.stderr, /OPEN ITEMS GUARD FAILED/, '⭐⭐⭐ the refusal is not clear');
    assert.ok(
      !fs.existsSync(path.join(folder, 'bad-check')),
      '⭐⭐⭐ the check mode wrote a file although the guard failed',
    );
    const badWrite = runTool([], {
      WASL_BOARD_INVENTORY: drifted,
      WASL_OPEN_ITEMS_OUT: path.join(folder, 'bad-write'),
    });
    assert.equal(badWrite.status, 1, '⭐⭐⭐ the writing run did not refuse the drifted board');
    assert.match(badWrite.stderr, /OPEN ITEMS GUARD FAILED/, '⭐⭐⭐ the refusal is not clear');
    assert.ok(
      !fs.existsSync(path.join(folder, 'bad-write')),
      '⭐⭐⭐ the writing run wrote a file although the guard failed',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ⑤ the repository did not change by a single byte.
*/
export function checkTheRepositoryDidNotChange(): void {
  const folder = scratch('repository-untouched');
  try {
    const statusBefore = gitStatus();
    const boardBefore = digest(BOARD);
    const contractBefore = digest(CONTRACT);
    const result = runTool(['--check'], { WASL_OPEN_ITEMS_OUT: path.join(folder, 'check') });
    assert.equal(result.status, 0, `⭐⭐⭐ the check mode refused the board: ${result.stderr}`);
    assert.equal(gitStatus(), statusBefore, '⭐⭐⭐ the tree of the repository changed');
    assert.equal(digest(BOARD), boardBefore, '⭐⭐⭐ the board of the repository changed');
    assert.equal(digest(CONTRACT), contractBefore, '⭐⭐⭐ the contract of the repository changed');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// ============================================================
// ⭐⭐⭐ THE REGISTRATION (the last block of the file)
// ============================================================

test('W10-2 — the check mode of the tool of the open items', async (t) => {
  await t.test('⭐⭐⭐ ① the check mode builds the result and writes nothing', () => {
    checkTheCheckModeWritesNothing();
  });

  await t.test('⭐⭐⭐ ② the check mode prints the same numbers as the writing run', () => {
    checkTheCheckModePrintsTheSameNumbers();
  });

  await t.test('⭐⭐⭐ ③ the default behaviour is unchanged (the two files are written)', () => {
    checkTheDefaultBehaviourStillWrites();
  });

  await t.test('⭐⭐⭐ ④ the exit code does not change (0 on the board · 1 on a drifted one)', () => {
    checkTheExitCodeDoesNotChange();
  });

  await t.test('⭐⭐⭐ ⑤ the repository did not change by a single byte', () => {
    checkTheRepositoryDidNotChange();
  });
});
