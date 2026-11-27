// ============================================================
// WASL AI — WAVE 08 (w8-5) — the source of the restore drill
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (without a database)
//   The drill of the backup and the restore copies a SCRATCH
//   database that it builds itself, and the name of that database
//   carries the identifier of the run:
//   ① the drill never copies the live database (W4-6-04),
//   ② two overlapping runs never drop the database of each other
//     (W4-6-05),
//   ③ the drill still SKIPS itself (it never fails) when the
//     privileged connection is not available.
// ⭐⭐ THE PROOF IS STATIC
//   The text of the drill is read and the rules are checked on it.
//   ⭐⭐⭐ AND THE CHECKER HAS TEETH: the shape of the drill BEFORE
//   the wave is fed to the same checker, and the checker refuses it.
//   A checker that accepts everything proves nothing.
// ⭐ THE FILE IS HERMETIC
//   It reads the disk and it opens NO connection.
// ⛔ It can run while the official measurement holds the database.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/** ⭐⭐ The root of the tree that holds this file. */
const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐ The drill of the backup and the restore (the file under the proof). */
const DRILL_FILE = path.join(ROOT, 'tests', 'server', 'foundation-backup.test.ts');

/** ⭐⭐ The name of the live database when the operator names none. */
const DEFAULT_LIVE_DATABASE = 'wasl_local';

// ------------------------------------------------------------ the scanner

/**
 * ⭐⭐ The end of the literal that starts at the given index.
 * ⭐ The escape of a literal is skipped, so a quote inside a string
 *   never closes it.
 */
function endOfLiteral(text: string, start: number): number {
  const quote = text[start]!;
  let index = start + 1;
  while (index < text.length) {
    const character = text[index]!;
    if (character === '\\') {
      index += 2;
      continue;
    }
    if (character === quote) return index + 1;
    index += 1;
  }
  return text.length;
}

/**
 * ⭐⭐ The code of a file: the comments are removed and the literals
 * stay, because the NAME of a database lives inside a literal.
 */
function codeOnly(text: string): string {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const character = text[index]!;
    if (character === "'" || character === '"' || character === '`') {
      const end = endOfLiteral(text, index);
      out += text.slice(index, end);
      index = end;
      continue;
    }
    if (character === '/' && text[index + 1] === '/') {
      while (index < text.length && text[index] !== '\n') index += 1;
      continue;
    }
    if (character === '/' && text[index + 1] === '*') {
      index += 2;
      while (index < text.length && !(text[index] === '*' && text[index + 1] === '/')) {
        if (text[index] === '\n') out += '\n';
        index += 1;
      }
      index += 2;
      continue;
    }
    out += character;
    index += 1;
  }
  return out;
}

/**
 * ⭐⭐ The index of the parenthesis that closes the one at the start.
 * ⭐ The literals are skipped, so a parenthesis inside a string never
 *   opens a call.
 */
function matchingParen(code: string, open: number): number {
  let depth = 0;
  let index = open;
  while (index < code.length) {
    const character = code[index]!;
    if (character === "'" || character === '"' || character === '`') {
      index = endOfLiteral(code, index);
      continue;
    }
    if (character === '(') depth += 1;
    else if (character === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
    index += 1;
  }
  return code.length;
}

/** ⭐⭐ The calls of a function and the text of their arguments. */
function callsOf(code: string, name: string): string[] {
  const found: string[] = [];
  let index = 0;
  while (index < code.length) {
    const character = code[index]!;
    if (character === "'" || character === '"' || character === '`') {
      index = endOfLiteral(code, index);
      continue;
    }
    if (code.startsWith(name, index)) {
      const before = index === 0 ? '' : code[index - 1]!;
      const after = code[index + name.length] ?? '';
      const isWord = /[A-Za-z0-9_$]/.test(before) || /[A-Za-z0-9_$]/.test(after);
      if (!isWord && after === '(') {
        const open = index + name.length;
        const close = matchingParen(code, open);
        found.push(code.slice(open + 1, close));
        index = close + 1;
        continue;
      }
    }
    index += 1;
  }
  return found;
}

/** ⭐⭐ The value that a constant holds (the text up to the `;`). */
function readInitializer(code: string, name: string): string | null {
  const pattern = new RegExp(`\\bconst\\s+${name}\\s*=\\s*`);
  const match = pattern.exec(code);
  if (match === null) return null;
  const start = match.index + match[0].length;
  let index = start;
  while (index < code.length) {
    const character = code[index]!;
    if (character === "'" || character === '"' || character === '`') {
      index = endOfLiteral(code, index);
      continue;
    }
    if (character === ';') return code.slice(start, index);
    index += 1;
  }
  return code.slice(start);
}

/**
 * ⭐⭐⭐ Does the value carry the identifier of the run?
 * ⭐ The identifier of the run is the process id: two runs that
 *   overlap never hold the same one.
 */
function carriesRunId(initializer: string, code: string, depth = 0): boolean {
  if (depth > 4) return false;
  if (initializer.includes('process.pid')) return true;
  for (const match of initializer.matchAll(/\$\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}/g)) {
    const nested = readInitializer(code, match[1]!);
    if (nested !== null && carriesRunId(nested, code, depth + 1)) return true;
  }
  return false;
}

// ------------------------------------------------------------ the rules

/** ⭐⭐ The identifier of a rule that the drill broke. */
const RULES = {
  noSourceNamed: 'the copy must name the scratch database it reads',
  liveDatabase: 'the drill must not touch the live database',
  fixedName: 'the name of a database of the drill must carry the identifier of the run',
  noUniqueName: 'the drill must build the source and the target of the run',
  noSkip: 'the drill must skip itself when the privileged connection is missing',
  noCleanup: 'the drill must drop the databases of the run',
  noSeed: 'the drill must build the schema and the fixtures of its source',
} as const;

/** ⭐⭐ The names that a rule broke (the name of the rule). */
type RuleName = (typeof RULES)[keyof typeof RULES];

/**
 * ⭐⭐⭐ THE CHECKER: the rules of the drill, read from its text.
 * ⭐ It is a pure function of the text: the same text always gives
 *   the same answer.
 */
export function checkDrill(text: string): RuleName[] {
  const code = codeOnly(text);
  const broken = new Set<RuleName>();

  // ① THE SOURCE OF THE COPY IS NAMED (W4-6-04).
  const backups = callsOf(code, 'runBackup');
  for (const args of backups) {
    if (!/\bsourceDatabase\b/.test(args)) broken.add(RULES.noSourceNamed);
    if (/\ballowLive\b/.test(args)) broken.add(RULES.liveDatabase);
  }
  if (backups.length === 0) broken.add(RULES.noSourceNamed);

  // ② THE LIVE DATABASE IS NEVER NAMED (W4-6-04).
  if (/WASL_PG_DATABASE/.test(code)) broken.add(RULES.liveDatabase);
  if (code.includes(`'${DEFAULT_LIVE_DATABASE}'`) || code.includes(`"${DEFAULT_LIVE_DATABASE}"`)) {
    broken.add(RULES.liveDatabase);
  }

  // ③ THE NAME CARRIES THE IDENTIFIER OF THE RUN (W4-6-05).
  const nameConstants: string[] = [];
  for (const match of code.matchAll(/\bconst\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*`([^`]*)`/g)) {
    const name = match[1]!;
    const template = match[2]!;
    // ⭐ A name of a database is a prefix in lower case (the run id
    //   is interpolated in it), not a sentence of SQL.
    if (!/^[a-z][a-z0-9_]*_/.test(template)) continue;
    nameConstants.push(name);
    const initializer = readInitializer(code, name);
    if (initializer === null || !carriesRunId(initializer, code)) {
      broken.add(RULES.fixedName);
    }
  }
  if (nameConstants.length < 2) broken.add(RULES.noUniqueName);

  // ⭐ Every place where a database name goes must hold a name that
  //   carries the identifier of the run (a literal there is a fixed
  //   name ⇒ two overlapping runs share it).
  const slots: string[] = [];
  for (const match of code.matchAll(/\b(?:sourceDatabase|targetDatabase)\s*:\s*([A-Za-z_][A-Za-z0-9_]*|'[^']*'|"[^"]*")/g)) {
    slots.push(match[1]!);
  }
  for (const args of callsOf(code, 'dropScratchDatabase')) {
    const first = args.split(',')[0]?.trim() ?? '';
    if (first !== '') slots.push(first);
  }
  for (const slot of slots) {
    if (/^['"]/.test(slot)) {
      broken.add(RULES.fixedName);
      continue;
    }
    const initializer = readInitializer(code, slot);
    if (initializer === null || !carriesRunId(initializer, code)) {
      broken.add(RULES.fixedName);
    }
  }

  // ④ THE DRILL STILL SKIPS ITSELF.
  if (!/\bt\.skip\(/.test(code)) broken.add(RULES.noSkip);
  const skipAt = code.indexOf('t.skip(');
  const firstBackupAt = code.indexOf('runBackup(');
  if (skipAt !== -1 && firstBackupAt !== -1 && skipAt > firstBackupAt) {
    broken.add(RULES.noSkip);
  }

  // ⑤ THE DRILL LEAVES NOTHING BEHIND.
  const drops = callsOf(code, 'dropScratchDatabase');
  if (drops.length < 2) broken.add(RULES.noCleanup);
  for (const name of nameConstants) {
    if (!drops.some((args) => args.includes(name))) broken.add(RULES.noCleanup);
  }

  // ⑥ THE DRILL BUILDS THE SOURCE ITSELF.
  if (callsOf(code, 'runMigrations').length === 0) broken.add(RULES.noSeed);
  if (callsOf(code, 'seedDatabase').length === 0) broken.add(RULES.noSeed);

  return [...broken];
}

// ------------------------------------------------------------ the controls

/** ⭐⭐⭐ THE SHAPE OF THE DRILL BEFORE THE WAVE (the regression). */
const OLD_SHAPE = [
  "const scratch = 'wasl_restore_drill';",
  'const backup = await runBackup();',
  'const report = await runRestore({ dumpFile: backup.file, targetDatabase: scratch });',
].join('\n');

/** ⭐⭐ A drill that names a source but with a FIXED name. */
const FIXED_NAME_SHAPE = [
  "const source = 'wasl_backup_source';",
  'const backup = await runBackup(ROOT, { sourceDatabase: source });',
  'const report = await runRestore({ dumpFile: backup.file, targetDatabase: source });',
].join('\n');

/** ⭐⭐ The shape that the rules accept. */
const GOOD_SHAPE = [
  "t.skip('the privileged connection is not available for the restore drill');",
  'const RUN_ID = `${process.pid.toString(36)}_${Date.now().toString(36)}`;',
  'const SOURCE_DATABASE = `wasl_drill_src_${RUN_ID}`;',
  'const TARGET_DATABASE = `wasl_drill_dst_${RUN_ID}`;',
  'const backup = await runBackup(ROOT, { sourceDatabase: SOURCE_DATABASE });',
  'const report = await runRestore({ dumpFile: backup.file, targetDatabase: TARGET_DATABASE });',
  'await dropScratchDatabase(TARGET_DATABASE, SUPERUSER_URL);',
  'await dropScratchDatabase(SOURCE_DATABASE, SUPERUSER_URL);',
  'await runMigrations(builder);',
  'await seedDatabase(builder, config.testPasscode, "");',
].join('\n');

// ------------------------------------------------------------ the proof

test('WAVE 8) the source of the restore drill (w8-5)', async (t) => {
  await t.test('⭐⭐⭐ the drill of the tree passes every rule', () => {
    assert.ok(fs.existsSync(DRILL_FILE), `the drill is not on the disk: ${DRILL_FILE}`);
    const text = fs.readFileSync(DRILL_FILE, 'utf8');
    const broken = checkDrill(text);
    assert.deepEqual(
      broken,
      [],
      `the drill breaks these rules: ${broken.map((rule) => RULES[rule]).join(' | ')}`,
    );
  });

  await t.test('⭐⭐⭐ the checker has teeth: the old shape is refused', () => {
    const broken = checkDrill(OLD_SHAPE);
    assert.ok(
      broken.includes(RULES.noSourceNamed),
      'the checker accepts a copy that names no source',
    );
    assert.ok(
      broken.includes(RULES.fixedName),
      'the checker accepts a fixed name of a database',
    );
    assert.ok(
      broken.includes(RULES.noUniqueName),
      'the checker accepts a drill with no name that carries the run',
    );
  });

  await t.test('⭐⭐⭐ the checker has teeth: a fixed name is refused', () => {
    const broken = checkDrill(FIXED_NAME_SHAPE);
    assert.ok(
      broken.includes(RULES.fixedName),
      'the checker accepts a source with a fixed name',
    );
    assert.ok(
      !broken.includes(RULES.noSourceNamed),
      'the checker refuses a source that is named',
    );
  });

  await t.test('⭐⭐⭐ the checker accepts the shape that the rules accept', () => {
    assert.deepEqual(checkDrill(GOOD_SHAPE), [], 'the checker refuses a drill that obeys the rules');
  });
});
