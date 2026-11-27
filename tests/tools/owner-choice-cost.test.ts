// ============================================================
// WASL AI — wave 9 (w9-7) — the test of the cost of the open decisions
// ------------------------------------------------------------
// ⭐ WHAT THIS TEST PROVES
//   ① the tool measures the three things on a SCRATCH tree (a page and
//      a scrap) and it prints them: the bytes of the page before and
//      after the wiring, the scrap and the fingerprint of every source
//      of the vault, and the names of the databases that the tree
//      declares,
//   ② the exit code is the contract: 0 on a tree that holds what the
//      tool needs, and 2 on a tree that does not,
//   ③ the repository is never written: the bytes of the file of the
//      server of the repository are the same before and after the run,
//   ④ every number of the machine table is the number of the files of
//      the scratch tree (the fingerprint is proved against the hash
//      that the test computes by itself).
// ⛔ Local files only (no database, no server, no network).
// ⭐ usage: node --experimental-strip-types --test tests/tools/owner-choice-cost.test.ts
// ============================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  COST_EXIT_ERROR,
  COST_EXIT_OK,
  doorsOf,
  isDatabaseName,
  kindOfDoor,
  namesOfList,
  topLevelBlocks,
} from '../../tools/owner-choice-cost.ts';

const TOOL = path.resolve(import.meta.dirname, '..', '..', 'tools', 'owner-choice-cost.ts');

/** ⭐ The root of the repository (the real one) — it is read and never written. */
function findRepoRoot(): string {
  const fromEnv = process.env['WASL_REPO_ROOT'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return path.resolve(fromEnv);
  const near = path.resolve(import.meta.dirname, '..', '..');
  if (fs.existsSync(path.join(near, 'proposed', 'wire-i18n-into-ui.py'))) return near;
  return '/workspace/wasl-ai';
}

const REPO = findRepoRoot();

/** ⭐ Run the tool as a process ⇒ the exit code is observed and never assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd: os.tmpdir(),
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

/** ⭐ The page of the scratch tree (it carries one marker of the table). */
const SCRATCH_PAGE = `<!doctype html>
<html lang="ar">
  <head>
    <meta charset="utf-8" />
    <title>صفحة الخِردة</title>
  </head>
  <body>
    <h1 data-i18n="shared.login.company">الشركة</h1>
    <p>نصّ الخِردة</p>
    <script src="/ui/app.js"></script>
  </body>
</html>
`;

/** ⭐ The scrap of the scratch tree: the first source of the vault. */
const SCRATCH_VAULT = `// the scrap of the test (the first source of the vault)
export const SECRET_VAULT_ENV = 'WASL_SECRET_VAULT';

export function fingerprintOf(value: string): string {
  return \`sha256:\${value.length}\`;
}

export function loadSecret(options: { key: string; env?: NodeJS.ProcessEnv }): { key: string; value: string } {
  const env = options.env ?? process.env;
  const fromEnv = env[options.key];
  return { key: options.key, value: fromEnv ?? '' };
}
`;

/** ⭐ The scrap of the scratch tree: the second source of the vault. */
const SCRATCH_BACKUP = `// the scrap of the test (the second source of the vault)
export const SUPERUSER_PASSWORD_KEY = 'WASL_PG_SUPERUSER_PASSWORD';

export function resolveSuperuserSecret(options: { env?: NodeJS.ProcessEnv }): { value: string | null } {
  const env = options.env ?? process.env;
  const url = env['WASL_PG_SUPERUSER_URL'] ?? '';
  return { value: url === '' ? null : url };
}
`;

/** ⭐ The closed list of the rebuild in the scratch tree. */
const SCRATCH_REBUILD = `export const REBUILD_ALLOWED_DATABASES: readonly string[] = Object.freeze([
  'scratch_local',
  'scratch_scratch',
]);
`;

/** ⭐ Build the scratch tree: the real generator and the real page of the server. */
function buildScratchTree(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w97-tree-'));
  fs.mkdirSync(path.join(root, 'proposed'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server', 'api'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server', 'ui'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server', 'config'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server', 'backup'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src', 'i18n'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tools'), { recursive: true });
  fs.copyFileSync(
    path.join(REPO, 'proposed', 'wire-i18n-into-ui.py'),
    path.join(root, 'proposed', 'wire-i18n-into-ui.py'),
  );
  fs.copyFileSync(
    path.join(REPO, 'server', 'api', 'server.ts'),
    path.join(root, 'server', 'api', 'server.ts'),
  );
  fs.copyFileSync(path.join(REPO, 'src', 'i18n', 'index.ts'), path.join(root, 'src', 'i18n', 'index.ts'));
  fs.copyFileSync(path.join(REPO, 'src', 'i18n', 'strings.ts'), path.join(root, 'src', 'i18n', 'strings.ts'));
  fs.writeFileSync(path.join(root, 'server', 'ui', 'index.html'), SCRATCH_PAGE, 'utf8');
  fs.writeFileSync(path.join(root, 'server', 'config', 'secret-vault.ts'), SCRATCH_VAULT, 'utf8');
  fs.writeFileSync(path.join(root, 'tools', 'wasl-db-backup.ts'), SCRATCH_BACKUP, 'utf8');
  fs.writeFileSync(path.join(root, 'tools', 'wasl-db-rebuild.ts'), SCRATCH_REBUILD, 'utf8');
  fs.writeFileSync(
    path.join(root, 'server', 'backup', 'safety.ts'),
    "export const PROTECTED_DATABASE_NAMES: readonly string[] = Object.freeze([\n  'postgres',\n]);\n",
    'utf8',
  );
  return root;
}

test('the tool measures the three decisions on a scratch tree', async (t) => {
  const tree = buildScratchTree();
  t.after(() => fs.rmSync(tree, { recursive: true, force: true }));

  await t.test('the exit code is zero and the machine table holds the three parts', () => {
    const run = runTool(['--repo', tree, '--json']);
    assert.equal(run.status, COST_EXIT_OK, run.stderr);
    const table = JSON.parse(run.stdout) as {
      i18n: { pages: { page: string; delta_bytes: number }[]; scratch_tree: string };
      secrets: { path: string; fingerprint: string; scrap_bytes: number }[];
      databases: { closed_list: string[]; verdicts: { name: string }[] };
    };
    assert.ok(table.i18n.pages.length > 0, 'the tool measured no page');
    assert.equal(table.i18n.pages[0]?.page, 'index.html');
    assert.ok(
      table.i18n.scratch_tree.startsWith(fs.realpathSync(os.tmpdir())),
      'the copy of the tree is not in the temporary folder',
    );
    assert.equal(table.secrets.length, 2);
    assert.equal(table.databases.closed_list.join(','), 'scratch_local,scratch_scratch');
    assert.ok(
      table.databases.verdicts.some((verdict) => verdict.name === 'scratch_local'),
      'the tool did not read the names that the tree declares',
    );
  });

  await t.test('the bytes of the page are the bytes of the files of the tree', () => {
    const run = runTool(['--repo', tree, '--json']);
    const table = JSON.parse(run.stdout) as {
      i18n: {
        injected_block_bytes: number;
        pages: { page: string; before_bytes: number; after_bytes: number; delta_bytes: number }[];
      };
    };
    const page = table.i18n.pages[0];
    assert.ok(page);
    const onDisk = fs.readFileSync(path.join(tree, 'server', 'ui', 'index.html'), 'utf8');
    assert.equal(page.before_bytes, Buffer.byteLength(onDisk, 'utf8'));
    assert.equal(page.after_bytes - page.before_bytes, page.delta_bytes);
    assert.ok(page.delta_bytes > 0, 'the wiring did not change the page');
    const marker = ' data-i18n="shared.login.company"';
    const removed = Buffer.byteLength(onDisk, 'utf8') - Buffer.byteLength(onDisk.replace(marker, ''), 'utf8');
    assert.equal(
      page.delta_bytes,
      table.i18n.injected_block_bytes + 1 - removed,
      'the delta of the page is not the block that is injected minus the marker that leaves',
    );
  });

  await t.test('the fingerprint of the scrap is the hash of the file of the tree', () => {
    const run = runTool(['--repo', tree, '--json']);
    const table = JSON.parse(run.stdout) as {
      secrets: { path: string; fingerprint: string; scrap_bytes: number }[];
    };
    const vault = table.secrets.find((source) => source.path === 'server/config/secret-vault.ts');
    assert.ok(vault);
    const text = fs.readFileSync(path.join(tree, 'server', 'config', 'secret-vault.ts'), 'utf8');
    const expected = `sha256:${crypto.createHash('sha256').update(text, 'utf8').digest('hex')}`;
    assert.equal(vault.fingerprint, expected);
    assert.ok(vault.scrap_bytes > 0, 'the tool found no door of the environment in the scrap');
  });

  await t.test('the tool refuses a tree that holds no generator', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w97-empty-'));
    try {
      const run = runTool(['--repo', empty, '--json']);
      assert.equal(run.status, COST_EXIT_ERROR);
      assert.match(run.stderr, /owner-choice-cost/);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  await t.test('the repository keeps its bytes', () => {
    const target = path.join(REPO, 'server', 'api', 'server.ts');
    const before = fs.readFileSync(target);
    const run = runTool(['--repo', tree, '--json']);
    assert.equal(run.status, COST_EXIT_OK, run.stderr);
    const after = fs.readFileSync(target);
    assert.equal(crypto.createHash('sha256').update(before).digest('hex'), crypto.createHash('sha256').update(after).digest('hex'));
    assert.equal(fs.existsSync(`${target}.bak`), false, 'the tool wrote a backup in the repository');
  });
});

test('the readers of the tool are honest about what they read', () => {
  assert.equal(kindOfDoor('WASL_PG_SUPERUSER_PASSWORD'), 'secret');
  assert.equal(kindOfDoor('WASL_BACKUP_KEY'), 'secret');
  assert.equal(kindOfDoor('WASL_SECRET_VAULT'), 'vault_path');
  assert.equal(kindOfDoor('WASL_PG_PASSWORD_FINGERPRINT'), 'fingerprint');
  assert.equal(kindOfDoor('WASL_PG_DATABASE'), 'other');

  const doors = doorsOf("const a = env['WASL_PG_PASSWORD'];\nconst b = env[options.key];\n");
  assert.equal(doors.length, 2);
  assert.equal(doors[0]?.name, 'WASL_PG_PASSWORD');
  assert.equal(doors[1]?.name, '<options.key>');

  const blocks = topLevelBlocks("export function a(): number {\n  return 1;\n}\nconst b = 2;\n");
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0]?.name, 'a');
  assert.equal(blocks[0]?.kind, 'function');
  assert.equal(blocks[1]?.name, 'b');
  assert.equal(blocks[1]?.kind, 'value');

  assert.deepEqual(namesOfList(SCRATCH_REBUILD, 'REBUILD_ALLOWED_DATABASES'), [
    'scratch_local',
    'scratch_scratch',
  ]);
  assert.equal(isDatabaseName('scratch_local'), true);
  assert.equal(isDatabaseName('Scratch_Local'), false);
});
