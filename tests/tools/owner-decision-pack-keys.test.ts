// ============================================================
// WASL AI — WAVE 8 (w8-4) — the keys of the owner reach the pack
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL · no database ·
// ⭐⭐⭐ no server · no network):
//   ① ⭐⭐⭐ THE DEFAULT CHANGES NOTHING: with no file of the keys the
//      two tools behave exactly as before ⇒ every open item stays open
//      ⇒ every key waits for a signature ⇒ and the numbers of the
//      board are the numbers of today;
//   ② ⭐⭐⭐ A SIGNED FILE REACHES THE PACK: the item that the owner
//      signed shows «موقّع» with the name of its key ⇒ and the file
//      shows the digest of its content ⇒ and the other items show
//      «بانتظار التوقيع»;
//   ③ ⭐⭐⭐ A SIGNED ITEM STAYS OPEN: the signature is the decision
//      of the owner ⇒ the board is not touched ⇒ the numbers of the
//      board do not change ⇒ and the item is still in the pack;
//   ④ ⭐⭐⭐ THE LOADER FAILS CLOSED: a signature that does not match
//      the content, a file that lacks a key and a type that drifts
//      from the registry are all REFUSED ⇒ the two tools exit with the
//      code 1 and they write NOTHING;
//   ⑤ ⭐⭐⭐ THE TWO LANGUAGES AGREE ON THE DIGEST: the digest that
//      the python tool computes is the digest that the contract of
//      the wave 7 computes ⇒ one truth and two readers.
//
// ⛔ THE FILE READS FILES AND SPAWNS TWO PYTHON TOOLS ⇒ no database
//    is touched ⇒ so it can run while the official measurement runs.
//
// ⭐⭐⭐ WHY THE CHECKS ARE EXPORTED:
//   ⭐⭐⭐ the checks above are functions ⇒ so a plain `node:assert`
//   ⭐⭐⭐ script can call them without a test runner.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

/** ⭐⭐ The folder of the tools (the path is built from this constant). */
const TOOLS_DIR = 'tools';

interface BoardItem {
  readonly id: string;
  readonly done: boolean;
}

interface Board {
  readonly items: BoardItem[];
}

interface PackItem {
  readonly id: string;
  readonly title: string;
  readonly needs_owner_signature: boolean;
  readonly owner_decision_key: string;
  readonly owner_decision_state: string;
  readonly owner_decision_value: unknown;
  readonly owner_decision_decided: boolean;
}

interface OwnerTotals {
  readonly source: string;
  readonly path: string;
  readonly schema: string;
  readonly signed: boolean;
  readonly signed_by: string;
  readonly signed_at: string;
  readonly signature: string;
  readonly digest: string;
  readonly keys: number;
  readonly decided: number;
  readonly undecided: number;
  readonly decided_ids: string[];
}

interface PackTotals {
  readonly board_total_items: number;
  readonly board_done: number;
  readonly board_open: number;
  readonly board_percent: number;
  readonly needs_owner_signature: number;
  readonly does_not_need_owner_signature: number;
  readonly owner_decisions: OwnerTotals;
}

interface PackPayload {
  readonly totals: PackTotals;
  readonly items: PackItem[];
}

interface AnalysisItem {
  readonly id: string;
  readonly owner_signature: {
    readonly key: string;
    readonly type: string;
    readonly state: string;
    readonly decided: boolean;
    readonly value: unknown;
  };
}

interface AnalysisPayload {
  readonly totals: { readonly board_open: number; readonly owner_decisions: OwnerTotals };
  readonly items: AnalysisItem[];
}

/** ⭐⭐ The root of the tree: the directory that holds `package.json`. */
function findRoot(start: string): string {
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
  throw new Error('⭐⭐⭐ the root of the tree was not found');
}

const ROOT = findRoot(import.meta.dirname);
/** ⭐⭐ The folder of the two tools of the run. */
const TOOLS_ROOT = process.env['WASL_TEST_TOOLS_ROOT'] ?? path.join(ROOT, TOOLS_DIR);
/** ⭐⭐ The tool that writes the analysis of the open items. */
const ITEMS_TOOL = path.join(TOOLS_ROOT, 'build-open-items.py');
/** ⭐⭐ The tool that writes the pack of the owner. */
const PACK_TOOL = path.join(TOOLS_ROOT, 'build-owner-decision-pack.py');
/** ⭐⭐ The board (the source of truth for the open items). */
const BOARD =
  process.env['WASL_BOARD_INVENTORY'] ?? path.join(ROOT, 'docs', 'completion-board.json');
/** ⭐⭐ The contract of the keys (the registry of the wave 7). */
const CONTRACT =
  process.env['WASL_DECISION_KEYS_CONTRACT'] ??
  path.join(ROOT, 'server', 'config', 'owner-decisions.ts');

/** ⭐⭐ The two states of a key of the owner. */
const STATE_SIGNED = 'موقّع';
const STATE_PENDING = 'بانتظار التوقيع';

/** ⭐⭐⭐ The contract of the wave 7 (READ, never written here). */
const contract = (await import(pathToFileURL(CONTRACT).href)) as {
  readonly DECISION_KEYS: readonly {
    readonly id: string;
    readonly key: string;
    readonly type: string;
  }[];
  readonly DECISION_KEYS_SCHEMA: string;
  readonly decisionsDigest: (input: {
    readonly schema: string;
    readonly signedBy: string;
    readonly signedAt: string;
    readonly values: Readonly<Record<string, unknown>>;
  }) => string;
};

/** ⭐⭐ A scratch folder (the proof never writes in the repository). */
function scratchFolder(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** ⭐⭐ A run of a python tool (the code of the exit is read, not raised). */
function runTool(
  script: string,
  extra: Record<string, string>,
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', [script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      WASL_BOARD_INVENTORY: BOARD,
      WASL_DECISION_KEYS_CONTRACT: CONTRACT,
      WASL_OPEN_ITEMS_TOOL: ITEMS_TOOL,
      ...extra,
    },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** ⭐⭐ The file of the keys that the owner signs (the values it carries). */
function signedKeysFile(values: Record<string, unknown>): Record<string, unknown> {
  const signedBy = 'owner_of_the_drill@example.invalid';
  const signedAt = '2026-11-27T00:00:00.000Z';
  const decided: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(values)) decided[id] = value;
  return {
    schema: contract.DECISION_KEYS_SCHEMA,
    signed_by: signedBy,
    signed_at: signedAt,
    signature: contract.decisionsDigest({
      schema: contract.DECISION_KEYS_SCHEMA,
      signedBy,
      signedAt,
      values: decided,
    }),
    keys: contract.DECISION_KEYS.map((declaration) => ({
      id: declaration.id,
      type: declaration.type,
      value: values[declaration.id] ?? null,
    })),
  };
}

/** ⭐⭐ A file of keys on the disk (the scratch of the proof). */
function writeKeysFile(folder: string, name: string, body: Record<string, unknown>): string {
  const file = path.join(folder, name);
  fs.writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`, 'utf8');
  return file;
}

/** ⭐⭐ The run of the analysis tool (its JSON is read). */
function runAnalysis(out: string, decisions?: string): AnalysisPayload {
  const extra: Record<string, string> = { WASL_OPEN_ITEMS_OUT: out };
  if (decisions !== undefined) extra['WASL_OWNER_DECISION_KEYS'] = decisions;
  const result = runTool(ITEMS_TOOL, extra);
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the analysis tool refused the run: ${result.stderr || result.stdout}`,
  );
  return JSON.parse(
    fs.readFileSync(path.join(out, 'open-items.json'), 'utf8'),
  ) as AnalysisPayload;
}

/** ⭐⭐ The run of the pack tool (its JSON is read). */
function runPack(out: string, decisions?: string): PackPayload {
  const extra: Record<string, string> = { WASL_OWNER_PACK_OUT: out };
  if (decisions !== undefined) extra['WASL_OWNER_DECISION_KEYS'] = decisions;
  const result = runTool(PACK_TOOL, extra);
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the pack tool refused the run: ${result.stderr || result.stdout}`,
  );
  return JSON.parse(
    fs.readFileSync(path.join(out, 'OWNER-DECISION-PACK.json'), 'utf8'),
  ) as PackPayload;
}

// ============================================================
// ⭐⭐⭐ THE CHECKS
// ============================================================

/**
* ⭐⭐⭐ ① the default changes nothing (no file ⇒ today's behaviour).
*/
export function checkTheDefaultChangesNothing(): void {
  const board = JSON.parse(fs.readFileSync(BOARD, 'utf8')) as Board;
  const total = board.items.length;
  const done = board.items.filter((item) => item.done === true).length;
  const open = board.items.filter((item) => item.done !== true).length;
  const ratio = Number(((done / total) * 100).toFixed(1));
  const folder = scratchFolder('wasl-w84-default-');
  try {
    const analysis = runAnalysis(path.join(folder, 'items'));
    assert.equal(analysis.totals.board_open, open, '⭐⭐⭐ the open of the analysis');
    assert.equal(
      analysis.totals.owner_decisions.source,
      'default',
      '⭐⭐⭐ the source of the decisions without a file',
    );
    assert.equal(
      analysis.totals.owner_decisions.decided,
      0,
      '⭐⭐⭐ a key is decided without a file',
    );
    assert.equal(
      analysis.totals.owner_decisions.undecided,
      contract.DECISION_KEYS.length,
      '⭐⭐⭐ the number of the keys that wait for a signature',
    );
    for (const item of analysis.items) {
      assert.equal(
        item.owner_signature.state,
        STATE_PENDING,
        `⭐⭐⭐ the item ${item.id} is not waiting for a signature`,
      );
      assert.equal(
        item.owner_signature.key,
        `owner.${item.id}`,
        `⭐⭐⭐ the name of the key of the item ${item.id}`,
      );
    }
    const pack = runPack(path.join(folder, 'pack'));
    assert.equal(pack.totals.board_total_items, total, '⭐⭐⭐ the total of the pack');
    assert.equal(pack.totals.board_done, done, '⭐⭐⭐ the done of the pack');
    assert.equal(pack.totals.board_open, open, '⭐⭐⭐ the open of the pack');
    assert.equal(pack.totals.board_percent, ratio, '⭐⭐⭐ the ratio of the pack');
    assert.equal(
      pack.totals.owner_decisions.source,
      'default',
      '⭐⭐⭐ the source of the decisions in the pack',
    );
    assert.equal(
      pack.totals.owner_decisions.decided,
      0,
      '⭐⭐⭐ a key of the pack is decided without a file',
    );
    for (const item of pack.items) {
      assert.equal(
        item.owner_decision_state,
        STATE_PENDING,
        `⭐⭐⭐ the item ${item.id} of the pack is not waiting for a signature`,
      );
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ② + ③ a signed file reaches the pack and the item stays open.
*/
export function checkASignedFileReachesThePack(): void {
  const board = JSON.parse(fs.readFileSync(BOARD, 'utf8')) as Board;
  const total = board.items.length;
  const done = board.items.filter((item) => item.done === true).length;
  const open = board.items.filter((item) => item.done !== true).length;
  const values = {
    'pf-23': true,
    'pf-28': 'en',
    'pf-11': { messages: 30, conversations: 90 },
  };
  const folder = scratchFolder('wasl-w84-signed-');
  try {
    const file = writeKeysFile(folder, 'signed.json', signedKeysFile(values));
    const analysis = runAnalysis(path.join(folder, 'items'), file);
    const signed = analysis.items.find((item) => item.id === 'pf-23');
    assert.ok(signed, '⭐⭐⭐ the analysis does not hold the signed item');
    assert.equal(signed.owner_signature.state, STATE_SIGNED, '⭐⭐⭐ the state of the signed item');
    assert.equal(
      signed.owner_signature.key,
      'owner.pf-23',
      '⭐⭐⭐ the name of the key of the signed item',
    );
    assert.equal(signed.owner_signature.value, true, '⭐⭐⭐ the value of the signed item');
    const pending = analysis.items.find((item) => item.id === 'pf-08');
    assert.ok(pending, '⭐⭐⭐ the analysis does not hold the waiting item');
    assert.equal(
      pending.owner_signature.state,
      STATE_PENDING,
      '⭐⭐⭐ the state of the item that waits for a signature',
    );
    assert.equal(
      analysis.totals.owner_decisions.decided,
      Object.keys(values).length,
      '⭐⭐⭐ the number of the decided keys',
    );
    assert.equal(
      analysis.totals.owner_decisions.undecided,
      contract.DECISION_KEYS.length - Object.keys(values).length,
      '⭐⭐⭐ the number of the keys that wait for a signature',
    );

    // ⭐⭐⭐ THE PACK: the state, the name of the key and the digest.
    const packFolder = path.join(folder, 'pack');
    const pack = runPack(packFolder, file);
    assert.equal(pack.totals.owner_decisions.source, 'file', '⭐⭐⭐ the source of the pack');
    assert.equal(
      pack.totals.owner_decisions.signed,
      true,
      '⭐⭐⭐ the pack does not know that the file is signed',
    );
    assert.equal(
      pack.totals.owner_decisions.decided,
      Object.keys(values).length,
      '⭐⭐⭐ the number of the decided keys of the pack',
    );
    assert.deepEqual(
      pack.totals.owner_decisions.decided_ids,
      Object.keys(values).sort(),
      '⭐⭐⭐ the identifiers of the decided keys of the pack',
    );
    const packItem = pack.items.find((item) => item.id === 'pf-23');
    assert.ok(packItem, '⭐⭐⭐ the pack does not hold the signed item');
    assert.equal(packItem.owner_decision_state, STATE_SIGNED, '⭐⭐⭐ the state in the pack');
    assert.equal(packItem.owner_decision_key, 'owner.pf-23', '⭐⭐⭐ the key in the pack');
    const waiting = pack.items.find((item) => item.id === 'pf-08');
    assert.ok(waiting, '⭐⭐⭐ the pack does not hold the waiting item');
    assert.equal(
      waiting.owner_decision_state,
      STATE_PENDING,
      '⭐⭐⭐ the state of the item that waits for a signature in the pack',
    );

    // ⭐⭐⭐ ③ A SIGNED ITEM STAYS OPEN: the board does not change.
    assert.equal(pack.totals.board_total_items, total, '⭐⭐⭐ the total of the pack');
    assert.equal(pack.totals.board_done, done, '⭐⭐⭐ the done of the pack');
    assert.equal(pack.totals.board_open, open, '⭐⭐⭐ the open of the pack');
    assert.ok(
      pack.items.some((item) => item.id === 'pf-23'),
      '⭐⭐⭐ the signed item left the pack',
    );
    const boardAfter = JSON.parse(fs.readFileSync(BOARD, 'utf8')) as Board;
    assert.equal(
      boardAfter.items.filter((item) => item.done === true).length,
      done,
      '⭐⭐⭐ the board changed after a signature',
    );

    // ⭐⭐⭐ THE INTERFACE: the pack and the sheet say it in writing.
    const packText = fs.readFileSync(path.join(packFolder, 'OWNER-DECISION-PACK.md'), 'utf8');
    const sheetText = fs.readFileSync(path.join(packFolder, 'SIGNATURE-SHEET.md'), 'utf8');
    assert.ok(packText.includes(STATE_SIGNED), '⭐⭐⭐ the pack does not show the signed state');
    assert.ok(packText.includes(STATE_PENDING), '⭐⭐⭐ the pack does not show the waiting state');
    assert.ok(
      packText.includes(pack.totals.owner_decisions.digest),
      '⭐⭐⭐ the pack does not show the digest of the file',
    );
    assert.ok(
      packText.includes('owner.pf-23'),
      '⭐⭐⭐ the pack does not show the name of the key',
    );
    assert.ok(
      sheetText.includes(STATE_SIGNED),
      '⭐⭐⭐ the signature sheet does not show the signed state',
    );
    assert.ok(
      packText.includes('يبقى مفتوحاً في اللوحة'),
      '⭐⭐⭐ the pack does not say that a signed item stays open',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ④ the loader fails closed (the three refusals · nothing written).
*/
export function checkTheLoaderFailsClosed(): void {
  const folder = scratchFolder('wasl-w84-refuse-');
  try {
    // ⭐⭐⭐ a signature that does not match the content.
    const tampered = signedKeysFile({ 'pf-23': true });
    tampered['signature'] = 'a'.repeat(64);
    const tamperedFile = writeKeysFile(folder, 'tampered.json', tampered);
    // ⭐⭐⭐ a file that lacks a key.
    const incomplete = signedKeysFile({ 'pf-23': true });
    incomplete['keys'] = (incomplete['keys'] as Record<string, unknown>[]).slice(1);
    const incompleteFile = writeKeysFile(folder, 'incomplete.json', incomplete);
    // ⭐⭐⭐ a type that drifts from the registry.
    const drifted = signedKeysFile({ 'pf-23': true });
    for (const entry of drifted['keys'] as Record<string, unknown>[]) {
      if (entry['id'] === 'pf-23') entry['type'] = 'text';
    }
    const driftedFile = writeKeysFile(folder, 'drifted.json', drifted);
    // ⭐⭐⭐ a value of the wrong type.
    const wrongValue = signedKeysFile({ 'pf-23': 'yes' });
    const wrongValueFile = writeKeysFile(folder, 'wrong-value.json', wrongValue);

    const cases: { readonly name: string; readonly file: string }[] = [
      { name: 'the signature that does not match', file: tamperedFile },
      { name: 'the file that lacks a key', file: incompleteFile },
      { name: 'the type that drifts', file: driftedFile },
      { name: 'the value of the wrong type', file: wrongValueFile },
    ];

    for (const entry of cases) {
      const itemsOut = path.join(folder, `items-${path.basename(entry.file)}`);
      const items = runTool(ITEMS_TOOL, {
        WASL_OPEN_ITEMS_OUT: itemsOut,
        WASL_OWNER_DECISION_KEYS: entry.file,
      });
      assert.equal(items.status, 1, `⭐⭐⭐ the analysis tool accepted ${entry.name}`);
      assert.match(
        items.stderr,
        /OWNER DECISIONS GUARD FAILED/,
        `⭐⭐⭐ the refusal of ${entry.name} is not clear: ${items.stderr}`,
      );
      assert.ok(
        !fs.existsSync(path.join(itemsOut, 'open-items.json')),
        `⭐⭐⭐ the analysis tool wrote a file although it refused ${entry.name}`,
      );

      const packOut = path.join(folder, `pack-${path.basename(entry.file)}`);
      const pack = runTool(PACK_TOOL, {
        WASL_OWNER_PACK_OUT: packOut,
        WASL_OWNER_DECISION_KEYS: entry.file,
      });
      assert.equal(pack.status, 1, `⭐⭐⭐ the pack tool accepted ${entry.name}`);
      assert.match(
        pack.stderr,
        /OWNER DECISIONS GUARD FAILED/,
        `⭐⭐⭐ the refusal of ${entry.name} is not clear: ${pack.stderr}`,
      );
      for (const name of [
        'OWNER-DECISION-PACK.md',
        'SIGNATURE-SHEET.md',
        'OWNER-DECISION-PACK.json',
      ]) {
        assert.ok(
          !fs.existsSync(path.join(packOut, name)),
          `⭐⭐⭐ the pack tool wrote ${name} although it refused ${entry.name}`,
        );
      }
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ⑤ the two languages agree on the digest (one truth).
*/
export function checkTheTwoLanguagesAgreeOnTheDigest(): void {
  const values = { 'pf-23': true, 'pf-28': 'en' };
  const signedBy = 'owner_of_the_drill@example.invalid';
  const signedAt = '2026-11-27T00:00:00.000Z';
  const folder = scratchFolder('wasl-w84-digest-');
  try {
    const file = writeKeysFile(folder, 'signed.json', signedKeysFile(values));
    const pack = runPack(path.join(folder, 'pack'), file);
    assert.equal(
      pack.totals.owner_decisions.digest,
      contract.decisionsDigest({
        schema: contract.DECISION_KEYS_SCHEMA,
        signedBy,
        signedAt,
        values,
      }),
      '⭐⭐⭐ the digest of the python tool is not the digest of the contract',
    );
    assert.equal(
      pack.totals.owner_decisions.signature,
      pack.totals.owner_decisions.digest,
      '⭐⭐⭐ the signature of the file is not the digest of its content',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// ============================================================
// ⭐⭐⭐ THE REGISTRATION (the last block of the file)
// ============================================================

test("W8-4 — the keys of the owner reach the pack of the decisions", async (t) => {
  await t.test('⭐⭐⭐ ① the default changes nothing (no file ⇒ today\'s behaviour)', () => {
    checkTheDefaultChangesNothing();
  });

  await t.test('⭐⭐⭐ ② a signed file reaches the pack', () => {
    checkASignedFileReachesThePack();
  });

  await t.test('⭐⭐⭐ ③ the loader fails closed (the signature · the key · the type)', () => {
    checkTheLoaderFailsClosed();
  });

  await t.test('⭐⭐⭐ ④ the two languages agree on the digest', () => {
    checkTheTwoLanguagesAgreeOnTheDigest();
  });
});
