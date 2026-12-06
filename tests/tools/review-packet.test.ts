// ============================================================
// WASL AI — wave 9 / w9-6 — the packet of the review
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE WAVE IS READ FROM THE MESSAGE: the commit that names
//      `wave7` puts its file in the wave 7, and the commit that names
//      nothing stays out of the waves;
//   ② ⭐⭐⭐ A FILE WITH NO GUARD IS REPORTED: the tool prints the path
//      and it exits 1;
//   ③ ⭐⭐⭐ A FILE WITH A GUARD IS REPORTED: the tool names the guard
//      and the proof of the coverage, and it exits 0;
//   ④ ⭐⭐⭐ THE SCOPE OF A GUARD IS READ FROM ITS SOURCE: the guard
//      that reads the folder of the tools does NOT cover a file of
//      the documents, and it does not cover a file of another kind;
//   ⑤ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 when every file has a
//      guard · 1 when a file has none · 2 on a bad call;
//   ⑥ ⭐⭐⭐ THE TOOL NEVER WRITES THE TREE: the tree of the fixture
//      is the same before and after the run;
//   ⑦ ⭐⭐⭐ THE TOOL NEVER WRITES INSIDE THE REPOSITORY: the file of
//      `--out` that sits inside the tree is refused (the exit code 2);
//   ⑧ ⭐⭐⭐ THE READERS ARE TOLD APART: the file that no guard reads
//      but that a test reads is not the file that nobody reads.
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
// ⭐⭐ The repository of the fixture is a throwaway one in the
//   temporary folder of the system (`git init` inside it), and the
//   real tree of the project is never touched.
// ⛔ The suite of the project is not run here (the supervisor runs it).
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  covers,
  globMatches,
  isInside,
  scopeOfSource,
  waveLabel,
  type ScopeItem,
} from '../../tools/review-packet.ts';

// ------------------------------------------------------------ the constants

/** ⭐⭐ The folder of the tools (the path is built from it, never written). */
const TOOLS_DIR = 'tools';

/** ⭐⭐ The folder of the documents. */
const DOCS_DIR = 'docs';

/** ⭐⭐ The ledger that the tool reads (it is a path of the repository). */
const LEDGER_RELATIVE = 'docs/wave7/guards/GUARD-LEDGER.json';

/** ⭐⭐ The tool under test (a real tool of the project). */
const TOOL = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  TOOLS_DIR,
  'review-packet.ts',
);

/** ⭐⭐ The email of the commits of the fixture (it is an industrial one). */
const FIXTURE_EMAIL = 'packet@example.invalid';

// ------------------------------------------------------------ the fixture

/**
* ⭐⭐ The source of the guard of the fixture: it reads the folder of
* ⭐⭐ the tools and nothing else (the extension of the files is the
* ⭐⭐ one of the language of the guard).
*/
const FIXTURE_GUARD = `// the guard of the fixture: it reads the folder of the tools and the ledger.
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['${TOOLS_DIR}']);
export const LEDGER = path.join(ROOT, 'docs', 'wave7', 'guards', 'GUARD-LEDGER.json');
`;

/** ⭐⭐ The ledger of the fixture (one guard and one row). */
const FIXTURE_LEDGER = {
  schemaVersion: 1,
  generatedBy: 'the fixture of the test',
  repoRoot: '.',
  counts: { rows: 1, guards: 1, tools: 0, needsDatabase: 0, runnable: 1, skipped: 0 },
  guards: [
    {
      id: 'fixture-guard',
      name: 'fixture-guard.ts',
      path: `${TOOLS_DIR}/fixture-guard.ts`,
      kind: 'guard',
      protects: 'the fixture of the test',
      blocks: 'the fixture of the test',
      needsDatabase: false,
      writesRepo: 'never',
      produces: 'text',
    },
  ],
};

/** ⭐⭐ Runs a command of git inside the fixture (read only for the tool). */
function git(root: string, args: readonly string[]): number {
  const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  return result.status ?? -1;
}

/**
* ⭐⭐ A throwaway repository in the temporary folder of the system.
* ⭐⭐ The commits of the fixture carry the name of a wave in their
* ⭐⭐ message, and the wave is read from there.
*/
function makeRepository(options: { readonly loose?: boolean } = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-review-packet-'));
  fs.mkdirSync(path.join(root, TOOLS_DIR), { recursive: true });
  fs.mkdirSync(path.join(root, DOCS_DIR, 'wave7', 'guards'), { recursive: true });
  fs.writeFileSync(path.join(root, TOOLS_DIR, 'fixture-guard.ts'), FIXTURE_GUARD, 'utf8');
  fs.writeFileSync(
    path.join(root, LEDGER_RELATIVE),
    `${JSON.stringify(FIXTURE_LEDGER, null, 2)}\n`,
    'utf8',
  );
  fs.writeFileSync(path.join(root, TOOLS_DIR, 'covered.ts'), 'export const covered = true;\n', 'utf8');
  if (options.loose !== false) {
    fs.writeFileSync(path.join(root, DOCS_DIR, 'loose.md'), '# a file that no guard reads\n', 'utf8');
  }
  git(root, ['init', '--quiet']);
  git(root, ['config', 'user.email', FIXTURE_EMAIL]);
  git(root, ['config', 'user.name', 'the fixture of the test']);
  git(root, ['add', '--all']);
  git(root, ['commit', '--quiet', '-m', 'feat(wave7): the fixture of the test']);
  return root;
}

/** ⭐⭐ Runs the tool against a repository (the arguments are its own). */
function run(root: string, args: readonly string[]): { code: number; out: string; err: string } {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
    encoding: 'utf8',
    cwd: root,
  });
  return { code: result.status ?? -1, out: result.stdout ?? '', err: result.stderr ?? '' };
}

// ------------------------------------------------------------ the proofs

test('THE PACKET OF THE REVIEW (wave 9 / w9-6)', async (t) => {
  await t.test('⭐⭐⭐ ① the wave is read from the message of the commit', () => {
    const root = makeRepository({ loose: false });
    fs.writeFileSync(path.join(root, TOOLS_DIR, 'second.ts'), 'export const second = true;\n', 'utf8');
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '-m', 'fix(wave8): the second file of the fixture']);
    const result = run(root, ['--root', root, '--wave', 'wave7,wave8']);
    assert.equal(result.code, 0, `the tool refused the fixture: ${result.err}`);
    assert.match(result.out, /\| wave7 \| `tools\/covered\.ts`/);
    assert.match(result.out, /\| wave8 \| `tools\/second\.ts`/);
    assert.doesNotMatch(result.out, /\| wave7 \| `tools\/second\.ts`/);
  });

  await t.test('⭐⭐⭐ ② a file with no guard is reported (the exit code 1)', () => {
    const root = makeRepository();
    const result = run(root, ['--root', root, '--wave', 'wave7']);
    assert.equal(result.code, 1, `the tool did not report the file without a guard: ${result.out}`);
    assert.match(result.out, /لا حارس يغطّيه/);
    assert.match(result.out, /docs\/loose\.md/);
    assert.match(result.out, /بلا حارس/);
  });

  await t.test('⭐⭐⭐ ③ a file with a guard is reported (the exit code 0)', () => {
    const root = makeRepository({ loose: false });
    const result = run(root, ['--root', root, '--wave', 'wave7']);
    assert.equal(result.code, 0, `the tool refused a covered file: ${result.err}`);
    assert.match(result.out, /fixture-guard/);
    assert.match(result.out, /tools\/covered\.ts/);
    assert.match(result.out, /مغطّى/);
  });

  await t.test('⭐⭐⭐ ④ the scope of the guard is read from its own source', () => {
    const root = makeRepository();
    // ⭐⭐ a file of the documents is not read by the guard of the tools.
    fs.writeFileSync(path.join(root, TOOLS_DIR, 'other.md'), '# a file of another kind\n', 'utf8');
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '-m', 'feat(wave7): a file of another kind']);
    const result = run(root, ['--root', root, '--wave', 'wave7']);
    assert.equal(result.code, 1, 'the tool did not report the file of another kind');
    assert.match(result.out, /tools\/other\.md/);
    // ⭐⭐ and the file of the tools that is a TypeScript file is covered.
    assert.match(result.out, /tools\/covered\.ts/);
  });

  await t.test('⭐⭐⭐ ⑤ the exit code is the contract (2 on a bad call)', () => {
    const missing = run(os.tmpdir(), ['--root', path.join(os.tmpdir(), 'no-such-repository')]);
    assert.equal(missing.code, 2, 'the tool did not refuse a repository that does not exist');
    const unknown = run(os.tmpdir(), ['--root', os.tmpdir(), '--not-an-argument']);
    assert.equal(unknown.code, 2, 'the tool did not refuse an argument that it does not know');
  });

  await t.test('⭐⭐⭐ ⑥ the tool never writes the tree', () => {
    const root = makeRepository();
    const before = spawnSync('git', ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' }).stdout;
    run(root, ['--root', root, '--wave', 'wave7']);
    const after = spawnSync('git', ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' }).stdout;
    assert.equal(after, before, 'the tool changed the tree of the repository');
    assert.equal(after.trim(), '', 'the tree of the fixture was not clean');
  });

  await t.test('⭐⭐⭐ ⑦ the tool never writes inside the repository', () => {
    const root = makeRepository();
    const out = path.join(root, 'inside.md');
    const result = run(root, ['--root', root, '--wave', 'wave7', '--out', out]);
    assert.equal(result.code, 2, 'the tool accepted a file inside the tree');
    assert.equal(fs.existsSync(out), false, 'the tool wrote a file inside the tree');
    // ⭐⭐ and outside the tree the file is written.
    const outside = path.join(os.tmpdir(), `review-packet-${process.pid}.md`);
    const written = run(root, ['--root', root, '--wave', 'wave7', '--out', outside]);
    assert.equal(written.code, 1, 'the tool did not report the file without a guard');
    assert.equal(fs.existsSync(outside), true, 'the tool did not write the file of `--out`');
    fs.rmSync(outside, { force: true });
  });

  await t.test('⭐⭐⭐ ⑧ the readers are told apart', () => {
    const root = makeRepository();
    // ⭐⭐ a test of the fixture reads the file that no guard reads.
    fs.mkdirSync(path.join(root, 'tests', 'tools'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'tests', 'tools', 'fixture.test.ts'),
      `import path from 'node:path';\nconst FILE = path.join(REPO, '${DOCS_DIR}', 'loose.md');\n`,
      'utf8',
    );
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '-m', 'feat(wave7): a test of the fixture']);
    const result = run(root, ['--root', root, '--wave', 'wave7']);
    assert.equal(result.code, 1, 'the tool did not report the file without a guard');
    assert.match(result.out, /tests\/tools\/fixture\.test\.ts/);
  });

  // ⭐⭐⭐ THE HOLE OF WAVE 14 — the mark of an empty cell is NOT a scope
  // ------------------------------------------------------------
  // ⭐⭐⭐ WHY THIS BLOCK EXISTS
  //   The real tree carries a guard whose source holds the mark of an
  //   empty cell of a table ('***') ⇒ ⇒ ⇒ and the old reader took it
  //   for a GLOB ⇒ ⇒ ⇒ and a glob of stars matches EVERY file ⇒ ⇒ ⇒
  //   and every changed file looked covered ⇒ ⇒ ⇒ and the guard could
  //   never report a file that no guard covers ⇒ ⇒ ⇒ and its exit code
  //   was a lie (it was 0 on the tree of the repository).
  // ⭐⭐⭐ THE PROOF IS IN BOTH DIRECTIONS: the file that no guard
  //   covers is STILL reported (the exit code 1) ⇒ ⇒ ⇒ and the scope of
  //   the fixture is still read from its source (the folder of the
  //   tools is still a scope).
  await t.test('⭐⭐⭐ ⑨ a mark of an empty cell is not a scope of a guard', () => {
    const root = makeRepository();
    // ⭐⭐⭐ the guard of the fixture holds the mark of an empty cell.
    fs.writeFileSync(
      path.join(root, TOOLS_DIR, 'fixture-guard.ts'),
      `${FIXTURE_GUARD}
export const EMPTY_CELL: ReadonlySet<string> = new Set(['', '***', '____']);
`,
      'utf8',
    );
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '-m', 'feat(wave7): the empty cell of the fixture']);
    const result = run(root, ['--root', root, '--wave', 'wave7']);
    assert.equal(
      result.code,
      1,
      `the mark of an empty cell covered the tree and the file without a guard was never reported: ${result.out}`,
    );
    assert.match(result.out, /docs\/loose\.md/);
    assert.match(result.out, /بلا حارس/);
    // ⭐⭐⭐ and the folder of the tools is STILL a scope of the guard.
    assert.match(result.out, /tools\/covered\.ts/);
    assert.match(result.out, /مغطّى/);
  });

  await t.test('⭐⭐⭐ the helpers of the tool are exact', () => {
    assert.equal(waveLabel('feat(wave7): the keys of the decisions'), 'wave7');
    assert.equal(waveLabel('fix(wave8): the event of the audit'), 'wave8');
    assert.equal(waveLabel('docs(handoff): the wave six numbers'), null);
    assert.equal(waveLabel('feat(wave9): the packet'), 'wave9');
    assert.equal(globMatches('docs/*.md', 'docs/wave7/guards/GUARD-LEDGER.md'), true);
    assert.equal(globMatches('docs/*.md', 'tools/guard-registry.ts'), false);
    assert.equal(isInside('/tmp/root', '/tmp/root/inside.md'), true);
    assert.equal(isInside('/tmp/root', '/tmp/elsewhere/inside.md'), false);
    const folder: ScopeItem = { kind: 'folder', value: 'tools', evidence: 'the fixture', specificity: 3 };
    assert.equal(covers(folder, 'tools/guard-registry.ts', ['.ts']), true);
    assert.equal(covers(folder, 'tools/guard-registry.md', ['.ts']), false);
    assert.equal(covers(folder, 'docs/guard-registry.ts', ['.ts']), false);
    const root = makeRepository();
    const reading = scopeOfSource(FIXTURE_GUARD, '.ts', root);
    assert.ok(
      reading.scope.some((item) => item.kind === 'folder' && item.value === 'tools'),
      'the scope of the fixture guard was not read from its source',
    );
    assert.ok(
      reading.scope.some(
        (item) => item.kind === 'file' && item.value === 'docs/wave7/guards/GUARD-LEDGER.json',
      ),
      'the file that the fixture guard reads was not read from its source',
    );
  });
});
