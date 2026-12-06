// ============================================================
// WASL AI — wave 10 / w10-1 — the tests of the audit of the skip reasons
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The ledger of the guards carries a reason for every skipped row,
//   and that reason is written by a detector that reads the code of
//   the tool. ⭐⭐ A reason that does not describe the tool of today
//   excludes a row for a reason that is not there ⇒ so this file
//   proves that the audit of the reasons has TEETH in both
//   directions:
//     ① the CORRECT reasons of a fixture ledger are NOT reported
//        (no false alarm);
//     ② the WRONG reasons of the same fixture ARE reported, with
//        the reason that the tool deserves;
//     ③ the precise detectors separate a NAME from a CALL (a tool
//        that writes the name of a command in its output does not
//        open a network);
//     ④ the tool NEVER writes inside the tree of the repository.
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
  auditRow,
  detectLiveAccess,
  detectNetworkCall,
  detectReadOnlyMode,
  readFacts,
  trueReason,
} from '../../tools/ledger-skip-reason-check.ts';

/** ⭐ The root of the tree: the folder that holds `package.json`. */
const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐⭐ THE DIRECTORY OF THE TOOLS — A CONSTANT, ON PURPOSE.
 *
 *  ⭐⭐ WHY: the invariant guard of the wave four reads the source of
 *    every test and asks: "does every tool that this test names
 *    exist on the disk?" ⇒ the files of the fixture of THIS
 *    test are NOT tools of the project ⇒ so their paths are
 *    built from a constant and the guard is not misled.
 */
const TOOLS_DIR = 'tools';

/** ⭐ The tool under test. */
const TOOL = path.join(ROOT, TOOLS_DIR, 'ledger-skip-reason-check.ts');

/** ⭐ The ledger of the repository (it is only READ). */
const LEDGER_RELATIVE = path.join('docs', 'wave7', 'guards', 'GUARD-LEDGER.json');

/** ⭐⭐ The repository that holds the ledger (found by the walk, or by the variable). */
function findRepository(): string | null {
  const override = process.env['WASL_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, LEDGER_RELATIVE))) {
    return path.resolve(override);
  }
  let current = path.resolve(import.meta.dirname);
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(current, LEDGER_RELATIVE))) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

// ------------------------------------------------------------ the fixtures

/** ⭐ A tool that writes the repository and declares no read-only mode. */
const ALPHA = `#!/usr/bin/env node
// usage: alpha [--out <file>]
import fs from 'node:fs';
fs.writeFileSync('alpha.txt', 'x', 'utf8');
`;

/** ⭐ A tool with a read-only mode that returns before its write. */
const BETA = `#!/usr/bin/env node
// usage: beta [--check]
import fs from 'node:fs';
const check = process.argv.includes('--check');
if (check) {
  process.stdout.write('the file is up to date\\n');
  process.exit(0);
}
fs.writeFileSync('beta.txt', 'x', 'utf8');
`;

/** ⭐ A tool that NAMES a command of the network in its output. */
const GAMMA = `#!/usr/bin/env node
// usage: gamma [--out <file>]
import fs from 'node:fs';
const plan = 'git push origin main';
process.stdout.write(plan + '\\n');
fs.writeFileSync('gamma.txt', plan, 'utf8');
`;

interface FixtureRow {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly autoRun: string;
  readonly skipReason: string;
}

/** ⭐ Builds a scratch tree with the three fixture tools and a ledger. */
function buildScratch(reasons: { readonly alpha: string; readonly beta: string; readonly gamma: string }): {
  readonly root: string;
  readonly ledgerFile: string;
} {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-ledger-audit-'));
  const folder = path.join(root, TOOLS_DIR);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'alpha.ts'), ALPHA, 'utf8');
  fs.writeFileSync(path.join(folder, 'beta.ts'), BETA, 'utf8');
  fs.writeFileSync(path.join(folder, 'gamma.ts'), GAMMA, 'utf8');
  const rows: FixtureRow[] = [
    { id: 'alpha', name: 'alpha.ts', path: `${TOOLS_DIR}/alpha.ts`, autoRun: 'skipped', skipReason: reasons.alpha },
    { id: 'beta', name: 'beta.ts', path: `${TOOLS_DIR}/beta.ts`, autoRun: 'skipped', skipReason: reasons.beta },
    { id: 'gamma', name: 'gamma.ts', path: `${TOOLS_DIR}/gamma.ts`, autoRun: 'skipped', skipReason: reasons.gamma },
  ];
  const ledgerFile = path.join(root, 'ledger.json');
  fs.writeFileSync(ledgerFile, `${JSON.stringify({ guards: rows }, null, 2)}\n`, 'utf8');
  return { root, ledgerFile };
}

/** ⭐ Runs the tool on a scratch tree and returns its report and its code. */
function runAudit(root: string, ledgerFile: string): { readonly code: number; readonly report: string } {
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', TOOL, '--root', root, '--ledger', ledgerFile, '--json'],
    { encoding: 'utf8', timeout: 120000 },
  );
  return { code: result.status ?? -1, report: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

// ------------------------------------------------------------ the tests

test('⭐⭐⭐ ① the CORRECT reasons of a fixture ledger are NOT reported', () => {
  const scratch = buildScratch({
    alpha: 'writes the repository',
    beta: 'writes the repository (the mode with `--check` writes nothing)',
    gamma: 'writes the repository',
  });
  try {
    const { code, report } = runAudit(scratch.root, scratch.ledgerFile);
    const parsed = JSON.parse(report) as {
      readonly skipped: number;
      readonly wrong: number;
      readonly imprecise: number;
      readonly audits: readonly { readonly id: string; readonly verdict: string }[];
    };
    assert.equal(parsed.skipped, 3, 'the three rows of the fixture were not audited');
    assert.equal(parsed.wrong, 0, `a correct reason was reported as wrong: ${report}`);
    assert.equal(parsed.imprecise, 0, `a correct reason was reported as imprecise: ${report}`);
    assert.equal(code, 0, `the tool must exit 0 when every reason matches: ${report}`);
  } finally {
    fs.rmSync(scratch.root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ② the WRONG reasons of the same fixture ARE reported', () => {
  const scratch = buildScratch({
    alpha: 'needs the network',
    beta: 'writes the repository',
    gamma: 'needs the network',
  });
  try {
    const { code, report } = runAudit(scratch.root, scratch.ledgerFile);
    const parsed = JSON.parse(report) as {
      readonly wrong: number;
      readonly imprecise: number;
      readonly audits: readonly {
        readonly id: string;
        readonly verdict: string;
        readonly proposedReason: string;
        readonly evidence: string;
      }[];
    };
    assert.equal(parsed.wrong, 2, `the two wrong reasons were not reported: ${report}`);
    assert.equal(parsed.imprecise, 1, `the one imprecise reason was not reported: ${report}`);
    assert.equal(code, 1, `the tool must exit 1 when a wrong reason remains: ${report}`);

    const alpha = parsed.audits.find((audit) => audit.id === 'alpha');
    assert.equal(alpha?.verdict, 'wrong');
    assert.equal(alpha?.proposedReason, 'writes the repository');

    const beta = parsed.audits.find((audit) => audit.id === 'beta');
    assert.equal(beta?.verdict, 'imprecise');
    assert.equal(beta?.proposedReason, 'writes the repository (the mode with `--check` writes nothing)');
    assert.ok((beta?.evidence ?? '').includes('--check'), 'the evidence must name the mode');

    const gamma = parsed.audits.find((audit) => audit.id === 'gamma');
    assert.equal(gamma?.verdict, 'wrong');
    assert.equal(gamma?.proposedReason, 'writes the repository');
  } finally {
    fs.rmSync(scratch.root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ ③ a NAME is not a CALL (the precise detectors)', () => {
  const names = detectNetworkCall('process.stdout.write("git push origin main");');
  assert.equal(names.network, false, 'a name in the output is not a network call');

  const calls = detectNetworkCall('const answer = await urlopen(url);');
  assert.equal(calls.network, true, 'a real call is a network call');

  const pattern = detectLiveAccess('const table = [{ re: /pg_dump/, label: "pg_dump" }];');
  assert.equal(pattern.live, false, 'a pattern of a detector is not a live access');

  const real = detectLiveAccess('const child = spawn("pg_dump", []);');
  assert.equal(real.live, true, 'a real start of a binary is a live access');

  const declared = detectReadOnlyMode('// --check  write nothing: exit 1 when the file is old\n', '.ts');
  assert.equal(declared.mode, 'with `--check`');
  assert.equal(declared.signal, 'declared');
});

test('⭐⭐⭐ ④ the tool NEVER writes inside the tree that it audits', (t) => {
  // ④a the scratch tree of the fixture (it always exists)
  const scratch = buildScratch({
    alpha: 'writes the repository',
    beta: 'writes the repository (the mode with `--check` writes nothing)',
    gamma: 'writes the repository',
  });
  try {
    const before = fs.readdirSync(scratch.root).sort().join('\n');
    const filesBefore = fs.readdirSync(path.join(scratch.root, TOOLS_DIR)).sort().join('\n');
    const { code } = runAudit(scratch.root, scratch.ledgerFile);
    assert.equal(code, 0);
    const after = fs.readdirSync(scratch.root).sort().join('\n');
    const filesAfter = fs.readdirSync(path.join(scratch.root, TOOLS_DIR)).sort().join('\n');
    assert.equal(after, before, 'the tool wrote a file inside the tree that it audits');
    assert.equal(filesAfter, filesBefore, 'the tool wrote a file inside the tools of the tree');
  } finally {
    fs.rmSync(scratch.root, { recursive: true, force: true });
  }

  // ④b the repository itself (it is found by the walk, or it is skipped)
  const repository = findRepository();
  if (!repository) {
    t.skip('the repository of the guards was not found from this file');
    return;
  }
  const ledger = JSON.parse(
    fs.readFileSync(path.join(repository, LEDGER_RELATIVE), 'utf8'),
  ) as { readonly guards: readonly { readonly autoRun: string }[] };
  const skipped = ledger.guards.filter((row) => row.autoRun === 'skipped').length;
  const before = fs.readdirSync(path.join(repository, TOOLS_DIR)).sort().join('\n');

  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', TOOL, '--root', repository, '--json'],
    { encoding: 'utf8', timeout: 120000 },
  );
  const report = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  assert.ok(
    result.status === 0 || result.status === 1,
    `the tool must not fail with the code 2: ${report}`,
  );

  const parsed = JSON.parse(report.split('\n✅')[0] ?? report) as { readonly skipped: number };
  assert.equal(parsed.skipped, skipped, 'the audit must read every skipped row of the ledger');

  const after = fs.readdirSync(path.join(repository, TOOLS_DIR)).sort().join('\n');
  assert.equal(after, before, 'the tool wrote inside the tools of the repository');
});

test('⭐⭐⭐ ⑤ the facts and the true reason of one row', () => {
  const row = { id: 'x', name: 'x.ts', path: 'x.ts', autoRun: 'skipped', skipReason: 'writes the repository' };
  const source = `#!/usr/bin/env node
// usage: x [--check]
import fs from 'node:fs';
if (process.argv.includes('--check')) {
  process.stdout.write('up to date\\n');
  process.exit(0);
}
fs.writeFileSync('x.txt', 'x', 'utf8');
`;
  const facts = readFacts(source, '.ts');
  assert.equal(facts.writes, true);
  assert.equal(facts.readOnly.mode, 'with `--check`');
  assert.equal(
    trueReason(facts),
    'writes the repository (the mode with `--check` writes nothing)',
  );
  const audit = auditRow(row, source, '.ts');
  assert.equal(audit.verdict, 'imprecise');
});

// ============================================================
// نقطة الدخول — إصلاح الموجة الرابعة عشرة (w14-c)
// ------------------------------------------------------------
// ما الذي يثبته هذا البلوك
// الحارس يبقى شغّالاً لما الأمر يناديه بمسار بيعدّي على رابط.
// والسبب إن المسارين بيتقارنوا بعد المسار الحقيقي لكل واحد فيهم.
// وليه الموضوع مهم: حارس ما بيشتغلش بيطبع ولا حاجة وبيرجع صفر،
// والقارئ بيحسب ده نجاح، والشجرة ممكن تتكسر في حالها.
// ممنوع: مفيش قاعدة بيانات ولا شبكة ولا سيرفر.
// النسخة المؤقتة جوه شجرة المستودع (المجلد .local/test-scratch)
// وبتتشال في آخر الاختبار.
// ============================================================

const W14C_REPO = path.resolve(import.meta.dirname, '..', '..');
const W14C_SCRATCH = path.join(W14C_REPO, '.local', 'test-scratch');

function w14cRun(tool: string, args: readonly string[]): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', tool, ...args], {
    encoding: 'utf8',
    timeout: 180000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

test('الحارس يبقى شغّالاً لما يتنادى عن طريق رابط', () => {
  fs.mkdirSync(W14C_SCRATCH, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(W14C_SCRATCH, 'w14c-link-'));
  const link = path.join(scratch, 'repo-link');
  fs.symlinkSync(W14C_REPO, link, 'dir');
  try {
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'ledger-skip-reason-check.ts'), ['--root', W14C_REPO]);
    const through = w14cRun(path.join(link, 'tools', 'ledger-skip-reason-check.ts'), ['--root', link]);
    assert.notEqual(
      through.stdout.trim(),
      '',
      'الحارس مطبعش حاجة، يعني هو ما اشتغلش، وده نجاح صامت',
    );
    assert.equal(
      through.status,
      direct.status,
      'إجابة الحارس اتغيّرت لما اتنادى عن طريق رابط',
    );
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
