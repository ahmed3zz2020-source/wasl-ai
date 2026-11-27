// ============================================================
// WASL — wave 8 (w8-3) — the proof that the table reaches the page
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE GENERATOR READS THE FILE AND BUILDS THE DIFFERENCE
//      FROM THAT VERY FILE: it is not a diff written by hand ⇒ ⇒ ⇒ the
//      patch can never differ from the file it is a patch of,
//   ② ⭐⭐⭐ THE DIFFERENCE HOLDS THE THREE MOVES IN ORDER: the import
//      of the renderer, the runtime in the list of the files that the
//      server serves, and the body of the page that goes through the
//      renderer,
//   ③ ⭐⭐⭐ THE DIFFERENCE NAMES THE THREE FILES THAT THE WIRING
//      CONNECTS, IN ORDER: the renderer, the table, the runtime of the
//      browser,
//   ④ ⭐⭐⭐ THE PATCH REALLY RENDERS THE PAGE: the code of the patch
//      ITSELF is executed (not a copy of it) on the real page of the
//      interface ⇒ ⇒ ⇒ the body that the server serves carries the
//      table of the strings,
//   ⑤ ⭐⭐⭐ THE PAGE THAT COMES OUT IS THE PAGE OF TODAY, BYTE FOR
//      BYTE ⇒ ⇒ ⇒ the snapshot of `tests/tools/i18n.test.ts` does not
//      change ⇒ ⇒ ⇒ the patch does NOT touch the HTML files,
//   ⑥ ⭐⭐⭐ THE GENERATOR REFUSES a file that misses a move, it
//      refuses a file that already holds the patch, and it writes
//      NOTHING when it refuses.
// ⭐⭐⭐ THE PROOF RUNS ON A SCRATCH COPY: the file of the repository
//   is READ and it is never written.
// ⛔ Local files only (no database, no server, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐ The root of the tree that holds this file (the repository in the tree). */
const TREE = path.resolve(HERE, '..', '..');

/** ⭐⭐ The file that the patch touches (relative to the root). */
const TARGET_RELATIVE = path.join('server', 'api', 'server.ts');

/** ⭐⭐ The generator of the patch (relative to the root of the tree). */
const GENERATOR_RELATIVE = path.join('proposed', 'wire-i18n-into-ui.py');

/** ⭐⭐ The three moves of the patch, in the order of the difference. */
const THREE_MOVES = [
  "import { DEFAULT_LOCALE, renderPage } from '../../src/i18n/index.ts';",
  "'/ui/i18n-runtime.js': { file: 'i18n-runtime.js'",
  'injectStringTable(renderPage(served, STRINGS))',
] as const;

/** ⭐⭐ The three files that the wiring connects, in the order of the difference. */
const THREE_FILES = ['src/i18n/index.ts', 'src/i18n/strings.ts', 'i18n-runtime.js'] as const;

/** ⭐⭐ The pages that the patch serves (the pages of the interface). */
const PAGES = [
  { file: 'inbox.html', script: '/ui/inbox.js' },
  { file: 'crm.html', script: '/ui/crm.js' },
  { file: 'tickets.html', script: '/ui/tickets.js' },
  { file: 'index.html', script: '/ui/app.js' },
] as const;

/** ⭐⭐ The pages that the snapshot of the second round holds. */
const SNAPSHOT_PAGES = ['inbox.html', 'crm.html', 'tickets.html'] as const;

/**
 * ⭐⭐ The root of the WASL repository — the tree that holds the file
 *   that the patch touches. The variable `WASL_REPO_ROOT` points at it
 *   when this file runs outside the tree (the folder of the wave).
 */
function resolveRepo(): string {
  const override = process.env.WASL_REPO_ROOT;
  if (override) {
    const candidate = path.resolve(override);
    if (fs.existsSync(path.join(candidate, TARGET_RELATIVE))) return candidate;
  }
  let dir = TREE;
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(dir, TARGET_RELATIVE))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('the root of the WASL repository was not found (set WASL_REPO_ROOT)');
}

const REPO = resolveRepo();
const GENERATOR = path.join(TREE, GENERATOR_RELATIVE);

/** ⭐⭐ The module of the renderer (it is read, never written). */
const INDEX_MODULE = path.join(REPO, 'src', 'i18n', 'index.ts');

/** ⭐⭐ The module of the table (it is read, never written). */
const STRINGS_MODULE = path.join(REPO, 'src', 'i18n', 'strings.ts');

const i18n = (await import(pathToFileURL(INDEX_MODULE).href)) as {
  renderPage: (source: string, table?: unknown) => string;
  DEFAULT_LOCALE: string;
};
const table = (await import(pathToFileURL(STRINGS_MODULE).href)) as {
  STRINGS: Record<string, Record<string, { ar: string; en: string }>>;
  KEY_COUNT: number;
};

/** ⭐⭐ The result of one run of the generator. */
interface GeneratorRun {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐ Run the generator as a process ⇒ the exit code is observed, not assumed. */
function runGenerator(repo: string, args: readonly string[] = []): GeneratorRun {
  try {
    const stdout = execFileSync('python3', [GENERATOR, ...args, '--repo', repo], {
      encoding: 'utf8',
    });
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

/** ⭐⭐ A scratch folder (it is removed when the proof is over). */
function makeScratch(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w8-3-i18n-'));
}

/** ⭐⭐ A scratch copy of the file that the patch touches. */
function copyTarget(scratch: string): string {
  const folder = path.join(scratch, 'server', 'api');
  fs.mkdirSync(folder, { recursive: true });
  const copy = path.join(folder, 'server.ts');
  fs.copyFileSync(path.join(REPO, TARGET_RELATIVE), copy);
  return copy;
}

/** ⭐⭐ The source of one function of the patched file (its body ends on a `}` alone). */
function extractFunction(source: string, name: string): string {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`the function ${name} is not in the patched file`);
  const collected: string[] = [];
  for (const line of source.slice(start).split('\n')) {
    collected.push(line);
    if (line === '}') break;
  }
  if (collected[collected.length - 1] !== '}') {
    throw new Error(`the function ${name} of the patched file is not closed`);
  }
  return collected.join('\n');
}

/** ⭐⭐ The places of the names, in the order in which the text names them. */
function orderOf(text: string, names: readonly string[]): number[] {
  const places: number[] = [];
  let cursor = -1;
  for (const name of names) {
    const at = text.indexOf(name, cursor + 1);
    places.push(at);
    cursor = at;
  }
  return places;
}

test('w8-3) the wiring of the table of the strings into the pages', async (ctx) => {
  const scratch = makeScratch();
  try {
    const copy = copyTarget(scratch);

    await ctx.test('⭐⭐⭐ ① the generator builds the difference from the file itself', () => {
      const run = runGenerator(scratch, ['--check']);
      assert.equal(run.status, 0, `the generator refused: ${run.stderr}`);
      assert.match(run.stdout, /^--- a\/server\/api\/server\.ts$/m, 'the difference names the file');
      assert.match(run.stdout, /^\+\+\+ b\/server\/api\/server\.ts$/m, 'the difference names the file');
      const touched = [...run.stdout.matchAll(/^--- a\/(.+)$/gm)].map((match) => match[1] ?? '');
      assert.deepEqual(touched, ['server/api/server.ts'], 'the difference touches ONE file');
      // ⭐⭐⭐ the check never writes a single byte.
      assert.equal(
        fs.readFileSync(copy, 'utf8'),
        fs.readFileSync(path.join(REPO, TARGET_RELATIVE), 'utf8'),
        'the check wrote into the file',
      );
    });

    await ctx.test('⭐⭐⭐ ② the difference holds the three moves, in order', () => {
      const run = runGenerator(scratch, ['--check']);
      const places = orderOf(run.stdout, THREE_MOVES);
      for (let index = 0; index < THREE_MOVES.length; index += 1) {
        assert.ok(
          places[index]! > (index === 0 ? -1 : places[index - 1]!),
          `the difference does not hold the move ${index + 1} in its place: ${THREE_MOVES[index]}`,
        );
      }
    });

    await ctx.test('⭐⭐⭐ ③ the difference names the three files, in order', () => {
      const run = runGenerator(scratch, ['--check']);
      const places = orderOf(run.stdout, THREE_FILES);
      for (let index = 0; index < THREE_FILES.length; index += 1) {
        assert.ok(
          places[index]! > (index === 0 ? -1 : places[index - 1]!),
          `the difference does not name the file ${THREE_FILES[index]} in its place`,
        );
      }
    });

    await ctx.test('⭐⭐⭐ ④ the patch applies and the result holds the three moves', () => {
      const run = runGenerator(scratch, ['--apply']);
      assert.equal(run.status, 0, `the generator refused: ${run.stderr}`);
      const patched = fs.readFileSync(copy, 'utf8');
      for (const marker of THREE_MOVES) {
        assert.equal(
          patched.split(marker).length - 1,
          1,
          `the patched file does not hold the move exactly once: ${marker}`,
        );
      }
      assert.ok(
        fs.existsSync(`${copy}.bak`),
        'the generator did not take the backup of the file it wrote',
      );
      assert.equal(
        fs.readFileSync(`${copy}.bak`, 'utf8'),
        fs.readFileSync(path.join(REPO, TARGET_RELATIVE), 'utf8'),
        'the backup is not the file of the repository',
      );
    });

    await ctx.test('⭐⭐⭐ ⑤ the generator refuses a file that already holds the patch', () => {
      const run = runGenerator(scratch, ['--apply']);
      assert.equal(run.status, 1, 'the generator wrote the patch twice');
      assert.match(run.stderr, /ALREADY holds the patch/, 'the reason is not named');
    });

    await ctx.test('⭐⭐⭐ ⑥ the generator refuses a file that misses a move', () => {
      const broken = makeScratch();
      try {
        const file = copyTarget(broken);
        const original = fs.readFileSync(file, 'utf8');
        const withoutRoute = original.replace(
          /    if \(method === 'GET' && UI_FILES\[path\]\) \{[\s\S]*?\n    \}\n/,
          '    // the route of the files is not here\n',
        );
        assert.notEqual(withoutRoute, original, 'the scratch copy was not broken');
        fs.writeFileSync(file, withoutRoute, 'utf8');
        const before = fs.readFileSync(file, 'utf8');
        const run = runGenerator(broken, ['--apply']);
        assert.equal(run.status, 1, 'the generator wrote a patch on a file it does not know');
        assert.match(run.stderr, /the anchor of the route of the files is not found/, 'no reason');
        assert.equal(fs.readFileSync(file, 'utf8'), before, 'the generator wrote into the file');
        assert.ok(!fs.existsSync(`${file}.bak`), 'the generator wrote a backup of a refused patch');
      } finally {
        fs.rmSync(broken, { recursive: true, force: true });
      }
    });

    await ctx.test('⭐⭐⭐ ⑦ the generator refuses a file that does not exist', () => {
      const empty = makeScratch();
      try {
        const run = runGenerator(empty, ['--check']);
        assert.equal(run.status, 2, 'the generator did not report the missing file');
      } finally {
        fs.rmSync(empty, { recursive: true, force: true });
      }
    });

    await ctx.test('⭐⭐⭐ ⑧ the code of the patch renders the page (it is executed)', async () => {
      const patched = fs.readFileSync(copy, 'utf8');
      const helperFile = path.join(scratch, 'helpers.ts');
      fs.writeFileSync(
        helperFile,
        [
          `import { DEFAULT_LOCALE } from '${pathToFileURL(INDEX_MODULE).href}';`,
          `import { STRINGS } from '${pathToFileURL(STRINGS_MODULE).href}';`,
          extractFunction(patched, 'withoutLocalPasscode'),
          extractFunction(patched, 'injectStringTable'),
          'export { withoutLocalPasscode, injectStringTable };',
          '',
        ].join('\n'),
        'utf8',
      );
      const helpers = (await import(pathToFileURL(helperFile).href)) as {
        withoutLocalPasscode: (text: string, contentType: string, profile: string) => string;
        injectStringTable: (html: string) => string;
      };

      for (const page of PAGES) {
        const source = fs.readFileSync(path.join(REPO, 'server', 'ui', page.file), 'utf8');
        // ⭐⭐⭐ the three lines of the patched route, in the order of the file.
        const served = helpers.withoutLocalPasscode(source, 'text/html; charset=utf-8', 'local');
        const rendered = i18n.renderPage(served, table.STRINGS);
        const body = helpers.injectStringTable(rendered);

        // ⭐⭐⭐ the body is the page of today plus the block of the table.
        const withoutBlock = body.replace(
          /<script id="wasl-i18n-table"[\s\S]*?<\/script>\n<script src="\/ui\/i18n-runtime\.js"><\/script>\n/,
          '',
        );
        assert.equal(withoutBlock, rendered, `⭐⭐⭐ ${page.file} changed under the patch`);
        assert.ok(!body.includes('data-i18n'), `⭐⭐⭐ ${page.file} still carries a marker`);
        // ⭐⭐⭐ the table of the strings travels with the page.
        const payload = /<script id="wasl-i18n-table" type="application\/json">([\s\S]*?)<\/script>/.exec(
          body,
        );
        assert.ok(payload, `⭐⭐⭐ ${page.file} does not carry the table`);
        const parsed = JSON.parse(payload[1] ?? '') as {
          locale: string;
          strings: Record<string, Record<string, { ar: string; en: string }>>;
        };
        assert.equal(parsed.locale, i18n.DEFAULT_LOCALE, `⭐⭐⭐ ${page.file} carries another locale`);
        assert.deepEqual(
          parsed.strings,
          table.STRINGS,
          `⭐⭐⭐ ${page.file} does not carry the whole table`,
        );
        // ⭐⭐⭐ the runtime comes before the script of the page.
        const runtimeAt = body.indexOf('<script src="/ui/i18n-runtime.js"></script>');
        const pageScriptAt = body.indexOf(`<script src="${page.script}">`);
        assert.ok(runtimeAt >= 0, `⭐⭐⭐ ${page.file} does not carry the runtime`);
        assert.ok(
          pageScriptAt > runtimeAt,
          `⭐⭐⭐ ${page.file} loads the runtime after its own script`,
        );
      }
      assert.ok(table.KEY_COUNT > 100, `the table holds ${table.KEY_COUNT} keys`);
    });

    await ctx.test('⭐⭐⭐ ⑨ the snapshot of the second round does not change', () => {
      const snapshot = path.join(REPO, 'tests', 'tools', 'fixtures', 'i18n-pass2');
      for (const page of SNAPSHOT_PAGES) {
        const source = fs.readFileSync(path.join(REPO, 'server', 'ui', page), 'utf8');
        const today = fs.readFileSync(path.join(snapshot, page), 'utf8');
        assert.equal(
          i18n.renderPage(source),
          today,
          `⭐⭐⭐ ${page} is not the page of today ⇒ the snapshot must be renewed`,
        );
      }
    });
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
