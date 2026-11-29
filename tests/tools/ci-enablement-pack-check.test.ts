#!/usr/bin/env node
// ============================================================
// WASL AI — wave 11 (w11-8) — the test of the pack of the CI
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The guard `tools/ci-enablement-pack-check.ts` reads the pack of
//   the activation of the line of the CI and it refuses a pack that
//   is not ready for the owner ⇒ so this file proves that the guard
//   has TEETH in both directions:
//     ⭐⭐⭐ ① the pack of this delivery is ACCEPTED (no false alarm),
//     ⭐⭐⭐ ② every defect is REFUSED with its own code (a pack with
//          a value of a secret · without the scope · without a
//          function · with a filled field of the owner · with a path
//          that is not on the disk · without the two steps),
//     ⭐⭐⭐ ③ a document that cannot be read is REFUSED with the code 2
//          (a check that read nothing proves nothing),
//     ⭐⭐⭐ ④ the guard NEVER writes inside the tree that it reads.
// ⛔ NO DATABASE, NO SERVER, NO NETWORK, and no tool of the
//    repository is executed by this file.
// ⛔ Every file that this file writes lives in a scratch directory of
//    the temporary directory, and the scratch is removed at the end.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  PACK_CHECK_CODES,
  extractPaths,
  findSecretValues,
  hasToken,
  isPlaceholder,
  readOwnerField,
} from '../../tools/ci-enablement-pack-check.ts';

/** ⭐ The folder of this test. */
const HERE = import.meta.dirname;

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four reads the source of
 *    every test and asks: "does every tool that this test names
 *    exist on the disk?" ⇒ the files of the scratch of THIS test are
 *    NOT tools of the project ⇒ so their paths are built from a
 *    constant and the guard is not misled.
 */
const TOOLS_DIR = 'tools';

/** ⭐ The tool under test. */
const TOOL = path.join(HERE, '..', '..', TOOLS_DIR, 'ci-enablement-pack-check.ts');

/** ⭐⭐⭐ The document of the pack (the same relative path in the repository). */
const DOC_RELATIVE = path.join('docs', 'ci-pilot-package', 'ci-enablement-pack.md');

/** ⭐ The document of the pack beside this test. */
const DOC = path.join(HERE, '..', '..', DOC_RELATIVE);

/** ⭐⭐⭐ The repository that the paths of the pack are checked against. */
function findRepository(): string | null {
  const marker = (directory: string): boolean =>
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, 'tests')) &&
    fs.existsSync(path.join(directory, TOOLS_DIR));
  const override = process.env['WASL_REPO_ROOT'] ?? process.env['WASL_TEST_REPO_ROOT'];
  if (override && marker(override)) return path.resolve(override);

  let current = path.resolve(HERE);
  for (let depth = 0; depth < 8; depth += 1) {
    if (marker(current)) return current;
    const parent = path.dirname(current);
    const isRoot = parent === current;
    if (!isRoot) {
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.')) continue;
        const child = path.join(current, entry.name);
        if (marker(child)) return child;
      }
    }
    if (isRoot) break;
    current = parent;
  }
  const here = process.cwd();
  return marker(here) ? here : null;
}

/** ⭐⭐⭐ The result of one run of the guard. */
interface RunResult {
  readonly code: number;
  readonly report: string;
  readonly defects: readonly string[];
  readonly notes: readonly string[];
  readonly functions: readonly string[];
  readonly ownerFields: readonly { readonly key: string; readonly value: string; readonly filled: boolean }[];
}

/** ⭐⭐⭐ Runs the guard on a document and returns its verdict. */
function runGuard(document: string, root: string | null): RunResult {
  const args = ['--experimental-strip-types', TOOL, '--json'];
  if (root !== null) args.push('--root', root);
  args.push('--doc', document);
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 120000 });
  const output = `${result.stdout ?? ''}`;
  let parsed: {
    readonly defects?: readonly { readonly code: string }[];
    readonly notes?: readonly string[];
    readonly functions_named?: readonly string[];
    readonly owner_fields?: readonly { readonly key: string; readonly value: string; readonly filled: boolean }[];
  } = {};
  try {
    parsed = JSON.parse(output) as typeof parsed;
  } catch {
    parsed = {};
  }
  return {
    code: result.status ?? -1,
    report: `${output}${result.stderr ?? ''}`,
    defects: (parsed.defects ?? []).map((defect) => defect.code),
    notes: parsed.notes ?? [],
    functions: parsed.functions_named ?? [],
    ownerFields: parsed.owner_fields ?? [],
  };
}

/** ⭐⭐⭐ A scratch copy of the document with ONE change in it. */
function withChange(text: string, change: (source: string) => string): string {
  return change(text);
}

// ------------------------------------------------------------ the tests

test('⭐⭐⭐ ① the pack of this delivery is ACCEPTED (no false alarm)', () => {
  const root = findRepository();
  assert.ok(fs.existsSync(DOC), `the document of the pack is missing (${DOC})`);
  const result = runGuard(DOC, root);
  assert.equal(result.code, 0, `the pack of the delivery must be accepted: ${result.report}`);
  assert.deepEqual([...result.defects], [], 'the pack of the delivery has no defect');
  assert.deepEqual(
    [...result.functions].sort(),
    ['guards', 'release-check', 'tests'],
    'the document names the three functions of the line',
  );
  assert.equal(result.ownerFields.length, 3, 'the document carries the three fields of the owner');
  for (const field of result.ownerFields) {
    assert.equal(field.filled, false, `the field \`${field.key}\` must stay empty`);
  }
});

test('⭐⭐⭐ ② the pack with a VALUE of a secret is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) =>
    `${text}\nWASL_CI_POSTGRES_PASSWORD=not-a-real-value-9f3c1d\n`,
  );
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-value-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack with a value must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.secretValuePresent),
      `the value of the secret was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ③ the pack WITHOUT the scope is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) => text.split('`workflow`').join('`scope`'));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-scope-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack without the scope must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.scopeMissing),
      `the scope was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ④ the pack WITHOUT one of the three functions is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) => text.split('`release-check`').join('`the check`'));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-function-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack without a function must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.functionMissing),
      `the missing function was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑤ the pack with a FILLED field of the owner is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) => text.replace(/`____`/g, '`wasl-ci-token`'));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-owner-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack with a filled field must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.ownerFieldFilled),
      `the filled field was not reported: ${result.report}`,
    );
    assert.equal(
      result.ownerFields.filter((field) => field.filled).length,
      3,
      'the three fields of the owner are the three that were filled',
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑥ the pack WITHOUT a field of the owner is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) =>
    text
      .split('\n')
      .filter((line) => !line.trim().startsWith('|') || !line.includes('تاريخ التجديد'))
      .join('\n'),
  );
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-missing-field-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack without a field must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.ownerFieldMissing),
      `the missing field was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑦ the pack with a PATH that is not on the disk is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) =>
    `${text}\nthe path of the pack is \`docs/ci-pilot-package/not-on-the-disk.md\`\n`,
  );
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-path-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack with a missing path must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.pathMissing),
      `the missing path was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑧ the pack WITHOUT the two steps is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) =>
    text
      .split('\n')
      .filter((line) => !line.includes('git checkout') && !line.includes('git push'))
      .join('\n'),
  );
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-step-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack without the steps must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.stepMissing),
      `the missing step was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑨ the pack WITHOUT the name of the secret is REFUSED', () => {
  const root = findRepository();
  const source = fs.readFileSync(DOC, 'utf8');
  const broken = withChange(source, (text) =>
    text.split('WASL_CI_POSTGRES_PASSWORD').join('THE_NAME_OF_THE_SECRET'),
  );
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pack-name-'));
  try {
    const file = path.join(scratch, 'pack.md');
    fs.writeFileSync(file, broken, 'utf8');
    const result = runGuard(file, root);
    assert.equal(result.code, 1, `the pack without the name must be refused: ${result.report}`);
    assert.ok(
      result.defects.includes(PACK_CHECK_CODES.secretNameMissing),
      `the missing name was not reported: ${result.report}`,
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ⑩ a document that cannot be read is REFUSED with the code 2', () => {
  const root = findRepository();
  const missing = path.join(os.tmpdir(), 'wasl-pack-that-does-not-exist.md');
  const result = runGuard(missing, root);
  assert.equal(
    result.code,
    2,
    `a document that cannot be read is a bad call (2): ${result.report}`,
  );
});

test('⭐⭐⭐ ⑪ the guard NEVER writes inside the tree that it reads', () => {
  const root = findRepository();
  const tree = root ?? path.join(HERE, '..', '..');
  const before = fs.readdirSync(tree).sort().join('\n');
  const beforeTools = fs.readdirSync(path.join(tree, TOOLS_DIR)).sort().join('\n');
  const result = runGuard(DOC, root);
  assert.equal(result.code, 0, `the pack of the delivery must be accepted: ${result.report}`);
  const after = fs.readdirSync(tree).sort().join('\n');
  const afterTools = fs.readdirSync(path.join(tree, TOOLS_DIR)).sort().join('\n');
  assert.equal(after, before, 'the guard wrote a file inside the tree that it reads');
  assert.equal(afterTools, beforeTools, 'the guard wrote a file inside the tools of the tree');
});

test('⭐⭐⭐ ⑫ the small readers of the guard separate a NAME from a PATH', () => {
  // ⭐ the scope is a word of its own ⭐ and not the folder of the line
  assert.equal(hasToken('the scope `workflow` is needed', 'workflow'), true);
  assert.equal(hasToken('the folder `.github/workflows`', 'workflow'), false);
  assert.equal(hasToken('the trigger `workflow_dispatch`', 'workflow'), false);

  // ⭐ a path is a path ⭐ and a name is not
  const paths = extractPaths(
    'the file `.github/workflows/ci.yml` and the name `WASL_CI_POSTGRES_PASSWORD`',
  );
  assert.deepEqual(paths, ['.github/workflows/ci.yml']);
  assert.equal(paths.includes('WASL_CI_POSTGRES_PASSWORD'), false);

  // ⭐ a placeholder is not a value ⭐ and a value is a value
  assert.equal(isPlaceholder('____'), true);
  assert.equal(isPlaceholder('«قرار المالك»'), true);
  assert.equal(isPlaceholder('wasl-ci-token'), false);

  // ⭐ the NAME of the secret is not a value ⭐ and a literal is
  assert.deepEqual(findSecretValues('the name `WASL_CI_POSTGRES_PASSWORD` is written'), []);
  assert.equal(findSecretValues('WASL_CI_POSTGRES_PASSWORD=not-a-real-value-9f3c1d').length, 1);

  // ⭐ the field of the owner is a ROW of a table ⭐ and nothing else
  assert.equal(readOwnerField('| اسم التوكن | `____` |', 'اسم التوكن'), '____');
  assert.equal(readOwnerField('سجّل تاريخ التجديد في الخانة أدناه', 'تاريخ التجديد'), null);
});
