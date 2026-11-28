#!/usr/bin/env node
// ============================================================
// WASL AI — wave 10 (w10-3) — the shape of the on-call table
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It reads the on-call table of the runbook — the block between the
//   markers ONCALL-TABLE:BEGIN and ONCALL-TABLE:END — and it judges
//   ONE thing: the SHAPE of that table.
//   The shape is: the four columns in their order · the three roles
//   in their order · a period in every row · a link that resolves.
// ⭐⭐⭐ WHAT IT NEVER JUDGES
//   The names. The tool never asks whether the owner wrote the name,
//   the backup or the channel ⇒
//   it exits 0 on a table whose keys are empty ⇒
//   and it exits 0 on a table whose keys are filled ⇒
//   so the question of the names stays with the owner.
// ⭐⭐⭐ THE TWO COPIES OF THE TABLE
//   The live table lives in `docs/operations/ON-CALL-RUNBOOK-v2.md`.
//   The explained copy lives in `docs/wave7/oncall/ONCALL-TABLE.md`.
//   The tool compares their SHAPE and never their keys ⇒ so the owner
//   may fill the names without breaking this guard.
// ⭐⭐⭐ THE SIBLING IS NOT TOUCHED
//   `tools/oncall-table-check.ts` keeps its own contract (0 · 1 · 2 ·
//   3) and its own question ⇒ this tool does not replace it and it
//   does not change a single byte of it.
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the shape is correct · 1 = the shape is broken and the
//   defects are printed · 2 = a bad call (the arguments or the files
//   are wrong and nothing was read).
// ⭐ رمز الخروج 1 — الحارس وجد عيباً واحداً في شكل جدول المناوبة
// ⛔ IT NEVER WRITES: it reads two files and it prints.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package is added.
// ⛔ NO DATABASE AND NO SERVER AND NO NETWORK.
// ⭐ usage: oncall-table-shape-check [--root <dir>] [--file <path>]
//          [--copy <path>] [--json]
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// ⭐ The contract of the shape
// ============================================================

/** ⭐ The marker that opens the block of the table. */
export const TABLE_BEGIN = 'ONCALL-TABLE:BEGIN';

/** ⭐ The marker that closes the block of the table. */
export const TABLE_END = 'ONCALL-TABLE:END';

/** ⭐ The live table: the runbook that moves the table. */
export const DEFAULT_RUNBOOK = path.join('docs', 'operations', 'ON-CALL-RUNBOOK-v2.md');

/** ⭐ The explained copy of the same table. */
export const DEFAULT_EXPLAIN = path.join('docs', 'wave7', 'oncall', 'ONCALL-TABLE.md');

/**
 * ⭐⭐⭐ The four columns of the table, in their order.
 * ⭐ The second column accepts the Arabic word as well ⇒ the owner
 *   may write the header in the language of the runbook.
 */
export const EXPECTED_HEADERS: readonly (readonly string[])[] = [
  ['الدور'],
  ['Name', 'الاسم'],
  ['البديل'],
  ['قناة النداء'],
];

/** ⭐⭐⭐ One documented role of the table. */
export interface DocumentedRole {
  /** ⭐ The key of the role (a stable name, not a person). */
  readonly key: string;
  /** ⭐ The label of the role — the first half of the first cell. */
  readonly label: string;
  /** ⭐ The period of the role — the second half of the first cell. */
  readonly period: string;
}

/**
 * ⭐⭐⭐ The three roles of the table, in their documented order.
 * ⭐ The period of a row is written in the same cell as its role ⇒
 *   the guard can tell a row that states WHEN it runs from a row
 *   that states nothing about it.
 */
export const DOCUMENTED_ROLES: readonly DocumentedRole[] = [
  { key: 'base', label: 'المناوبة الأساسية', period: 'من ٨ مساءً إلى ٨ صباحاً' },
  { key: 'night', label: 'الفترة الليلية', period: 'بعد منتصف الليل' },
  { key: 'weekend', label: 'نهاية الأسبوع', period: 'من ٨ مساءً الخميس إلى ٨ مساءً الجمعة' },
];

/**
 * ⭐⭐⭐ The words that state a time of the day.
 * ⭐ They are the words of the shipped table ⇒ a period that holds
 *   none of them and no digit states no time at all.
 */
export const PERIOD_MARKERS: readonly string[] = [
  'منتصف الليل',
  'الفجر',
  'صباحاً',
  'ظهراً',
  'مساءً',
  'ليلاً',
  'بعد الظهر',
  'قبل الفجر',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

/** ⭐ The digit of the table — the Arabic-Indic one and the Latin one. */
const DIGIT = /[0-9٠-٩۰-۹]/;

// ============================================================
// ⭐ The model of the report
// ============================================================

/** ⭐⭐⭐ The rules of the shape — the eight defects it can find. */
export type DefectRule =
  | 'block'
  | 'columns'
  | 'separator'
  | 'cells'
  | 'rows'
  | 'order'
  | 'period'
  | 'link'
  | 'drift';

/** ⭐⭐⭐ One defect of the shape. */
export interface Defect {
  /** ⭐ The rule that the table broke. */
  readonly rule: DefectRule;
  /** ⭐ The place of the defect (the file, and the row when there is one). */
  readonly where: string;
  /** ⭐ The sentence that says what is wrong. */
  readonly detail: string;
}

/** ⭐⭐⭐ One row of the table, read as a shape. */
export interface ShapeRow {
  /** ⭐ The number of the row inside the table (the data rows count from 1). */
  readonly index: number;
  /** ⭐ The whole first cell, as it reads. */
  readonly role: string;
  /** ⭐ The label of the role — the part before the separator. */
  readonly label: string;
  /** ⭐ The period of the row — the part after the separator. */
  readonly period: string;
  /** ⭐ The four cells of the row, with the decorations stripped. */
  readonly cells: readonly string[];
}

/** ⭐⭐⭐ The shape of one table, with the defects it holds. */
export interface TableShape {
  /** ⭐ The file the table was read from. */
  readonly file: string;
  /** ⭐ The four headers of the table, exactly as they read. */
  readonly headers: readonly string[];
  /** ⭐ The rows of the table. */
  readonly rows: readonly ShapeRow[];
  /** ⭐ The defects of the shape. */
  readonly defects: readonly Defect[];
}

// ============================================================
// ⭐ The pure part — the reading of the table
// ============================================================

/**
 * ⭐⭐⭐ Strip the decorations of a cell and return its plain value.
 * ⭐ The star of the runbook, the emphasis and the code marks are
 *   decoration ⇒ they are not a value.
 */
export function normalizeCell(raw: string): string {
  return raw
    .replace(/\\\|/g, '|')
    .replace(/[*_`~]/g, '')
    .replace(/⭐/g, '')
    .trim();
}

/** ⭐⭐⭐ Split a markdown row into its cells (the escaped pipe stays a pipe). */
export function splitRow(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const body = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

/** ⭐ Is the line the separator of a markdown table? */
export function isSeparatorRow(cells: readonly string[]): boolean {
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

/** ⭐ The block of the markdown that holds the table (null when it is absent). */
export function extractBlock(markdown: string): string | null {
  const lines = markdown.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.includes(TABLE_BEGIN));
  if (begin < 0) return null;
  const end = lines.findIndex((line, index) => index > begin && line.includes(TABLE_END));
  if (end < 0) return null;
  return lines.slice(begin + 1, end).join('\n');
}

/** ⭐⭐⭐ The headers of the table are the four keys, in their order? */
export function headersMatch(headers: readonly string[]): boolean {
  if (headers.length !== EXPECTED_HEADERS.length) return false;
  return EXPECTED_HEADERS.every((accepted, index) =>
    accepted.includes(normalizeCell(headers[index] ?? '')),
  );
}

/**
 * ⭐⭐⭐ The role cell of a row holds a label and a period.
 * ⭐ The separator is the dash or the colon ⇒ and what follows it is
 *   the period of the row ⇒ and a cell without a separator holds no
 *   period at all.
 */
export function splitRole(role: string): { readonly label: string; readonly period: string } {
  const dash = /^([^—–]*?)\s*[—–]\s*(.*)$/.exec(role);
  if (dash !== null) {
    return { label: (dash[1] ?? '').trim(), period: (dash[2] ?? '').trim() };
  }
  const colon = /^([^:]*?)\s*:\s*(.*)$/.exec(role);
  if (colon !== null) {
    return { label: (colon[1] ?? '').trim(), period: (colon[2] ?? '').trim() };
  }
  return { label: role.trim(), period: '' };
}

/** ⭐⭐⭐ Does the period state a time (a digit or one of the words)? */
export function carriesTime(period: string): boolean {
  if (DIGIT.test(period)) return true;
  return PERIOD_MARKERS.some((marker) => period.includes(marker));
}

/** ⭐⭐⭐ One link of a cell. */
export interface CellLink {
  readonly text: string;
  readonly target: string;
}

/** ⭐⭐⭐ The links of a cell (the markdown ones). */
export function linksOf(text: string): CellLink[] {
  const found: CellLink[] = [];
  for (const match of text.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)) {
    found.push({ text: match[1] ?? '', target: match[2] ?? '' });
  }
  return found;
}

/** ⭐⭐⭐ The slugs of the headings of a markdown file. */
export function slugsOf(markdown: string): Set<string> {
  const slugs = new Set<string>();
  for (const match of markdown.matchAll(/^#{1,6}\s+(.*)$/gm)) {
    const slug = (match[1] ?? '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-');
    if (slug !== '') slugs.add(slug);
  }
  return slugs;
}

/**
 * ⭐⭐⭐ Does the anchor exist in the file?
 * ⭐ It exists when a heading of the file carries it as its slug ⇒
 *   or when the text of the anchor is written in the file ⇒ so the
 *   anchor of a section (`§9-1`) is found as well.
 */
export function anchorExists(markdown: string, anchor: string): boolean {
  const wanted = anchor.trim().replace(/^#/, '').toLowerCase();
  if (wanted === '') return false;
  if (slugsOf(markdown).has(wanted)) return true;
  if (wanted.length >= 2 && markdown.toLowerCase().includes(wanted)) return true;
  return false;
}

/**
 * ⭐⭐⭐ Does the target of a link resolve?
 * ⭐ A relative path is resolved against the folder of the file ⇒ the
 *   way the markdown resolves it ⇒ and the file must exist.
 * ⭐ An address must carry its host ⇒ and a mail must carry its
 *   domain ⇒ and an anchor must exist in the same file.
 */
export function linkResolves(target: string, file: string, markdown: string): boolean {
  const trimmed = target.trim();
  if (trimmed === '') return false;
  if (trimmed.startsWith('#')) return anchorExists(markdown, trimmed);
  if (/^https?:\/\//i.test(trimmed)) return /^https?:\/\/[^\s/]+/i.test(trimmed);
  if (/^mailto:/i.test(trimmed)) return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  const [rawPath = '', fragment] = trimmed.split('#');
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return false;
  }
  const resolved = path.resolve(path.dirname(file), decoded);
  if (!fs.existsSync(resolved)) return false;
  if (fragment !== undefined && fragment !== '') return anchorExists(markdown, fragment);
  return true;
}

// ============================================================
// ⭐⭐⭐ The shape of one table
// ============================================================

/**
 * ⭐⭐⭐ Read the table of a file and judge its shape.
 * ⭐ The keys are NEVER judged: the cells of the name, of the backup
 *   and of the channel are read as they are and they are counted ⇒
 *   and nothing else is asked of them.
 */
export function shapeOf(file: string, markdown: string): TableShape {
  const defects: Defect[] = [];
  const block = extractBlock(markdown);
  if (block === null) {
    defects.push({
      rule: 'block',
      where: file,
      detail: `the file holds no block between the markers ${TABLE_BEGIN} and ${TABLE_END}`,
    });
    return { file, headers: [], rows: [], defects };
  }
  const tableLines = block.split(/\r?\n/).filter((line) => line.trim().startsWith('|'));
  if (tableLines.length === 0) {
    defects.push({ rule: 'block', where: file, detail: 'the block holds no markdown table' });
    return { file, headers: [], rows: [], defects };
  }
  const headers = splitRow(tableLines[0] ?? '').map(normalizeCell);
  if (headers.length !== EXPECTED_HEADERS.length) {
    defects.push({
      rule: 'columns',
      where: file,
      detail: `the table holds ${headers.length} columns and not ${EXPECTED_HEADERS.length}`,
    });
  } else {
    headers.forEach((header, index) => {
      const accepted = EXPECTED_HEADERS[index] ?? [];
      if (!accepted.includes(header)) {
        defects.push({
          rule: 'columns',
          where: file,
          detail: `the column ${index + 1} is "${header}" and not "${accepted.join(' / ')}"`,
        });
      }
    });
  }
  if (tableLines.length < 2 || !isSeparatorRow(splitRow(tableLines[1] ?? ''))) {
    defects.push({
      rule: 'separator',
      where: file,
      detail: 'the table has no separator row under its headers',
    });
  }
  const rows: ShapeRow[] = [];
  for (let index = 2; index < tableLines.length; index += 1) {
    const cells = splitRow(tableLines[index] ?? '');
    const number = rows.length + 1;
    if (cells.length !== headers.length) {
      defects.push({
        rule: 'cells',
        where: `${file} · row ${number}`,
        detail: `the row holds ${cells.length} cells and not ${headers.length}`,
      });
      continue;
    }
    const values = cells.map(normalizeCell);
    if (values.every((value) => value === '')) continue;
    const role = values[0] ?? '';
    const { label, period } = splitRole(role);
    rows.push({ index: number, role, label, period, cells: values });
  }
  if (rows.length === 0) {
    defects.push({ rule: 'rows', where: file, detail: 'the table holds no row' });
    return { file, headers, rows, defects };
  }
  defects.push(...roleDefects(file, rows));
  defects.push(...periodDefects(file, rows));
  defects.push(...linkDefects(file, markdown, headers, rows));
  return { file, headers, rows, defects };
}

/** ⭐⭐⭐ The defects of the roles: the three documented ones, in their order. */
export function roleDefects(file: string, rows: readonly ShapeRow[]): Defect[] {
  const defects: Defect[] = [];
  const labels = rows.map((row) => row.label);
  for (const documented of DOCUMENTED_ROLES) {
    const count = labels.filter((label) => label === documented.label).length;
    if (count === 0) {
      defects.push({
        rule: 'rows',
        where: file,
        detail: `the role "${documented.label}" is missing`,
      });
    } else if (count > 1) {
      defects.push({
        rule: 'rows',
        where: file,
        detail: `the role "${documented.label}" appears ${count} times`,
      });
    }
  }
  for (const row of rows) {
    const known = DOCUMENTED_ROLES.some((documented) => documented.label === row.label);
    if (!known) {
      defects.push({
        rule: 'rows',
        where: `${file} · row ${row.index}`,
        detail: `the role "${row.label}" is not one of the three documented roles`,
      });
    }
  }
  const sameSet =
    rows.length === DOCUMENTED_ROLES.length &&
    DOCUMENTED_ROLES.every(
      (documented) => labels.filter((label) => label === documented.label).length === 1,
    );
  const sameOrder = DOCUMENTED_ROLES.every(
    (documented, index) => labels[index] === documented.label,
  );
  if (sameSet && !sameOrder) {
    defects.push({
      rule: 'order',
      where: file,
      detail: `the rows are not in their documented order (${labels.join(' · ')})`,
    });
  }
  return defects;
}

/** ⭐⭐⭐ The defects of the periods: every row states when it runs. */
export function periodDefects(file: string, rows: readonly ShapeRow[]): Defect[] {
  const defects: Defect[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.period === '') {
      defects.push({
        rule: 'period',
        where: `${file} · row ${row.index}`,
        detail: 'the row carries no period',
      });
      continue;
    }
    if (!carriesTime(row.period)) {
      defects.push({
        rule: 'period',
        where: `${file} · row ${row.index}`,
        detail: `the period "${row.period}" states no time`,
      });
      continue;
    }
    if (seen.has(row.period)) {
      defects.push({
        rule: 'period',
        where: `${file} · row ${row.index}`,
        detail: `the period "${row.period}" is the period of another row`,
      });
    }
    seen.add(row.period);
  }
  return defects;
}

/** ⭐⭐⭐ The defects of the links: every link of the table resolves. */
export function linkDefects(
  file: string,
  markdown: string,
  headers: readonly string[],
  rows: readonly ShapeRow[],
): Defect[] {
  const defects: Defect[] = [];
  const report = (where: string, target: string): void => {
    defects.push({ rule: 'link', where, detail: `the link "${target}" does not resolve` });
  };
  for (const link of linksOf(headers.join(' '))) {
    if (!linkResolves(link.target, file, markdown)) report(`${file} · the headers`, link.target);
  }
  for (const row of rows) {
    for (const cell of row.cells) {
      for (const link of linksOf(cell)) {
        if (!linkResolves(link.target, file, markdown)) {
          report(`${file} · row ${row.index}`, link.target);
        }
      }
    }
  }
  return defects;
}

/**
 * ⭐⭐⭐ The two copies of the table must agree on their shape.
 * ⭐ The keys are NOT compared ⇒ so the owner may fill the live table
 *   and the explained copy keeps its dashes ⇒ and the guard stays green.
 */
export function compareShapes(live: TableShape, explained: TableShape): Defect[] {
  const defects: Defect[] = [];
  if (live.headers.join(' · ') !== explained.headers.join(' · ')) {
    defects.push({
      rule: 'drift',
      where: explained.file,
      detail: 'the explained copy carries other headers than the live table',
    });
  }
  const shapeOf_ = (shape: TableShape): string =>
    shape.rows.map((row) => `${row.label} — ${row.period}`).join(' ~ ');
  if (shapeOf_(live) !== shapeOf_(explained)) {
    defects.push({
      rule: 'drift',
      where: explained.file,
      detail: 'the explained copy does not carry the same roles and periods as the live table',
    });
  }
  return defects;
}

// ============================================================
// ⭐ The rendering — the lines the owner reads
// ============================================================

/** ⭐ The rules of the shape and their name, in the order of the report. */
const RULE_ORDER: readonly DefectRule[] = [
  'block',
  'columns',
  'separator',
  'cells',
  'rows',
  'order',
  'period',
  'link',
  'drift',
];

/** ⭐ The lines of the report (the human reading). */
export function renderReport(
  live: TableShape,
  explained: TableShape,
  defects: readonly Defect[],
): string {
  const lines: string[] = [];
  lines.push('WASL AI — the shape of the on-call table (read-only)');
  lines.push('');
  lines.push(`  the table: ${live.file}`);
  lines.push(`  the copy: ${explained.file}`);
  lines.push(
    `  the shape: ${defects.length === 0 ? 'correct' : 'broken'} — ${live.headers.length} columns · ${live.rows.length} rows`,
  );
  lines.push('');
  if (defects.length === 0) {
    lines.push('  ✔ the four columns are the four keys, in their order');
    lines.push('  ✔ the three rows are the three documented roles, in their order');
    lines.push('  ✔ every row carries its period');
    lines.push('  ✔ every link of the table resolves');
    lines.push('  ✔ the two copies of the table agree on their shape');
    lines.push('');
    lines.push('  the names are NOT judged: the sibling tools/oncall-table-check.ts owns that question');
  } else {
    lines.push(`  ⛔ the shape is broken — ${defects.length} defects`);
    lines.push('');
    const ordered = [...defects].sort(
      (left, right) => RULE_ORDER.indexOf(left.rule) - RULE_ORDER.indexOf(right.rule),
    );
    ordered.forEach((defect, index) => {
      lines.push(`  ${index + 1}. [${defect.rule}] ${defect.where}`);
      lines.push(`     ${defect.detail}`);
    });
    lines.push('');
    lines.push('  fix: the shape is documented in docs/wave10/operations/ONCALL-SHAPE.md');
  }
  lines.push('');
  return lines.join('\n');
}

// ============================================================
// ⭐ The command line
// ============================================================

const USAGE = [
  'usage: node --experimental-strip-types tools/oncall-table-shape-check.ts [--json] [--root <dir>] [--file <path>] [--copy <path>]',
  '',
  '  --json      print the report as JSON (for a script that reads it)',
  '  --root      the root of the repository (default: the parent of tools/)',
  '  --file      the file that holds the live table (default: <root>/docs/operations/ON-CALL-RUNBOOK-v2.md)',
  '  --copy      the file that holds the explained copy (default: <root>/docs/wave7/oncall/ONCALL-TABLE.md)',
  '',
  '⛔ the command is READ-ONLY: it reads two files and it prints.',
  '⛔ the exit code is 0 the shape is correct · 1 the shape is broken · 2 a bad call.',
].join('\n');

/** ⭐ Read a file (null when it cannot be read). */
function readOrNull(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** ⭐⭐⭐ The command of the tool. */
export async function main(argv: readonly string[]): Promise<number> {
  let root = path.resolve(import.meta.dirname, '..');
  let file: string | null = null;
  let copy: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
    } else if (argument === '--file' || argument === '--copy') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write(`oncall_shape_missing_argument: ${argument} needs a path\n`);
        return 2;
      }
      if (argument === '--file') file = path.resolve(value);
      else copy = path.resolve(value);
      index += 1;
    } else if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('oncall_shape_missing_argument: --root needs a path\n');
        return 2;
      }
      root = path.resolve(value);
      index += 1;
    } else if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    } else {
      process.stderr.write(`oncall_shape_unknown_argument: ${argument}\n${USAGE}\n`);
      return 2;
    }
  }
  const liveFile = file ?? path.join(root, DEFAULT_RUNBOOK);
  const copyFile = copy ?? path.join(root, DEFAULT_EXPLAIN);
  const liveMarkdown = readOrNull(liveFile);
  if (liveMarkdown === null) {
    process.stderr.write(`oncall_shape_unreadable: ${liveFile}\n`);
    return 2;
  }
  const explainedMarkdown = readOrNull(copyFile);
  if (explainedMarkdown === null) {
    process.stderr.write(`oncall_shape_unreadable: ${copyFile}\n`);
    return 2;
  }
  const live = shapeOf(liveFile, liveMarkdown);
  const explained = shapeOf(copyFile, explainedMarkdown);
  const defects: Defect[] = [...live.defects, ...explained.defects];
  const readable = (shape: TableShape): boolean =>
    !shape.defects.some((defect) =>
      ['block', 'columns', 'separator'].includes(defect.rule),
    );
  if (readable(live) && readable(explained)) {
    defects.push(...compareShapes(live, explained));
  }
  if (asJson) {
    process.stdout.write(
      `${JSON.stringify(
        {
          file: liveFile,
          copy: copyFile,
          headers: live.headers,
          rows: live.rows.map((row) => ({
            index: row.index,
            label: row.label,
            period: row.period,
          })),
          defects,
          exit_code: defects.length === 0 ? 0 : 1,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(renderReport(live, explained, defects));
  }
  return defects.length === 0 ? 0 : 1;
}

/**
 * ⭐⭐⭐ Is this file the one the command ran?
 * ⭐ The comparison goes through the REAL path of both sides ⇒ so the
 *   tool answers even when it is called by a link ⇒ and it never
 *   answers when it is only imported.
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
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`the check failed: ${String((error as Error)?.message ?? error)}\n`);
      process.exitCode = 2;
    },
  );
}
