#!/usr/bin/env node
// ============================================================
// WASL AI — wave 14 (w14-e3) — the guard of the decision pack of the secrets
// ------------------------------------------------------------
// WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/secrets-decision-pack-check.ts [--root <dir>] [--doc <file>] [--json]
//
//   It reads ONE document — the decision pack of the item pf-18 — and it
//   proves five different things about it:
//     ① the STRUCTURE is complete: the eight sections of the pack are there;
//     ② every NUMBER carries a source and a date;
//     ③ every CITED FILE is on the disk and the cited line is inside it;
//     ④ the OWNER'S CELL is empty (a recommendation is not a decision);
//     ⑤ the pack carries NO SECRET (a decision pack is never the place that
//        holds a secret).
//
// THE DOCUMENT THAT THIS TOOL JUDGES
//   docs/secrets-pilot-package/secrets-decision-pack.md
//   ⇒ that path is the constant DOCUMENT_RELATIVE below ⇒ and the default
//   document is the file of that path under the root of the run.
//
// THE EXIT CODES
//   0 = every check passed,
//   1 = at least one defect in the document,
//   2 = a bad call (the document cannot be read).
//
// LOCAL ONLY: no network, no database, no test run.
// It reads two files (the document and the files that it cites) and it prints.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** The document that this tool judges — its path is fixed and written in full on purpose. */
export const DOCUMENT_PATH = 'docs/secrets-pilot-package/secrets-decision-pack.md';

/** The same path, split into its parts. */
export const DOCUMENT_RELATIVE: readonly string[] = DOCUMENT_PATH.split('/');

/** The sections that the document must carry (the structure of the pack). */
export const REQUIRED_SECTIONS: readonly string[] = Object.freeze([
  '## ٠. ما هذا الملف وما ليس هو',
  '## ١. البند: `pf-18` مدير الأسرار',
  '## ٢. ما يفعله الكود اليوم بالضبط',
  '## ٣. الخيارات ومقايضاتها',
  '## ٤. الأرقام بمصادرها وتواريخها',
  '## ٥. ما الذي لن يعمل',
  '## ٦. ما الذي يبقى للمالك',
  '## ٧. الأوامر',
]);

/** The header of the column that carries the decision of the owner. */
export const OWNER_COLUMN = 'قرار المالك';

/** The headers of the columns that carry the source of a number. */
export const SOURCE_COLUMNS: readonly string[] = Object.freeze(['المصدر', 'الملف والسطر']);

/** The header of the column that carries the number itself. */
export const NUMBER_COLUMN = 'الرقم';

/** The header of the column that carries the date of the source. */
export const DATE_COLUMN = 'التاريخ';

/** The words that would be a recommendation ⇒ and a recommendation is not the decision of the owner. */
export const FORBIDDEN_WORDS: readonly string[] = Object.freeze(['الأفضل', 'أنصح', 'أرشّح', 'أنصحك']);

/** The shapes of a secret that the pack must never carry. */
export const SECRET_SHAPES: readonly { readonly id: string; readonly pattern: RegExp }[] = Object.freeze([
  { id: 'a private key header', pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { id: 'a token of a forge', pattern: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/ },
  { id: 'an access key id', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'a web token', pattern: /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}/ },
  {
    id: 'a password inside a connection string',
    pattern: /(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|amqp|mssql):\/\/[^\s:/@"]+:[^\s/@"]+@/,
  },
  {
    id: 'a credential written by hand',
    pattern: /(?:password|passwd|passcode|secret|token|api[_-]?key)\s*[=:]\s*["']?[A-Za-z0-9!@#$%^&*_.-]{8,}/i,
  },
]);

/** The codes of the defects (stable ⇒ a report can be counted by them). */
export const DEFECT_CODES = Object.freeze({
  documentMissing: 'decision_pack_document_missing',
  sectionMissing: 'decision_pack_section_missing',
  ownerTableMissing: 'decision_pack_owner_table_missing',
  ownerCellFilled: 'decision_pack_owner_cell_filled',
  numbersTableMissing: 'decision_pack_numbers_table_missing',
  numberWithoutValue: 'decision_pack_number_without_value',
  numberWithoutSource: 'decision_pack_number_without_source',
  numberWithoutDate: 'decision_pack_number_without_date',
  codeReferenceMissing: 'decision_pack_code_reference_missing',
  sourceFileMissing: 'decision_pack_source_file_missing',
  sourceLineOutOfRange: 'decision_pack_source_line_out_of_range',
  recommendationWritten: 'decision_pack_recommendation_written',
  secretValueWritten: 'decision_pack_secret_value_written',
});

/** One defect of the document. */
export interface Defect {
  readonly code: string;
  readonly subject: string;
  readonly detail: string;
}

/** The report of one run of the guard. */
export interface Report {
  readonly ok: boolean;
  readonly document: string;
  readonly root: string;
  readonly sections: number;
  readonly numbers: number;
  readonly owner_cells: number;
  readonly references: number;
  readonly defects: readonly Defect[];
}

/** One table of the document: its header and its rows. */
interface Table {
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/** The cells of one row of a table. */
function cellsOf(line: string): string[] {
  const parts = line.trim().split('|');
  return parts.slice(1, parts.length - 1).map((cell) => cell.trim());
}

/** Every table of the text (a table is a run of lines that start with a pipe). */
export function tablesOf(text: string): Table[] {
  const tables: Table[] = [];
  let current: { header: string[]; rows: string[][] } | null = null;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) {
      current = null;
      continue;
    }
    if (/^\|[\s|:-]+\|$/.test(trimmed)) continue;
    const cells = cellsOf(trimmed);
    if (current === null) {
      current = { header: cells, rows: [] };
      tables.push({ header: current.header, rows: current.rows });
      continue;
    }
    current.rows.push(cells);
  }
  return tables;
}

/** The index of the column whose header holds the needle (negative when there is none). */
function columnIndex(header: readonly string[], needle: string): number {
  return header.findIndex((cell) => cell.includes(needle));
}

/** Is the cell of the owner empty (nothing but underscores and spaces)? */
export function isEmptyOwnerCell(cell: string): boolean {
  return cell.replace(/[\s_`]/g, '') === '';
}

/** Does the line carry a date? */
export function hasDate(line: string): boolean {
  return /(?:٢٠٢٦|[0-9]{4})-[٠-٩0-9]{1,2}-[٠-٩0-9]{1,2}/.test(line);
}

/** The reference of a file and a line inside it (null when the text carries none). */
export function referenceOf(cell: string): { readonly file: string; readonly line: number } | null {
  const match = /(?:^|[^A-Za-z0-9_./-])([A-Za-z0-9_][A-Za-z0-9_./-]*\.[A-Za-z0-9]+):([0-9]+)/.exec(cell);
  if (!match) return null;
  return { file: match[1] as string, line: Number(match[2]) };
}

/** The number of the lines of a file (zero when it cannot be read). */
function lineCountOf(file: string): number {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').length;
  } catch {
    return 0;
  }
}

/** The judgement of the document. */
export function judge(text: string, docPath: string = '', root: string = ''): Report {
  const defects: Defect[] = [];
  const add = (code: string, subject: string, detail: string): void => {
    defects.push({ code, subject, detail });
  };
  const base = root === '' ? path.resolve(path.dirname(docPath), '..', '..') : path.resolve(root);

  // ① the structure.
  let sections = 0;
  for (const section of REQUIRED_SECTIONS) {
    if (text.includes(section)) {
      sections += 1;
      continue;
    }
    add(DEFECT_CODES.sectionMissing, section, 'the section is not in the document');
  }

  const tables = tablesOf(text);

  // ④ the cell of the owner is empty.
  const ownerTables = tables.filter((table) => columnIndex(table.header, OWNER_COLUMN) >= 0);
  if (ownerTables.length === 0) {
    add(
      DEFECT_CODES.ownerTableMissing,
      OWNER_COLUMN,
      'the document carries no table with a column of the owner',
    );
  }
  let ownerCells = 0;
  ownerTables.forEach((table) => {
    const index = columnIndex(table.header, OWNER_COLUMN);
    for (const row of table.rows) {
      const cell = row[index] ?? '';
      ownerCells += 1;
      if (!isEmptyOwnerCell(cell)) {
        add(
          DEFECT_CODES.ownerCellFilled,
          row[1] ?? OWNER_COLUMN,
          'the cell of the owner is not empty — the decision belongs to the owner',
        );
      }
    }
  });

  // ② every number carries a source and a date.
  const numbersTable = tables.find(
    (table) =>
      columnIndex(table.header, NUMBER_COLUMN) >= 0 &&
      columnIndex(table.header, 'المصدر') >= 0 &&
      columnIndex(table.header, DATE_COLUMN) >= 0,
  );
  let numbers = 0;
  if (numbersTable === undefined) {
    add(
      DEFECT_CODES.numbersTableMissing,
      NUMBER_COLUMN,
      'the document carries no table of the numbers with a source and a date',
    );
  } else {
    const numberIndex = columnIndex(numbersTable.header, NUMBER_COLUMN);
    const sourceIndex = columnIndex(numbersTable.header, 'المصدر');
    const dateIndex = columnIndex(numbersTable.header, DATE_COLUMN);
    for (const row of numbersTable.rows) {
      numbers += 1;
      const value = row[numberIndex] ?? '';
      const source = row[sourceIndex] ?? '';
      const date = row[dateIndex] ?? '';
      if (value.trim() === '') {
        add(DEFECT_CODES.numberWithoutValue, row[1] ?? 'a number', 'the row carries no number');
      }
      if (source.trim() === '') {
        add(
          DEFECT_CODES.numberWithoutSource,
          row[1] ?? 'a number',
          'the row carries a number and no source',
        );
      }
      if (!hasDate(date)) {
        add(
          DEFECT_CODES.numberWithoutDate,
          row[1] ?? 'a number',
          'the row carries a number and no date of its source',
        );
      }
    }
  }

  // ② every row that names a source names a file and a line.
  for (const table of tables) {
    for (const header of SOURCE_COLUMNS) {
      const index = columnIndex(table.header, header);
      if (index < 0) continue;
      for (const row of table.rows) {
        const cell = row[index] ?? '';
        if (referenceOf(cell) === null) {
          add(
            DEFECT_CODES.codeReferenceMissing,
            row[1] ?? header,
            'the row names no file and no line of the source',
          );
        }
      }
    }
  }

  // ③ every cited file is on the disk and the cited line is inside it.
  const pattern = /(?:^|[^A-Za-z0-9_./-])([A-Za-z0-9_][A-Za-z0-9_./-]*\.[A-Za-z0-9]+):([0-9]+)/g;
  let references = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const file = match[1] as string;
    const line = Number(match[2]);
    references += 1;
    const full = path.resolve(base, file);
    if (!fs.existsSync(full)) {
      add(
        DEFECT_CODES.sourceFileMissing,
        file,
        'the cited file is not on the disk of the tree',
      );
      continue;
    }
    const lines = lineCountOf(full);
    if (lines > 0 && line > lines) {
      add(
        DEFECT_CODES.sourceLineOutOfRange,
        `${file}:${line}`,
        `the cited line is outside the file (the file carries ${lines} lines)`,
      );
    }
  }

  // the recommendation is not the decision of the owner.
  for (const word of FORBIDDEN_WORDS) {
    if (text.includes(word)) {
      add(
        DEFECT_CODES.recommendationWritten,
        word,
        'the document carries a recommendation — the choice is the decision of the owner',
      );
    }
  }

  // ⑤ the pack carries no secret.
  for (const shape of SECRET_SHAPES) {
    const found = shape.pattern.exec(text);
    if (found) {
      add(
        DEFECT_CODES.secretValueWritten,
        shape.id,
        'the document carries a value that has the shape of a secret',
      );
    }
  }

  return {
    ok: defects.length === 0,
    document: docPath,
    root: base,
    sections,
    numbers,
    owner_cells: ownerCells,
    references,
    defects,
  };
}

/** The options of the command. */
interface CliOptions {
  readonly root: string;
  readonly doc: string;
  readonly asJson: boolean;
}

/** The reading of the options. */
export function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  let root = path.resolve(here, '..');
  let doc = path.resolve(root, ...DOCUMENT_RELATIVE);
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--root') {
      root = path.resolve(argv[index + 1] ?? '');
      doc = path.resolve(root, ...DOCUMENT_RELATIVE);
      index += 1;
      continue;
    }
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      index += 1;
      continue;
    }
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    }
    return { error: `unknown argument: ${argument}` };
  }
  return { root, doc, asJson };
}

/** The run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: secrets-decision-pack-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  if (!fs.existsSync(parsed.doc)) {
    process.stderr.write(`the decision pack ${parsed.doc} could not be read\n`);
    return 2;
  }
  const report = judge(fs.readFileSync(parsed.doc, 'utf8'), parsed.doc, parsed.root);
  if (parsed.asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      `the decision pack is sound: ${report.sections} sections · ${report.numbers} numbers with a source and a date · ` +
        `${report.owner_cells} empty cells of the owner · ${report.references} references on the disk.\n`,
    );
    return 0;
  }
  process.stdout.write(`the defects: ${report.defects.length}\n`);
  for (const defect of report.defects) {
    process.stdout.write(`   ${defect.code} · ${defect.subject} — ${defect.detail}\n`);
  }
  return 1;
}

/** Is this file the one that was called? */
export function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exitCode = main(process.argv.slice(2));
}
