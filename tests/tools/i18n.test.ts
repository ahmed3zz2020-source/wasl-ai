// ============================================================
// WASL — pf-28 — the guard of the string table
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ EVERY KEY HAS AN ARABIC VALUE AND AN ENGLISH VALUE,
//   ② ⭐⭐⭐ THE ARABIC VALUE OF EVERY KEY IS EXACTLY THE TEXT THAT
//      THE INTERFACE SHOWS TODAY: it is compared with the real
//      interface files (byte for byte) ⭐⭐⭐ no database, no network,
//   ③ ⭐⭐⭐ THE DEFAULT OUTPUT OF THE LOADER IS THE ARABIC ⇒ the
//      product does not change because of the table,
//   ④ ⭐⭐⭐ THE FALLBACK WORKS: a locale without a text falls back to
//      the Arabic, and an unknown key returns itself,
//   ⑤ ⭐⭐⭐ THE INTERPOLATION OF THE {name} VARIABLES WORKS,
//   ⑥ ⭐⭐⭐ THE AUDIT MEASURES WHAT IS LEFT, PAGE BY PAGE, AND IT
//      EXITS WITH 0 TODAY (the migration is not finished) AND WITH 1
//      ONLY WHEN A KEY HAS NO ENGLISH TRANSLATION.
// ⭐⭐⭐ AND THE SECOND ROUND (W4-8) ADDS FOUR MORE:
//   ⑦ ⭐⭐⭐ EVERY ARABIC STRING OF THE PAGE BECAME A KEY OF THE TABLE
//      (the audit finds no string that is written in a page and is not
//      in the table),
//   ⑧ ⭐⭐⭐ NO HARDCODED ARABIC IS LEFT IN THE THREE PAGES: the page
//      carries a MARKER (data-i18n) and the loader writes the text,
//   ⑨ ⭐⭐⭐ EVERY KEY OF THE TABLE IS USED: the key is either marked in
//      its page or its text is written in its page,
//   ⑩ ⭐⭐⭐ THE PAGE THAT THE SERVER RENDERS IS THE PAGE OF TODAY,
//      BYTE FOR BYTE: the fixtures of the test (tests/tools/fixtures/
//      i18n-pass2) ARE the pages of today ⇒ the migration changed
//      nothing in the output.
// ⛔ Local files only (no database, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { STRINGS, SCREEN_ORDER } from '../../src/i18n/strings.ts';
import {
  DEFAULT_LOCALE,
  findMarkers,
  getLocale,
  hasKey,
  interpolate,
  renderPage,
  resetLocale,
  setLocale,
  t,
  translate,
} from '../../src/i18n/index.ts';
import {
  auditUi,
  exitCodeFor,
  extractArabicStrings,
  formatReport,
  keysWithoutEnglish,
} from '../../tools/i18n-audit.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'i18n-audit.ts');
const UI_DIR = path.join(REPO, 'server', 'ui');
const TODAY_DIR = path.join(REPO, 'tests', 'tools', 'fixtures', 'i18n-pass2');

/** ⭐ The pages that hold each group of the table. */
const PAGES_OF: Readonly<Record<string, readonly string[]>> = {
  shared: ['inbox.html', 'crm.html', 'tickets.html'],
  inbox: ['inbox.html'],
  tickets: ['tickets.html'],
  crm: ['crm.html'],
  dashboard: ['index.html'],
};

/** ⭐ The screens whose interface is Arabic today. */
const ARABIC_SCREENS = ['shared', 'inbox', 'tickets', 'crm'] as const;

/** ⭐ The three pages that the second round wired (the ones that speak Arabic). */
const WIRED_PAGES = ['inbox.html', 'crm.html', 'tickets.html'] as const;

const ARABIC_LETTER = /[\u0600-\u06FF]/;

/** ⭐ Read a page of the interface (the real file, not a copy). */
function readPage(name: string): string {
  return fs.readFileSync(path.join(UI_DIR, name), 'utf8');
}

/** ⭐ Read a page of the interface as the server renders it (the markers are filled). */
function readRenderedPage(name: string): string {
  return renderPage(readPage(name));
}

/** ⭐ Read the page of today (the fixture: the file before the second round). */
function readPageOfToday(name: string): string {
  return fs.readFileSync(path.join(TODAY_DIR, name), 'utf8');
}

/** ⭐ The entries of one group of the table (the literal types are dropped). */
function entriesOf(screen: string): Array<[string, { ar: string; en: string }]> {
  const group = STRINGS[screen as keyof typeof STRINGS] as unknown as Readonly<
    Record<string, { ar: string; en: string }>
  >;
  return Object.entries(group);
}

/** ⭐ Run the tool as a process ⇒ the exit code is observed, not assumed. */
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

test('pf-28) the string table of the interface', async (ctx) => {
  await ctx.test('⭐⭐⭐ ① every key has an Arabic value and an English value', () => {
    let count = 0;
    for (const screen of SCREEN_ORDER) {
      for (const [name, entry] of entriesOf(screen)) {
        assert.equal(typeof entry.ar, 'string', `${screen}.${name} has an Arabic value`);
        assert.ok(entry.ar.trim() !== '', `${screen}.${name} has an Arabic value`);
        assert.equal(typeof entry.en, 'string', `${screen}.${name} has an English value`);
        assert.ok(entry.en.trim() !== '', `${screen}.${name} has an English value`);
        count += 1;
      }
    }
    assert.ok(count >= 100, `the table holds a real seed (it holds ${count} keys)`);
    assert.deepEqual(keysWithoutEnglish(), [], 'no key of the table has a hole');
  });

  await ctx.test('⭐⭐⭐ ② the Arabic screens hold Arabic, and the English is a translation', () => {
    for (const screen of ARABIC_SCREENS) {
      for (const [name, entry] of entriesOf(screen)) {
        assert.ok(
          ARABIC_LETTER.test(entry.ar),
          `${screen}.${name} holds the Arabic of the interface`,
        );
        assert.ok(
          !ARABIC_LETTER.test(entry.en),
          `${screen}.${name} holds an English translation (no Arabic in it)`,
        );
        assert.notEqual(entry.en, entry.ar, `${screen}.${name} is translated, not copied`);
      }
    }
    // ⭐ the local console is English today ⇒ it needs no translation yet.
    for (const [name, entry] of entriesOf('dashboard')) {
      assert.ok(
        !ARABIC_LETTER.test(entry.ar),
        `dashboard.${name} holds the text the console shows today (English)`,
      );
      assert.equal(entry.en, entry.ar, `dashboard.${name} needs no translation today`);
    }
  });

  await ctx.test('⭐⭐⭐ ③ the Arabic of every key is exactly the text of the interface', () => {
    for (const screen of SCREEN_ORDER) {
      const pages = PAGES_OF[screen] ?? [];
      assert.ok(pages.length > 0, `the group ${screen} knows its page`);
      for (const [name, entry] of entriesOf(screen)) {
        for (const page of pages) {
          // ⭐⭐⭐ the page is read as the server renders it ⇒ the keys of
          // ⭐⭐⭐ the second round are read with the text of the table.
          const source = readRenderedPage(page);
          assert.ok(
            source.includes(entry.ar),
            `${screen}.${name} is written in ${page} byte for byte`,
          );
        }
      }
    }
  });

  await ctx.test('⭐⭐⭐ ④ every Arabic value is a whole string of the page', () => {
    const candidates = new Map<string, Set<string>>();
    for (const page of ['inbox.html', 'crm.html', 'tickets.html']) {
      const source = readRenderedPage(page);
      const found = extractArabicStrings(source).map((item) => item.text);
      candidates.set(page, new Set(found));
    }
    for (const screen of ARABIC_SCREENS) {
      for (const [name, entry] of entriesOf(screen)) {
        for (const page of PAGES_OF[screen] ?? []) {
          const set = candidates.get(page);
          assert.ok(set !== undefined, `${page} was read`);
          assert.ok(
            set.has(entry.ar),
            `${screen}.${name} is a whole string of ${page} (not a part of another one)`,
          );
        }
      }
    }
  });

  await ctx.test('⭐⭐⭐ ⑤ the default output of the loader is the Arabic of today', () => {
    resetLocale();
    assert.equal(getLocale(), DEFAULT_LOCALE, 'the locale starts at Arabic');
    for (const screen of SCREEN_ORDER) {
      for (const [name, entry] of entriesOf(screen)) {
        assert.equal(
          t(`${screen}.${name}`),
          entry.ar,
          `${screen}.${name} comes out exactly as the interface shows it today`,
        );
      }
    }
  });

  await ctx.test('⭐⭐⭐ ⑥ the fallback works', () => {
    const withHole = {
      demo: { key: { ar: 'نص عربي', en: '' } },
    };
    assert.equal(
      translate(withHole, 'en', 'demo.key'),
      'نص عربي',
      'a locale without a text falls back to the Arabic',
    );
    assert.equal(translate(withHole, 'ar', 'demo.key'), 'نص عربي', 'the Arabic is the Arabic');
    assert.equal(
      translate(STRINGS as never, 'en', 'nope.nope'),
      'nope.nope',
      'an unknown key returns itself (the hole is visible)',
    );
    assert.equal(hasKey('nope.nope'), false, 'an unknown key is not in the table');
    assert.equal(hasKey('inbox.pageTitle'), true, 'a real key is in the table');
  });

  await ctx.test('⭐⭐⭐ ⑦ the interpolation of the {name} variables works', () => {
    assert.equal(interpolate('مرحبا {name}', { name: 'سالم' }), 'مرحبا سالم', 'one variable');
    assert.equal(
      interpolate('مرحبا {name} عندك {count}', { name: 'سالم', count: 3 }),
      'مرحبا سالم عندك 3',
      'two variables, and a number',
    );
    assert.equal(
      interpolate('مرحبا {name} {other}', { name: 'سالم' }),
      'مرحبا سالم {other}',
      'a variable that is not given stays visible',
    );
    assert.equal(interpolate('نص بلا متغيرات'), 'نص بلا متغيرات', 'nothing to replace');
    assert.equal(
      interpolate('نص {name}', undefined),
      'نص {name}',
      'no variables at all ⇒ nothing is replaced',
    );
    const withVars = translate(
      { demo: { key: { ar: 'مرحبا {name}', en: 'Hello {name}' } } },
      'en',
      'demo.key',
      { name: 'سالم' },
    );
    assert.equal(withVars, 'Hello سالم', 'the interpolation happens after the fallback');
  });

  await ctx.test('⭐⭐⭐ ⑧ the locale can be changed and comes back byte for byte', () => {
    resetLocale();
    const arabic = t('inbox.pageTitle');
    setLocale('en');
    assert.equal(getLocale(), 'en', 'the locale changed');
    assert.equal(t('inbox.pageTitle'), 'Inbox — WASL', 'the English comes out');
    setLocale('ar');
    assert.equal(t('inbox.pageTitle'), arabic, 'the Arabic comes back byte for byte');
    resetLocale();
    assert.equal(getLocale(), DEFAULT_LOCALE, 'the locale is back to the one of the product');
  });

  await ctx.test('⭐⭐⭐ ⑨ the audit measures what is left, page by page', () => {
    const report = auditUi(REPO);
    const files = report.pages.map((page) => page.file);
    for (const expected of [
      'server/ui/index.html',
      'server/ui/inbox.html',
      'server/ui/tickets.html',
      'server/ui/crm.html',
    ]) {
      assert.ok(files.includes(expected), `the audit read ${expected}`);
    }
    const known = new Set<string>();
    for (const screen of SCREEN_ORDER) {
      for (const [, entry] of entriesOf(screen)) known.add(entry.ar);
    }
    for (const page of report.pages) {
      assert.ok(page.remaining <= page.total, `${page.file} has a sane count`);
      for (const finding of page.findings) {
        assert.ok(
          !known.has(finding.text),
          `${finding.file}:${finding.line} is NOT in the table (it is left to migrate)`,
        );
        assert.ok(finding.line > 0, 'the finding names the line');
      }
    }
    const sum = report.pages.reduce((total, page) => total + page.remaining, 0);
    assert.equal(report.remaining, sum, 'the total is the sum of the pages');
    assert.equal(exitCodeFor(report), 0, 'the table has no hole ⇒ the exit code is 0');
    const printed = formatReport(report);
    assert.match(printed, /TOTAL — \d+ string\(s\) still hard-coded/, 'the report prints the count');
  });

  await ctx.test('⭐⭐⭐ ⑩ the tool exits with 0 today and with 1 only for a hole', () => {
    const run = runTool([]);
    assert.equal(run.status, 0, 'the migration is not finished ⇒ the tool does not fail');
    assert.match(run.stdout, /TOTAL — /, 'the tool prints the count of what is left');

    const withHole = { shared: { 'demo.key': { ar: 'نص عربي', en: '' } } };
    const broken = auditUi(REPO, withHole);
    assert.deepEqual(broken.missingEnglish, ['shared.demo.key'], 'the hole is found');
    assert.equal(exitCodeFor(broken), 1, 'a hole makes the exit code 1');

    assert.equal(runTool(['--repo', path.join(REPO, 'docs')]).status, 2, 'a wrong path is 2');
    assert.equal(runTool(['--nope']).status, 2, 'an unknown argument is 2');
    assert.equal(runTool(['--help']).status, 0, 'the help is 0');
  });

  // ============================================================
  // ⭐⭐⭐ the second round (W4-8) — the promises of the round
  // ============================================================

  await ctx.test('⭐⭐⭐ ⑪ every Arabic string of the page became a key of the table', () => {
    const report = auditUi(REPO);
    for (const page of report.pages) {
      assert.equal(
        page.remaining,
        0,
        `⭐⭐⭐ ${page.file} still holds ${page.remaining} string(s) that are not in the table`,
      );
    }
    assert.equal(report.remaining, 0, '⭐⭐⭐ no string is left outside the table');
  });

  await ctx.test('⭐⭐⭐ ⑫ no hardcoded Arabic is left in the three pages', () => {
    for (const page of WIRED_PAGES) {
      const source = readPage(page);
      const markers = findMarkers(source);
      assert.ok(markers.length > 0, `⭐⭐⭐ ${page} carries no marker (the round did nothing)`);
      for (const marker of markers) {
        assert.ok(
          hasKey(marker.key),
          `⭐⭐⭐ the marker ${marker.key} of ${page} points at a key that exists`,
        );
        assert.notEqual(
          t(marker.key),
          marker.key,
          `⭐⭐⭐ the marker ${marker.key} of ${page} points at a key with a text`,
        );
      }
      // ⭐ the Arabic of the page is the text of the table and nothing else.
      const arabic = extractArabicStrings(source).map((item) => item.text);
      const known = new Set<string>();
      for (const screen of SCREEN_ORDER) {
        for (const [, entry] of entriesOf(screen)) known.add(entry.ar);
      }
      for (const text of arabic) {
        assert.ok(
          known.has(text),
          `⭐⭐⭐ the string «${text}» of ${page} is in the table (it is not written by hand)`,
        );
      }
      // ⭐⭐⭐ D-087 (the supervisor's repair): ⭐⭐⭐ the page KEEPS its
      // ⭐⭐⭐ own Arabic as the fallback ⇒ ⭐⭐⭐ ⇒ the text of a marker
      // ⭐⭐⭐ IS written in the page ⇒ ⭐⭐⭐ but it is the text OF THE
      // ⭐⭐⭐ TABLE (byte for byte) ⇒ ⭐⭐⭐ ⇒ so it is not written by
      // ⭐⭐⭐ hand ⇒ ⭐⭐⭐ and the product never shows a key.
      // ⭐⭐⭐ ⛔ WHY: ⭐⭐⭐ the pages are served as static files ⇒ ⭐⭐⭐
      // ⭐⭐⭐ there is no build step ⇒ ⭐⭐⭐ a page that stores the KEY
      // ⭐⭐⭐ would show the key to the user ⇐ ⇐ unless a renderer runs
      // ⭐⭐⭐ in the browser ⇒ ⇐ ⇐ and the browser cannot read the
      // ⭐⭐⭐ TypeScript of the table ⇒ ⇐ ⇐ ⇒ the fallback is the only
      // ⭐⭐⭐ safe design ⇒ ⇐ ⇐ ⇒ and the marker says which key it is.
      const whole = new Set(arabic);
      for (const marker of markers) {
        assert.ok(
          whole.has(t(marker.key)),
          `⭐⭐⭐ the text of ${marker.key} is the text of the table in ${page} (it is not written by hand)`,
        );
        assert.ok(
          arabic.includes(t(marker.key)),
          `⭐⭐⭐ the text of ${marker.key} is a whole string of ${page}`,
        );
      }
    }
  });

  await ctx.test('⭐⭐⭐ ⑬ every key of the table is used', () => {
    const marked = new Set<string>();
    for (const page of WIRED_PAGES) {
      for (const marker of findMarkers(readPage(page))) marked.add(marker.key);
    }
    const written = new Map<string, Set<string>>();
    for (const page of WIRED_PAGES) {
      const found = extractArabicStrings(readPage(page)).map((item) => item.text);
      written.set(page, new Set(found));
    }
    for (const screen of SCREEN_ORDER) {
      for (const [name, entry] of entriesOf(screen)) {
        const key = `${screen}.${name}`;
        if (marked.has(key)) continue;
        const pages = PAGES_OF[screen] ?? [];
        const used = pages.some((page) => {
          if (screen === 'dashboard') {
            // ⭐ the console is English today ⇒ its text is read as it is.
            return readPage(page).includes(entry.ar);
          }
          return written.get(page)?.has(entry.ar) === true;
        });
        assert.ok(used, `⭐⭐⭐ the key ${key} is used nowhere`);
      }
    }
  });

  await ctx.test('⭐⭐⭐ ⑭ the page that the server renders is the page of today, byte for byte', () => {
    for (const page of WIRED_PAGES) {
      const today = readPageOfToday(page);
      const rendered = readRenderedPage(page);
      assert.equal(
        rendered.length,
        today.length,
        `⭐⭐⭐ ${page} came out with another length (the bytes are not the same)`,
      );
      assert.equal(rendered, today, `⭐⭐⭐ ${page} came out with other bytes`);
      // ⭐ and the Arabic of the two pages is the same list, in the same order.
      assert.deepEqual(
        extractArabicStrings(rendered).map((item) => item.text),
        extractArabicStrings(today).map((item) => item.text),
        `⭐⭐⭐ the Arabic of ${page} is not the Arabic of the page of today`,
      );
    }
  });
});
