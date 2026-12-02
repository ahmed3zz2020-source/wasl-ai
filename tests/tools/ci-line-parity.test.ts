// ============================================================
// WASL AI — wave 7 / w7-2 — the parity of the CI line
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE LINE OF WAVE 7 NAMES EVERY GUARD: the guards of the
//      repository AND the guards of wave 6 are all called by the
//      proposed `ci.yml` ⇒ ⇒ ⇒ and the four that read the tree with
//      `--root .` carry that flag ⇒ ⇒ ⇒ and the two that read it with
//      `--repo .` carry that flag ⇒ ⇒ ⇒ and a guard without its flag
//      is a guard that never ran;
//   ② ⭐⭐⭐ EVERY GUARD NAMED BY THE LINE EXISTS ON DISK at the path
//      of the repository ⇒ ⇒ ⇒ so the line cannot name a tool that
//      the tree does not carry;
//   ③ ⭐⭐⭐ EVERY SCRIPT NAMED BY THE LINE EXISTS IN `package.json`
//      ⇒ ⇒ ⇒ so `npm run …` never fails on a missing name;
//   ④ ⭐⭐⭐ THE LINE CARRIES NO TEST COUNT WRITTEN BY HAND ⇒ ⇒ ⇒ the
//      count of the tests is read from the published baseline log
//      through the variable `BASELINE_LOG` ⇒ ⇒ ⇒ and the number is
//      never a literal in the file;
//   ⑤ ⭐⭐⭐ THE LINE RUNS `npm test` AND NEVER A GROUP BY HAND ⇒ ⇒ ⇒
//      the four groups are the split of `npm test` and nothing else.
// ⛔ Local files only (no database, no server, no network).
//
// ⭐⭐⭐ WHERE THE SUBJECT COMES FROM
//   The proposed line lives OUTSIDE the tree that git watches (the
//   folder `.github/` is excluded) ⇒ ⇒ ⇒ so the owner pushes it and
//   the repository does not carry it before that push ⇒ ⇒ ⇒ and this
//   file reads the frozen copy of the proposal that sits next to it
//   (`tests/tools/fixtures/ci-line/ci.yml`) ⇒ ⇒ ⇒ so the proof runs in
//   the folder of the wave AND in the tree of the repository.
// ⭐⭐⭐ AND THE FROZEN COPY MUST NOT DRIFT: when the proposal is
//   visible next to the copy ⇒ ⇒ ⇒ the two must be the same bytes.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐ The root of the tree that holds this file (the repository in the tree). */
const TREE = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ The root of the WASL repository — the tree that holds the tools. */
function findRepoRoot(): string {
  const override = process.env.WASL_REPO_ROOT;
  if (override && existsSync(path.join(override, 'tools'))) {
    return path.resolve(override);
  }
  const looksLikeRepo = (dir: string): boolean =>
    existsSync(path.join(dir, 'package.json')) && existsSync(path.join(dir, 'tools'));

  // ⭐⭐ the tree that holds this file is the repository (the usual case).
  let dir = TREE;
  for (;;) {
    if (looksLikeRepo(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  // ⭐⭐ the folder of the wave: the repository is the sibling `wasl-ai`.
  dir = TREE;
  for (;;) {
    const sibling = path.join(dir, 'wasl-ai');
    if (looksLikeRepo(sibling)) return sibling;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  throw new Error('the root of the WASL repository was not found');
}

const REPO = findRepoRoot();

/** ⭐⭐⭐ The guards of the repository that the line must call. */
const REPO_GUARDS = [
  'tools/check-lang.py',
  'tools/published_numbers_audit.py',
  'tools/test_count_audit.py',
  'tools/audit_docs.py',
  'tools/completion_board.py',
  'tools/shadow_numbers_audit.py',
  'tools/sql-safety-guard.ts',
  'tools/secrets_scan.ts',
  'tools/i18n-regression-guard.ts',
];

/** ⭐⭐⭐ The guards of wave 6 and the flag that each one reads the tree with. */
const WAVE6_GUARDS: ReadonlyArray<readonly [string, string]> = [
  ['tools/role-scope-guard.ts', '--root .'],
  ['tools/atomicity-guard.ts', '--root .'],
  ['tools/response-exposure-guard.ts', '--root .'],
  ['tools/review-ledger.ts', '--root .'],
  ['tools/i18n-js-guard.ts', '--repo .'],
  ['tools/error-language-audit.ts', '--repo .'],
  ['tools/build-open-items.py', ''],
  ['tools/build-owner-decision-pack.py', ''],
];

/** ⭐⭐⭐ The scripts of the repository that the line names. */
const REPO_SCRIPTS = [
  '.github/workflows/scripts/no-secret-check.py',
  '.github/workflows/scripts/compare-baseline.py',
];

/** ⭐⭐⭐ The groups of the tests — the line must never write one by hand. */
const TEST_GROUPS = ['test:unit', 'test:integration', 'test:security', 'test:recovery'];

/** ⭐⭐⭐ The candidates of the subject — the first one that exists wins. */
const SUBJECT_CANDIDATES = [
  process.env.WASL_CI_PROPOSED_FILE ?? '',
  path.join(TREE, 'proposed', '.github', 'workflows', 'ci.yml'),
  path.join(HERE, 'fixtures', 'ci-line', 'ci.yml'),
  path.join(REPO, 'proposed', '.github', 'workflows', 'ci.yml'),
  path.join(REPO, '.github', 'workflows', 'ci.yml'),
].filter((candidate) => candidate !== '');

const SUBJECT = SUBJECT_CANDIDATES.find((candidate) => existsSync(candidate));

assert.ok(SUBJECT, 'the proposed line of CI was not found');

const LINE = readFileSync(SUBJECT, 'utf8');

/** ⭐⭐ The lines of the file that hold a path of a tool. */
function linesWith(needle: string): string[] {
  return LINE.split('\n').filter((line) => line.includes(needle));
}

test('① the line of wave 7 calls every guard of the repository and every guard of wave 6', () => {
  for (const guard of REPO_GUARDS) {
    assert.ok(
      linesWith(guard).length > 0,
      `the line does not call the guard of the repository: ${guard}`,
    );
  }
  for (const [guard, flag] of WAVE6_GUARDS) {
    const lines = linesWith(guard);
    assert.ok(lines.length > 0, `the line does not call the guard of wave 6: ${guard}`);
    if (flag === '') continue;
    assert.ok(
      lines.some((line) => line.includes(flag)),
      `the guard of wave 6 is called without its flag (${flag}): ${guard}`,
    );
  }
});

// ============================================================
// THE SCRIPTS OF THE WORKFLOW — the fix of wave fourteen
// ------------------------------------------------------------
// ⭐⭐⭐ WHY: the folder `.github/` is NOT carried by the repository
//   ⭐ (the owner publishes it) ⇒ ⇒ ⇒ and the old rule demanded the
//   ⭐ scripts of the workflow ON THE DISK ⇒ ⇒ ⇒ and a fresh clone
//   ⭐ has no `.github/` at all ⇒ ⇒ ⇒ and the rule failed ⇒ ⇒ ⇒ and
//   ⭐ the published number of the tests could not be reproduced from
//   ⭐ a fresh clone ⇒ ⇒ ⇒ and a number that only holds on one
//   ⭐ machine is not a number ⇒ ⇒ ⇒.
// ⭐⭐⭐ THE FIX: the repository carries the SOURCE of the scripts ⇒ ⇒ ⇒
//   ⭐ (at `docs/ci-pilot-package/scripts/`) ⇒ ⇒ ⇒ and the source is
//   ⭐ the copy of the history ⇒ ⇒ ⇒ so the script that the owner
//   ⭐ publishes is the script of the repository ⇒ ⇒ ⇒ and the two
//   ⭐ never drift ⇒ ⇒ ⇒.
// ============================================================

/** ⭐⭐⭐ The folder of the repository that carries the source of the scripts. */
export const SOURCE_OF_SCRIPTS = path.join('docs', 'ci-pilot-package', 'scripts');

/**
 * ⭐⭐⭐ The scripts that the line needs and the repository does not carry.
 * @param line The text of the line of the workflow.
 * @param repoRoot The root of the repository.
 */
export function missingScriptSources(line: string, repoRoot: string): string[] {
  const missing: string[] = [];
  const named = new Set<string>(REPO_SCRIPTS);
  for (const match of line.matchAll(/(\.github\/workflows\/scripts\/[A-Za-z0-9._-]+\.py)/g)) {
    named.add(match[1]!);
  }
  for (const script of named) {
    const source = path.join(repoRoot, SOURCE_OF_SCRIPTS, path.basename(script));
    if (!existsSync(source)) {
      missing.push(`${script} (the repository carries no source of it)`);
      continue;
    }
    const history = spawnSync('git', ['log', '--format=%H', '--', script], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    if (history.status !== 0) {
      missing.push(`${script} (the history carries no copy of it)`);
      continue;
    }
    // ⭐⭐⭐ the newest commit that HOLDS the file ⇒ ⇒ ⇒ (the newest
    //   ⭐⭐⭐ commit that touched it may have DELETED it ⇒ ⇒ ⇒)
    let original: Buffer | null = null;
    const commits = (history.stdout ?? '')
      .split('\n')
      .map((value) => value.trim())
      .filter((value) => value !== '');
    for (const sha of commits) {
      const shown = spawnSync('git', ['show', `${sha}:${script}`], { cwd: repoRoot });
      if (shown.status === 0) {
        original = shown.stdout;
        break;
      }
    }
    if (original === null) {
      missing.push(`${script} (the history cannot show the copy of it)`);
      continue;
    }
    if (!original.equals(readFileSync(source))) {
      missing.push(`${script} (the copy of the repository is not the copy of the history)`);
    }
  }
  return missing;
}

test('② every guard that the line names exists on disk at the path of the repository', () => {
  const named = new Set<string>();
  for (const match of LINE.matchAll(/(?:^|[\s'"(])(tools\/[A-Za-z0-9._-]+\.(?:py|ts))/g)) {
    named.add(match[1]!);
  }
  assert.ok(named.size > 0, 'the line names no tool at all');
  for (const relative of named) {
    assert.ok(
      existsSync(path.join(REPO, relative)),
      `the line names a tool that the repository does not carry: ${relative}`,
    );
  }
  const missing = missingScriptSources(LINE, REPO);
  assert.deepEqual(
    missing,
    [],
    `the line needs scripts that the repository does not carry: ${missing.join(' · ')}`,
  );
});

test('② the negative proof — a line that names a script the repository does not carry is refused', () => {
  const line = LINE + '\n' + '        run: python3 .github/workflows/scripts/ghost-script.py' + '\n';
  const missing = missingScriptSources(line, REPO);
  assert.ok(
    missing.some((entry) => entry.includes('ghost-script.py')),
    'the checker did not catch the script that the repository does not carry',
  );
});

test('③ every script that the line names exists in package.json', () => {
  const manifest = JSON.parse(
    readFileSync(path.join(REPO, 'package.json'), 'utf8'),
  ) as { scripts?: Record<string, string> };
  const scripts = manifest.scripts ?? {};
  const named = new Set<string>();
  for (const match of LINE.matchAll(/npm run ([A-Za-z0-9:_-]+)/g)) {
    named.add(match[1]!);
  }
  for (const match of LINE.matchAll(/npm (test)\b/g)) {
    named.add(match[1]!);
  }
  assert.ok(named.size > 0, 'the line runs no script of package.json');
  for (const name of named) {
    assert.ok(name in scripts, `the line runs a script that package.json does not carry: ${name}`);
  }
});

test('④ the line carries no test count written by hand', () => {
  // ⭐⭐ the baseline log comes from the line itself ⇒ ⇒ ⇒ so the proof
  //   follows the line when the owner repoints it to a new round.
  const match = /BASELINE_LOG:\s*(\S+)/.exec(LINE);
  assert.ok(match, 'the line does not point at the published baseline log');
  const baseline = path.join(REPO, match[1]!);
  assert.ok(existsSync(baseline), `the published baseline log is not on the disk: ${match[1]}`);
  const published = readFileSync(baseline, 'utf8');
  const counts = [...published.matchAll(/^# (?:tests|pass|fail|skipped) (\d+)$/gm)].map(
    (match) => match[1]!,
  );
  assert.ok(counts.length > 0, 'the published baseline carries no count');
  // ⭐⭐ the counts that are three digits or more are the ones that a
  //   hand could copy into the file by mistake.
  for (const count of counts.filter((value) => value.length >= 3)) {
    assert.ok(
      !new RegExp(`(?<![\\d./-])${count}(?![\\d.-])`).test(LINE),
      `the line writes the count of the tests by hand: ${count}`,
    );
  }
  // ⭐⭐ and no count stands next to the word of the tests.
  assert.ok(
    !/(?:^|[^\d.])\d{1,5}\s+tests?\b/.test(LINE),
    'the line writes a count of the tests next to the word of the tests',
  );
  // ⭐⭐ the count comes from the published log through the variable.
  assert.ok(
    LINE.includes('--baseline "${BASELINE_LOG}"'),
    'the line does not compare the run with the published baseline log',
  );
});

test('⑤ the line runs npm test and never a group by hand', () => {
  assert.ok(/npm test\b/.test(LINE), 'the line does not run npm test');
  for (const group of TEST_GROUPS) {
    assert.ok(
      !LINE.includes(`npm run ${group}`),
      `the line writes a group of the tests by hand: ${group}`,
    );
  }
});

test('⑥ the frozen copy of the proposal does not drift from the proposal', () => {
  const proposal = path.join(TREE, 'proposed', '.github', 'workflows', 'ci.yml');
  const frozen = path.join(HERE, 'fixtures', 'ci-line', 'ci.yml');
  if (!existsSync(proposal) || !existsSync(frozen)) return;
  assert.equal(
    readFileSync(proposal, 'utf8'),
    readFileSync(frozen, 'utf8'),
    'the frozen copy of the proposal is not the proposal any more',
  );
});
