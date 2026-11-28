#!/usr/bin/env node
// ============================================================
// WASL AI — wave 10 / w10-8 — the guard of the injection of a formula
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads `server/tickets/csv.ts` ⇒ and it DERIVES from that file
//   the characters a spreadsheet reads as the start of a formula ⇒
//   and then it PROVES that the export of the tickets turns every one
//   of them into TEXT ⇒ and that it does the same when a WHITE SPACE
//   comes before the character.
//
// ⭐⭐⭐ THE DANGER CHARACTERS COME FROM THE CODE
//   ⭐ The guard reads the character class of the regular expression
//   that tests the first character of the cell ⇒ and it carries no
//   list of its own ⇒ so the rule of the code and the proof of the
//   guard are one thing ⇒ and a change of the rule is a change of the
//   proof.
//
// ⭐⭐⭐ THE CELL IS READ THE WAY A SPREADSHEET READS IT
//   ⭐ The guard takes the exported cell ⇒ it takes away the quotes
//   of the CSV ⇒ and then it looks at the first character that is not
//   a white space ⇒ and if that character is a danger character
//   then the spreadsheet reads a FORMULA and the guard reports it.
//
// ⭐⭐⭐ THE THREE THINGS THAT MUST NOT BREAK
//   ① every cell is quoted and the quotes inside it are doubled,
//   ② the file starts with the byte-order mark,
//   ③ a cell that is not dangerous stays exactly as it was.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = every cell of the export is text
//   1 = at least one cell is read as a formula (or the rule is gone)
//   2 = a bad call (a path that does not exist, a bad argument)
//
// ⭐⭐⭐ THE USAGE
//   node --experimental-strip-types tools/csv-injection-check.ts --root <dir>
//   node --experimental-strip-types tools/csv-injection-check.ts --root <dir> --json
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
// ⛔ It never writes a file of the tree it reads.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';
import { pathToFileURL } from 'node:url';

// ------------------------------------------------------------ the constants

/** ⭐⭐⭐ The file that holds the export of the tickets. */
export const CSV_FILE = 'server/tickets/csv.ts';

/**
 * ⭐⭐⭐ The prefixes that the guard puts in front of a danger character.
 *   ⭐ The empty one is the cell itself ⇒ and the others are the white
 *   spaces that a spreadsheet trims before it decides ⇒ and a cell
 *   that starts with a space and then with `=` is still a formula.
 */
export const PROBE_PREFIXES: readonly string[] = ['', ' ', '  ', '\t', '\t ', ' \t'];

/**
 * ⭐⭐⭐ The cells that carry nothing dangerous ⇒ and they must come
 *   out of the export exactly as they went in.
 */
export const HEALTHY_VALUES: readonly string[] = [
  'فاتورة مكررة',
  'the description of the ticket',
  '42',
  '',
  'a "quote" inside the text',
];

/** ⭐⭐⭐ The character class of the rule of the code (anchored at the start). */
const CLASS_LITERAL = /\/\^\[((?:[^\]\\]|\\.)*)\]\//;

/** ⭐⭐⭐ The words of the header of the file that name a control character. */
const CONTROL_WORDS: Readonly<Record<string, string>> = {
  tab: '\t',
  return: '\r',
  cr: '\r',
  lf: '\n',
};

/** ⭐⭐⭐ The white spaces that a spreadsheet trims before it decides. */
const LEADING_WHITE_SPACE = /^[ \t]+/;

/** ⭐⭐⭐ The byte-order mark (the number of the character, not a text). */
const BYTE_ORDER_MARK = 0xfeff;

// ------------------------------------------------------------ the model

/** ⭐⭐⭐ The kind of one finding of the guard. */
export type CsvFindingKind =
  | 'formula'
  | 'rule-missing'
  | 'declared-missing'
  | 'module-broken'
  | 'byte-order-mark'
  | 'quoting'
  | 'healthy';

/** ⭐⭐⭐ One finding: a cell that the spreadsheet reads as a formula. */
export interface CsvFinding {
  readonly kind: CsvFindingKind;
  /** ⭐⭐⭐ The danger character (the printable name of it). */
  readonly character: string;
  /** ⭐⭐⭐ The white space that came before the character. */
  readonly prefix: string;
  /** ⭐⭐⭐ The cell that was exported. */
  readonly cell: string;
  /** ⭐⭐⭐ One sentence that says what is wrong. */
  readonly detail: string;
}

/** ⭐⭐⭐ One field of a line of a CSV (the raw text and the value). */
export interface CsvField {
  readonly raw: string;
  readonly value: string;
  readonly quoted: boolean;
  readonly innerQuotesDoubled: boolean;
}

/** ⭐⭐⭐ The rule of the code (read from the file itself). */
export interface CsvRule {
  /** ⭐⭐⭐ The characters of the class of the code. */
  readonly characters: readonly string[];
  /** ⭐⭐⭐ The characters that the header of the file NAMES. */
  readonly declared: readonly string[];
  /** ⭐⭐⭐ Was the class of the code found at all? */
  readonly classFound: boolean;
}

/** ⭐⭐⭐ The whole report of one run of the guard. */
export interface CsvReport {
  readonly root: string;
  readonly file: string;
  readonly dangerCharacters: readonly string[];
  readonly declaredCharacters: readonly string[];
  readonly probes: number;
  readonly cells: number;
  readonly findings: readonly CsvFinding[];
}

// ------------------------------------------------------------ the readers

/** ⭐⭐⭐ Reads the characters of a character class of a regular expression. */
export function decodeClass(content: string): string[] {
  const out: string[] = [];
  let index = 0;
  while (index < content.length) {
    const char = content[index]!;
    if (char !== '\\') {
      out.push(char);
      index += 1;
      continue;
    }
    const escape = content[index + 1] ?? '';
    if (escape === 't') { out.push('\t'); index += 2; continue; }
    if (escape === 'r') { out.push('\r'); index += 2; continue; }
    if (escape === 'n') { out.push('\n'); index += 2; continue; }
    if (escape === '0') { out.push('\0'); index += 2; continue; }
    if (escape === 'x') {
      const hex = content.slice(index + 2, index + 4);
      const code = Number.parseInt(hex, 16);
      out.push(Number.isNaN(code) ? escape : String.fromCharCode(code));
      index += 4;
      continue;
    }
    if (escape === 'u') {
      const hex = content.slice(index + 2, index + 6);
      const code = Number.parseInt(hex, 16);
      out.push(Number.isNaN(code) ? escape : String.fromCharCode(code));
      index += 6;
      continue;
    }
    out.push(escape);
    index += 2;
  }
  return [...new Set(out)];
}

/** ⭐⭐⭐ The header of the file (the comment lines that open it). */
export function readHeader(source: string): string {
  const lines: string[] = [];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') {
      if (lines.length > 0) break;
      continue;
    }
    if (!trimmed.startsWith('//')) break;
    lines.push(trimmed.replace(/^\/+\s*/, ''));
  }
  return lines.join(' ');
}

/**
 * ⭐⭐⭐ The characters that the header of the file NAMES.
 *   ⭐ The header of the file states its own rule ⇒ and the guard
 *   ⭐⭐⭐ compares that statement with the class of the code ⇒ and
 *   ⭐⭐⭐ a class that is narrower than the rule it documents is a hole.
 *   ⭐⭐⭐ A header that names nothing ⇒ the guard says nothing.
 */
export function readDeclaredCharacters(source: string): string[] {
  const header = readHeader(source);
  const match = /FORMULA\s*\(([^)]*)\)/.exec(header);
  if (!match) return [];
  const tokens = (match[1] ?? '')
    .split('·')
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
  const out: string[] = [];
  for (const token of tokens) {
    if ([...token].length === 1) {
      out.push(token);
      continue;
    }
    const word = CONTROL_WORDS[token.toLowerCase()];
    if (word === undefined) return [];
    out.push(word);
  }
  return [...new Set(out)];
}

/** ⭐⭐⭐ The rule of the code (the class of the code and the header). */
export function deriveRule(source: string): CsvRule {
  const match = CLASS_LITERAL.exec(source);
  const characters = match ? decodeClass(match[1] ?? '') : [];
  return {
    characters,
    declared: readDeclaredCharacters(source),
    classFound: match !== null,
  };
}

/** ⭐⭐⭐ The danger characters of the code (the test uses them). */
export function deriveDangerCharacters(source: string): string[] {
  return [...deriveRule(source).characters];
}

/** ⭐⭐⭐ The printable name of one character (a tab is not a tab). */
export function printable(char: string): string {
  if (char === '\t') return 'tab';
  if (char === '\r') return 'return';
  if (char === '\n') return 'line';
  if (char === ' ') return 'space';
  return char;
}

/** ⭐⭐⭐ The fields of ONE line of a CSV (the quotes are read). */
export function parseCsvLine(line: string): CsvField[] {
  const fields: CsvField[] = [];
  let index = 0;
  while (index <= line.length) {
    const start = index;
    let raw = '';
    let value = '';
    let quoted = false;
    if (line[index] === '"') {
      quoted = true;
      index += 1;
      while (index < line.length) {
        const char = line[index]!;
        if (char === '"') {
          if (line[index + 1] === '"') {
            value += '"';
            index += 2;
            continue;
          }
          index += 1;
          break;
        }
        value += char;
        index += 1;
      }
      raw = line.slice(start, index);
    } else {
      while (index < line.length && line[index] !== ',') index += 1;
      raw = line.slice(start, index);
      value = raw;
    }
    const inner = quoted ? raw.slice(1, -1) : raw;
    fields.push({
      raw,
      value,
      quoted,
      innerQuotesDoubled: !quoted || /^(?:[^"]|"")*$/.test(inner),
    });
    if (line[index] === ',') {
      index += 1;
      continue;
    }
    break;
  }
  return fields;
}

/**
 * ⭐⭐⭐ Does the spreadsheet read this value as a FORMULA?
 *   ⭐ The first character of the value decides ⇒ and the white
 *   ⭐ spaces in front of it are trimmed before the decision ⇒ and
 *   ⭐⭐⭐ a value that starts with a space and then with `=` is a
 *   ⭐⭐⭐ formula and not text.
 */
export function readsAsFormula(value: string, danger: readonly string[]): boolean {
  if (value.length === 0) return false;
  const first = value[0]!;
  if (danger.includes(first)) return true;
  const trimmed = value.replace(LEADING_WHITE_SPACE, '');
  const head = trimmed[0];
  if (head === undefined) return false;
  return danger.includes(head);
}

// ------------------------------------------------------------ the check

/** ⭐⭐⭐ The row of the check of the whole file (it is synthetic). */
const END_TO_END_ROW = {
  ref: 'TK-1',
  customer_id: 'cus_1',
  customer_name: ' =1+1',
  conversation_ref: '',
  subject: '+cmd|calc',
  description: 'a "quote" inside',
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
};

/**
 * ⭐⭐⭐ The check of the whole tree.
 *   ⭐⭐⭐ It reads the file ⇒ it imports it
 *   ⭐⭐⭐ and it calls the export of the cells
 *   ⭐⭐⭐ and it NEVER writes a file.
 */
export async function checkTree(root: string): Promise<CsvReport> {
  const file = nodePath.join(root, CSV_FILE);
  const source = fs.readFileSync(file, 'utf8');
  const rule = deriveRule(source);
  const findings: CsvFinding[] = [];

  if (!rule.classFound) {
    findings.push({
      kind: 'rule-missing',
      character: '',
      prefix: '',
      cell: '',
      detail: 'the file holds no rule of the danger characters ⇒ the guard cannot prove anything',
    });
    return {
      root,
      file: CSV_FILE,
      dangerCharacters: [],
      declaredCharacters: rule.declared,
      probes: 0,
      cells: 0,
      findings,
    };
  }

  for (const declared of rule.declared) {
    if (rule.characters.includes(declared)) continue;
    findings.push({
      kind: 'declared-missing',
      character: printable(declared),
      prefix: '',
      cell: '',
      detail: 'the header of the file names this character and the class of the code does not carry it',
    });
  }

  const loaded = (await import(pathToFileURL(file).href)) as {
    csvCell?: (value: unknown) => string;
    ticketsToCsv?: (rows: readonly unknown[]) => string;
  };
  if (typeof loaded.csvCell !== 'function' || typeof loaded.ticketsToCsv !== 'function') {
    findings.push({
      kind: 'module-broken',
      character: '',
      prefix: '',
      cell: '',
      detail: 'the file does not export the cell and the file of the export ⇒ the guard cannot prove anything',
    });
    return {
      root,
      file: CSV_FILE,
      dangerCharacters: rule.characters,
      declaredCharacters: rule.declared,
      probes: 0,
      cells: 0,
      findings,
    };
  }

  const csvCell = loaded.csvCell;
  const ticketsToCsv = loaded.ticketsToCsv;

  // ⭐⭐⭐ every danger character ⇒ and every white space in front of it.
  let probes = 0;
  for (const character of rule.characters) {
    for (const prefix of PROBE_PREFIXES) {
      const value = `${prefix}${character}1+1`;
      const cell = csvCell(value);
      const field = parseCsvLine(cell)[0];
      probes += 1;
      if (!field) continue;
      if (!readsAsFormula(field.value, rule.characters)) continue;
      findings.push({
        kind: 'formula',
        character: printable(character),
        prefix: prefix === '' ? '(none)' : printable(prefix),
        cell,
        detail: 'the spreadsheet reads this cell as a formula ⇒ the export must neutralize it',
      });
    }
  }

  // ⭐⭐⭐ the cells that carry nothing dangerous stay as they are.
  for (const value of HEALTHY_VALUES) {
    const cell = csvCell(value);
    const expected = `"${value.replace(/"/g, '""')}"`;
    if (cell === expected) continue;
    findings.push({
      kind: 'healthy',
      character: '',
      prefix: '',
      cell,
      detail: 'a cell that is not dangerous came out of the export changed ⇒ the rule touched it',
    });
  }

  // ⭐⭐⭐ the whole file: the mark, the quotes and the cells.
  const csv = ticketsToCsv([END_TO_END_ROW]);
  let cells = 0;
  if (csv.charCodeAt(0) !== BYTE_ORDER_MARK) {
    findings.push({
      kind: 'byte-order-mark',
      character: '',
      prefix: '',
      cell: '',
      detail: 'the file does not start with the byte-order mark ⇒ the Arabic opens in the wrong direction',
    });
  }
  const body = csv.slice(1);
  for (const line of body.split('\r\n')) {
    if (line.length === 0) continue;
    for (const field of parseCsvLine(line)) {
      cells += 1;
      if (!field.quoted) {
        findings.push({
          kind: 'quoting',
          character: '',
          prefix: '',
          cell: field.raw,
          detail: 'the cell is not quoted ⇒ the comma of the cell breaks the file',
        });
      }
      if (!field.innerQuotesDoubled) {
        findings.push({
          kind: 'quoting',
          character: '',
          prefix: '',
          cell: field.raw,
          detail: 'the quotes inside the cell are not doubled ⇒ the file breaks',
        });
      }
      if (!readsAsFormula(field.value, rule.characters)) continue;
      findings.push({
        kind: 'formula',
        character: printable(field.value[0] ?? ''),
        prefix: '(the file)',
        cell: field.raw,
        detail: 'the spreadsheet reads this cell of the file as a formula ⇒ the export must neutralize it',
      });
    }
  }

  return {
    root,
    file: CSV_FILE,
    dangerCharacters: rule.characters,
    declaredCharacters: rule.declared,
    probes,
    cells,
    findings,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐⭐ The report as a text that a human reads. */
export function formatReport(report: CsvReport): string {
  const characters = report.dangerCharacters.map(printable).join(' ');
  const lines: string[] = [];
  lines.push(
    `csv-injection-check · ${report.file} · danger characters ${report.dangerCharacters.length} (${characters}) · probes ${report.probes} · cells ${report.cells} · findings ${report.findings.length}`,
  );
  for (const finding of report.findings) {
    lines.push('');
    lines.push(`${finding.kind} · ${finding.character} · ${finding.prefix}`);
    if (finding.cell.length > 0) lines.push(`  ${finding.cell}`);
    lines.push(`  ${finding.detail}`);
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐⭐ Run the guard as a command and return the exit code. */
export async function runGuard(argv: readonly string[]): Promise<number> {
  let root = process.cwd();
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(
        'usage: csv-injection-check [--json] [--root <dir>]\n',
      );
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('csv-injection-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`csv-injection-check: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`csv-injection-check: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const file = nodePath.join(root, CSV_FILE);
  if (!fs.existsSync(file)) {
    process.stderr.write(`csv-injection-check: the file \`${file}\` does not exist\n`);
    return 2;
  }
  let report: CsvReport;
  try {
    report = await checkTree(root);
  } catch (error) {
    process.stderr.write(`csv-injection-check: ${(error as Error).message}\n`);
    return 2;
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.findings.length > 0 ? 1 : 0;
}

/**
 * ⭐⭐⭐ IS THE TOOL THE ENTRY OF THE PROCESS?
 *   ⭐ The two paths are compared after the symlinks are resolved ⇒ and
 *   ⭐ the tool runs the same whether it is called by its name, by a
 *   ⭐ relative path or by an absolute path.
 */
export function isEntry(): boolean {
  const invoked = process.argv[1];
  if (invoked === undefined) return false;
  if (import.meta.filename === invoked) return true;
  try {
    return fs.realpathSync(invoked) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

if (isEntry()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = await runGuard(process.argv.slice(2));
}
