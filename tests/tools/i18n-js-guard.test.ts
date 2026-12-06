// ============================================================
// WASL — wave 6 (w6-4) — the test of the guard of the Arabic of the JS
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TEST PROVES
//   ① ⭐⭐⭐ NO ARABIC OUTSIDE THE TABLE: every Arabic string of the
//      JavaScript of the interface is the default of a call of the
//      table (the detector sees a breach and leaves a good file alone),
//   ② ⭐⭐⭐ EVERY KEY IS REAL AND EVERY DEFAULT IS THE `ar` OF THE KEY,
//      byte for byte (⇒ the output of the pages does NOT change),
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on the tree of today,
//      1 on a tree with a breach, 2 on wrong arguments,
//   ④ ⭐⭐⭐ THE RUNTIME NEVER THROWS: it returns the default when the
//      table is not loaded, and it replaces the {name} of the text.
// ⛔ Local files only (no database, no server, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import { SCRIPT_STRINGS } from '../../src/i18n/scripts.ts';
import {
  arabicOf,
  exitCodeFor,
  findCalls,
  guardFile,
  guardRepo,
  hasArabic,
  isArabicChar,
  listGuardedFiles,
  main,
  tableKeysOf,
  tokenize,
} from '../../tools/i18n-js-guard.ts';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(REPO, 'tools', 'i18n-js-guard.ts');
const RUNTIME = path.join(REPO, 'server', 'ui', 'i18n-runtime.js');

/** ⭐ Run the tool as a process ⇒ the exit code is observed, never assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: REPO },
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

/** ⭐ A folder in the temporary space that the test cleans up. */
function withScratch<T>(body: (folder: string) => T): T {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-i18n-js-guard-'));
  try {
    return body(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** ⭐ Write a JavaScript file in a scratch tree. */
function writeScript(folder: string, relative: string, body: string): void {
  const absolute = path.join(folder, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, body, 'utf8');
}

test('wave6 (w6-4) the guard of the Arabic of the JavaScript', async (t) => {
  await t.test('⭐⭐⭐ ① the detector sees the breach and leaves the good file alone', () => {
    assert.equal(hasArabic('نص عربي'), true, 'the Arabic is found');
    assert.equal(hasArabic('plain text'), false, 'the English is not Arabic');
    assert.equal(isArabicChar('ا'), true, 'the Arabic letter is found');
    assert.equal(isArabicChar('a'), false, 'the Latin letter is not Arabic');

    const good = [
      "const t = (key, fallback) => fallback;",
      "const label = t('shared.state.open', 'مفتوحة');",
      "const counter = t('inbox.list.counter', '{total} محادثة', { total: state.total });",
    ].join('\n');
    const goodResult = guardFile(good, 'server/ui/demo.js', SCRIPT_STRINGS);
    assert.deepEqual(goodResult.findings, [], '⭐⭐⭐ the good file has no finding');
    assert.equal(goodResult.sites, 2, '⭐⭐⭐ the two Arabic sites are examined');
    assert.equal(goodResult.calls, 2, '⭐⭐⭐ the two calls are counted');

    const bad = [
      "const t = (key, fallback) => fallback;",
      "const label = t('shared.state.open', 'مفتوحة');",
      "const broken = 'نص عربي عارٍ';",
    ].join('\n');
    const badResult = guardFile(bad, 'server/ui/demo.js', SCRIPT_STRINGS);
    assert.equal(badResult.findings.length, 1, '⭐⭐⭐ the bare Arabic is found');
    assert.equal(badResult.findings[0]?.kind, 'bare-arabic', '⭐⭐⭐ the kind is right');
    assert.equal(badResult.findings[0]?.line, 3, '⭐⭐⭐ the finding names its line');

    const commented = ["// the label is «مفتوحة»", 'const a = 1;'].join('\n');
    const commentedResult = guardFile(commented, 'server/ui/demo.js', SCRIPT_STRINGS);
    assert.equal(commentedResult.findings.length, 1, '⭐⭐⭐ the Arabic of a comment is found');
    assert.equal(
      commentedResult.findings[0]?.kind,
      'arabic-in-comment',
      '⭐⭐⭐ the kind of the comment is right',
    );
  });

  await t.test('⭐⭐⭐ ② every key is real and every default is the `ar`, byte for byte', () => {
    const keys = tableKeysOf(SCRIPT_STRINGS);
    assert.ok(keys.length > 0, 'the table holds keys');
    const files = listGuardedFiles(REPO);
    assert.ok(files.length > 0, 'the tree holds the JavaScript of the interface');
    let sites = 0;
    let calls = 0;
    for (const relative of files) {
      const source = fs.readFileSync(path.join(REPO, relative), 'utf8');
      const found = findCalls(tokenize(source));
      calls += found.length;
      for (const call of found) {
        sites += 1;
        assert.ok(keys.includes(call.key), `⭐⭐⭐ the key is real: ${call.key}`);
        const arabic = arabicOf(SCRIPT_STRINGS, call.key);
        assert.equal(
          arabic,
          call.fallback,
          `⭐⭐⭐ the default of ${call.key} is the ar of the key, byte for byte`,
        );
      }
    }
    assert.ok(calls > 0, '⭐⭐⭐ the pages call the table');
    assert.ok(sites > 0, '⭐⭐⭐ the pages carry the Arabic of the table');
  });

  await t.test('⭐⭐⭐ ③ the exit code is the contract', () => {
    const clean = runTool(['--repo', REPO]);
    assert.equal(clean.status, 0, `⭐⭐⭐ the tree of today is clean: ${clean.stdout}`);
    assert.match(clean.stdout, /TOTAL — \d+ Arabic site\(s\) examined/, '⭐⭐⭐ it prints the count');
    assert.match(clean.stdout, /0 finding\(s\)/, '⭐⭐⭐ it prints the number of the findings');

    const wrong = runTool(['--repo', path.join(path.dirname(REPO), 'no-such-folder')]);
    assert.equal(wrong.status, 2, '⭐⭐⭐ a wrong folder gives the code 2');
    const unknown = runTool(['--nope']);
    assert.equal(unknown.status, 2, '⭐⭐⭐ a wrong argument gives the code 2');

    withScratch((folder) => {
      writeScript(
        folder,
        'server/ui/demo.js',
        ["const t = (key, fallback) => fallback;", "const broken = 'نص عربي عارٍ';"].join('\n'),
      );
      const broken = runTool(['--repo', folder]);
      assert.equal(broken.status, 1, '⭐⭐⭐ a breach gives the code 1');
      assert.match(broken.stdout, /bare|Arabic/, '⭐⭐⭐ the finding is printed');

      const report = guardRepo(folder, SCRIPT_STRINGS);
      assert.equal(exitCodeFor(report), 1, '⭐⭐⭐ the report gives the code 1');
    });
  });

  await t.test('⭐⭐⭐ ④ the runtime never throws and returns the default', async () => {
    await import('../../server/ui/i18n-runtime.js');
    const runtime = (globalThis as unknown as { WASL_I18N?: Record<string, unknown> }).WASL_I18N;
    assert.ok(runtime, '⭐⭐⭐ the runtime publishes itself');
    const t = runtime?.t as (key: string, fallback: string, vars?: Record<string, string>) => string;
    assert.equal(typeof t, 'function', '⭐⭐⭐ the runtime has the function of the table');
    assert.equal(t('shared.state.open', 'مفتوحة'), 'مفتوحة', '⭐⭐⭐ the default comes back');
    assert.equal(t('no.such.key', 'fallback'), 'fallback', '⭐⭐⭐ a missing key gives the default');
    assert.equal(
      t('inbox.list.counter', '{total} محادثة', { total: 7 }),
      '7 محادثة',
      '⭐⭐⭐ the variables are replaced',
    );
    assert.equal(t('shared.state.open', 'مفتوحة'), 'مفتوحة', '⭐⭐⭐ it never throws');
  });

  await t.test('⭐⭐⭐ ⑤ the runtime reads the table when it is loaded', () => {
    // ⭐⭐⭐ the table is published BEFORE the runtime is loaded, and the
    //   load happens in a CHILD process ⇒ the runtime is fresh (the cache
    //   of the modules of this process cannot hide a second load) and the
    //   proof does not depend on the module system of the folder (a
    //   CommonJS folder and a folder of ES modules behave the same).
    const script = [
      'globalThis.WASL_I18N_TABLE = {',
      '  locale: "en",',
      '  strings: { shared: { "state.open": { ar: "مفتوحة", en: "Open" } } },',
      '};',
      `await import(${JSON.stringify(pathToFileURL(RUNTIME).href)});`,
      'process.stdout.write(String(globalThis.WASL_I18N.t("shared.state.open", "مفتوحة")));',
      'process.stdout.write("|");',
      'process.stdout.write(String(globalThis.WASL_I18N.t("no.such.key", "fallback")));',
    ].join('\n');
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
    });
    assert.equal(out, 'Open|fallback', '⭐⭐⭐ the table wins over the default');
  });

  await t.test('⭐⭐⭐ ⑥ the entry of the tool answers the code of the contract', () => {
    assert.equal(main(['--repo', REPO]), 0, '⭐⭐⭐ the tree of today gives 0');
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
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'i18n-js-guard.ts'), ['--repo', W14C_REPO]);
    const through = w14cRun(path.join(link, 'tools', 'i18n-js-guard.ts'), ['--repo', link]);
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
