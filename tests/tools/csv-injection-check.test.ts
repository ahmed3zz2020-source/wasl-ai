// ============================================================
// WASL AI — wave 10 / w10-8 — the test of the injection of a formula
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE DELIVERED FILE PASSES THE GUARD: the export of the
//      tickets turns every character that a spreadsheet reads as the
//      start of a formula into TEXT ⇒ and it does the same when a
//      white space comes before the character.
//   ② ⭐⭐⭐ THE GUARD FINDS THE HOLE: a scratch tree that carries the
//      delivered file WITHOUT the rule of the white space ⇒ and the
//      guard reports the cells that stay formulas.
//   ③ ⭐⭐⭐ EVERY CHARACTER IS COVERED: the characters come from the
//      code itself ⇒ and the test proves that the export neutralizes
//      each one of them ⇒ at the start of the cell and after a space.
//   ④ ⭐⭐⭐ THE HEALTHY BEHAVIOUR DID NOT BREAK: the cell is quoted,
//      the quotes inside it are doubled, and the file starts with the
//      byte-order mark.
//   ⑤ ⭐⭐⭐ A NARROWER CLASS IS A HOLE: a scratch tree whose class
//      misses a character that the header of the file names ⇒ and the
//      guard reports it.
//   ⑥ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: zero without a finding,
//      one with a finding, two for a bad call.
//   ⑦ ⭐⭐⭐ THE TOOL READS AND NEVER WRITES: the scratch tree is the
//      same before and after the run.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
// ⭐⭐ THE ROOT OF THE TREE
//   ⭐⭐ The root is the folder that holds the file of the export ⇒
//   ⭐⭐ and the trees of the scratch live inside `os.tmpdir()` ⇒
//   ⭐⭐ so the test never writes inside the repository.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  checkTree,
  deriveDangerCharacters,
  parseCsvLine,
  printable,
  readsAsFormula,
  runGuard,
} from '../../tools/csv-injection-check.ts';

// ------------------------------------------------------------ the root

/** ⭐⭐⭐ The file of the export (the same path in the repository). */
const CSV_FILE = 'server/tickets/csv.ts';

/** ⭐⭐⭐ The rule of the white space inside the delivered file. */
const RULE_OF_THE_WHITE_SPACE = "text.replace(LEADING_SPACE, '')";

/** ⭐⭐⭐ The class of the danger characters inside the delivered file. */
const CLASS_OF_THE_DANGER = '/^[=+\\-@\\t\\r]/';

/** ⭐⭐⭐ The class of a file that forgets one character. */
const CLASS_WITHOUT_THE_PLUS = '/^[=\\-@\\t\\r]/';

/**
 * ⭐⭐⭐ The root of the tree.
 *   ⭐⭐ The walk goes UP from this file ⇒ and the first folder
 *   ⭐⭐ that holds `package.json` and `tests/` and `tools/` is the
 *   ⭐⭐ root ⇒ and the folder of the mirror is the second answer
 *   ⭐⭐ (the wave folder holds the same paths).
 */
function findRoot(): string {
  let current = path.resolve(import.meta.dirname);
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'package.json')) &&
      fs.existsSync(path.join(current, 'tests')) &&
      fs.existsSync(path.join(current, 'tools'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const mirror = path.resolve(import.meta.dirname, '..', '..');
  return mirror;
}

const ROOT = findRoot();

/** ⭐⭐⭐ The source of the delivered file of the export. */
function deliveredSource(): string {
  return fs.readFileSync(path.join(ROOT, CSV_FILE), 'utf8');
}

/** ⭐⭐⭐ The exported module of the delivered file. */
async function deliveredModule(): Promise<{
  csvCell: (value: unknown) => string;
  ticketsToCsv: (rows: readonly unknown[]) => string;
}> {
  const file = path.join(ROOT, CSV_FILE);
  const loaded = (await import(pathToFileURL(file).href)) as {
    csvCell?: (value: unknown) => string;
    ticketsToCsv?: (rows: readonly unknown[]) => string;
  };
  assert.equal(typeof loaded.csvCell, 'function', 'the file does not export the cell');
  assert.equal(typeof loaded.ticketsToCsv, 'function', 'the file does not export the file');
  return {
    csvCell: loaded.csvCell as (value: unknown) => string,
    ticketsToCsv: loaded.ticketsToCsv as (rows: readonly unknown[]) => string,
  };
}

// ------------------------------------------------------------ the scratch

/** ⭐⭐⭐ A tree of scratch that holds one file of the export. */
function makeTree(source: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w108-csv-'));
  fs.mkdirSync(path.join(root, 'server', 'tickets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}\n', 'utf8');
  fs.writeFileSync(path.join(root, CSV_FILE), source, 'utf8');
  return root;
}

/** ⭐⭐⭐ The picture of a tree (the names and the sizes of the files). */
function picture(root: string): string {
  const out: string[] = [];
  const walk = (directory: string): void => {
    const entries = fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      const name = path.relative(root, full).split(path.sep).join('/');
      if (entry.isDirectory()) {
        out.push(`d ${name}`);
        walk(full);
        continue;
      }
      out.push(`f ${name} ${fs.readFileSync(full, 'utf8').length}`);
    }
  };
  walk(root);
  return out.join('\n');
}

// ------------------------------------------------------------ the proof

test('WAVE 10 / w10-8) the injection of a formula in the export of the tickets', async (t) => {
  await t.test('⭐⭐⭐ ① the delivered file passes the guard', async () => {
    const report = await checkTree(ROOT);
    assert.deepEqual(
      report.findings.map((finding) => `${finding.kind} · ${finding.character} · ${finding.prefix}`),
      [],
      'the guard accused the delivered file',
    );
    assert.ok(report.probes > 0, 'the guard made no probe ⇒ the proof proves nothing');
    assert.ok(report.cells > 0, 'the guard read no cell of the file ⇒ the proof proves nothing');
  });

  await t.test('⭐⭐⭐ ② the guard finds the hole of the white space', async () => {
    const source = deliveredSource();
    const broken = source.replace(RULE_OF_THE_WHITE_SPACE, 'text');
    assert.notEqual(broken, source, 'the rule of the white space is not in the delivered file');
    const root = makeTree(broken);
    try {
      const report = await checkTree(root);
      assert.ok(report.findings.length > 0, 'the guard did not find the hole ⇒ it proves nothing');
      const withSpace = report.findings.filter((finding) => finding.prefix === 'space');
      assert.ok(
        withSpace.length > 0,
        'the guard did not report the cell that starts with a space ⇒ the hole is not proved',
      );
      assert.ok(
        report.findings.some((finding) => finding.kind === 'formula'),
        'the guard did not report a cell that stays a formula',
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ every character of the code is covered', async () => {
    const source = deliveredSource();
    const danger = deriveDangerCharacters(source);
    assert.ok(danger.length >= 6, 'the file does not declare the danger characters');
    const module = await deliveredModule();
    for (const character of danger) {
      const direct = module.csvCell(`${character}1+1`);
      assert.ok(
        direct.startsWith(`"'`),
        `the cell that starts with ${printable(character)} is not neutralized: ${direct}`,
      );
      const spaced = module.csvCell(` ${character}1+1`);
      const field = parseCsvLine(spaced)[0];
      assert.ok(field, 'the cell was not exported');
      assert.equal(
        readsAsFormula(field.value, danger),
        false,
        `the cell that starts with a space and then with ${printable(character)} is read as a formula`,
      );
    }
  });

  await t.test('⭐⭐⭐ ④ the healthy behaviour did not break', async () => {
    const module = await deliveredModule();
    assert.equal(module.csvCell('فاتورة مكررة'), '"فاتورة مكررة"');
    assert.equal(module.csvCell(''), '""');
    assert.equal(module.csvCell('a "quote" inside'), '"a ""quote"" inside"');
    assert.equal(module.csvCell('=1+1'), "\"'=1+1\"");
    // ⭐⭐⭐ the white space is KEPT (the data of the ticket does not change)
    //   ⇒ and the apostrophe comes FIRST
    //   ⭐⭐⭐ and the first character of the cell is the apostrophe
    //   ⭐⭐⭐ and the spreadsheet reads the cell as text.
    assert.equal(module.csvCell(' =1+1'), "\"' =1+1\"");
    const csv = module.ticketsToCsv([
      {
        ref: 'TK-1',
        customer_id: 'cus_1',
        customer_name: 'عميل',
        conversation_ref: '',
        subject: 'عنوان',
        description: 'وصف',
        state: 'open',
        priority: 'high',
        assignee_actor_id: null,
        version: 1,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
        first_response_at: null,
        first_response_minutes: null,
        age_minutes: 3,
        idle_minutes: 2,
      },
    ]);
    assert.equal(csv.charCodeAt(0), 0xfeff, 'the file does not start with the byte-order mark');
    for (const line of csv.slice(1).split('\r\n')) {
      if (line.length === 0) continue;
      for (const field of parseCsvLine(line)) {
        assert.ok(field.quoted, `the cell is not quoted: ${field.raw}`);
        assert.ok(field.innerQuotesDoubled, `the quotes inside are not doubled: ${field.raw}`);
      }
    }
  });

  await t.test('⭐⭐⭐ ⑤ a narrower class is a hole', async () => {
    const source = deliveredSource();
    const narrowed = source.replace(CLASS_OF_THE_DANGER, CLASS_WITHOUT_THE_PLUS);
    assert.notEqual(narrowed, source, 'the class of the danger characters is not in the file');
    const root = makeTree(narrowed);
    try {
      const report = await checkTree(root);
      const missing = report.findings.filter((finding) => finding.kind === 'declared-missing');
      assert.ok(
        missing.length > 0,
        'the guard did not report the class that is narrower than the rule of the file',
      );
      assert.equal(missing[0]?.character, '+', 'the guard did not name the character it lost');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑥ the exit code is the contract', async () => {
    const source = deliveredSource();
    const healthy = makeTree(source);
    const broken = makeTree(source.replace(RULE_OF_THE_WHITE_SPACE, 'text'));
    try {
      assert.equal(await runGuard(['--root', healthy]), 0);
      assert.equal(await runGuard(['--root', broken]), 1);
      assert.equal(await runGuard(['--root', path.join(healthy, 'nope')]), 2);
      assert.equal(await runGuard(['--unknown-argument']), 2);
    } finally {
      fs.rmSync(healthy, { recursive: true, force: true });
      fs.rmSync(broken, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑦ the tool reads and never writes', async () => {
    const source = deliveredSource();
    const root = makeTree(source.replace(RULE_OF_THE_WHITE_SPACE, 'text'));
    try {
      const before = picture(root);
      const report = await checkTree(root);
      const after = picture(root);
      assert.equal(after, before, 'the tool wrote inside the tree');
      assert.ok(report.findings.length > 0, 'the run found nothing ⇒ the proof proves nothing');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
