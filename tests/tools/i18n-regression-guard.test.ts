// ============================================================
// WASL — wave 5 (w5-3) — the test of the guard of the localisation
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TEST PROVES
//   ① ⭐⭐⭐ NO PAGE STORES A KEY: no page of the interface holds a key
//      of the string table as a visible text or as the value of an
//      attribute (this is the regression of the fourth wave: the user
//      was going to read "inbox.quickReplies.title"),
//   ② ⭐⭐⭐ EVERY HOOK POINTS AT A REAL KEY: the table of the strings
//      holds every key that a page marks,
//   ③ ⭐⭐⭐ THE RENDERER KEEPS THE SPACES AND REPLACES THE VALUE OF THE
//      ATTRIBUTE: the renderer of src/i18n/index.ts is probed with
//      pages that break the two rules ⇒ ⇒ ⇒ and the probes must fail,
//   ④ ⭐⭐⭐ THE DEAD KEYS ARE A FINDING AND NOT A FAILURE: a key that
//      no page uses is reported and the tool still exits with 0,
//   ⑤ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on the tree of today,
//      1 on a tree with a breach, 2 on wrong arguments.
// ⛔ Local files only (no database, no server, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { STRINGS } from '../../src/i18n/strings.ts';
import {
  exitCodeFor,
  findDeadKeys,
  findHooks,
  findKeysInPage,
  findMissingKeys,
  formatReport,
  guardRepo,
  keyInside,
  LineIndex,
  listGuardedPages,
  main,
  probeRenderer,
  summariseTable,
  tableKeySet,
  tableKeysOf,
} from '../../tools/i18n-regression-guard.ts';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(REPO, 'tools', 'i18n-regression-guard.ts');

/** ⭐ Run the tool as a process ⇒ the exit code is observed, never assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  return runToolAt(TOOL, args);
}

/** ⭐ Run a copy of the tool that lives somewhere else (a fixture tree). */
function runToolAt(
  tool: string,
  args: readonly string[],
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', tool, ...args],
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
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-i18n-guard-'));
  try {
    return body(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** ⭐ Write a page in a scratch tree. */
function writePage(folder: string, relative: string, body: string): void {
  const absolute = path.join(folder, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, body, 'utf8');
}

test('wave5 w5-3) the guard of the regression of the localisation', async (t) => {
  await t.test('⭐⭐⭐ ① the detectors see the breach and leave the good page alone', () => {
    const keys = tableKeysOf(STRINGS);
    assert.ok(keys.length > 0, 'the table holds keys');
    assert.equal(keyInside('نص عادي', keys), null, 'a normal text holds no key');
    assert.equal(
      keyInside('the key inbox.pageTitle is here', keys),
      'inbox.pageTitle',
      '⭐⭐⭐ a text that holds the key is found',
    );
    assert.equal(
      keyInside('inbox.pageTitles', keys),
      null,
      '⭐⭐⭐ a word that only starts like a key is not a key',
    );

    const broken = [
      '<span data-i18n="inbox.pageTitle">inbox.pageTitle</span>',
      '<button title="inbox.pageTitle">x</button>',
      '<p data-i18n="inbox.pageTitle">نص</p>',
    ].join('\n');
    const index = new LineIndex(broken);
    const stored = findKeysInPage(broken, 'demo.html', index, keys);
    assert.deepEqual(
      stored.map((finding) => finding.kind).sort(),
      ['key-in-attribute', 'key-in-text'],
      '⭐⭐⭐ the key in the text and the key in the attribute are both found',
    );
    for (const finding of stored) {
      assert.equal(finding.file, 'demo.html', 'the finding names its file');
      assert.ok(finding.line > 0, 'the finding names its line');
    }
    assert.deepEqual(
      findMissingKeys(broken, 'demo.html', index, tableKeySet(STRINGS)),
      [],
      '⭐⭐⭐ the hook of the good page points at a real key',
    );
    const missing = findMissingKeys(broken, 'demo.html', index, new Set<string>());
    assert.equal(missing.length, 2, '⭐⭐⭐ every hook without a key is found');
  });

  await t.test('⭐⭐⭐ ① no page of the tree holds a key of the table', () => {
    const report = guardRepo(REPO);
    const stored = report.findings.filter(
      (finding) => finding.kind === 'key-in-text' || finding.kind === 'key-in-attribute',
    );
    assert.deepEqual(
      stored.map((finding) => `${finding.file}:${finding.line} — ${finding.key}`),
      [],
      '⭐⭐⭐ a page stores a key instead of the text of the table',
    );
    assert.ok(report.pages.length > 0, 'the guard read at least one page');
    assert.ok(
      report.pages.includes('server/ui/inbox.html'),
      'the guard reads the pages of the interface',
    );
    assert.equal(exitCodeFor(report), 0, 'the tree of today has no breach');
  });

  await t.test('⭐⭐⭐ ② every hook of the pages points at a key of the table', () => {
    const known = tableKeySet(STRINGS);
    const report = guardRepo(REPO);
    const missing = report.findings.filter((finding) => finding.kind === 'missing-key');
    assert.deepEqual(
      missing.map((finding) => `${finding.file}:${finding.line} — ${finding.key}`),
      [],
      '⭐⭐⭐ a hook points at a key that the table does not hold',
    );
    for (const relative of report.pages) {
      const source = fs.readFileSync(path.join(REPO, relative), 'utf8');
      const hooks = findHooks(source, new LineIndex(source));
      for (const hook of hooks) {
        assert.ok(known.has(hook.key), `⭐⭐⭐ the hook ${hook.key} of ${relative} exists`);
        assert.ok(hook.line > 0, '⭐⭐⭐ the hook names its line');
      }
    }
  });

  await t.test('⭐⭐⭐ ③ the renderer keeps the spaces and replaces the value of the attribute', () => {
    const report = guardRepo(REPO);
    const failed = report.probes.filter((probe) => !probe.ok);
    assert.deepEqual(
      failed.map((probe) => probe.name),
      [],
      '⭐⭐⭐ the renderer does not keep the contract',
    );
    assert.ok(report.probes.length >= 5, 'the probes really ran');
    for (const probe of report.probes) {
      assert.ok(probe.file.endsWith('src/i18n/index.ts'), 'the probe names the renderer');
      assert.ok(probe.line > 0, 'the probe names the line of the renderer');
    }
  });

  await t.test('⭐⭐⭐ ③ the probes are not a tautology: a broken renderer fails them', () => {
    // ⭐ a renderer that cuts the spaces of the page and repeats the attribute.
    const broken = (source: string): string =>
      source
        .replace(/data-i18n="([^"]+)"([^>]*)>([^<]*)</g, '$2>$3</')
        .replace(/\s+/g, ' ')
        .trim();
    const probes = probeRenderer(broken as never, 'src/i18n/index.ts', 215);
    const failed = probes.filter((probe) => !probe.ok);
    assert.ok(
      failed.length > 0,
      '⭐⭐⭐ a renderer that does not keep the contract must fail a probe',
    );
  });

  await t.test('⭐⭐⭐ ④ the dead keys are a finding and not a failure', () => {
    const table = {
      demo: {
        used: { ar: 'نص مستعمل', en: 'used' },
        dead: { ar: 'نص ميت', en: 'dead' },
      },
    };
    const dead = findDeadKeys(table, new Set(['demo.used']), new Set<string>());
    assert.deepEqual(
      dead.map((item) => item.key),
      ['demo.dead'],
      '⭐⭐⭐ the key that no page uses is reported',
    );
    const report = guardRepo(REPO);
    assert.equal(
      exitCodeFor(report),
      0,
      '⭐⭐⭐ the dead keys never make the tool fail',
    );
  });

  await t.test('⭐⭐⭐ ⑤ the exit code is the contract', () => {
    const good = runTool(['--repo', REPO]);
    assert.equal(good.status, 0, '⭐⭐⭐ the tree of today exits with 0');
    assert.match(good.stdout, /TOTAL — /, 'the tool prints the summary');

    const asJson = runTool(['--repo', REPO, '--json']);
    assert.equal(asJson.status, 0, 'the json mode exits with 0');
    const parsed = JSON.parse(asJson.stdout) as { findings: unknown[]; table: { keys: number } };
    assert.equal(parsed.findings.length, 0, 'the json mode finds no breach');
    assert.ok(parsed.table.keys > 0, 'the json mode carries the summary of the table');

    const quiet = runTool(['--repo', REPO, '--quiet']);
    assert.equal(quiet.status, 0, 'the quiet mode exits with 0');
    assert.ok(quiet.stdout.length < good.stdout.length, 'the quiet mode prints less');

    assert.equal(runTool(['--help']).status, 0, 'the help is 0');
    assert.equal(runTool(['--nope']).status, 2, 'an unknown argument is 2');
    assert.equal(runTool(['--repo']).status, 2, 'a missing path is 2');

    // ⭐ the entry of the tool in the process itself.
    assert.equal(main(['--repo', REPO, '--quiet']), 0, '⭐⭐⭐ the entry exits with 0');
    assert.match(formatReport(guardRepo(REPO)), /TOTAL — /, 'the report prints the summary');
    assert.ok(
      listGuardedPages(REPO).includes('wasl-standalone.html'),
      '⭐⭐⭐ the guard reads the standalone page',
    );
  });

  await t.test('⭐⭐⭐ ⑥ the guard FAILS on a tree with the three breaches', () => {
    withScratch((folder) => {
      writePage(
        folder,
        'server/ui/inbox.html',
        [
          '<!doctype html>',
          '<html lang="ar" dir="rtl">',
          '  <body>',
          '    <span data-i18n="inbox.quickReplies.title">inbox.quickReplies.title</span>',
          '    <button type="button" title="inbox.pageTitle">إرسال</button>',
          '    <p data-i18n="inbox.nothing.here">نص عربي</p>',
          '  </body>',
          '</html>',
          '',
        ].join('\n'),
      );
      const run = runTool(['--repo', folder]);
      assert.equal(run.status, 1, '⭐⭐⭐ a tree with a breach exits with 1');
      assert.match(run.stdout, /key-in-text/, 'the key in the text is found');
      assert.match(run.stdout, /key-in-attribute/, 'the key in the attribute is found');
      assert.match(run.stdout, /missing-key/, 'the hook without a key is found');
      assert.match(run.stdout, /server\/ui\/inbox\.html:\d+/, 'the finding names the file and the line');
    });
  });

  await t.test('⭐⭐⭐ ⑥ the guard FAILS when the renderer of the tree is broken', () => {
    withScratch((folder) => {
      fs.mkdirSync(path.join(folder, 'tools'), { recursive: true });
      fs.mkdirSync(path.join(folder, 'src', 'i18n'), { recursive: true });
      fs.copyFileSync(TOOL, path.join(folder, 'tools', 'i18n-regression-guard.ts'));
      fs.copyFileSync(
        path.join(REPO, 'src', 'i18n', 'strings.ts'),
        path.join(folder, 'src', 'i18n', 'strings.ts'),
      );
      const renderer = fs.readFileSync(path.join(REPO, 'src', 'i18n', 'index.ts'), 'utf8');
      const broken = renderer.replace(/const lead = [^;]*;/, "const lead = '';");
      assert.notEqual(broken, renderer, 'the renderer of the fixture could not be broken');
      fs.writeFileSync(path.join(folder, 'src', 'i18n', 'index.ts'), broken, 'utf8');
      fs.writeFileSync(
        path.join(folder, 'package.json'),
        `${JSON.stringify({ name: 'wasl-i18n-guard-fixture', private: true, type: 'module' }, null, 2)}\n`,
        'utf8',
      );
      writePage(
        folder,
        'server/ui/inbox.html',
        '<!doctype html>\n<html lang="ar" dir="rtl">\n  <body>\n    <p data-i18n="inbox.list.emptyTitle">لا توجد محادثات.</p>\n  </body>\n</html>\n',
      );
      const run = runToolAt(path.join(folder, 'tools', 'i18n-regression-guard.ts'), [
        '--repo',
        folder,
      ]);
      assert.equal(run.status, 1, '⭐⭐⭐ a broken renderer makes the tool exit with 1');
      assert.match(run.stdout, /FAIL the spaces of the page stay/, 'the broken rule is named');
    });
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
    const direct = w14cRun(path.join(W14C_REPO, 'tools', 'i18n-regression-guard.ts'), ['--repo', W14C_REPO]);
    const through = w14cRun(path.join(link, 'tools', 'i18n-regression-guard.ts'), ['--repo', link]);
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
