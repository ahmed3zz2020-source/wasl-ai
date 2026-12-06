// ============================================================
// WASL AI — wave 10 / w10-6 — the guard of the contract of the Arabic
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE REAL MODULE AGREES WITH THE CONTRACT: the table that
//      the tool reads from `server/knowledge/arabic.ts` is the table
//      that the contract declares ⇒ and the tool finds no drift.
//   ② ⭐⭐⭐ THE TABLE IS NOT VACUOUS: the reader really finds the
//      letters, the digits, the endings, the prefixes and the
//      function words of the module.
//   ③ ⭐⭐⭐ A RULE THAT THE CODE APPLIES AND THE CONTRACT DOES NOT
//      DECLARE is reported (a letter that nobody declared).
//   ④ ⭐⭐⭐ A RULE THAT THE CONTRACT DECLARES AND THE CODE DOES NOT
//      APPLY is reported (an ending that the code dropped).
//   ⑤ ⭐⭐⭐ A RULE THAT THE MAP DECLARES AND THE CLASS DOES NOT
//      COVER is reported (a promise that the code does not keep).
//   ⑥ ⭐⭐⭐ THE ORDER OF THE STEPS IS PROVED: a module that folds
//      the ending before it removes the article fails the witness.
//   ⑦ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 · 1 · 2.
//
// ⭐⭐⭐ THE ROOT OF THE TREE — the idiom of the repository:
//   ① ⭐⭐⭐ the variable `WASL_TEST_REPO_ROOT` when it holds a `package.json`;
//   ② ⭐⭐⭐ the walk UP from this file (eight levels at the most) that
//      looks for the folder that holds `package.json` and `tests/` and `tools/`;
//   ③ ⭐⭐⭐ the working directory when it IS the repository.
//   ⭐⭐⭐ NO ABSOLUTE PATH IS WRITTEN DOWN ⇒ so the file works in the
//   ⭐⭐⭐ repository and in the folder of the delivery.
//
// ⭐⭐⭐ THE MODULE UNDER TEST
//   `server/knowledge/arabic.ts` lives in the tree of the repository ⇒
//   it is read through that root and never beside this file.
//   ⭐⭐⭐ The folder of the delivery is a NEIGHBOUR of the tree and
//   ⭐⭐⭐ not a child of it ⇒ so the walk looks at the children of
//   ⭐⭐⭐ every level above and takes the tree that holds `package.json`.
//
// ⛔ Local files only (no database, no server, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ARABIC_SPANS,
  checkArabicContract,
  extractRules,
  type Finding,
} from '../../tools/knowledge-arabic-check.ts';

/** ⭐⭐⭐ The folder of this file — the walk of the root starts here. */
const HERE = import.meta.dirname;

/** ⭐⭐⭐ The tree of the delivery — the parent of the folder of the tools. */
const FOLDER = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ The tool of this delivery — it sits next to this file. */
const TOOL = path.join(FOLDER, 'tools', 'knowledge-arabic-check.ts');

/** ⭐⭐⭐ The contract — the path that it has inside the tree. */
const CONTRACT_NAME = path.join('docs', 'wave10', 'knowledge', 'ARABIC-CONTRACT.md');

/** ⭐⭐⭐ The module under test — the path that it has inside the tree. */
const MODULE_NAME = path.join('server', 'knowledge', 'arabic.ts');

/** ⭐⭐⭐ Is this folder the root of the tree of the repository? */
function looksLikeRoot(folder: string): boolean {
  return (
    fs.existsSync(path.join(folder, 'package.json')) &&
    fs.existsSync(path.join(folder, 'tests')) &&
    fs.existsSync(path.join(folder, 'tools'))
  );
}

/** ⭐⭐⭐ THE ROOT OF THE TREE — the idiom of the repository. */
function findRepoRoot(): string | null {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override !== undefined && override !== '') {
    if (fs.existsSync(path.join(override, 'package.json'))) return path.resolve(override);
  }
  let current = HERE;
  for (let depth = 0; depth < 8; depth += 1) {
    if (looksLikeRoot(current)) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const working = process.cwd();
  if (looksLikeRoot(working)) return path.resolve(working);
  return null;
}

/** ⭐⭐⭐ The children of a folder — the directories only, in a stable order. */
function childrenOf(folder: string): string[] {
  try {
    return fs
      .readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/** ⭐⭐⭐ THE TREE OF THE MODULE — the folder that holds the module. */
function findModuleRoot(): string | null {
  const root = findRepoRoot();
  if (root !== null && fs.existsSync(path.join(root, MODULE_NAME))) return root;
  const candidates: string[] = [];
  let current = FOLDER;
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(current, MODULE_NAME))) candidates.push(current);
    for (const child of childrenOf(current)) {
      const candidate = path.join(current, child);
      if (fs.existsSync(path.join(candidate, MODULE_NAME))) candidates.push(candidate);
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const working = process.cwd();
  if (fs.existsSync(path.join(working, MODULE_NAME))) candidates.push(path.resolve(working));
  if (candidates.length === 0) return null;
  const whole = candidates.find((folder) => fs.existsSync(path.join(folder, 'package.json')));
  return whole ?? candidates[0]!;
}

/** ⭐⭐⭐ The root of the tree — it may be absent when the folder is alone. */
const REPO = findRepoRoot();

/** ⭐⭐⭐ The tree that carries the module under test. */
const MODULE_ROOT = findModuleRoot();

/** ⭐⭐⭐ The contract — the delivered one, or the one of the tree. */
const CONTRACT = [
  path.join(FOLDER, CONTRACT_NAME),
  MODULE_ROOT === null ? '' : path.join(MODULE_ROOT, CONTRACT_NAME),
]
  .filter((candidate) => candidate !== '')
  .find((candidate) => fs.existsSync(candidate));

/** ⭐⭐⭐ The module of the tree — it is read and never written. */
function readModule(root: string): string {
  return fs.readFileSync(path.join(root, MODULE_NAME), 'utf8');
}

/** ⭐⭐⭐ A tree of the fixture — the module is a copy of the real one.
 *  ⭐⭐⭐ The tree is removed only when the work is done ⇒ so the module
 *  ⭐⭐⭐ is never taken from under the reader while it loads it. */
async function withFixture<T>(
  mutate: (source: string) => string,
  run: (root: string) => Promise<T>,
): Promise<T> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-arabic-contract-'));
  try {
    // ⭐⭐⭐ The tree of the fixture is a module tree ⇒ so the copy of
    // ⭐⭐⭐ the module is read as a module and not as a script.
    fs.writeFileSync(
      path.join(directory, 'package.json'),
      `${JSON.stringify({ type: 'module' }, null, 2)}\n`,
      'utf8',
    );
    const moduleFolder = path.join(directory, 'server', 'knowledge');
    fs.mkdirSync(moduleFolder, { recursive: true });
    fs.writeFileSync(
      path.join(moduleFolder, 'arabic.ts'),
      mutate(readModule(MODULE_ROOT as string)),
      'utf8',
    );
    const contractFolder = path.join(directory, 'docs', 'wave10', 'knowledge');
    fs.mkdirSync(contractFolder, { recursive: true });
    if (CONTRACT === undefined) throw new Error('the contract of the delivery was not found');
    fs.copyFileSync(CONTRACT, path.join(contractFolder, 'ARABIC-CONTRACT.md'));
    return await run(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: FOLDER, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

/** ⭐⭐⭐ The kinds of the findings — the way the test names them. */
function kinds(findings: readonly Finding[]): string[] {
  return findings.map((finding) => finding.kind);
}

/** ⭐⭐⭐ The findings of one family. */
function ofFamily(findings: readonly Finding[], family: string): Finding[] {
  return findings.filter((finding) => finding.family === family);
}

test('w10-6) the contract of the Arabic normalisation', async (t) => {
  await t.test('⭐⭐⭐ ① the real module agrees with the contract', async () => {
    assert.notEqual(
      MODULE_ROOT,
      null,
      'the tree that holds `server/knowledge/arabic.ts` was not found ⇒ the variable WASL_TEST_REPO_ROOT points at it',
    );
    assert.notEqual(CONTRACT, undefined, 'the contract of the delivery was not found');
    const result = await checkArabicContract({
      root: MODULE_ROOT as string,
      contractPath: CONTRACT as string,
    });
    assert.deepEqual(
      result.findings.map((finding) => `${finding.kind} ${finding.family} ${finding.subject}`),
      [],
      'the real module must not drift from the contract',
    );
    assert.equal(result.ok, true, 'the verdict of the real module must be green');
    assert.equal(result.rules.errors.length, 0, 'the reader must understand the whole module');
    // ⭐⭐⭐ The notices are the known redundancy of the list of the code,
    // ⭐⭐⭐ and they are notices ⇒ they do not stop the guard.
    for (const notice of result.notices) {
      assert.equal(notice.kind, 'rule-redundant');
    }
  });

  await t.test('⭐⭐⭐ ② the table that the reader finds is not vacuous', async () => {
    assert.notEqual(MODULE_ROOT, null, 'the tree that holds the module was not found');
    assert.notEqual(CONTRACT, undefined, 'the contract of the delivery was not found');
    const rules = extractRules(MODULE_NAME, readModule(MODULE_ROOT as string), ARABIC_SPANS);
    const contract = JSON.parse(
      fs.readFileSync(CONTRACT as string, 'utf8').match(/```json\s*([\s\S]*?)```/)?.[1] ?? '{}',
    ) as Record<string, unknown>;
    assert.deepEqual(rules.errors, [], 'the reader must understand the whole module');
    assert.equal(rules.letterRules.length, (contract['letterUnification'] as unknown[]).length);
    assert.equal(rules.digitRules.length, (contract['digitUnification'] as unknown[]).length);
    assert.equal(rules.endingRules.length, (contract['endingRules'] as unknown[]).length);
    assert.equal(rules.gluedPrefixes.length, (contract['gluedPrefixes'] as unknown[]).length);
    assert.equal(rules.stopwords.length, (contract['stopwords'] as unknown[]).length);
    // ⭐⭐⭐ The floor of the reader ⇒ it is not reading an empty file.
    assert.ok(rules.letterRules.length >= 10, 'the reader must find the letters of the module');
    assert.ok(rules.digitRules.length >= 10, 'the reader must find the digits of the module');
    assert.ok(rules.endingRules.length >= 4, 'the reader must find the endings of the module');
    assert.ok(rules.stopwords.length >= 50, 'the reader must find the function words');
    assert.ok(rules.diacritics.length >= 20, 'the reader must find the marks that are removed');
    // ⭐⭐⭐ The class that the code applies covers every letter of the map.
    const classLetters = new Set(rules.letterClass);
    for (const rule of rules.letterRules) {
      assert.ok(classLetters.has(rule.from), `the class must cover «${rule.from}»`);
    }
  });

  await t.test('⭐⭐⭐ ③ a rule that nobody declared and a rule that was dropped', async () => {
    const result = await withFixture(
      (source) => {
        // ⭐⭐⭐ The code unifies a letter that the contract does not declare.
        const withLetter = source.replace(
          "'ی': 'ي',",
          "'ی': 'ي',\n  'ۍ': 'ي',",
        );
        // ⭐⭐⭐ The class that the code applies must carry the new letter too.
        const withClass = withLetter.split('[أإآٱٲٳىئؤةکڪیۀەھ]').join('[أإآٱٲٳىئؤةکڪیۀەھۍ]');
        // ⭐⭐⭐ The code drops an ending that the contract declares.
        return withClass.replace("    { suffix: 'ات', replacement: 'ه' },\n", '');
      },
      async (root) =>
        checkArabicContract({
          root,
          contractPath: path.join(root, CONTRACT_NAME),
        }),
    );
    assert.equal(result.ok, false, 'the drift must be found');
    // ⭐⭐⭐ The rule that the code applies and the contract does not declare.
    const notDeclared = result.findings.filter((finding) => finding.kind === 'rule-not-declared');
    assert.ok(
      notDeclared.some((finding) => finding.subject === 'ۍ'),
      `the letter that nobody declared must be reported: ${JSON.stringify(result.findings)}`,
    );
    // ⭐⭐⭐ The rule that the contract declares and the code does not apply.
    const notApplied = result.findings.filter((finding) => finding.kind === 'rule-not-applied');
    assert.ok(
      notApplied.some(
        (finding) => finding.family === 'ending-rules' && finding.subject === 'ات',
      ),
      `the ending that was dropped must be reported: ${JSON.stringify(result.findings)}`,
    );
    // ⭐⭐⭐ Both directions are reported in the same run.
    assert.ok(
      kinds(result.findings).includes('rule-not-declared') &&
        kinds(result.findings).includes('rule-not-applied'),
      'the guard must report the two directions',
    );
  });

  await t.test('⭐⭐⭐ ④ a letter that the map declares and the class does not cover', async () => {
    const result = await withFixture(
      (source) => source.split('[أإآٱٲٳىئؤةکڪیۀەھ]').join('[أإآٱٲٳىئةکڪیۀەھ]'),
      async (root) =>
        checkArabicContract({
          root,
          contractPath: path.join(root, CONTRACT_NAME),
        }),
    );
    assert.equal(result.ok, false, 'the drift must be found');
    const inClass = ofFamily(result.findings, 'letter-unification').filter(
      (finding) => finding.kind === 'rule-not-in-class',
    );
    assert.ok(
      inClass.some((finding) => finding.subject === 'ؤ'),
      `the letter that the class does not cover must be reported: ${JSON.stringify(result.findings)}`,
    );
  });

  await t.test('⭐⭐⭐ ⑤ the order of the steps is proved by the witness', async () => {
    const result = await withFixture(
      (source) =>
        source.replace(
          'return foldEnding(removeArticle(word));',
          'return removeArticle(foldEnding(word));',
        ),
      async (root) =>
        checkArabicContract({
          root,
          contractPath: path.join(root, CONTRACT_NAME),
        }),
    );
    assert.equal(result.ok, false, 'the drift must be found');
    const failed = ofFamily(result.findings, 'the order of the steps');
    assert.ok(
      failed.length > 0,
      `the witness of the order must fail: ${JSON.stringify(result.findings)}`,
    );
  });

  await t.test('⭐⭐⭐ ⑥ the exit code is the contract', async () => {
    assert.notEqual(MODULE_ROOT, null, 'the tree that holds the module was not found');
    assert.notEqual(CONTRACT, undefined, 'the contract of the delivery was not found');
    const clean = runTool(['--root', MODULE_ROOT as string, '--contract', CONTRACT as string]);
    assert.equal(clean.status, 0, `the real module must exit with 0: ${clean.stdout}${clean.stderr}`);
    assert.ok(
      clean.stdout.includes('متّفق'),
      `the report must say that there is no drift: ${clean.stdout}`,
    );
    await withFixture(
      (source) => source.replace("    { suffix: 'ات', replacement: 'ه' },\n", ''),
      async (root) => {
        const drifted = runTool(['--root', root]);
        assert.equal(drifted.status, 1, `a drift must exit with 1: ${drifted.stdout}`);
        assert.ok(
          drifted.stdout.includes('rule-not-applied'),
          `the report must name the drift: ${drifted.stdout}`,
        );
      },
    );
    const missing = runTool([
      '--root',
      MODULE_ROOT as string,
      '--contract',
      path.join(MODULE_ROOT as string, 'docs', 'wave10', 'knowledge', 'there-is-no-such-contract.md'),
    ]);
    assert.equal(missing.status, 2, 'a contract that cannot be read must exit with 2');
  });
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
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'knowledge-arabic-check.ts'), ['--root', W14C_REPO]);
    const through = w14cRun(path.join(link, 'tools', 'knowledge-arabic-check.ts'), ['--root', link]);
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
