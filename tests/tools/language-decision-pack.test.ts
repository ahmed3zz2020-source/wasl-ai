// ============================================================
// WASL AI — wave 11 (w11-7) — the test of the guard of the pack
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ The DELIVERED documents hold NO defect — the positive
//      half: the guard reads the two documents of this delivery and
//      the table of the strings of the tree, and it finds nothing.
//   ② ⭐⭐⭐ A WRONG number is named — the byte count of the
//      document is one byte away from the truth and the guard says
//      so, by its own code.
//   ③ ⭐⭐⭐ A FILLED field of the decision is named — nobody signs
//      the pack of the owner before the owner signs it.
//   ④ ⭐⭐⭐ A MISSING option is named — the two options of the core
//      must both be written.
//   ⑤ ⭐⭐⭐ A MISSING document is named.
//   ⑥ ⭐⭐⭐ The READERS are exact — the numbers of the document are
//      read in either kind of digit, and the citations are found.
//   ⑦ ⭐⭐⭐ THE TOOL IS READ-ONLY and it opens nothing: no network,
//      no database, no writing API.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ Every tree below is a scratch tree that this test writes in a
//   temporary directory ⇒ and the tree of the repository is only read.
//
// ⭐⭐⭐ THE ROOT OF THE TREE
//   ⭐⭐ The root is the folder that holds `package.json` and
//   ⭐⭐ `src/i18n/strings.ts` ⇒ and it is found by walking UP
//   ⭐⭐ from this file and by looking at the children of every level
//   ⭐⭐ ⇒ so the file works in the tree of the repository and in
//   ⭐⭐ the folder of the delivery, which stands beside it.
//   ⭐⭐ The variable `WASL_TEST_REPO_ROOT` overrides the walk.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DECISION_BEGIN,
  DECISION_END,
  EMPTY_FIELD,
  FREEZE_OPTIONS,
  LANGUAGE_FIELDS,
  MEASURE_BEGIN,
  OUT_OF_SCOPE_ITEMS,
  PACK_CODES,
  findLocaleLine,
  findRepoRoot,
  measureStrings,
  parseCitations,
  parseDecisionBlock,
  parseMeasurementBlock,
  readNumber,
  runPackCheck,
} from '../../tools/language-decision-pack-check.ts';

// ============================================================
// ⭐⭐⭐ THE PATHS OF THE DELIVERY
// ============================================================

/** ⭐⭐⭐ The directory of this file (it is the root of the two levels). */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ The folder that holds this test and the tools of the delivery. */
const DELIVERY = path.join(HERE, '..', '..');

/** ⭐⭐⭐ The tool of this delivery (the guard under test). */
const TOOL = path.join(HERE, '..', '..', 'tools', 'language-decision-pack-check.ts');

/** ⭐⭐⭐ The document of the language of this delivery. */
const LANGUAGE_DOCUMENT = path.join(
  DELIVERY,
  'docs',
  'i18n-pilot-package',
  'language-decision-pack.md',
);

/** ⭐⭐⭐ The document of the freeze of the core of this delivery. */
const FREEZE_DOCUMENT = path.join(
  DELIVERY,
  'docs',
  'scope-pilot-package',
  'core-freeze-options.md',
);

/** ⭐⭐⭐ The tree of the repository (it is only read). */
const REPO = findRepoRoot(HERE);

// ============================================================
// ⭐⭐⭐ THE SCRATCH TREE — it is built from the documents themselves
// ============================================================

/** ⭐⭐⭐ The files that the guard needs beside the two documents. */
const ALWAYS_COPIED = ['src/i18n/strings.ts', 'src/i18n/index.ts'];

/**
 * ⭐⭐⭐ Build a tree that holds the two documents and everything the
 * ⭐⭐⭐ documents cite ⇒ so the check of the citations is real.
 */
function buildScratch(language: string, freeze: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-language-pack-'));
  fs.mkdirSync(path.join(root, 'tools'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'package.json'),
    `${JSON.stringify({ type: 'module' }, null, 2)}\n`,
    'utf8',
  );
  const cited = new Set<string>(ALWAYS_COPIED);
  for (const document of [language, freeze]) {
    for (const citation of parseCitations(document)) cited.add(citation.file);
  }
  if (REPO !== null) {
    for (const file of cited) {
      const from = path.join(REPO, file.split('/').join(path.sep));
      if (!fs.existsSync(from)) continue;
      const to = path.join(root, file.split('/').join(path.sep));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
  const languagePath = path.join(root, 'docs', 'i18n-pilot-package');
  const freezePath = path.join(root, 'docs', 'scope-pilot-package');
  fs.mkdirSync(languagePath, { recursive: true });
  fs.mkdirSync(freezePath, { recursive: true });
  fs.writeFileSync(
    path.join(languagePath, 'language-decision-pack.md'),
    language,
    'utf8',
  );
  fs.writeFileSync(path.join(freezePath, 'core-freeze-options.md'), freeze, 'utf8');
  return root;
}

/**
 * ⭐⭐⭐ Run the guard as a process ⇒ so the exit code is observed.
 * ⭐⭐⭐ The command reads files only ⇒ and it never opens a socket.
 */
function runGuard(
  root: string,
): { status: number; stdout: string; stderr: string; report: Record<string, unknown> } {
  const env = { ...process.env };
  delete env['WASL_TEST_REPO_ROOT'];
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, '--root', root, '--json'],
      { encoding: 'utf8', cwd: REPO ?? DELIVERY, stdio: ['ignore', 'pipe', 'pipe'], env },
    );
    return { status: 0, stdout, stderr: '', report: parseReport(stdout) };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    const stdout = failure.stdout ?? '';
    return {
      status: failure.status ?? 1,
      stdout,
      stderr: failure.stderr ?? '',
      report: parseReport(stdout),
    };
  }
}

/** ⭐⭐⭐ Read the report of the guard out of its output. */
function parseReport(stdout: string): Record<string, unknown> {
  try {
    return JSON.parse(stdout) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** ⭐⭐⭐ The codes of the defects that a report holds. */
function codesOf(report: Record<string, unknown>): string[] {
  const defects = report['defects'];
  if (!Array.isArray(defects)) return [];
  return defects
    .map((defect) => (defect as { code?: string }).code ?? '')
    .filter((code) => code !== '')
    .sort();
}

/** ⭐⭐⭐ The two documents of this delivery (they are read, never changed). */
function readDelivery(): { language: string; freeze: string } {
  return {
    language: fs.readFileSync(LANGUAGE_DOCUMENT, 'utf8'),
    freeze: fs.readFileSync(FREEZE_DOCUMENT, 'utf8'),
  };
}

/** ⭐⭐⭐ Raise the number of the bytes of the total in the document. */
function bumpTotalEnBytes(document: string): string {
  return document.replace(
    /^\|\s*\*\*المجموع\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|/m,
    (_whole: string, keys: string, en: string) =>
      `| **المجموع** | **${keys}** | **${Number(en) + 1}** |`,
  );
}

// ============================================================
// ⭐⭐⭐ THE TEST
// ============================================================

test('w11-7 — the guard of the pack of the language', async (t) => {
  await t.test('⭐⭐⭐ the tree of the repository was found', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    assert.ok(
      fs.existsSync(path.join(REPO!, 'src', 'i18n', 'strings.ts')),
      '⭐⭐⭐ the tree that was found does not hold the table of the strings',
    );
    assert.ok(
      fs.existsSync(TOOL),
      `⭐⭐⭐ the tool of this delivery is not on the disk (${TOOL})`,
    );
  });

  await t.test('⭐⭐⭐ ① the DELIVERED documents hold NO defect', () => {
    const documents = readDelivery();
    const root = buildScratch(documents.language, documents.freeze);
    try {
      const run = runGuard(root);
      assert.equal(
        run.status,
        0,
        `⭐⭐⭐ the delivered pack holds a defect: ${JSON.stringify(codesOf(run.report))}`,
      );
      assert.equal(run.report['ok'], true, '⭐⭐⭐ the report of the delivered pack is not green');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ① the number of the guard is the number of the tree', async () => {
    const measured = await measureStrings(REPO!);
    const documents = readDelivery();
    const root = buildScratch(documents.language, documents.freeze);
    try {
      const run = runGuard(root);
      const counts = run.report['counts'] as Record<string, number> | undefined;
      assert.ok(counts !== undefined, '⭐⭐⭐ the report of the guard has no counts');
      assert.equal(
        counts['enBytes'],
        measured.enBytes,
        '⭐⭐⭐ the bytes of the English of the guard are not the bytes of the tree',
      );
      assert.equal(
        counts['keys'],
        measured.keys,
        '⭐⭐⭐ the number of the keys of the guard is not the number of the tree',
      );
      assert.equal(
        counts['arBytes'],
        measured.arBytes,
        '⭐⭐⭐ the bytes of the Arabic of the guard are not the bytes of the tree',
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② a WRONG number is named', () => {
    const documents = readDelivery();
    const broken = bumpTotalEnBytes(documents.language);
    assert.notEqual(
      broken,
      documents.language,
      '⭐⭐⭐ the number of the document could not be changed ⇒ the test proves nothing',
    );
    const root = buildScratch(broken, documents.freeze);
    try {
      const run = runGuard(root);
      assert.equal(run.status, 1, '⭐⭐⭐ the wrong number was not stopped');
      assert.ok(
        codesOf(run.report).includes(PACK_CODES.measureMismatch),
        `⭐⭐⭐ the wrong number was not named: ${codesOf(run.report).join(', ')}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ a FILLED field of the decision is named', () => {
    const documents = readDelivery();
    const filled = documents.language.split(EMPTY_FIELD).join('إنجليزي');
    assert.notEqual(
      filled,
      documents.language,
      '⭐⭐⭐ the field of the decision could not be filled ⇒ the test proves nothing',
    );
    const root = buildScratch(filled, documents.freeze);
    try {
      const run = runGuard(root);
      assert.equal(run.status, 1, '⭐⭐⭐ the filled field was not stopped');
      assert.ok(
        codesOf(run.report).includes(PACK_CODES.decisionFieldFilled),
        `⭐⭐⭐ the filled field was not named: ${codesOf(run.report).join(', ')}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ④ a MISSING option is named', () => {
    const documents = readDelivery();
    const broken = documents.freeze.split(FREEZE_OPTIONS[1]!).join('الخيار الثاني');
    assert.notEqual(
      broken,
      documents.freeze,
      '⭐⭐⭐ the option could not be removed ⇒ the test proves nothing',
    );
    const root = buildScratch(documents.language, broken);
    try {
      const run = runGuard(root);
      assert.equal(run.status, 1, '⭐⭐⭐ the missing option was not stopped');
      assert.ok(
        codesOf(run.report).includes(PACK_CODES.optionMissing),
        `⭐⭐⭐ the missing option was not named: ${codesOf(run.report).join(', ')}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑤ a MISSING document is named', () => {
    const documents = readDelivery();
    const root = buildScratch(documents.language, documents.freeze);
    try {
      fs.rmSync(
        path.join(root, 'docs', 'i18n-pilot-package', 'language-decision-pack.md'),
        { force: true },
      );
      const run = runGuard(root);
      assert.equal(run.status, 1, '⭐⭐⭐ the missing document was not stopped');
      assert.ok(
        codesOf(run.report).includes(PACK_CODES.documentMissing),
        `⭐⭐⭐ the missing document was not named: ${codesOf(run.report).join(', ')}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑥ the READERS are exact', () => {
    const documents = readDelivery();
    assert.equal(readNumber('3551'), 3551, '⭐⭐⭐ the Western digits are not read');
    assert.equal(readNumber('٣٥٥١'), 3551, '⭐⭐⭐ the Arabic digits are not read');
    assert.equal(readNumber('**4874**'), 4874, '⭐⭐⭐ the marks of the table are not read');
    assert.equal(readNumber('abc'), null, '⭐⭐⭐ a word was read as a number');
    assert.equal(readNumber(''), null, '⭐⭐⭐ nothing was read as a number');

    const rows = parseMeasurementBlock(documents.language);
    assert.ok(rows !== null, '⭐⭐⭐ the block of the measurement was not read');
    assert.ok(
      rows!.some((row) => row.screen === 'shared'),
      '⭐⭐⭐ the screen shared was not read',
    );
    assert.ok(
      rows!.some((row) => row.screen === 'المجموع'),
      '⭐⭐⭐ the line of the total was not read',
    );
    assert.equal(
      parseMeasurementBlock('a document without the block'),
      null,
      '⭐⭐⭐ a document without the block was read',
    );

    const fields = parseDecisionBlock(documents.language);
    assert.ok(fields !== null, '⭐⭐⭐ the block of the decision was not read');
    assert.equal(fields!.length, 3, '⭐⭐⭐ the fields of the decision are not three');
    for (const label of LANGUAGE_FIELDS) {
      const field = fields!.find((entry) => entry.label.includes(label));
      assert.ok(field !== undefined, `⭐⭐⭐ the field «${label}» was not read`);
      assert.equal(field!.value, EMPTY_FIELD, `⭐⭐⭐ the field «${label}» is not empty`);
    }
    assert.equal(
      parseDecisionBlock('a document without the block'),
      null,
      '⭐⭐⭐ a document without the block was read',
    );

    const citations = parseCitations(documents.language);
    assert.ok(
      citations.some((citation) => citation.file === 'src/i18n/index.ts'),
      '⭐⭐⭐ the citation of the loader was not read',
    );
    assert.ok(
      citations.every((citation) => citation.line > 0),
      '⭐⭐⭐ a citation with no line was read',
    );
  });

  await t.test('⭐⭐⭐ ⑥ the line of the loader is the line of the tree', () => {
    const line = findLocaleLine(REPO!);
    assert.ok(line !== null, '⭐⭐⭐ the loader of the tree does not declare the locale');
    const source = fs.readFileSync(path.join(REPO!, 'src', 'i18n', 'index.ts'), 'utf8');
    const lines = source.split('\n');
    assert.ok(
      (lines[line! - 1] ?? '').includes('DEFAULT_LOCALE'),
      '⭐⭐⭐ the line that the guard found is not the line of the constant',
    );
  });

  await t.test('⭐⭐⭐ ⑦ the TOOL is READ-ONLY and it opens nothing', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    for (const api of [
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'copyFileSync',
      'createWriteStream',
    ]) {
      assert.ok(
        !source.includes(api),
        `⭐⭐⭐ the source of the tool holds the writing API ${api}`,
      );
    }
    const builtins = [...source.matchAll(/from '(node:[^']+)'/g)].map((match) => match[1] ?? '');
    assert.deepEqual(
      [...new Set(builtins)].sort(),
      ['node:fs', 'node:path', 'node:url'],
      '⭐⭐⭐ the tool imports something else than the built-ins of Node',
    );
    assert.ok(
      !source.includes('src/core'),
      '⭐⭐⭐ the tool reads the core of the tree ⇒ it must not',
    );
  });

  await t.test('⭐⭐⭐ the report of the delivery is the report of the tree', async () => {
    const report = await runPackCheck(REPO!);
    if (report.documents.every((document) => document.present)) {
      assert.equal(
        report.ok,
        true,
        `⭐⭐⭐ the documents of the tree hold a defect: ${report.defects
          .map((defect) => `${defect.code} (${defect.subject})`)
          .join(', ')}`,
      );
      return;
    }
    t.diagnostic(
      '⭐⭐⭐ the two documents are not in the tree of the repository yet ⇒ the check of the tree did not run، فالشجرة المؤقتة هي الحاملة للدليل',
    );
  });
});
