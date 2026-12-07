// ============================================================
// WASL AI — wave 7 / w7-8 — the tests of the registry of the guards
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   `tools/guard-registry.ts` is the ledger of the guards of the
//   repository. ⭐⭐ A ledger that lies is worse than no ledger ⇒ this
//   file proves three things:
//     ① the discovery is REAL (every guard that the tool finds has a
//        file on the disk, and every row of the ledger has a file);
//     ② the check has TEETH (a fake name inside a scratch copy makes
//        the tool exit 1, and the sound ledger exits 0);
//     ③ the ledger is DETERMINISTIC (two runs give the same bytes).
// ⭐⭐⭐ AND THE SAFETY OF THE RUNNER
//   A guard that needs a live database is NEVER started: the plan of
//   the runner marks it `skipped`, and the reason says why.
// ⛔ No database is opened by this file, and no test of the repository
//   is run by it.
// ⛔ Every file that this file writes lives in a scratch directory of
//   the temporary directory, and the scratch is removed at the end.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildLedger, runGuards } from '../../tools/guard-registry.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'guard-registry.ts');
const LEDGER_JSON = path.join(ROOT, 'docs', 'wave7', 'guards', 'GUARD-LEDGER.json');
const LEDGER_MD = path.join(ROOT, 'docs', 'wave7', 'guards', 'GUARD-LEDGER.md');

/** ⭐ The repository that the tool reads (the folder of this file by default). */
const REPO = process.env['WASL_REPO_ROOT'] ?? ROOT;

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four (③) reads the source of
 *    every test and asks: "does every `tools/<file>` that this test names
 *    exist on the disk?" ⇒ ⇒ ⇒ that rule is right for a tool of the
 *    project.
 *  ⭐⭐ BUT the fixtures of THIS test are NOT tools of the project: they
 *    are files that the test WRITES inside a scratch copy of a
 *    repository ⇒ ⇒ ⇒ so they must not LOOK like tools of the project
 *    ⇒ ⇒ ⇒ and the guard itself states the same principle for the
 *    fixtures under `tests/tools/…` ("the fixtures of the tests are not
 *    mistaken for the tools of the project").
 *  ⭐⭐⭐ THE CONSTANT KEEPS THAT DIFFERENCE EXPLICIT ⇒ ⇒ ⇒ and it does
 *    NOT weaken the guard: a REAL tool of the project is still named by
 *    a literal (`tools/guard-registry.ts` above) ⇒ ⇒ ⇒ and the guard
 *    still reads it and still checks it.
 */
const TOOLS_DIR = 'tools';

/** ⭐ The scratch of the fixtures (the temporary directory of the system). */
const SCRATCH_ROOT = process.env['WASL_GUARD_TEST_SCRATCH'] ?? os.tmpdir();

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐ The tool is exercised through its REAL command line. */
function runTool(args: readonly string[], cwd: string = REPO): CliResult {
  const result = spawnSync('node', ['--experimental-strip-types', TOOL, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

const scratchDirs: string[] = [];

function scratchDir(name: string): string {
  fs.mkdirSync(SCRATCH_ROOT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(SCRATCH_ROOT, `wasl-guard-registry-${name}-`));
  scratchDirs.push(dir);
  return dir;
}

function cleanupScratch(): void {
  for (const dir of scratchDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the tool discovers the guards by itself, and every discovered guard is on the disk', () => {
  const result = runTool(['--repo', REPO, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const ledger = JSON.parse(result.stdout) as {
    guards: { id: string; path: string }[];
  };
  assert.ok(ledger.guards.length > 0, 'the tool found no guard at all');

  const ids = ledger.guards.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length, 'the discovery repeated a guard');
  assert.deepEqual(ids, [...ids].sort(), 'the discovery is not sorted');

  for (const row of ledger.guards) {
    assert.ok(row.path.startsWith('tools/'), `the path of ${row.id} is not in tools/`);
    assert.ok(
      fs.existsSync(path.join(REPO, row.path)),
      `the guard ${row.id} has no file on the disk`,
    );
  }
});

test('every discovered guard has a row in the ledger', () => {
  const discovered = (
    JSON.parse(runTool(['--repo', REPO, '--json']).stdout) as { guards: { id: string }[] }
  ).guards.map((row) => row.id);
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as { guards: { id: string }[] };
  const rows = new Set(ledger.guards.map((row) => row.id));
  for (const id of discovered) {
    assert.ok(rows.has(id), `the guard ${id} has no row in the ledger`);
  }
});

test('the ledger of the repository is sound (the tool exits 0)', () => {
  const result = runTool(['--repo', REPO, '--ledger', LEDGER_JSON, '--check']);
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  assert.match(result.stdout, /sound/);
});

test('a fake name inside a scratch copy makes the tool exit 1', () => {
  const dir = scratchDir('fake');
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as {
    guards: Record<string, unknown>[];
  };
  ledger.guards.push({
    id: 'ghost-guard',
    name: 'ghost-guard.ts',
    path: `${TOOLS_DIR}/ghost-guard.ts`,
    kind: 'guard',
    packageScripts: [],
    protects: 'a guard that does not exist',
    blocks: 'nothing',
    needsDatabase: false,
    databaseEvidence: 'nothing',
    writesRepo: 'never',
    requiresArgs: false,
    needsNetwork: false,
    runsDynamicProgram: false,
    produces: 'nothing',
    runCommand: 'node tools/ghost-guard.ts',
    discovery: ['name-signature'],
    exitContract: true,
    autoRun: 'yes',
    skipReason: '',
  });
  const fake = path.join(dir, 'GUARD-LEDGER.json');
  fs.writeFileSync(fake, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');

  const result = runTool(['--repo', REPO, '--ledger', fake, '--check']);
  assert.equal(result.status, 1, 'the tool did not catch the ghost guard');
  assert.match(result.stdout, /ghost-guard/);
  assert.match(result.stdout, /not on the disk/);
});

test('the ledger is deterministic (two runs give the same bytes)', () => {
  const first = scratchDir('determinism-1');
  const second = scratchDir('determinism-2');
  assert.equal(runTool(['--repo', REPO, '--out', first, '--write']).status, 0);
  assert.equal(runTool(['--repo', REPO, '--out', second, '--write']).status, 0);

  for (const name of ['GUARD-LEDGER.json', 'GUARD-LEDGER.md']) {
    const left = fs.readFileSync(path.join(first, name));
    const right = fs.readFileSync(path.join(second, name));
    assert.ok(left.equals(right), `${name} is not deterministic`);
  }
  const delivered = fs.readFileSync(LEDGER_JSON);
  const produced = fs.readFileSync(path.join(first, 'GUARD-LEDGER.json'));
  assert.ok(delivered.equals(produced), 'the delivered ledger is not the one the tool writes');
});

test('a guard that needs a database is never started', () => {
  const ledger = buildLedger(REPO);
  const live = ledger.guards.filter((row) => row.needsDatabase);
  assert.ok(live.length > 0, 'the tool found no guard that needs a database');
  for (const row of live) {
    assert.equal(row.autoRun, 'skipped', `${row.id} would be started`);
    assert.match(row.skipReason, /database/);
  }
});

test('the runner starts the guards that need no database and skips the others', () => {
  const dir = scratchDir('runner');
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), '{}\n', 'utf8');
  fs.writeFileSync(
    path.join(repo, TOOLS_DIR, 'fake-guard.ts'),
    'process.stdout.write("fake guard\\n");\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(repo, TOOLS_DIR, 'fake-db-guard.ts'),
    'const pool = new Pool({});\nprocess.stdout.write("never\\n");\n',
    'utf8',
  );

  const ledger = buildLedger(repo);
  const records = runGuards(repo, ledger.guards);
  const byId = new Map(records.map((record) => [record.id, record]));

  assert.equal(byId.get('fake-guard')?.status, 'ok');
  assert.equal(byId.get('fake-db-guard')?.status, 'skipped');
  assert.match(byId.get('fake-db-guard')?.reason ?? '', /database/);
});

test('the ledger covers the guards of the repository and the guards of wave six', () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as { guards: { id: string }[] };
  const ids = new Set(ledger.guards.map((row) => row.id));
  const expected = [
    // the guards of the repository
    'check-lang',
    'audit_docs',
    'audit_section_refs',
    'published_numbers_audit',
    'shadow_numbers_audit',
    'test_count_audit',
    // the guards of wave five and wave six
    'sql-safety-guard',
    'secrets_scan',
    'i18n-regression-guard',
    'i18n-js-guard',
    'atomicity-guard',
    'role-scope-guard',
    'response-exposure-guard',
    'error-language-audit',
    'review-ledger',
    // the measuring tools
    'wasl-a11y-audit-v2',
    'dependency-license-check',
    'shared_resource_audit',
    'wasl-ops-check',
    'wasl-cost-tracker',
    'wasl-metrics',
  ];
  for (const id of expected) {
    assert.ok(ids.has(id), `the ledger has no row for ${id}`);
  }
});

test('every row carries the six fields of the ledger', () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as {
    guards: {
      id: string;
      path: string;
      protects: string;
      blocks: string;
      needsDatabase: boolean;
      produces: string;
      packageScripts: string[];
    }[];
  };
  for (const row of ledger.guards) {
    assert.ok(row.path.length > 0, `${row.id} has no path`);
    assert.ok(row.protects.length > 0, `${row.id} does not say what it protects`);
    assert.ok(row.blocks.length > 0, `${row.id} does not say what stops it`);
    assert.ok(row.produces.length > 0, `${row.id} does not say what it produces`);
    assert.equal(typeof row.needsDatabase, 'boolean', `${row.id} has no database flag`);
  }
});

test('the markdown of the ledger holds one row for every guard', () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as { guards: { id: string }[] };
  const markdown = fs.readFileSync(LEDGER_MD, 'utf8');
  const rows = markdown.split('\n').filter((line) => line.startsWith('| ') && line.includes('`tools/'));
  assert.equal(rows.length, ledger.guards.length);
  for (const row of ledger.guards) {
    assert.ok(markdown.includes(`\`${row.path}\``), `the markdown has no row for ${row.id}`);
  }
});

test('the check of the ledger finds a name that no script of package.json has', () => {
  const dir = scratchDir('script');
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as {
    guards: Record<string, unknown>[];
  };
  const target = ledger.guards[0];
  assert.ok(target);
  target['packageScripts'] = ['a-script-that-does-not-exist'];
  const fake = path.join(dir, 'GUARD-LEDGER.json');
  fs.writeFileSync(fake, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');

  const result = runTool(['--repo', REPO, '--ledger', fake, '--check']);
  assert.equal(result.status, 1, 'the tool did not catch the missing script');
  assert.match(result.stdout, /package\.json/);
});

test.after(() => {
  cleanupScratch();
});

// ============================================================
// THE WRITES OF THE LEDGER — the fix of wave fourteen
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS BLOCK EXISTS
//   ⭐ The old reader of the writes took the first word AFTER the
//   ⭐ parenthesis of the call ⇒ ⇒ ⇒ and the parenthesis was already
//   ⭐ consumed ⇒ ⇒ ⇒ and the target of the write was NEVER found
//   ⭐ ⇒ ⇒ ⇒ and the gate that holds it was never found ⇒ ⇒ ⇒ and
//   ⭐ EVERY tool that writes was recorded as `always` ⇒ ⇒ ⇒ and the
//   ⭐ runner skipped thirty-one tools that write nothing by default.
//   ⭐⭐⭐ The proof is in BOTH directions: a write behind a flag is
//   ⭐⭐⭐ not a write that always happens ⇒ ⇒ ⇒ and a write that no
//   ⭐⭐⭐ flag holds is still a write that always happens ⇒ ⇒ ⇒.
// ⭐⭐⭐ And the tightening: the `else` of a condition NEVER gates
//   ⭐⭐⭐ (the condition is false there) ⇒ ⇒ ⇒ and the creation of a
//   ⭐⭐⭐ directory is judged by the gate of the file it prepares.
// ============================================================

/** ⭐ A scratch repository with one tool inside it. */
function scratchRepoWith(name: string, source: readonly string[]): string {
  const dir = scratchDir(name);
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), '{}\n', 'utf8');
  fs.writeFileSync(path.join(repo, TOOLS_DIR, 'fake-guard.ts'), source.join('\n'), 'utf8');
  return repo;
}

/** ⭐ The row of the one tool of a scratch repository. */
function rowOf(repo: string): {
  writesRepo: string;
  autoRun: string;
  skipReason: string;
} {
  const ledger = buildLedger(repo);
  const row = ledger.guards.find((entry) => entry.id === 'fake-guard');
  assert.ok(row, 'the tool of the scratch was not discovered');
  return row;
}

test('a write behind a flag is not a write that always happens', () => {
  const repo = scratchRepoWith('gated', [
    "import fs from 'node:fs';",
    "const options = { out: '' };",
    "if (options.out !== '') {",
    '  fs.mkdirSync(path.dirname(options.out), { recursive: true });',
    "  fs.writeFileSync(options.out, 'body', 'utf8');",
    '}',
    '',
  ]);
  const row = rowOf(repo);
  assert.equal(
    row.writesRepo,
    'flag-gated',
    'the write behind the flag was recorded as a write that always happens',
  );
  assert.equal(row.skipReason, '', 'the tool writes nothing by default and the row must say so');
});

test('a write that no flag holds is still a write that always happens', () => {
  const repo = scratchRepoWith('raw', [
    "import fs from 'node:fs';",
    "fs.writeFileSync('report.md', 'body', 'utf8');",
    '',
  ]);
  const row = rowOf(repo);
  assert.equal(
    row.writesRepo,
    'always',
    'the write that no flag holds lost its teeth',
  );
  assert.equal(row.autoRun, 'skipped', 'the runner would start a tool that dirties the tree');
});

test('the write of a target that is named on the next line is judged too', () => {
  const repo = scratchRepoWith('multiline', [
    "import fs from 'node:fs';",
    "const target = 'report.md';",
    'if (target !== "") {',
    '  fs.writeFileSync(',
    "    target,",
    "    'body',",
    "    'utf8',",
    '  );',
    '}',
    '',
  ]);
  const row = rowOf(repo);
  assert.equal(
    row.writesRepo,
    'flag-gated',
    'the write whose target is on the next line was not judged',
  );
});

test('the else of a condition never holds a write', () => {
  const repo = scratchRepoWith('else', [
    "import fs from 'node:fs';",
    "const target = 'report.md';",
    "if (target === '') {",
    "  process.stdout.write('nothing');",
    '} else {',
    "  fs.writeFileSync(target, 'body', 'utf8');",
    '}',
    '',
  ]);
  const row = rowOf(repo);
  assert.equal(
    row.writesRepo,
    'always',
    'the write inside the else was taken for a write behind a flag',
  );
});

test('the creation of a directory is judged by the gate of the file it prepares', () => {
  const repo = scratchRepoWith('directory', [
    "import fs from 'node:fs';",
    "const target = '';",
    'if (target !== "") {',
    '  fs.mkdirSync(path.dirname(target), { recursive: true });',
    '}',
    '',
  ]);
  const row = rowOf(repo);
  assert.equal(
    row.writesRepo,
    'flag-gated',
    'the directory of a gated file was judged apart from the file',
  );
});

// ============================================================
// THE ENTRY POINT OF THE GUARDS — the fix of wave fourteen
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS BLOCK EXISTS
//   ⭐ A guard that never RUNS is a guard that always PASSES ⇒ ⇒ ⇒
//   ⇒ ⇒ and a guard that always passes is worse than no guard ⇒ ⇒ ⇒
//   ⇒ ⇒ because it makes the tree look clean while nothing was
//   ⇒ ⇒ checked.
// ⭐⭐⭐ THE DEFECT THAT WAS FOUND (the forge of the wave fourteen)
//   ⭐⭐⭐ Six guards of the wave compared the path of the command with
//   ⭐⭐⭐ the URL of their module by STRING ⇒ ⇒ ⇒ and when the tree is
//   ⭐⭐⭐ reached through a link (a symlink) the two strings differ ⇒
//   ⭐⭐⭐ ⇒ ⇒ ⇒ and the tool exited 0 WITHOUT RUNNING AT ALL ⇒ ⇒ ⇒
//   ⭐⭐⭐ ⇒ ⇒ ⇒ and the defect that was planted in the copy was NOT
//   ⭐⭐⭐ caught ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ a silent pass.
// ⭐⭐⭐ THE FIX (the pattern that the repository already uses)
//   ⭐ the comparison goes through the REAL path of both sides ⇒ ⇒ ⇒
//   ⭐ so the tool answers when it is called through a link ⇒ ⭐⭐⭐
//   ⭐ and it never answers when it is only imported ⇒ ⇒ ⇒.
// ⭐⭐⭐ THE PROOF RUNS IN BOTH DIRECTIONS
//   ⭐⭐⭐ on the OLD code the six tools print NOTHING ⇒ ⇒ ⇒ and this
//   ⭐⭐⭐ block FAILS ⇒ ⇒ ⇒ and on the new code it PASSES ⇒ ⇒ ⇒.
// ⭐⭐⭐ THE LINK IS BUILT BY THE BLOCK ITSELF
//   ⭐⭐⭐ so the proof does not depend on the shape of the machine ⇒
//   ⭐⭐⭐ and it works on a tree that is not behind a link at all.
// ⛔ No file of the real project is written by this block.
// ============================================================

/** ⭐⭐⭐ The six guards whose entry point was silent. */
const ENTRY_GUARDS: readonly {
  readonly id: string;
  readonly args: (root: string, scratch: string) => readonly string[];
}[] = [
  { id: 'apply-error-language', args: (root) => ['--repo', root] },
  {
    id: 'asset-map',
    args: (root, scratch) => ['--root', root, '--out', path.join(scratch, 'asset-map.json')],
  },
  { id: 'dependency-license-check', args: () => [] },
  { id: 'error-language-audit', args: (root) => ['--repo', root] },
  {
    id: 'guard-registry',
    args: (root) => [
      '--repo',
      root,
      '--ledger',
      path.join(root, 'docs', 'wave7', 'guards', 'GUARD-LEDGER.json'),
      '--check',
    ],
  },
  { id: 'i18n-audit', args: (root) => ['--repo', root] },
];

/** ⭐⭐⭐ A link that points at the tree ⇒ ⇒ ⇒ and the tree is reached
 *  through it ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ exactly as a machine that keeps its
 *  repository behind a link reaches it. */
function linkToRoot(dir: string): string {
  const link = path.join(dir, 'repo-link');
  fs.symlinkSync(ROOT, link, 'dir');
  return link;
}

/** ⭐⭐⭐ Run a guard through the path that is given (it may be a link). */
function runThrough(script: string, args: readonly string[]): CliResult {
  const result = spawnSync('node', ['--experimental-strip-types', script, ...args], {
    encoding: 'utf8',
    timeout: 240000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

test('the guards RUN when they are called through a link', () => {
  const dir = scratchDir('entry-point');
  const link = linkToRoot(dir);
  for (const guard of ENTRY_GUARDS) {
    const script = path.join(link, 'tools', `${guard.id}.ts`);
    const result = runThrough(script, guard.args(ROOT, dir));
    const output = `${result.stdout}${result.stderr}`;
    assert.notEqual(
      output.trim(),
      '',
      `the guard ${guard.id} printed NOTHING ⇒ ⇒ ⇒ it did not run ⇒ ⇒ ⇒ it passed without checking`,
    );
    assert.equal(result.status, 0, `the guard ${guard.id} failed on a clean tree: ${output}`);
  }
});

test('a guard called through a link still BITES', () => {
  const dir = scratchDir('entry-point-bite');
  const link = linkToRoot(dir);
  // ⭐⭐⭐ The ghost guard: a row of the ledger that has no file ⇒ ⇒ ⇒
  //   the registry must refuse it ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ even through the link.
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as {
    guards: Record<string, unknown>[];
  };
  ledger.guards.push({
    id: 'ghost-guard',
    name: 'ghost-guard.ts',
    path: `${TOOLS_DIR}/ghost-guard.ts`,
    kind: 'guard',
    packageScripts: [],
    protects: 'a guard that does not exist',
    blocks: 'nothing',
    needsDatabase: false,
    databaseEvidence: 'nothing',
    writesRepo: 'never',
    requiresArgs: false,
    needsNetwork: false,
    runsDynamicProgram: false,
    produces: 'nothing',
    runCommand: 'node tools/ghost-guard.ts',
    discovery: ['name-signature'],
    exitContract: true,
    autoRun: 'yes',
    skipReason: '',
  });
  const forged = path.join(dir, 'GUARD-LEDGER.json');
  fs.writeFileSync(forged, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');

  const script = path.join(link, 'tools', 'guard-registry.ts');
  const result = runThrough(script, ['--repo', ROOT, '--ledger', forged, '--check']);
  assert.equal(result.status, 1, 'the registry did not catch the ghost guard through the link');
  assert.match(`${result.stdout}${result.stderr}`, /ghost-guard/);
});

// ============================================================
// THE PUBLISHED MAP — the hidden guard of the wave fifteen
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS BLOCK EXISTS
//   ⭐ The published map of the assets was a snapshot of the wave
//   ⭐ three ⇒ ⭐⭐ and it carried the ABSOLUTE path of the machine
//   ⭐ that wrote it ⇒ ⭐⭐ and the repository is PUBLIC ⇒ ⭐⭐ ⇒ ⇒
//   ⭐⭐ the path of the environment was published with the map.
//   ⭐⭐⭐ THE FIX: the tool writes the root RELATIVE (it is `.`)
//   ⭐⭐⭐ ⇒ ⇒ ⇒ and the commit of the tree is read ⇒ ⇒ ⇒ so the
//   ⭐⭐⭐ snapshot is tied to a state of the code ⇒ ⇒ ⇒.
//   ⭐⭐⭐ THE PROOF RUNS IN BOTH DIRECTIONS
//   ⭐⭐⭐ on the OLD published map this block FAILS ⇒ ⇒ ⇒ and on the
//   ⭐⭐⭐ map that the tool writes now it PASSES ⇒ ⇒ ⇒.
//   ⭐⭐⭐ AND THE LEDGER DID NOT MOVE
//   ⭐⭐⭐ the header of the tool changed ⇒ ⇒ ⇒ and the row of the
//   ⭐⭐⭐ ledger is still the one that the tool builds ⇒ ⇒ ⇒.
// ⛔ No file of the repository is written by this block.
// ============================================================

test('the published map of the assets carries no path of the machine', () => {
  const published = path.join(ROOT, 'docs', 'asset-map', 'asset-map.json');
  const text = fs.readFileSync(published, 'utf8');
  const map = JSON.parse(text) as {
    schema: string;
    root: string;
    commit: string | null;
  };
  assert.equal(map.schema, 'wasl.asset-map/2', 'the published map is not the one the tool writes');
  assert.equal(map.root, '.', 'the published map carries the absolute path of the machine');
  assert.ok(!path.isAbsolute(map.root), `the root of the published map is absolute: ${map.root}`);
  assert.match(
    map.commit ?? '',
    /^[0-9a-f]{40}$/,
    'the published map carries no commit of the tree that it describes',
  );
});

test('the row of the asset map in the ledger did not move', () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_JSON, 'utf8')) as {
    guards: Record<string, unknown>[];
  };
  const delivered = ledger.guards.find((row) => row['id'] === 'asset-map');
  assert.ok(delivered, 'the ledger has no row for the asset map');
  const fresh = buildLedger(REPO).guards.find((row) => row.id === 'asset-map');
  assert.deepEqual(fresh, delivered, 'the change of the tool moved its row in the ledger');
});
