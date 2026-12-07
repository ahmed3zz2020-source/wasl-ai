// ============================================================
// WASL AI — wave 15 (w15-j) — the guard of the exception list
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXCEPTION LIST IS NOT A BLIND SPOT: a secret in a
//      file that the exception list leaves alone stops the run — the
//      code of wave five returned 0 on the same tree (this is the
//      direction of the proof: it fails on the old code);
//   ② ⭐⭐⭐ A CLEAN TREE OF THE SAME SHAPE EXITS 0;
//   ③ ⭐⭐⭐ THE VALUE IS NEVER PRINTED: not the whole value, not one
//      character of it, and not the mask of it;
//   ④ ⭐⭐⭐ THE CLASSES ARE DECLARED: the report names the class and
//      the count of the files that the exception list left alone, and
//      it names no path of a skipped file;
//   ⑤ ⭐⭐⭐ A FILE OUTSIDE THE ROOT OF THE TREE IS IGNORED: it is
//      never read and never printed;
//   ⑥ ⭐⭐⭐ THE REPORT CARRIES THE CLASS OF EVERY HIT AND NO VALUE.
// ⛔ Local files only (no database, no network, no provider).
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: it is built from a seed of
//   invented characters ⇒ no real secret lives in this file.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { maskValue, scanPath } from '../../tools/secrets_scan.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'secrets_scan.ts');

// ⭐⭐⭐ The scratch of the test lives inside the tree of the repository
//   and inside the folder that git ignores ⇒ no file of this test ever
//   leaves the workspace and no file of it ever reaches git.
const SCRATCH = path.join(REPO, '.local', `secrets-scan-class-test-${process.pid}`);
/** ⭐⭐⭐ The tree that the tool scans (the sibling folder is outside it). */
const TREE = path.join(SCRATCH, 'inside');

// ------------------------------------------------------------ the fake values

/** ⭐⭐⭐ The seed of every fake value (invented characters · no secret). */
const SEED = 'Zx8Kq2Lm7Np4Rt9Vw3Yb6Hd1Sf0Gj5';

/** ⭐⭐⭐ Build a fake value of the wanted length. */
function fake(length: number): string {
  let out = '';
  while (out.length < length) out += SEED[out.length % SEED.length]!;
  return out.slice(0, length);
}

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ Build the tree of one case and remove it when the case is done. */
function withTree(
  files: readonly { readonly name: string; readonly content: string }[],
  run: (dir: string) => void,
): void {
  fs.rmSync(SCRATCH, { recursive: true, force: true });
  fs.mkdirSync(TREE, { recursive: true });
  try {
    for (const file of files) {
      const full = path.join(SCRATCH, file.name);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, file.content);
    }
    run(TREE);
  } finally {
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed, not assumed. */
function runTool(
  args: readonly string[],
  cwd: string,
): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      code: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

// ------------------------------------------------------------ the tests

test('wave15 (w15-j) the guard of the exception list of the secrets', async (t) => {
  await t.test('⭐⭐⭐ ① a secret in a file of the exception list stops the run', () => {
    const secret = fake(20);
    withTree(
      [
        {
          name: path.join('inside', '.local', 'demo-secret.json'),
          content: `{"password": "${secret}"}\n`,
        },
      ],
      (dir) => {
        const run = runTool([dir], dir);
        assert.equal(run.code, 1, 'the exit code is 1 when a skipped file holds a secret');
        assert.match(
          run.stdout,
          /\.local\/demo-secret\.json:1\s+credential-assignment/,
          'the line names the file, the line and the rule',
        );
      },
    );
  });

  await t.test('⭐⭐⭐ ② a clean tree of the same shape exits 0', () => {
    withTree(
      [
        {
          name: path.join('inside', '.local', 'clean.json'),
          content: '{"note": "nothing to hide here"}\n',
        },
        { name: path.join('inside', 'readme.md'), content: '# a clean file\n' },
      ],
      (dir) => {
        const run = runTool([dir], dir);
        assert.equal(run.code, 0, 'the exit code is 0 when the tree is clean');
        assert.ok(!run.stdout.includes('credential-assignment'), 'the clean tree reports no hit');
      },
    );
  });

  await t.test('⭐⭐⭐ ③ the value of the secret is never printed', () => {
    const secret = fake(20);
    withTree(
      [
        {
          name: path.join('inside', '.local', 'demo-secret.json'),
          content: `{"password": "${secret}"}\n`,
        },
      ],
      (dir) => {
        const run = runTool([dir], dir);
        assert.equal(run.code, 1, 'the run stops');
        assert.ok(!run.stdout.includes(secret), 'the whole value never appears');
        assert.ok(!run.stdout.includes(secret.slice(0, 4)), 'no character of the value appears');
        assert.ok(!run.stdout.includes(secret.slice(10)), 'no part of the value appears');
        assert.ok(!run.stdout.includes(maskValue(secret)), 'not even the mask of the value appears');
        assert.ok(!run.stderr.includes(secret), 'the value never appears in the errors');
        const json = runTool(['--json', dir], dir);
        assert.ok(!json.stdout.includes(secret), 'the JSON never carries the value');
      },
    );
  });

  await t.test('⭐⭐⭐ ④ the classes and the count of the skipped files are declared', () => {
    const secret = fake(20);
    withTree(
      [
        {
          name: path.join('inside', '.local', 'demo-secret.json'),
          content: `{"password": "${secret}"}\n`,
        },
      ],
      (dir) => {
        const run = runTool([dir], dir);
        assert.match(
          run.stdout,
          /allowed class: local-store \(fatal\)/,
          'the class of the skipped files is declared with its severity',
        );
        assert.match(
          run.stdout,
          /allowed \(exception list\): 1 file\(s\)/,
          'the count of the skipped files is declared',
        );
        const declaration = run.stdout
          .split('\n')
          .find((line) => line.startsWith('allowed (exception list):'));
        assert.ok(declaration !== undefined, 'the declaration of the skipped files is there');
        assert.ok(!declaration.includes('.local'), 'the declaration names no path of a skipped file');
        assert.ok(!declaration.includes('demo-secret'), 'the declaration names no name of a skipped file');
      },
    );
  });

  await t.test('⭐⭐⭐ ⑤ a file outside the root of the tree is ignored', () => {
    const inside = fake(20);
    const outside = fake(20);
    withTree(
      [
        {
          name: path.join('inside', '.local', 'demo-secret.json'),
          content: `{"password": "${inside}"}\n`,
        },
        {
          name: path.join('outside', 'demo-secret.json'),
          content: `{"password": "${outside}"}\n`,
        },
      ],
      (dir) => {
        const run = runTool([dir], dir);
        assert.equal(run.code, 1, 'the secret inside the root stops the run');
        assert.ok(!run.stdout.includes('outside'), 'the file outside the root is never printed');
        assert.ok(!run.stdout.includes(outside), 'the value outside the root is never printed');
      },
    );
  });

  await t.test('⭐⭐⭐ ⑥ the report carries the class of every hit and no value', () => {
    const secret = fake(20);
    withTree(
      [
        {
          name: path.join('inside', '.local', 'demo-secret.json'),
          content: `{"password": "${secret}"}\n`,
        },
      ],
      (dir) => {
        const report = scanPath(dir);
        assert.equal(report.hits.length, 0, 'the main pass does not read the file of the exception');
        assert.equal(report.skippedAllowed, 1, 'the report counts the file that the exception left alone');
        assert.equal(report.allowedScanned, 1, 'the second pass read the file');
        assert.equal(report.allowedHits.length, 1, 'the second pass found the secret');
        const hit = report.allowedHits[0]!;
        assert.equal(hit.file, path.join('.local', 'demo-secret.json'), 'the file is named');
        assert.equal(hit.line, 1, 'the line is the line of the value');
        assert.equal(hit.rule, 'credential-assignment', 'the rule is the one of the pattern');
        assert.equal(hit.classId, 'local-store', 'the class of the exception is named');
        assert.equal(hit.fatal, true, 'the class of the live store is fatal');
        assert.ok(!('masked' in hit), 'the hit carries no value at all');
        assert.ok(!('length' in hit), 'the hit carries no length of the value');
        const entry = report.allowedClasses.find((candidate) => candidate.id === 'local-store');
        assert.ok(entry !== undefined, 'the class of the report is there');
        assert.equal(entry.files, 1, 'the class counts its files');
        assert.equal(entry.hits, 1, 'the class counts its hits');
        assert.equal(entry.severity, 'fatal', 'the class carries its severity');
      },
    );
  });
});
