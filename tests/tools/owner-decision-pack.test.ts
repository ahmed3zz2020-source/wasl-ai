// ============================================================
// WASL AI — W6-1 — the guard of the pack of the owner's decisions
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL · no database ·
//      no server · no network):
//   ① ⭐⭐⭐ THE PACK HOLDS EVERY OPEN ITEM EXACTLY ONCE: the
//      identifiers of the pack are the identifiers of the open items
//      of the board (the same order) ⇒ and a closed item never
//      appears in it (neither in the pack nor in the sheet);
//   ② ⭐⭐⭐ THE GENERATOR IS DETERMINISTIC: two runs on the same
//      inputs give the same bytes (the three files);
//   ③ ⭐⭐⭐ THE NUMBERS OF THE PACK FOLLOW THE BOARD: the counts and
//      the one ratio are computed from the board ⇒ and the pack
//      holds no other ratio ⇒ and the impact of every item is
//      the one the analysis tool computes;
//   ④ ⭐⭐⭐ THE GUARD OF THE ANALYSIS: the tool exits with the code
//      0 on the board of the repository ⇒ and with the code 1 on
//      a scratch board that carries an item the analysis does not
//      cover ⇒ and it writes NOTHING when it fails.
//
// ⛔ THE FILE READS FILES AND RUNS TWO PYTHON TOOLS ⇒ no
//    database is touched ⇒ so it can run while the official
//    measurement is running.
//
// ⭐⭐⭐ WHY THE CHECKS ARE EXPORTED:
//   ⭐⭐⭐ the checks above are functions ⇒ so a plain
//   ⭐⭐⭐ `node:assert` script can call them without a test runner
//   ⭐⭐⭐ (the wave that built this file was forbidden to run a
//   ⭐⭐⭐ test) ⇒ and the assertions that ship are the ones
//   ⭐⭐⭐ that ran.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

interface BoardItem {
  readonly id: string;
  readonly area: string;
  readonly title: string;
  readonly done: boolean;
  readonly round: string;
  readonly evidence: string;
}

interface Board {
  readonly items: BoardItem[];
}

interface PackItem {
  readonly id: string;
  readonly title: string;
  readonly needs_owner_signature: boolean;
  readonly unlocks_transitive: string[];
  readonly unlocks_transitive_count: number;
}

interface PackTotals {
  readonly board_total_items: number;
  readonly board_done: number;
  readonly board_open: number;
  readonly board_percent: number;
  readonly needs_owner_signature: number;
  readonly does_not_need_owner_signature: number;
}

interface PackPayload {
  readonly totals: PackTotals;
  readonly items: PackItem[];
}

/** ⭐⭐ The root of the tree: the directory that holds `package.json`. */
function findRoot(start: string): string {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, 'tools'))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'package.json')) &&
      fs.existsSync(path.join(current, 'tests')) &&
      fs.existsSync(path.join(current, 'tools'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('⭐⭐⭐ the root of the tree was not found');
}

const ROOT = findRoot(import.meta.dirname);
/** ⭐⭐ The board of the run (the one of the repository by default). */
const BOARD =
  process.env['WASL_BOARD_INVENTORY'] ?? path.join(ROOT, 'docs', 'completion-board.json');
const PACK_TOOL = path.join(ROOT, 'tools', 'build-owner-decision-pack.py');
const OPEN_ITEMS_TOOL = path.join(ROOT, 'tools', 'build-open-items.py');
const PACK_FILES = [
  'OWNER-DECISION-PACK.md',
  'SIGNATURE-SHEET.md',
  'OWNER-DECISION-PACK.json',
];

function readBoard(): Board {
  return JSON.parse(fs.readFileSync(BOARD, 'utf8')) as Board;
}

function readPayload(folder: string): PackPayload {
  return JSON.parse(
    fs.readFileSync(path.join(folder, 'OWNER-DECISION-PACK.json'), 'utf8'),
  ) as PackPayload;
}

/** ⭐⭐ A run of a python tool (the code of the exit is read, not raised). */
function runTool(
  script: string,
  extra: Record<string, string>,
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', [script], {
    encoding: 'utf8',
    env: { ...process.env, WASL_BOARD_INVENTORY: BOARD, ...extra },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** ⭐⭐ A scratch folder (the proof never writes in the repository). */
function scratchFolder(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** ⭐⭐ The generator must succeed on the board of the run. */
function generatePack(folder: string): void {
  const result = runTool(PACK_TOOL, { WASL_OWNER_PACK_OUT: folder });
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the generator refused the board: ${result.stderr || result.stdout}`,
  );
}

/** ⭐⭐ The section of a markdown that starts with a heading. */
function section(text: string, prefix: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.startsWith(prefix));
  assert.ok(start >= 0, `⭐⭐⭐ the section ${prefix} is missing`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return (end >= 0 ? rest.slice(0, end) : rest).join('\n');
}

/** ⭐⭐ The identifiers of the rows whose first cell is an identifier. */
function rowIds(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('| `'))
    .map((line) => (line.split('|')[1] ?? '').trim().replace(/`/g, ''));
}

/** ⭐⭐ The identifiers of the rows of the signature sheet. */
function signatureRowIds(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => /^\| [^|]*\| `/.test(line))
    .map((line) => (line.split('|')[2] ?? '').trim().replace(/`/g, ''));
}

// ============================================================
// ⭐⭐⭐ THE FOUR CHECKS
// ============================================================

/**
* ⭐⭐⭐ ① the pack holds every open item exactly once and no closed one.
*/
export function checkPackCoversOpenItems(): void {
  const board = readBoard();
  const openIds = board.items.filter((item) => item.done !== true).map((item) => item.id);
  const closedIds = board.items.filter((item) => item.done === true).map((item) => item.id);
  const folder = scratchFolder('wasl-w61-pack-');
  try {
    generatePack(folder);
    const payload = readPayload(folder);
    assert.deepEqual(
      payload.items.map((item) => item.id),
      openIds,
      '⭐⭐⭐ the pack does not hold exactly the open items of the board',
    );
    const packText = fs.readFileSync(path.join(folder, 'OWNER-DECISION-PACK.md'), 'utf8');
    const sheetText = fs.readFileSync(path.join(folder, 'SIGNATURE-SHEET.md'), 'utf8');
    assert.deepEqual(
      rowIds(section(packText, '## ٢.')),
      openIds,
      '⭐⭐⭐ the table of the pack does not hold exactly the open items of the board',
    );
    for (const id of closedIds) {
      assert.ok(
        !packText.includes(`\`${id}\``),
        `⭐⭐⭐ the closed item ${id} is in the pack`,
      );
      assert.ok(
        !sheetText.includes(`\`${id}\``),
        `⭐⭐⭐ the closed item ${id} is in the signature sheet`,
      );
    }
    const waiting = payload.items
      .filter((item) => item.needs_owner_signature)
      .map((item) => item.id);
    assert.deepEqual(
      signatureRowIds(sheetText),
      waiting,
      '⭐⭐⭐ the signature sheet does not hold one line per item that waits for a signature',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ② the generator is deterministic (two runs ⇒ the same bytes).
*/
export function checkGeneratorIsDeterministic(): void {
  const first = scratchFolder('wasl-w61-pack-a-');
  const second = scratchFolder('wasl-w61-pack-b-');
  try {
    generatePack(first);
    generatePack(second);
    for (const name of PACK_FILES) {
      const one = fs.readFileSync(path.join(first, name));
      const two = fs.readFileSync(path.join(second, name));
      assert.ok(
        one.equals(two),
        `⭐⭐⭐ the generator is not deterministic: ${name} differs between two runs`,
      );
    }
  } finally {
    fs.rmSync(first, { recursive: true, force: true });
    fs.rmSync(second, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ③ the numbers of the pack follow the board (no invented ratio).
*/
export function checkNumbersFollowTheBoard(): void {
  const board = readBoard();
  const total = board.items.length;
  const done = board.items.filter((item) => item.done === true).length;
  const open = board.items.filter((item) => item.done !== true).length;
  const ratio = Number(((done / total) * 100).toFixed(1));
  const folder = scratchFolder('wasl-w61-numbers-');
  const itemsFolder = scratchFolder('wasl-w61-items-');
  try {
    generatePack(folder);
    const payload = readPayload(folder);
    const waiting = payload.items.filter((item) => item.needs_owner_signature).length;
    assert.equal(payload.totals.board_total_items, total, '⭐⭐⭐ the total of the pack');
    assert.equal(payload.totals.board_done, done, '⭐⭐⭐ the done of the pack');
    assert.equal(payload.totals.board_open, open, '⭐⭐⭐ the open of the pack');
    assert.equal(payload.totals.board_percent, ratio, '⭐⭐⭐ the ratio of the pack');
    assert.equal(
      payload.totals.needs_owner_signature,
      waiting,
      '⭐⭐⭐ the number of the items that wait for a signature',
    );
    assert.equal(
      payload.totals.does_not_need_owner_signature,
      open - waiting,
      '⭐⭐⭐ the number of the items that do not wait for a signature',
    );
    const packText = fs.readFileSync(path.join(folder, 'OWNER-DECISION-PACK.md'), 'utf8');
    const bullets = section(packText, '## ٣.')
      .split('\n')
      .filter((line) => line.startsWith('- '));
    const values = bullets.map((line) => (line.match(/: ([0-9.]+%?)/) ?? [])[1] ?? '');
    assert.deepEqual(
      values,
      [String(total), String(done), String(open), `${ratio}%`, String(waiting), String(open - waiting)],
      '⭐⭐⭐ the numbers of the pack do not follow the board',
    );
    for (const found of packText.match(/[0-9]+(?:\.[0-9]+)?%/g) ?? []) {
      assert.equal(found, `${ratio}%`, `⭐⭐⭐ the pack holds a ratio that is not the one of the board: ${found}`);
    }
    // ⭐⭐⭐ the impact of every item is the one the analysis tool computes.
    const analysis = runTool(OPEN_ITEMS_TOOL, { WASL_OPEN_ITEMS_OUT: itemsFolder });
    assert.equal(
      analysis.status,
      0,
      `⭐⭐⭐ the analysis tool refused the board: ${analysis.stderr || analysis.stdout}`,
    );
    const items = JSON.parse(
      fs.readFileSync(path.join(itemsFolder, 'open-items.json'), 'utf8'),
    ) as { items: PackItem[] };
    for (const item of payload.items) {
      const twin = items.items.find((entry) => entry.id === item.id);
      assert.ok(twin, `⭐⭐⭐ the analysis does not hold the item ${item.id}`);
      assert.equal(
        twin.unlocks_transitive_count,
        item.unlocks_transitive_count,
        `⭐⭐⭐ the impact of ${item.id} is not the one of the analysis tool`,
      );
      assert.deepEqual(
        twin.unlocks_transitive,
        item.unlocks_transitive,
        `⭐⭐⭐ the items that ${item.id} unlocks are not the ones of the analysis tool`,
      );
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(itemsFolder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ④ the guard of the analysis (the code 0 on the board, the code 1
* ⭐⭐⭐ on a board that carries an item the analysis does not cover).
*/
export function checkAnalysisGuard(): void {
  const folder = scratchFolder('wasl-w61-guard-');
  try {
    const good = runTool(OPEN_ITEMS_TOOL, { WASL_OPEN_ITEMS_OUT: path.join(folder, 'items') });
    assert.equal(
      good.status,
      0,
      `⭐⭐⭐ the analysis tool refused the board of the repository: ${good.stderr || good.stdout}`,
    );
    const board = readBoard();
    const victim = board.items.find((item) => item.done === true);
    assert.ok(victim, '⭐⭐⭐ the board holds no closed item');
    const tampered = JSON.parse(fs.readFileSync(BOARD, 'utf8')) as {
      items: { id: string; done: boolean; round: string; evidence: string }[];
    };
    const target = tampered.items.find((item) => item.id === victim.id);
    assert.ok(target, `⭐⭐⭐ the item ${victim.id} is not in the board`);
    target.done = false;
    target.round = '';
    target.evidence = '';
    const scratchBoard = path.join(folder, 'scratch-board.json');
    fs.writeFileSync(scratchBoard, JSON.stringify(tampered), 'utf8');
    const bad = runTool(OPEN_ITEMS_TOOL, {
      WASL_BOARD_INVENTORY: scratchBoard,
      WASL_OPEN_ITEMS_OUT: path.join(folder, 'items-bad'),
    });
    assert.equal(bad.status, 1, '⭐⭐⭐ the analysis tool did not refuse the drifted board');
    assert.match(
      bad.stderr,
      /GUARD FAILED|does not match the board/,
      `⭐⭐⭐ the refusal of the drifted board is not clear: ${bad.stderr}`,
    );
    assert.ok(
      !fs.existsSync(path.join(folder, 'items-bad', 'open-items.json')),
      '⭐⭐⭐ the analysis tool wrote a file although the guard failed',
    );
    const badPack = runTool(PACK_TOOL, {
      WASL_BOARD_INVENTORY: scratchBoard,
      WASL_OWNER_PACK_OUT: path.join(folder, 'pack-bad'),
    });
    assert.equal(badPack.status, 1, '⭐⭐⭐ the generator did not refuse the drifted board');
    assert.ok(
      !fs.existsSync(path.join(folder, 'pack-bad', 'OWNER-DECISION-PACK.md')),
      '⭐⭐⭐ the generator wrote a file although the guard failed',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// ============================================================
// ⭐⭐⭐ THE REGISTRATION (the last block of the file)
// ⭐⭐⭐ (the checks above are exported ⇒ a plain `node:assert`
// ⭐⭐⭐ script can call them without a test runner)
// ============================================================

test("W6-1 — the pack of the owner's decisions (the signable pack)", async (t) => {
  await t.test('⭐⭐⭐ ① the pack holds every open item exactly once and no closed one', () => {
    checkPackCoversOpenItems();
  });

  await t.test('⭐⭐⭐ ② the generator is deterministic (two runs ⇒ the same bytes)', () => {
    checkGeneratorIsDeterministic();
  });

  await t.test('⭐⭐⭐ ③ the numbers of the pack follow the board (no invented ratio)', () => {
    checkNumbersFollowTheBoard();
  });

  await t.test('⭐⭐⭐ ④ the guard of the analysis (the code 0 on the board · the code 1 on a drifted one)', () => {
    checkAnalysisGuard();
  });
});
