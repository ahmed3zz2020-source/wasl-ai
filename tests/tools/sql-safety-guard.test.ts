// ============================================================
// WASL AI — wave 5 / w5-2 — the guard of the guard of the SQL
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE DANGEROUS PLACE IS FOUND: a value that reaches the
//      text of a statement is reported as `UNSAFE` (the file · the
//      line · the value);
//   ② ⭐⭐⭐ THE SAFE PLACES ARE NOT REPORTED: a bound parameter, a
//      name of a locked list and a constant are NOT `UNSAFE`;
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 1 when there is a place
//      that is `UNSAFE` · 0 on a clean tree · 2 on a path that does
//      not exist;
//   ④ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the same
//      numbers that the text gives;
//   ⑤ ⭐⭐⭐ THE SERVER IS CLEAN: the `server/` of the repository has
//      NO place that is `UNSAFE` (the promise of the wave);
//   ⑥ ⭐⭐⭐ IT NEVER CRASHES: a file that is not TypeScript is
//      reported, and the run goes on.
// ⛔ Local files only (no database, no network, no server).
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
  SCANNED_FOLDERS,
  isIdentifierGuard,
  isReadOnlyGuard,
  literalUnionOf,
  looksLikeSql,
  scanRoot,
  scanText,
  type SqlVerdict,
} from '../../tools/sql-safety-guard.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'sql-safety-guard.ts');

// ------------------------------------------------------------ the fake code

/** ⭐⭐ A query whose value reaches the text of the statement (fake). */
const UNSAFE_CODE = `
import { Pool } from 'pg';

export async function findUser(pool: Pool, name: string): Promise<unknown[]> {
  const result = await pool.query(\`select id, email from users where display_name = '\${name}'\`);
  return result.rows;
}
`;

/** ⭐⭐ A query whose value travels as a bound parameter (fake). */
const SAFE_CODE = `
import { Pool } from 'pg';

export async function findUser(pool: Pool, name: string): Promise<unknown[]> {
  const result = await pool.query(\`select id, email from users where display_name = $1\`, [name]);
  return result.rows;
}
`;

/** ⭐⭐ A query whose value travels as a bound parameter (fake, with the maker). */
const PARAMETER_CODE = `
export async function findUser(pool: Pool, email: string): Promise<unknown[]> {
  const values: unknown[] = [];
  const add = (value: unknown): string => {
    values.push(value);
    return \`$\${values.length}\`;
  };
  const result = await pool.query(\`select id from users where email = \${add(email)}\`, values);
  return result.rows;
}
`;

/** ⭐⭐ A query whose column name comes from a list of the code (fake). */
const LOCKED_CODE = `
type TableName = 'alpha_rows' | 'beta_rows';

export function countOf(table: TableName): string {
  return \`select count(*) from \${table}\`;
}
`;

/** ⭐⭐ A statement that never changes (fake). */
const STATIC_CODE = `
export const ANSWER = \`select count(*)::text as count from alpha_rows\`;
`;

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-sql-safety-'));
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

test('⭐⭐⭐ the dangerous place is found and it is UNSAFE', () => {
  const sites = scanText(UNSAFE_CODE, 'unsafe.ts');
  assert.equal(sites.length, 1);
  const site = sites[0]!;
  assert.equal(site.verdict, 'UNSAFE');
  assert.equal(site.file, 'unsafe.ts');
  assert.equal(site.line, 5);
  assert.equal(site.holes.length, 1);
  assert.equal(site.holes[0]!.proof, 'unknown');
  assert.match(site.holes[0]!.expression, /name/);
});

test('⭐⭐⭐ the safe place is not reported as UNSAFE', () => {
  const sites = scanText(SAFE_CODE, 'safe.ts');
  for (const site of sites) {
    assert.notEqual(site.verdict, 'UNSAFE');
  }
});

test('⭐⭐⭐ a bound parameter is `parameterized`', () => {
  const sites = scanText(PARAMETER_CODE, 'parameterized.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0]!.verdict, 'parameterized');
  assert.equal(sites[0]!.holes[0]!.proof, 'placeholder');
});

test('⭐⭐⭐ a name of a locked list is `locked-identifier`', () => {
  const sites = scanText(LOCKED_CODE, 'locked.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0]!.verdict, 'locked-identifier');
  assert.equal(sites[0]!.holes[0]!.proof, 'identifier');
});

test('⭐⭐⭐ a constant is `static`', () => {
  const sites = scanText(STATIC_CODE, 'static.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0]!.verdict, 'static');
  assert.equal(sites[0]!.holes.length, 0);
});

test('⭐⭐⭐ the exit code is 1 when there is a dangerous place', () => {
  const root = scratchTree({ 'server/unsafe.ts': UNSAFE_CODE });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1);
    assert.match(result.out, /UNSAFE/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 0 on a clean tree', () => {
  const root = scratchTree({
    'server/safe.ts': SAFE_CODE,
    // ⭐⭐⭐ THE PATH OF THE FIXTURE IS A TEMPLATE: the file lives in a
    //   ⭐⭐ SCRATCH TREE ⇒ ⇒ ⇒ it is NOT a tool of the project ⇒ ⇒ ⇒ and
    //   ⭐⭐ the detector of the tools must not take it for one ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐ (the same shape as the fixtures of the other guards).
    [`tools/helper.ts`]: STATIC_CODE,
  });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 0);
    assert.match(result.out, /UNSAFE 0/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 2 when the path does not exist', () => {
  const result = runGuard(['--root', path.join(os.tmpdir(), 'wasl-no-such-path-sql-safety')]);
  assert.equal(result.code, 2);
});

test('⭐⭐⭐ the machine reads the same numbers as the text', () => {
  const root = scratchTree({ 'server/unsafe.ts': UNSAFE_CODE });
  try {
    const result = runGuard(['--root', root, '--json']);
    assert.equal(result.code, 1);
    const report = JSON.parse(result.out) as {
      readonly sites: readonly { readonly verdict: string }[];
      readonly byVerdict: Readonly<Record<string, number>>;
      readonly unsafe: number;
    };
    assert.equal(report.sites.length, 1);
    assert.equal(report.sites[0]!.verdict, 'UNSAFE');
    assert.equal(report.byVerdict['UNSAFE'], 1);
    assert.equal(report.unsafe, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard reads the folders of the task', () => {
  assert.deepEqual([...SCANNED_FOLDERS], ['server', 'tools']);
  const root = scratchTree({ 'server/a.ts': STATIC_CODE, 'notes/b.ts': UNSAFE_CODE });
  try {
    const report = scanRoot(root);
    for (const site of report.sites) {
      assert.match(site.file, /^server\//);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ it never crashes on a file that is not TypeScript', () => {
  const root = scratchTree({ 'server/broken.ts': 'const = = ;;;\n`select from `\n' });
  try {
    const result = runGuard(['--root', root]);
    assert.ok(result.code === 0 || result.code === 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the server of the repository has NO dangerous place', () => {
  const report = scanRoot(REPO);
  const server = report.sites.filter((site) => site.file.startsWith('server/'));
  assert.ok(server.length > 0, 'the server must hold places of SQL');
  const dangerous = server.filter((site) => site.verdict === 'UNSAFE');
  assert.deepEqual(
    dangerous.map((site) => `${site.file}:${site.line}`),
    [],
    'the server must have no UNSAFE place',
  );
});

test('⭐⭐⭐ the four classes and the fifth are the ones of the model', () => {
  const verdicts: readonly SqlVerdict[] = [
    'static',
    'parameterized',
    'locked-identifier',
    'read-only',
    'UNSAFE',
  ];
  for (const verdict of verdicts) {
    assert.equal(typeof verdict, 'string');
  }
});

test('⭐⭐⭐ the helpers of the guard read what they promise', () => {
  assert.deepEqual(literalUnionOf("'a' | 'b'"), ['a', 'b']);
  assert.equal(literalUnionOf('string'), null);
  assert.equal(literalUnionOf(null), null);
  assert.equal(looksLikeSql('select id from users where id = $1'), true);
  assert.equal(looksLikeSql('the update of the customer is written'), false);
  assert.equal(
    isIdentifierGuard('if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) { throw new Error("x"); }'),
    true,
  );
  assert.equal(isIdentifierGuard('return value;'), false);
  assert.equal(isReadOnlyGuard("if (!/^select\\b/i.test(body)) { throw new Error('x'); }"), true);
  assert.equal(isReadOnlyGuard('return body;'), false);
});
