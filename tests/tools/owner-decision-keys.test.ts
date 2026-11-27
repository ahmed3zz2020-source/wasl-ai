// ============================================================
// WASL AI — WAVE 7 (w7-1) — the keys of the owner's decisions
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL · no database ·
//      no server · no network):
//   ① ⭐⭐⭐ THE REGISTRY COVERS EVERY OPEN ITEM EXACTLY: the keys
//      are the open items of the board (the same order) and no closed
//      item appears in them; every key carries the default
//      "not decided" and the file that reads it exists in the tree;
//   ② ⭐⭐⭐ THE GENERATION IS DETERMINISTIC: two runs on the same
//      inputs give the same bytes (the JSON and the Markdown);
//   ③ ⭐⭐⭐ THE GUARD OF THE DRIFT: a pack that does not carry the
//      same items as the registry stops the tool with the code 1 and
//      the tool writes NOTHING;
//   ④ ⭐⭐⭐ THE LOADER FAILS CLOSED: a file that lacks a key, a
//      value of the wrong type, a value outside the closed set and a
//      decided value without a valid signature are all REFUSED;
//   ⑤ ⭐⭐⭐ THE LOADER ACCEPTS A CORRECT VALUE: a signed file is read
//      and the value of the key is the value of the owner;
//   ⑥ ⭐⭐⭐ THE DEFAULT CHANGES NOTHING: with no file every key is
//      not decided and the document of the retention is empty;
//   ⑦ ⭐⭐⭐ THE KEY IS ALIVE: the document of the retention is built
//      from the key (not from a path of a tool) and the reader of the
//      wave 6 accepts it — the durations come from the key.
//
// ⛔ THE FILE READS FILES AND SPAWNS THE TOOL ⇒ no database is
//    touched ⇒ so it can run while the official measurement runs.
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

import {
  DECISION_KEYS,
  DECISION_KEYS_SCHEMA,
  UNDECIDED,
  decisionValue,
  decisionsDigest,
  isDecided,
  loadOwnerDecisions,
  retentionWindowsDigest,
  retentionWindowsDocument,
  type OwnerDecisions,
} from '../../server/config/owner-decisions.ts';

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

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
}

interface PackPayload {
  readonly totals: {
    readonly board_open: number;
    readonly needs_owner_signature: number;
    readonly does_not_need_owner_signature: number;
  };
  readonly items: readonly PackItem[];
}

interface RegistryKey {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly type: string;
  readonly default: string;
  readonly value: unknown;
  readonly decided: boolean;
  readonly effect: string;
  readonly read_at: string;
}

interface RegistryPayload {
  readonly schema: string;
  readonly totals: { readonly keys: number; readonly decided: number; readonly undecided: number };
  readonly keys: readonly RegistryKey[];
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
/** ⭐⭐ The pack of the owner (the single source of the items). */
const PACK =
  process.env['WASL_DECISION_KEYS_PACK'] ??
  path.join(ROOT, 'docs', 'wave6', 'owner-decision-pack', 'OWNER-DECISION-PACK.json');
/** ⭐⭐ The board (the source of truth for the open items). */
const BOARD = process.env['WASL_BOARD_INVENTORY'] ?? path.join(ROOT, 'docs', 'completion-board.json');
/** ⭐⭐ The tool that writes the two files of the registry. */
const TOOL =
  process.env['WASL_DECISION_KEYS_TOOL'] ?? path.join(ROOT, 'tools', 'owner-decision-keys.ts');
/** ⭐⭐ The module of the wave 6 (it is read when it is there). */
const WAVE6 = path.join(ROOT, 'server', 'policy', 'retention.ts');

function readBoard(): Board {
  return JSON.parse(fs.readFileSync(BOARD, 'utf8')) as Board;
}

function readPack(): PackPayload {
  return JSON.parse(fs.readFileSync(PACK, 'utf8')) as PackPayload;
}

/** ⭐⭐ A scratch folder (the proof never writes in the repository). */
function scratchFolder(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** ⭐⭐ A run of the tool (the code of the exit is read, not raised). */
function runTool(args: readonly string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('node', ['--experimental-strip-types', TOOL, ...args], {
    encoding: 'utf8',
    env: { ...process.env },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** ⭐⭐ The registry written in a scratch folder. */
function generateRegistry(folder: string): RegistryPayload {
  const result = runTool(['--pack', PACK, '--out', folder]);
  assert.equal(
    result.status,
    0,
    `⭐⭐⭐ the tool refused the pack: ${result.stderr || result.stdout}`,
  );
  return JSON.parse(
    fs.readFileSync(path.join(folder, 'DECISION-KEYS.json'), 'utf8'),
  ) as RegistryPayload;
}

/** ⭐⭐ A file of keys that the owner signs (the values it carries). */
function signedKeysFile(values: Record<string, unknown>): Record<string, unknown> {
  const signedBy = 'owner_of_the_drill@example.invalid';
  const signedAt = '2026-11-27T00:00:00.000Z';
  const decided: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(values)) decided[id] = value;
  return {
    schema: DECISION_KEYS_SCHEMA,
    signed_by: signedBy,
    signed_at: signedAt,
    signature: decisionsDigest({ schema: DECISION_KEYS_SCHEMA, signedBy, signedAt, values: decided }),
    keys: DECISION_KEYS.map((declaration) => ({
      id: declaration.id,
      type: declaration.type,
      value: values[declaration.id] ?? null,
    })),
  };
}

/** ⭐⭐ The file of the keys that the loader reads. */
function writeKeysFile(folder: string, name: string, body: Record<string, unknown>): string {
  const file = path.join(folder, name);
  fs.writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`, 'utf8');
  return file;
}

/** ⭐⭐ The refusal of the loader (the code of the refusal is checked). */
function refusalOf(file: string): string {
  try {
    loadOwnerDecisions({ path: file, env: {} });
  } catch (error) {
    return (error as { code?: string }).code ?? 'unknown';
  }
  return 'no_refusal';
}

// ============================================================
// ⭐⭐⭐ THE CHECKS
// ============================================================

/**
* ⭐⭐⭐ ① the registry covers every open item exactly.
*/
export function checkRegistryCoversEveryOpenItem(): void {
  const board = readBoard();
  const pack = readPack();
  const openIds = board.items.filter((item) => item.done !== true).map((item) => item.id);
  const closedIds = board.items.filter((item) => item.done === true).map((item) => item.id);
  assert.equal(
    pack.items.length,
    pack.totals.board_open,
    '⭐⭐⭐ the pack does not carry the number of the open items',
  );
  assert.deepEqual(
    pack.items.map((item) => item.id),
    openIds,
    '⭐⭐⭐ the pack does not hold exactly the open items of the board',
  );
  const folder = scratchFolder('wasl-w71-registry-');
  try {
    const payload = generateRegistry(folder);
    assert.equal(payload.schema, DECISION_KEYS_SCHEMA, '⭐⭐⭐ the schema of the registry');
    assert.deepEqual(
      payload.keys.map((entry) => entry.id),
      openIds,
      '⭐⭐⭐ the registry does not hold exactly the open items of the board',
    );
    assert.equal(
      payload.totals.keys,
      openIds.length,
      '⭐⭐⭐ the number of the keys of the registry',
    );
    assert.equal(
      payload.totals.undecided,
      openIds.length,
      '⭐⭐⭐ the number of the keys that are not decided',
    );
    for (const id of closedIds) {
      assert.ok(
        !payload.keys.some((entry) => entry.id === id),
        `⭐⭐⭐ the closed item ${id} is in the registry`,
      );
    }
    for (const entry of payload.keys) {
      assert.equal(entry.default, UNDECIDED, `⭐⭐⭐ the default of the key ${entry.id}`);
      assert.equal(entry.value, null, `⭐⭐⭐ the value of the key ${entry.id}`);
      assert.equal(entry.decided, false, `⭐⭐⭐ the state of the key ${entry.id}`);
      assert.notEqual(entry.effect, '', `⭐⭐⭐ the effect of the key ${entry.id} is empty`);
      assert.ok(
        fs.existsSync(path.join(ROOT, entry.read_at)),
        `⭐⭐⭐ the file that reads the key ${entry.id} does not exist: ${entry.read_at}`,
      );
    }
    const byId = new Map(DECISION_KEYS.map((declaration) => [declaration.id, declaration]));
    assert.equal(byId.size, openIds.length, '⭐⭐⭐ the registry declares a key twice or not at all');
    for (const entry of payload.keys) {
      const declaration = byId.get(entry.id);
      assert.ok(declaration, `⭐⭐⭐ the key ${entry.id} is not declared`);
      assert.equal(entry.type, declaration.type, `⭐⭐⭐ the type of the key ${entry.id}`);
      assert.equal(entry.key, declaration.key, `⭐⭐⭐ the name of the key ${entry.id}`);
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ② the generation is deterministic (two runs ⇒ the same bytes).
*/
export function checkGenerationIsDeterministic(): void {
  const first = scratchFolder('wasl-w71-gen-a-');
  const second = scratchFolder('wasl-w71-gen-b-');
  try {
    generateRegistry(first);
    generateRegistry(second);
    for (const name of ['DECISION-KEYS.json', 'DECISION-KEYS.md']) {
      const one = fs.readFileSync(path.join(first, name));
      const two = fs.readFileSync(path.join(second, name));
      assert.ok(
        one.equals(two),
        `⭐⭐⭐ the generation is not deterministic: ${name} differs between two runs`,
      );
    }
  } finally {
    fs.rmSync(first, { recursive: true, force: true });
    fs.rmSync(second, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ③ the guard of the drift (the code 1 and NOTHING written).
*/
export function checkGuardOfTheDrift(): void {
  const folder = scratchFolder('wasl-w71-drift-');
  try {
    const pack = JSON.parse(fs.readFileSync(PACK, 'utf8')) as PackPayload;
    const tampered = { ...pack, items: pack.items.slice(0, -1) };
    const scratchPack = path.join(folder, 'drifted-pack.json');
    fs.writeFileSync(scratchPack, JSON.stringify(tampered), 'utf8');
    const out = path.join(folder, 'out');
    const result = runTool(['--pack', scratchPack, '--out', out]);
    assert.equal(result.status, 1, '⭐⭐⭐ the tool did not refuse the drifted pack');
    assert.match(
      result.stderr,
      /GUARD FAILED|drifted/,
      `⭐⭐⭐ the refusal of the drifted pack is not clear: ${result.stderr}`,
    );
    assert.ok(
      !fs.existsSync(path.join(out, 'DECISION-KEYS.json')),
      '⭐⭐⭐ the tool wrote a file although the guard failed',
    );
    assert.ok(
      !fs.existsSync(path.join(out, 'DECISION-KEYS.md')),
      '⭐⭐⭐ the tool wrote a file although the guard failed',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ④ the loader fails closed (the four refusals).
*/
export function checkLoaderFailsClosed(): void {
  const folder = scratchFolder('wasl-w71-refuse-');
  try {
    // ⭐⭐⭐ a file that lacks a key.
    const complete = signedKeysFile({ 'pf-23': true });
    const incomplete = {
      ...complete,
      keys: (complete['keys'] as Record<string, unknown>[]).slice(1),
    };
    const incompleteFile = writeKeysFile(folder, 'incomplete.json', incomplete);
    assert.equal(
      refusalOf(incompleteFile),
      'owner_decisions_file_incomplete',
      '⭐⭐⭐ the loader accepted a file that lacks a key',
    );

    // ⭐⭐⭐ a value of the wrong type (a boolean key carries a text).
    const wrongType = signedKeysFile({ 'pf-23': 'yes' });
    const wrongTypeFile = writeKeysFile(folder, 'wrong-type.json', wrongType);
    assert.equal(
      refusalOf(wrongTypeFile),
      'owner_decisions_value_type_invalid',
      '⭐⭐⭐ the loader accepted a value of the wrong type',
    );

    // ⭐⭐⭐ a value of the wrong type (a duration carries a text).
    const wrongDuration = signedKeysFile({ 'pf-11': { messages: 'thirty' } });
    const wrongDurationFile = writeKeysFile(folder, 'wrong-duration.json', wrongDuration);
    assert.equal(
      refusalOf(wrongDurationFile),
      'owner_decisions_value_type_invalid',
      '⭐⭐⭐ the loader accepted a duration that is not a number',
    );

    // ⭐⭐⭐ a value outside the closed set (a locale the table does not know).
    const outside = signedKeysFile({ 'pf-28': 'fr' });
    const outsideFile = writeKeysFile(folder, 'outside.json', outside);
    assert.equal(
      refusalOf(outsideFile),
      'owner_decisions_value_not_allowed',
      '⭐⭐⭐ the loader accepted a value outside the closed set',
    );

    // ⭐⭐⭐ a scope outside the closed set (a table that may not expire).
    const wrongScope = signedKeysFile({ 'pf-11': { messages: 30, tenants: 30 } });
    const wrongScopeFile = writeKeysFile(folder, 'wrong-scope.json', wrongScope);
    assert.equal(
      refusalOf(wrongScopeFile),
      'owner_decisions_value_not_allowed',
      '⭐⭐⭐ the loader accepted a scope outside the closed set',
    );

    // ⭐⭐⭐ a decided value without the signature of the owner.
    const unsigned = signedKeysFile({ 'pf-23': true });
    delete unsigned['signature'];
    const unsignedFile = writeKeysFile(folder, 'unsigned.json', unsigned);
    assert.equal(
      refusalOf(unsignedFile),
      'owner_decisions_signature_missing',
      '⭐⭐⭐ the loader accepted a decided value without a signature',
    );

    // ⭐⭐⭐ a signature that does not match the content.
    const tampered = signedKeysFile({ 'pf-23': true });
    tampered['signature'] = 'a'.repeat(64);
    const tamperedFile = writeKeysFile(folder, 'tampered.json', tampered);
    assert.equal(
      refusalOf(tamperedFile),
      'owner_decisions_signature_invalid',
      '⭐⭐⭐ the loader accepted a signature that does not match the content',
    );

    // ⭐⭐⭐ a file that does not exist.
    assert.equal(
      refusalOf(path.join(folder, 'no-such-file.json')),
      'owner_decisions_file_missing',
      '⭐⭐⭐ the loader accepted a file that does not exist',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ⑤ the loader accepts a correct value.
*/
export function checkLoaderAcceptsACorrectValue(): void {
  const folder = scratchFolder('wasl-w71-accept-');
  try {
    const values = {
      'pf-23': true,
      'pf-28': 'en',
      'pf-11': { messages: 30, conversations: 30 },
    };
    const file = writeKeysFile(folder, 'signed.json', signedKeysFile(values));
    const decisions = loadOwnerDecisions({ path: file, env: {} });
    assert.equal(decisions.source, 'file', '⭐⭐⭐ the source of the decisions');
    assert.equal(decisions.signed, true, '⭐⭐⭐ the file is not signed');
    assert.equal(decisions.decidedCount, 3, '⭐⭐⭐ the number of the decided keys');
    assert.equal(
      decisions.undecidedCount,
      DECISION_KEYS.length - 3,
      '⭐⭐⭐ the number of the keys that are not decided',
    );
    assert.equal(decisionValue(decisions, 'pf-23'), true, '⭐⭐⭐ the value of a boolean key');
    assert.equal(decisionValue(decisions, 'pf-28'), 'en', '⭐⭐⭐ the value of a locale key');
    assert.deepEqual(
      decisionValue(decisions, 'pf-11'),
      { messages: 30, conversations: 30 },
      '⭐⭐⭐ the value of a duration key',
    );
    assert.equal(isDecided(decisions, 'pf-23'), true, '⭐⭐⭐ the state of a decided key');
    assert.equal(isDecided(decisions, 'pf-24'), false, '⭐⭐⭐ the state of a key that is not decided');
    assert.equal(decisionValue(decisions, 'pf-24'), null, '⭐⭐⭐ the value of a key that is not decided');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
* ⭐⭐⭐ ⑥ the default changes nothing (no file ⇒ nothing is decided).
*/
export function checkDefaultChangesNothing(): void {
  const decisions = loadOwnerDecisions({ env: {} });
  assert.equal(decisions.source, 'default', '⭐⭐⭐ the source of the decisions');
  assert.equal(decisions.decidedCount, 0, '⭐⭐⭐ a key is decided without a file');
  assert.equal(
    decisions.undecidedCount,
    DECISION_KEYS.length,
    '⭐⭐⭐ the number of the keys that are not decided',
  );
  const document = retentionWindowsDocument(decisions);
  assert.equal(document.windows.length, 0, '⭐⭐⭐ the windows of the retention are not empty');
  assert.equal(document.schema, 'wasl.retention.windows.v1', '⭐⭐⭐ the schema of the windows');
}

/**
* ⭐⭐⭐ ⑦ the key is alive (the windows come from the key).
*/
export async function checkTheKeyIsAlive(): Promise<void> {
  const folder = scratchFolder('wasl-w71-alive-');
  try {
    const values = { 'pf-11': { messages: 30, conversations: 90 } };
    const file = writeKeysFile(folder, 'signed.json', signedKeysFile(values));
    const decisions: OwnerDecisions = loadOwnerDecisions({ path: file, env: {} });
    const document = retentionWindowsDocument(decisions);
    assert.deepEqual(
      document.windows,
      [
        { table: 'messages', days: 30 },
        { table: 'conversations', days: 90 },
      ],
      '⭐⭐⭐ the windows do not come from the key',
    );
    assert.equal(document.signature.length, 64, '⭐⭐⭐ the document carries no signature');
    if (!fs.existsSync(WAVE6)) return;
    const wave6 = (await import(pathToFileURL(WAVE6).href)) as {
      readApprovedWindows: (raw: unknown) => {
        approved: boolean;
        code: string;
        windows: readonly { table: string; days: number }[];
      };
      windowsDigest: (input: {
        schema: string;
        signedBy: string;
        signedAt: string;
        windows: readonly { table: string; days: number }[];
      }) => string;
    };
    // ⭐⭐⭐ THE DIGEST OF THE LOADER IS THE DIGEST OF THE WAVE 6.
    assert.equal(
      retentionWindowsDigest({
        schema: document.schema,
        signedBy: document.signed_by,
        signedAt: document.signed_at,
        windows: document.windows,
      }),
      wave6.windowsDigest({
        schema: document.schema,
        signedBy: document.signed_by,
        signedAt: document.signed_at,
        windows: document.windows,
      }),
      '⭐⭐⭐ the digest of the loader is not the digest of the wave 6',
    );
    // ⭐⭐⭐ THE READER OF THE WAVE 6 ACCEPTS THE DOCUMENT OF THE KEY.
    const approved = wave6.readApprovedWindows(document);
    assert.equal(approved.approved, true, '⭐⭐⭐ the reader of the wave 6 refused the document');
    assert.deepEqual(
      approved.windows.map((window) => window.days),
      [30, 90],
      '⭐⭐⭐ the reader of the wave 6 did not receive the days of the key',
    );
    // ⭐⭐⭐ AND A KEY THAT IS NOT DECIDED GIVES A DOCUMENT IT REFUSES.
    const empty = wave6.readApprovedWindows(retentionWindowsDocument(loadOwnerDecisions({ env: {} })));
    assert.equal(empty.approved, false, '⭐⭐⭐ the reader of the wave 6 accepted an empty map');
    assert.equal(empty.code, 'retention_windows_empty', '⭐⭐⭐ the code of the refusal');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// ============================================================
// ⭐⭐⭐ THE REGISTRATION (the last block of the file)
// ============================================================

test("W7-1 — the keys of the owner's decisions (the registry that the code reads)", async (t) => {
  await t.test('⭐⭐⭐ ① the registry covers every open item exactly', () => {
    checkRegistryCoversEveryOpenItem();
  });

  await t.test('⭐⭐⭐ ② the generation is deterministic (two runs ⇒ the same bytes)', () => {
    checkGenerationIsDeterministic();
  });

  await t.test('⭐⭐⭐ ③ the guard of the drift (the code 1 and NOTHING written)', () => {
    checkGuardOfTheDrift();
  });

  await t.test('⭐⭐⭐ ④ the loader fails closed (the file, the type, the set, the signature)', () => {
    checkLoaderFailsClosed();
  });

  await t.test('⭐⭐⭐ ⑤ the loader accepts a correct value', () => {
    checkLoaderAcceptsACorrectValue();
  });

  await t.test('⭐⭐⭐ ⑥ the default changes nothing (no file ⇒ nothing is decided)', () => {
    checkDefaultChangesNothing();
  });

  await t.test('⭐⭐⭐ ⑦ the key is alive (the windows come from the key)', async () => {
    await checkTheKeyIsAlive();
  });
});
