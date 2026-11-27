// ============================================================
// WASL AI — wave 6 / w6-2 — the guard of the scope of the role
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE TREE OF THE REPOSITORY IS CLEAN: the guard exits 0
//      on the real tree and prints the number of the sites that it
//      checked (the number of the text and the number of the JSON
//      are the same);
//   ② ⭐⭐⭐ THE UNLOCKED COLUMN IS FOUND: the guard exits 1 on a
//      scratch tree that carries a column that is not in the closed
//      list, and it prints the file and the line of the place;
//   ③ ⭐⭐⭐ THE CHECK OF THE RUNTIME FAILS CLOSED: the check of the
//      delivered code throws a classified error on a column that is
//      outside the allowed list, and it does not throw on the column
//      that is allowed;
//   ④ ⭐⭐⭐ THE TWO VERDICTS OF A PLACE: a literal of the closed list
//      is sound, a variable and a name that is merged are defects.
//
// ⛔ Local files only (no database, no server, no network).
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: the names of the tables
//   and of the columns are invented ⇒ no real data lives here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROLE_SCOPE_COLUMNS,
  ROLE_SCOPE_COLUMN_NOT_ALLOWED,
  RoleScopeColumnNotAllowedError,
  assertRoleScopeColumn,
  isRoleScopeColumn,
} from '../../server/role-scope.ts';
import { roleScopeClause } from '../../server/inbox/queries.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'role-scope-guard.ts');

// ------------------------------------------------------------ the fake code

/** ⭐⭐ The closed list of the fixture (fake). */
const FIXTURE_LIST = `
export const ROLE_SCOPE_COLUMNS = ['assignee_actor_id', 'c.assignee_actor_id'] as const;
export type RoleScopeColumn = (typeof ROLE_SCOPE_COLUMNS)[number];
`;

/** ⭐⭐ The module of the fixture that builds the clause (fake). */
const FIXTURE_QUERIES = `
import { assertRoleScopeColumn, type RoleScopeColumn } from '../role-scope.ts';

export function roleScopeClause(
  role: string,
  actorId: string,
  column: RoleScopeColumn,
  add: (value: unknown) => string,
): string | null {
  assertRoleScopeColumn(column);
  if (role !== 'agent') return null;
  return \`\${column} = \${add(actorId)}\`;
}

export function listWithALockedColumn(role: string, actorId: string): string {
  const values: unknown[] = [];
  const add = (value: unknown): string => {
    values.push(value);
    return \`$\${values.length}\`;
  };
  const clause = roleScopeClause(role, actorId, 'c.assignee_actor_id', add);
  return clause ?? '';
}

export function listWithAnUnlockedColumn(role: string, actorId: string): string {
  const values: unknown[] = [];
  const add = (value: unknown): string => {
    values.push(value);
    return \`$\${values.length}\`;
  };
  const clause = roleScopeClause(role, actorId, 'c.secret_column', add);
  return clause ?? '';
}

export function listWithAVariable(role: string, actorId: string, column: string): string {
  const values: unknown[] = [];
  const add = (value: unknown): string => {
    values.push(value);
    return \`$\${values.length}\`;
  };
  const clause = roleScopeClause(role, actorId, column as RoleScopeColumn, add);
  return clause ?? '';
}

export function listWithAMergedName(role: string, actorId: string, suffix: string): string {
  const values: unknown[] = [];
  const add = (value: unknown): string => {
    values.push(value);
    return \`$\${values.length}\`;
  };
  const clause = roleScopeClause(role, actorId, \`c.\${suffix}_actor_id\` as RoleScopeColumn, add);
  return clause ?? '';
}
`;

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-role-scope-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

/** ⭐⭐ Run the guard as a command and return its code and its output. */
function runGuard(args: readonly string[]): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string };
    return { code: failure.status ?? 1, out: failure.stdout ?? '' };
  }
}

// ------------------------------------------------------------ the tests

test('⭐⭐⭐ the guard exits 0 on the tree of the repository and prints the number of the sites', () => {
  const result = runGuard(['--root', REPO]);
  assert.equal(result.code, 0, `the guard found a defect on the tree: ${result.out}`);
  const match = /sites checked: (\d+)/.exec(result.out);
  assert.ok(match !== null, `the guard does not print the number of the sites: ${result.out}`);
  const checked = Number(match![1]);
  assert.ok(checked > 0, 'the guard checked no place at all');
  assert.match(result.out, /defects: 0/);
});

test('⭐⭐⭐ the text and the JSON of the guard carry the same number', () => {
  const text = runGuard(['--root', REPO]);
  const json = runGuard(['--root', REPO, '--json']);
  assert.equal(text.code, 0);
  assert.equal(json.code, 0);
  const report = JSON.parse(json.out) as {
    readonly sites: readonly unknown[];
    readonly defects: number;
    readonly closedList: readonly string[];
  };
  const match = /sites checked: (\d+)/.exec(text.out);
  assert.ok(match !== null);
  assert.equal(Number(match![1]), report.sites.length);
  assert.equal(report.defects, 0);
  assert.ok(report.closedList.includes('c.assignee_actor_id'));
});

test('⭐⭐⭐ the guard exits 1 on a scratch tree that carries an unlocked column', () => {
  const root = scratchTree({
    'server/role-scope.ts': FIXTURE_LIST,
    'server/fake/queries.ts': FIXTURE_QUERIES,
  });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1, `the guard did not find the unlocked column: ${result.out}`);
    assert.match(result.out, /server\/fake\/queries\.ts:\d+/);
    assert.match(result.out, /literal-outside-list/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the JSON of the guard names the place of every defect', () => {
  const root = scratchTree({
    'server/role-scope.ts': FIXTURE_LIST,
    'server/fake/queries.ts': FIXTURE_QUERIES,
  });
  try {
    const result = runGuard(['--root', root, '--json']);
    assert.equal(result.code, 1);
    const report = JSON.parse(result.out) as {
      readonly sites: readonly {
        readonly file: string;
        readonly line: number;
        readonly argumentVerdict: string;
        readonly defect: boolean;
      }[];
    };
    const defects = report.sites.filter((site) => site.defect);
    assert.ok(defects.length >= 3, `the guard found ${defects.length} defects only`);
    const verdicts = defects.map((site) => site.argumentVerdict);
    assert.ok(verdicts.includes('literal-outside-list'), 'the unlocked column is not reported');
    assert.ok(verdicts.includes('variable'), 'the variable is not reported');
    assert.ok(verdicts.includes('interpolated'), 'the merged name is not reported');
    for (const site of defects) {
      assert.equal(site.file, 'server/fake/queries.ts');
      assert.ok(site.line > 0);
    }
    // ⭐⭐⭐ The call that carries a locked column is NOT a defect.
    const sound = report.sites.filter((site) => !site.defect);
    assert.ok(sound.length >= 1, 'the locked call is not reported as a sound place');
    assert.equal(sound[0]!.argumentVerdict, 'locked-literal');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard exits 2 when the closed list is not in the tree', () => {
  const root = scratchTree({ 'server/fake/queries.ts': FIXTURE_QUERIES });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard exits 2 when the path does not exist', () => {
  const result = runGuard(['--root', path.join(os.tmpdir(), 'wasl-no-such-path-role-scope')]);
  assert.equal(result.code, 2);
});

test('⭐⭐⭐ the check of the runtime throws a classified error on a column outside the list', () => {
  assert.throws(
    () => assertRoleScopeColumn('c.secret_column'),
    (error: unknown) => {
      assert.ok(error instanceof RoleScopeColumnNotAllowedError);
      assert.equal(error.code, ROLE_SCOPE_COLUMN_NOT_ALLOWED);
      assert.equal(error.name, 'RoleScopeColumnNotAllowedError');
      return true;
    },
  );
  assert.throws(() => assertRoleScopeColumn('c.secret_column'), /role_scope_column_not_allowed/);
});

test('⭐⭐⭐ the check of the runtime does NOT throw on the column that is allowed', () => {
  for (const column of ROLE_SCOPE_COLUMNS) {
    assert.equal(assertRoleScopeColumn(column), column);
    assert.equal(isRoleScopeColumn(column), true);
  }
  assert.equal(isRoleScopeColumn('c.secret_column'), false);
});

test('⭐⭐⭐ the clause of the query fails closed on a column outside the list', () => {
  const add = (value: unknown): string => `$${String(value)}`;
  // ⭐⭐⭐ The column that is allowed ⇒ the clause is built.
  assert.equal(roleScopeClause('agent', 'actor-1', 'c.assignee_actor_id', add), 'c.assignee_actor_id = $actor-1');
  assert.equal(roleScopeClause('owner', 'actor-1', 'c.assignee_actor_id', add), null);
  // ⭐⭐⭐ The column that is not allowed ⇒ the error is thrown and NO
  //   text of a statement is built.
  assert.throws(
    () => roleScopeClause('agent', 'actor-1', 'c.secret_column' as 'c.assignee_actor_id', add),
    (error: unknown) => {
      assert.ok(error instanceof RoleScopeColumnNotAllowedError);
      assert.equal(error.code, ROLE_SCOPE_COLUMN_NOT_ALLOWED);
      return true;
    },
  );
});
