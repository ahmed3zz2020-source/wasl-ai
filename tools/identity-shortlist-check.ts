#!/usr/bin/env node
// ============================================================
// WASL AI — wave 12 (w12-2) — the guard of the shortlist after the signature
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It checks the shortlist of the production login (`D-4`) against the
//   three alternatives that the repository itself declares, and it proves
//   that every price carries a source and a date, that the cell of the
//   owner is signed exactly once on the internal local system, and that the
//   document says that the current server authentication is declared
//   experimental.
//
// ⭐⭐⭐ THE FOUR CHECKS
//   ① the three categories of `D-4` are named in the shortlist,
//   ② every price row carries a source and a date,
//   ③ the cell of the owner is signed exactly once (the new contract),
//   ④ the current server authentication is declared experimental.
//
// ⭐⭐⭐ THE NEW CONTRACT OF CHECK ③
//   The owner signed one cell — the category of the internal local system —
//   and the twelve rows of §٨ wait for the hosting decision (`D-3`)
//   ⇒ so the guard now demands:
//     ① exactly one signed cell — never two,
//   ② the signed cell sits in the table of the three categories,
//   ③ the signed cell sits on the row of the category (٢),
//   ④ the signed cell carries the date of the decision,
//   ⑤ every other cell of the column is empty.
//
// ⭐⭐⭐ THE EXIT CODES
//   0 = every check passed,
//   1 = at least one finding,
//   2 = the file could not be read.
//
// ⭐ NO DATABASE AND NO SERVER AND NO NETWORK
//   The tool reads files and it prints. It writes nothing, ever.
//
// ⭐ usage: identity-shortlist-check [--root <dir>] [--doc <file>] [--json]
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the contract

/** ⭐ The document that the guard reads (relative to the tree). */
export const DEFAULT_TARGETS: readonly string[] = [
  'docs/hosting-pilot-package/identity-shortlist.md',
];

/** ⭐ The file of the repository that declares the three alternatives. */
export const REQUIREMENTS_FILE = 'docs/hosting-pilot-package/identity-requirements.md';

/** ⭐ The file of the repository that declares the current authentication. */
export const PASSWORD_FILE = 'server/auth/password.ts';

/** ⭐ The phrase that the shortlist must carry about the current authentication. */
export const EXPERIMENTAL_PHRASE = 'مُعلَّنة تجريبية';

/** ⭐ The phrase that the guard looks for in the source of the authentication. */
export const EXPERIMENTAL_MARKER = 'experimental local identity system';

/** ⭐ The second phrase that the guard looks for in the source. */
export const NOT_PRODUCTION_MARKER = 'not a production authentication';

/** ⭐ The exit code of a run that passed. */
export const SHORTLIST_EXIT_OK = 0;

/** ⭐ The exit code of a run that found something. */
export const SHORTLIST_EXIT_FINDINGS = 1;

/** ⭐ The exit code of a refusal (the file could not be read). */
export const SHORTLIST_EXIT_ERROR = 2;

/** ⭐ The values an unsigned cell of the owner is allowed to carry. */
export const OWNER_CELL_ALLOWED: readonly string[] = ['', '____', '☐', '«قرار المالك»'];

/** ⭐ The mark that says that the owner signed the cell. */
export const SIGNED_MARK = '☑';

/** ⭐ The date of the decision of the owner (Arabic-Indic digits). */
export const OWNER_SIGNED_DATE = '٣٠/١١/٢٠٢٦';

/** ⭐ The same date written with plain digits. */
export const OWNER_SIGNED_DATE_PLAIN = '30/11/2026';

/** ⭐ The phrase that names the internal local system — the category the owner chose. */
export const INTERNAL_SYSTEM_MARK = 'نظام داخلي';

/** ⭐ The header of the column that holds the decision of the owner. */
export const OWNER_COLUMN = 'قرار المالك';

/** ⭐ The header of the column that names the alternative of a category. */
export const ALTERNATIVE_COLUMN = 'البديل';

/**
 * ⭐ What a price is written with.
 *
 * ⭐⭐⭐ WHY THE DOLLAR SIGN NEEDS A DIGIT AFTER IT: the stored value of
 * ⭐⭐⭐ the passcode is `scrypt$N$r$p$<salt>$<key>` ⇒ and a dollar
 * ⭐⭐⭐ sign alone is NOT an amount ⇒ so the sign counts only when
 * ⭐⭐⭐ a number follows it.
 */
const CURRENCY = /(?:\$[0-9])|(?:دولار|يورو)/;

/** ⭐ A date of a source (Arabic-Indic year or a plain year). */
const DATE_TOKEN = /(?:[٠-٩]{4}|(?:19|20)[0-9]{2})/;

/** ⭐ A link of a source. */
const LINK = /https?:\/\/\S+/;

/** ⭐ The word that says the price was not verified. */
const UNVERIFIED = 'غير متحقق';

// ------------------------------------------------------------ the model

/** ⭐ One thing that the guard found. */
export interface Finding {
  readonly code: string;
  readonly message: string;
  readonly line: number;
}

/** ⭐ One table of the document. */
export interface Table {
  readonly header: readonly string[];
  readonly rows: readonly TableRow[];
}

/** ⭐ One row of a table. */
export interface TableRow {
  readonly cells: readonly string[];
  readonly line: number;
}

/** ⭐ One cell that carries the mark of the signature. */
export interface SignedCell {
  readonly table: Table;
  readonly row: TableRow;
  readonly value: string;
  readonly line: number;
}

/** ⭐ The whole answer of the guard. */
export interface ShortlistReport {
  readonly document: string;
  readonly findings: readonly Finding[];
  readonly categories: number;
  readonly priceRows: number;
  readonly ownerTables: number;
  readonly signedCells: number;
  readonly signedCategory: string;
}

// ------------------------------------------------------------ the helpers

/** ⭐ Strips the decoration of a cell so that two writings compare equal. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[⭐*`~«»()\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** ⭐ Splits a table row into its cells (the pipes of the borders are dropped). */
export function splitRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
  const body = inner.endsWith('|') ? inner.slice(0, -1) : inner;
  return body.split('|').map((cell) => cell.trim());
}

/** ⭐ Is the line a separator of a table (the dashes under the header)? */
export function isSeparatorRow(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
}

/** ⭐ Flattens the text of a source so that a phrase is not broken by a line. */
export function flattenSource(text: string): string {
  return text
    .replace(/\/\*+/g, ' ')
    .replace(/\*\//g, ' ')
    .replace(/^\s*\/\/\s?/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** ⭐ Reads every table of a markdown text. */
export function parseTables(text: string): Table[] {
  const lines = text.split('\n');
  const tables: Table[] = [];
  let current: { header: string[]; rows: TableRow[] } | null = null;
  const flush = (): void => {
    if (current !== null && current.rows.length > 0) {
      tables.push({ header: current.header, rows: current.rows });
    }
    current = null;
  };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line.startsWith('|')) {
      flush();
      return;
    }
    const cells = splitRow(line);
    if (current === null) {
      current = { header: cells, rows: [] };
      return;
    }
    if (isSeparatorRow(cells)) return;
    current.rows.push({ cells, line: index + 1 });
  });
  flush();
  return tables;
}

/** ⭐ The index of the column whose header carries the phrase. */
export function columnIndex(header: readonly string[], phrase: string): number {
  const wanted = normalizeArabic(phrase);
  return header.findIndex((cell) => normalizeArabic(cell).includes(wanted));
}

/** ⭐ The cell of a row at an index (an empty string when the index is out). */
export function cellAt(row: TableRow, index: number): string {
  return index < 0 ? '' : (row.cells[index] ?? '');
}

/** ⭐ The line of the text that carries the phrase (0 when there is none). */
export function lineOf(text: string, phrase: string): number {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => line.includes(phrase));
  return index < 0 ? 0 : index + 1;
}

/** ⭐ The rows of the text that carry the phrase. */
export function linesWith(text: string, phrase: string): number[] {
  const out: number[] = [];
  text.split('\n').forEach((line, index) => {
    if (line.includes(phrase)) out.push(index + 1);
  });
  return out;
}

/** ⭐ Removes the links of a text so that a date is not read out of a link. */
export function withoutLinks(text: string): string {
  return text.replace(/https?:\/\/\S+/g, ' ');
}

// ------------------------------------------------------------ the first check

/**
 * ⭐⭐⭐ THE THREE ALTERNATIVES — they are read from the repository itself
 * ⭐⭐⭐ (the table of §٣-أ of the requirements) ⇒ and never written by
 * ⭐⭐⭐ hand here ⇒ so the shortlist cannot drift away from `D-4`.
 */
export function extractRepoAlternatives(requirementsText: string): string[] {
  const tables = parseTables(requirementsText);
  for (const table of tables) {
    const alternatives = columnIndex(table.header, ALTERNATIVE_COLUMN);
    const decision = columnIndex(table.header, OWNER_COLUMN);
    if (alternatives < 0 || decision < 0) continue;
    const rows = table.rows.filter((row) => row.cells.length > alternatives);
    if (rows.length < 3) continue;
    return rows.slice(0, 3).map((row) => cellAt(row, alternatives));
  }
  return [];
}

/** ⭐ The pieces of one alternative (the repository writes them with `+` and `·`). */
export function piecesOf(alternative: string): string[] {
  return alternative
    .split(/[+·]/)
    .map((piece) => normalizeArabic(piece))
    .filter((piece) => piece.length > 0);
}

/** ⭐⭐⭐ Check ① — the three categories of the repository are in the shortlist. */
export function checkCategories(
  shortlistText: string,
  requirementsText: string,
): Finding[] {
  const findings: Finding[] = [];
  const alternatives = extractRepoAlternatives(requirementsText);
  if (alternatives.length !== 3) {
    findings.push({
      code: 'alternatives_not_found',
      message:
        'the three alternatives of the repository were not read from the requirements file ⇒ the check cannot pass',
      line: 0,
    });
    return findings;
  }
  const haystack = normalizeArabic(shortlistText);
  alternatives.forEach((alternative, index) => {
    const pieces = piecesOf(alternative);
    if (pieces.length === 0) {
      findings.push({
        code: 'alternative_empty',
        message: `alternative ${index + 1} of the repository is empty`,
        line: 0,
      });
      return;
    }
    pieces.forEach((piece) => {
      if (haystack.includes(piece)) return;
      findings.push({
        code: 'category_missing',
        message: `the shortlist does not name the piece "${piece}" of alternative ${index + 1}`,
        line: 0,
      });
    });
  });
  return findings;
}

// ------------------------------------------------------------ the second check

/** ⭐ The tables of the prices (the header carries the three phrases). */
export function priceTables(text: string): Table[] {
  return parseTables(text).filter((table) => {
    const cost = columnIndex(table.header, 'ما يكلّف');
    const source = columnIndex(table.header, 'المصدر');
    const date = columnIndex(table.header, 'تاريخ التحقّق');
    return cost >= 0 && source >= 0 && date >= 0;
  });
}

/** ⭐⭐⭐ Check ② — every price carries a source and a date. */
export function checkPriceLines(text: string): Finding[] {
  const findings: Finding[] = [];
  const tables = priceTables(text);
  if (tables.length === 0) {
    findings.push({
      code: 'price_tables_missing',
      message: 'no table of prices was found (the header carries "ما يكلّف" and "المصدر" and "تاريخ التحقّق")',
      line: 0,
    });
  }
  for (const table of tables) {
    const cost = columnIndex(table.header, 'ما يكلّف');
    const source = columnIndex(table.header, 'المصدر');
    const date = columnIndex(table.header, 'تاريخ التحقّق');
    const note = table.header.length - 1;
    for (const row of table.rows) {
      const costCell = cellAt(row, cost);
      const sourceCell = cellAt(row, source);
      const dateCell = cellAt(row, date);
      if (costCell.trim() === '') {
        findings.push({
          code: 'price_empty',
          message: 'a row of the prices carries no price at all',
          line: row.line,
        });
        continue;
      }
      if (costCell.includes(UNVERIFIED)) {
        if (cellAt(row, note).trim() === '') {
          findings.push({
            code: 'unverified_without_reason',
            message: 'a price is written as "غير متحقق" without the reason in the note',
            line: row.line,
          });
        }
        continue;
      }
      if (!CURRENCY.test(costCell)) {
        findings.push({
          code: 'price_not_readable',
          message: 'the price cell carries no amount and no "غير متحقق"',
          line: row.line,
        });
        continue;
      }
      if (!LINK.test(sourceCell)) {
        findings.push({
          code: 'price_without_source',
          message: 'a price carries no link of a source in the source column',
          line: row.line,
        });
      }
      if (!DATE_TOKEN.test(withoutLinks(dateCell))) {
        findings.push({
          code: 'price_without_date',
          message: 'a price carries no date in the date column',
          line: row.line,
        });
      }
    }
  }
  // ⭐ the net of the house rule: no amount anywhere without a link and a date.
  for (const table of parseTables(text)) {
    for (const row of table.rows) {
      const joined = row.cells.join(' | ');
      if (!CURRENCY.test(joined)) continue;
      if (!LINK.test(joined)) {
        findings.push({
          code: 'amount_without_source',
          message: 'a row carries an amount without a link of a source',
          line: row.line,
        });
      }
      if (!DATE_TOKEN.test(withoutLinks(joined))) {
        findings.push({
          code: 'amount_without_date',
          message: 'a row carries an amount without a date',
          line: row.line,
        });
      }
    }
  }
  return findings;
}

// ------------------------------------------------------------ the third check

/** ⭐ The tables that carry the column of the decision of the owner. */
export function ownerTables(text: string): Table[] {
  return parseTables(text).filter((table) => columnIndex(table.header, OWNER_COLUMN) >= 0);
}

/**
 * ⭐ The table of the three categories (§٣) — the one that names the
 * ⭐ alternative of every category beside the column of the owner.
 * ⭐ The tables are taken as they are ⇒ so the comparison of the table
 * ⭐ that carries the signature with the table of the categories is
 * ⭐ a comparison of the same objects and not of two readings.
 */
export function categoriesTableOf(tables: readonly Table[]): Table | null {
  return tables.find((table) => columnIndex(table.header, ALTERNATIVE_COLUMN) >= 0) ?? null;
}

/** ⭐ The table of the three categories (§٣) in the text. */
export function categoriesTable(text: string): Table | null {
  return categoriesTableOf(ownerTables(text));
}

/**
 * ⭐⭐⭐ The row of the category (٢) — the internal local system.
 * ⭐⭐⭐ The row is the one that names that system ⇒ so the guard does not
 * ⭐⭐⭐ trust the position alone ⇒ and if the name is gone the second
 * ⭐⭐⭐ row of the table is taken (the order of the repository).
 */
export function categoryRowOf(table: Table): TableRow | null {
  const alternative = columnIndex(table.header, ALTERNATIVE_COLUMN);
  if (alternative >= 0) {
    const internal = table.rows.filter((row) =>
      cellAt(row, alternative).includes(INTERNAL_SYSTEM_MARK),
    );
    if (internal.length === 1) return internal[0]!;
  }
  return table.rows[1] ?? null;
}

/** ⭐ Does the cell carry the mark of the signature? */
export function isSignedCell(value: string): boolean {
  return normalizeArabic(value).includes(SIGNED_MARK);
}

/** ⭐ Does the cell carry the date of the decision (Arabic-Indic or plain)? */
export function carriesTheDecisionDate(value: string): boolean {
  const squeezed = normalizeArabic(value).replace(/\s+/g, '');
  return squeezed.includes(OWNER_SIGNED_DATE) || squeezed.includes(OWNER_SIGNED_DATE_PLAIN);
}

/** ⭐ The cells that carry the mark of the signature (out of the tables of the owner). */
export function signedCellsOfTables(tables: readonly Table[]): SignedCell[] {
  const out: SignedCell[] = [];
  for (const table of tables) {
    const owner = columnIndex(table.header, OWNER_COLUMN);
    for (const row of table.rows) {
      const value = cellAt(row, owner);
      if (!isSignedCell(value)) continue;
      out.push({ table, row, value: normalizeArabic(value), line: row.line });
    }
  }
  return out;
}

/** ⭐ The cells that carry the mark of the signature (out of the text). */
export function signedCellsOf(text: string): SignedCell[] {
  return signedCellsOfTables(ownerTables(text));
}

/**
 * ⭐⭐⭐ Check ③ — the cell of the owner is signed exactly once, on the
 * ⭐⭐⭐ category (٢) (the internal local system), with the date of the
 * ⭐⭐⭐ decision ⇒ and every other cell of the column stays empty.
 */
export function checkOwnerCells(text: string): Finding[] {
  const findings: Finding[] = [];
  const tables = ownerTables(text);
  if (tables.length === 0) {
    findings.push({
      code: 'owner_column_missing',
      message: 'no table carries a column of the owner ⇒ the document cannot be signed',
      line: 0,
    });
    return findings;
  }

  const categories = categoriesTableOf(tables);

  // ⭐ every cell that is neither signed nor empty is a defect by itself.
  for (const table of tables) {
    const owner = columnIndex(table.header, OWNER_COLUMN);
    for (const row of table.rows) {
      const value = normalizeArabic(cellAt(row, owner));
      if (isSignedCell(value)) continue;
      if (OWNER_CELL_ALLOWED.includes(value)) continue;
      findings.push({
        code: 'owner_cell_filled',
        message: `the cell of the owner carries "${value}" ⇒ only the signed cell may hold a text`,
        line: row.line,
      });
    }
  }

  const signed = signedCellsOfTables(tables);

  // ⭐ ① exactly one signed cell — no signature at all is a defect too.
  if (signed.length === 0) {
    findings.push({
      code: 'owner_not_signed',
      message: 'no cell of the owner carries the mark of a signature ⇒ the owner has not decided yet',
      line: 0,
    });
    return findings;
  }
  if (signed.length > 1) {
    findings.push({
      code: 'owner_multiple_signed',
      message: `${signed.length} cells carry the mark of a signature ⇒ exactly one is expected`,
      line: signed[1]!.line,
    });
    return findings;
  }

  const the = signed[0]!;

  // ⭐ ② the signature is in the table of the three categories.
  if (categories === null || the.table !== categories) {
    findings.push({
      code: 'owner_signed_outside_categories',
      message:
        'the signature is not in the table of the three categories ⇒ the twelve rows wait for the hosting decision',
      line: the.line,
    });
    return findings;
  }

  // ⭐ ③ the signature is on the row of the category (٢).
  const category = categoryRowOf(categories);
  if (category === null || category.line !== the.row.line) {
    findings.push({
      code: 'owner_signed_wrong_category',
      message:
        'the signature is not on the row of the category (٢) (the internal local system) ⇒ the owner chose this one',
      line: the.line,
    });
    return findings;
  }

  // ⭐ ④ the signature carries the date of the decision.
  if (!carriesTheDecisionDate(the.value)) {
    findings.push({
      code: 'owner_signed_without_date',
      message: `the signed cell carries no date of the decision (${OWNER_SIGNED_DATE})`,
      line: the.line,
    });
  }

  // ⭐⭐⭐ the signed cell names the system that the owner chose.
  if (!the.value.includes(INTERNAL_SYSTEM_MARK)) {
    findings.push({
      code: 'owner_signed_not_internal',
      message: `the signed cell does not name the internal local system ("${INTERNAL_SYSTEM_MARK}")`,
      line: the.line,
    });
  }

  return findings;
}

// ------------------------------------------------------------ the fourth check

/** ⭐⭐⭐ Check ④ — the current authentication is declared experimental. */
export function checkExperimental(shortlistText: string, passwordSource: string): Finding[] {
  const findings: Finding[] = [];
  const lines = shortlistText.split('\n');
  const spoken = lines.filter((line) => line.includes(EXPERIMENTAL_PHRASE));
  if (spoken.length === 0) {
    findings.push({
      code: 'experimental_not_stated',
      message: `the shortlist does not say that the current authentication is "${EXPERIMENTAL_PHRASE}"`,
      line: 0,
    });
    return findings;
  }
  const joined = spoken.join('\n');
  if (!joined.includes(PASSWORD_FILE)) {
    findings.push({
      code: 'experimental_without_source',
      message: `the shortlist does not point at "${PASSWORD_FILE}" where the phrase is written`,
      line: lineOf(shortlistText, EXPERIMENTAL_PHRASE),
    });
  }
  const citation = joined.match(/server\/auth\/password\.ts:(\d+)(?:-(\d+))?/);
  if (citation === null) {
    findings.push({
      code: 'experimental_without_citation',
      message: `the shortlist does not cite the lines of "${PASSWORD_FILE}" that declare the phrase`,
      line: lineOf(shortlistText, EXPERIMENTAL_PHRASE),
    });
    return findings;
  }
  const start = Number(citation[1] ?? '0');
  const end = Number(citation[2] ?? citation[1] ?? '0');
  const sourceLines = passwordSource.split('\n');
  const quoted = flattenSource(sourceLines.slice(start - 1, end).join('\n')).toLowerCase();
  if (!quoted.includes(EXPERIMENTAL_MARKER)) {
    findings.push({
      code: 'experimental_not_in_source',
      message: `the lines ${start}-${end} of "${PASSWORD_FILE}" do not declare the experimental system`,
      line: lineOf(shortlistText, EXPERIMENTAL_PHRASE),
    });
  }
  if (!quoted.includes(NOT_PRODUCTION_MARKER)) {
    findings.push({
      code: 'experimental_not_production',
      message: `the lines ${start}-${end} of "${PASSWORD_FILE}" do not say that it is not a production authentication`,
      line: lineOf(shortlistText, EXPERIMENTAL_PHRASE),
    });
  }
  return findings;
}

// ------------------------------------------------------------ the run

/** ⭐⭐⭐ The whole run — the four checks over the two files. */
export function runChecks(
  shortlistText: string,
  requirementsText: string,
  passwordSource: string,
  document = DEFAULT_TARGETS[0] ?? '',
): ShortlistReport {
  const findings: Finding[] = [
    ...checkCategories(shortlistText, requirementsText),
    ...checkPriceLines(shortlistText),
    ...checkOwnerCells(shortlistText),
    ...checkExperimental(shortlistText, passwordSource),
  ];
  const tables = ownerTables(shortlistText);
  const categories = categoriesTableOf(tables);
  const alternative = categories === null ? -1 : columnIndex(categories.header, ALTERNATIVE_COLUMN);
  const signed = signedCellsOfTables(tables);
  const signedRow = signed.find((cell) => categories !== null && cell.table === categories)?.row ?? null;
  return {
    document,
    findings,
    categories: extractRepoAlternatives(requirementsText).length,
    priceRows: priceTables(shortlistText).reduce((sum, table) => sum + table.rows.length, 0),
    ownerTables: ownerTables(shortlistText).length,
    signedCells: signed.length,
    signedCategory:
      signedRow === null ? '' : normalizeArabic(cellAt(signedRow, alternative)).replace(/\s+/g, ' '),
  };
}

// ------------------------------------------------------------ the tree

/** ⭐ Does the folder hold the two files that the guard reads? */
export function holdsTheSources(root: string): boolean {
  return (
    fs.existsSync(path.join(root, REQUIREMENTS_FILE)) &&
    fs.existsSync(path.join(root, PASSWORD_FILE))
  );
}

/** ⭐ The hidden folders are skipped (a shadow of the tree is not the tree). */
export function isHidden(name: string): boolean {
  return name.startsWith('.');
}

/** ⭐⭐⭐ The root of the tree: the argument, then the environment, then the neighbours. */
export function resolveRepoRoot(explicit: string | null): string {
  if (explicit !== null) {
    const target = path.resolve(explicit);
    if (!holdsTheSources(target)) {
      throw new Error(`the folder does not hold the sources of the check: ${target}`);
    }
    return target;
  }
  const candidates: string[] = [];
  const fromEnv = process.env['WASL_TEST_REPO_ROOT'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') candidates.push(path.resolve(fromEnv));
  const here = path.dirname(new URL(import.meta.url).pathname);
  let level = path.resolve(here);
  for (let step = 0; step < 8; step += 1) {
    candidates.push(level);
    let names: string[] = [];
    try {
      names = fs.readdirSync(level);
    } catch {
      names = [];
    }
    for (const name of names) {
      if (isHidden(name)) continue;
      const child = path.join(level, name);
      try {
        if (fs.statSync(child).isDirectory()) candidates.push(child);
      } catch {
        // a folder that cannot be read is not a candidate
      }
    }
    const parent = path.dirname(level);
    if (parent === level) break;
    level = parent;
  }
  candidates.push(path.resolve(process.cwd()));
  for (const candidate of candidates) {
    if (holdsTheSources(candidate)) return candidate;
  }
  throw new Error('the tree of the repository was not found');
}

/** ⭐⭐⭐ The document: the argument, then the folder of the tool, then the tree. */
export function resolveDocument(repoRoot: string, explicit: string | null): string {
  if (explicit !== null) {
    const target = path.resolve(explicit);
    if (!fs.existsSync(target)) throw new Error(`the document could not be read: ${target}`);
    return target;
  }
  const here = path.dirname(new URL(import.meta.url).pathname);
  const candidates = [
    path.resolve(here, '..', ...(DEFAULT_TARGETS[0] ?? '').split('/')),
    path.join(repoRoot, ...(DEFAULT_TARGETS[0] ?? '').split('/')),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`the document could not be read (${candidates.join(', ')})`);
}

// ------------------------------------------------------------ the renderer

/** ⭐ The report of the run (the counts and the findings). */
export function formatReport(report: ShortlistReport): string {
  const lines: string[] = [];
  lines.push('# ⭐ حارس قائمة مختصرة الهوية (`D-4`) — WASL AI');
  lines.push('');
  lines.push(`الوثيقة: \`${report.document}\``);
  lines.push('');
  lines.push(
    `الفئات المقروءة من المستودع: **${report.categories}** · أسطر الأسعار: **${report.priceRows}** · جداول قرار المالك: **${report.ownerTables}** · الخانات الموقّعة: **${report.signedCells}** · الفئة الموقّعة: **${report.signedCategory}** · Findings: **${report.findings.length}**.`,
  );
  lines.push('');
  if (report.findings.length === 0) {
    lines.push(
      `✅ لا ملاحظة: الفئات الثلاث موجودة · وكل سعر له مصدر وتاريخ · وخانة قرار المالك موقّعة واحدة على الفئة (٢) (نظام داخلي محلّي) بتاريخ ${OWNER_SIGNED_DATE} · والتصريح التجريبي مكتوب.`,
    );
    lines.push('');
    return `${lines.join('\n')}\n`;
  }
  lines.push('| # | الكود | السطر | الملاحظة |');
  lines.push('|---:|---|---:|---|');
  report.findings.forEach((finding, index) => {
    lines.push(
      `| ${index + 1} | \`${finding.code}\` | ${finding.line} | ${finding.message.replace(/\|/g, '/')} |`,
    );
  });
  lines.push('');
  return `${lines.join('\n')}\n`;
}

/** ⭐ The old name of the renderer — kept so that the file stays a drop-in. */
export const renderReport = formatReport;

// ------------------------------------------------------------ the CLI

interface CliOptions {
  readonly root: string | null;
  readonly doc: string | null;
  readonly asJson: boolean;
}

function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  let root: string | null = null;
  let doc: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = argv[index + 1];
    if (argument === '--root') {
      if (value === undefined) return { error: 'the argument --root needs a value' };
      root = path.resolve(value);
      index += 1;
    } else if (argument === '--doc') {
      if (value === undefined) return { error: 'the argument --doc needs a value' };
      doc = path.resolve(value);
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }
  return { root, doc, asJson };
}

/** ⭐⭐⭐ The run of the tool — the exit code is the contract. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: identity-shortlist-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return SHORTLIST_EXIT_OK;
    }
    process.stderr.write(`${parsed.error}\n`);
    return SHORTLIST_EXIT_ERROR;
  }

  let repoRoot: string;
  let document: string;
  try {
    repoRoot = resolveRepoRoot(parsed.root);
    document = resolveDocument(repoRoot, parsed.doc);
  } catch (error) {
    process.stderr.write(`⛔ ${String(error)}\n`);
    return SHORTLIST_EXIT_ERROR;
  }

  let shortlistText: string;
  let requirementsText: string;
  let passwordSource: string;
  try {
    shortlistText = fs.readFileSync(document, 'utf8');
    requirementsText = fs.readFileSync(path.join(repoRoot, REQUIREMENTS_FILE), 'utf8');
    passwordSource = fs.readFileSync(path.join(repoRoot, PASSWORD_FILE), 'utf8');
  } catch (error) {
    process.stderr.write(`⛔ a file could not be read: ${String(error)}\n`);
    return SHORTLIST_EXIT_ERROR;
  }

  const report = runChecks(
    shortlistText,
    requirementsText,
    passwordSource,
    path.relative(repoRoot, document) || document,
  );
  const text = parsed.asJson
    ? `${JSON.stringify(report, null, 2)}\n`
    : formatReport(report);
  process.stdout.write(text);
  return report.findings.length > 0 ? SHORTLIST_EXIT_FINDINGS : SHORTLIST_EXIT_OK;
}

/**
 * ⭐⭐⭐ IS THIS FILE THE ONE THE COMMAND CALLED?
 * ⭐⭐⭐ The two paths are compared AFTER the real path of each one
 * ⭐⭐⭐ ⇒ the tool answers even when it is called through a link ⇒
 * ⭐⭐⭐ ⇒ (and a link is a normal way to call a tool) ⇒ ⇒ ⇒ and it
 * ⭐⭐⭐ never answers when it is only imported.
 */
export function isEntryPoint(entry: string | undefined = process.argv[1]): boolean {
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  process.exitCode = main(process.argv.slice(2));
}
