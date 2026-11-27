// ============================================================
// WASL AI — pf-31 — the checker of the on-call table
// ------------------------------------------------------------
// ⭐ WHAT THIS IS: one READ-ONLY command that answers the ONE
//   question the owner asks about the on-call table:
//     ① is the table EMPTY (no name in any row ⇒ pf-31 has not
//       started),
//     ② is it PARTIAL (some rows carry their keys and some do
//       not),
//     ③ is it COMPLETE (every row carries its three keys).
// ⭐ THE COMMAND:
//     node --experimental-strip-types tools/oncall-table-check.ts
// ⭐ THE TABLE IT READS:
//     docs/operations/ON-CALL-RUNBOOK-v2.md — the block that
//     sits between the markers `ONCALL-TABLE:BEGIN` and
//     `ONCALL-TABLE:END`.
// ⭐ THE FOUR COLUMNS (the keys the owner fills):
//     the role · the name · the backup · the call channel.
// ⛔ IT NEVER FILLS A CELL: the tool reads the table and reports
//   it ⇒ ⇒ ⇒ the three keys stay the owner's signature.
// ⛔ IT IS READ-ONLY: it reads ONE file and prints. It never
//   writes, never opens a socket, never touches a database and
//   never sends a message.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package is added.
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT:
//     0 complete · 1 partial · 2 empty · 3 the table is missing
//     or unreadable.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// ⭐ The contract of the tool
// ============================================================

/** ⭐ The state of the table — the four answers of the tool. */
export type TableState = 'complete' | 'partial' | 'empty' | 'missing';

/** ⭐ The state of ONE row of the table. */
export type RowState = 'assigned' | 'partial' | 'empty';

/** ⭐ The three keys the owner fills in every row. */
export const KEY_COLUMNS = ['name', 'backup', 'channel'] as const;
export type KeyColumn = (typeof KEY_COLUMNS)[number];

export interface TableCell {
  /** ⭐ Is the cell filled (a real value and not a placeholder)? */
  readonly filled: boolean;
  /** ⭐ The value of the cell as it reads after the decorations are stripped. */
  readonly value: string;
}

export interface TableRow {
  /** ⭐ The number of the row in the table (it starts at 1). */
  readonly index: number;
  /** ⭐ The label of the role — the first column, exactly as it reads. */
  readonly role: string;
  readonly name: TableCell;
  readonly backup: TableCell;
  readonly channel: TableCell;
  /** ⭐ How many of the three keys carry a value (0 to 3). */
  readonly keysFilled: number;
  /** ⭐ The state of the row. */
  readonly state: RowState;
}

export interface TableReport {
  /** ⭐ The state of the whole table. */
  readonly state: TableState;
  /** ⭐ The file the table was read from. */
  readonly file: string;
  /** ⭐ The four headers of the table, exactly as they read. */
  readonly headers: readonly string[];
  /** ⭐ The rows of the table. */
  readonly rows: readonly TableRow[];
  /** ⭐ The number of the rows that carry their three keys. */
  readonly assigned: number;
  /** ⭐ The number of the rows that carry some of their keys. */
  readonly partial: number;
  /** ⭐ The number of the rows that carry no key at all. */
  readonly empty: number;
  /** ⭐ The reason of the failure (null when the table was read). */
  readonly reason: string | null;
}

// ============================================================
// ⭐ The constants of the table
// ============================================================

/** ⭐ The marker that opens the block of the table. */
export const TABLE_BEGIN = 'ONCALL-TABLE:BEGIN';

/** ⭐ The marker that closes the block of the table. */
export const TABLE_END = 'ONCALL-TABLE:END';

/** ⭐ The path of the runbook that holds the table. */
export const DEFAULT_RUNBOOK = path.join('docs', 'operations', 'ON-CALL-RUNBOOK-v2.md');

/**
 * ⭐⭐⭐ The headers the table MUST carry, in this order.
 * ⭐ The second column accepts the Arabic word as well ⇒ ⭐ the
 *   owner may write it in the language of the runbook.
 */
export const EXPECTED_HEADERS: readonly (readonly string[])[] = [
  ['الدور'],
  ['Name', 'الاسم'],
  ['البديل'],
  ['قناة النداء'],
];

/**
 * ⭐⭐⭐ The placeholders — the values that mean "nobody wrote here".
 * ⭐ The empty cell of the shipped table is the em dash `—` ⇒ ⭐ and
 *   the owner may use a dash, a question mark or a word instead.
 */
export const PLACEHOLDERS: ReadonlySet<string> = new Set([
  '',
  '-',
  '--',
  '–',
  '—',
  '―',
  '?',
  '؟',
  '_',
  '*',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  'tbd',
  'todo',
  'لا شيء',
  'لا يوجد',
  'فارغ',
  'غير محدد',
  'غير معروف',
]);

// ============================================================
// ⭐ The pure part — the parsing and the decision
// ============================================================

/**
 * ⭐⭐⭐ Strip the decorations of a cell and return its plain value.
 * ⭐ The markdown emphasis, the code marks and the star of the
 *   runbook are decoration ⇒ ⭐ they are not a value.
 */
export function normalizeCell(raw: string): string {
  return raw
    .replace(/\\\|/g, '|')
    .replace(/[*_`~]/g, '')
    .replace(/⭐/g, '')
    .trim();
}

/** ⭐⭐⭐ Is the cell filled — a real value and not a placeholder? */
export function isFilled(value: string): boolean {
  return !PLACEHOLDERS.has(value.toLowerCase());
}

/** ⭐ Is the line the separator of a markdown table? */
export function isSeparatorRow(cells: readonly string[]): boolean {
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

/** ⭐⭐⭐ Split a markdown row into its cells (the escaped pipe is kept as a pipe). */
export function splitRow(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const body = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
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

/** ⭐⭐⭐ The headers of the table match the contract? */
export function headersMatch(headers: readonly string[]): boolean {
  if (headers.length !== EXPECTED_HEADERS.length) return false;
  return EXPECTED_HEADERS.every((accepted, index) =>
    accepted.includes(normalizeCell(headers[index] ?? '')),
  );
}

/** ⭐⭐⭐ The state of ONE row. */
export function rowState(keysFilled: number): RowState {
  if (keysFilled === 3) return 'assigned';
  if (keysFilled === 0) return 'empty';
  return 'partial';
}

/**
 * ⭐⭐⭐ THE DECISION — the state of the whole table.
 * ⭐ `empty` is EXACTLY the rule of the brief: no name in ANY row
 *   ⇒ ⭐ the item pf-31 stays "not started".
 * ⭐ `complete` is STRICT: every row carries its three keys.
 * ⭐ everything in between is `partial`.
 */
export function classify(rows: readonly TableRow[]): TableState {
  if (rows.length === 0) return 'missing';
  if (rows.every((row) => !row.name.filled)) return 'empty';
  if (rows.every((row) => row.state === 'assigned')) return 'complete';
  return 'partial';
}

/** ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT. */
export function exitCodeFor(state: TableState): number {
  if (state === 'complete') return 0;
  if (state === 'partial') return 1;
  if (state === 'empty') return 2;
  return 3;
}

/** ⭐⭐⭐ Parse the block of the table into its rows. */
export function parseTable(
  block: string,
): { readonly ok: true; readonly headers: readonly string[]; readonly rows: readonly TableRow[] } | {
  readonly ok: false;
  readonly reason: string;
} {
  const tableLines = block.split(/\r?\n/).filter((line) => line.trim().startsWith('|'));
  if (tableLines.length === 0) {
    return { ok: false, reason: 'the block holds no markdown table' };
  }
  const headers = splitRow(tableLines[0]!);
  if (!headersMatch(headers)) {
    return { ok: false, reason: `the headers are not the four keys (${headers.join(' · ')})` };
  }
  if (tableLines.length < 2 || !isSeparatorRow(splitRow(tableLines[1]!))) {
    return { ok: false, reason: 'the table has no separator row' };
  }
  const rows: TableRow[] = [];
  for (let index = 2; index < tableLines.length; index += 1) {
    const cells = splitRow(tableLines[index]!);
    if (cells.length !== headers.length) {
      return { ok: false, reason: `row ${index + 1} holds ${cells.length} cells and not ${headers.length}` };
    }
    const values = cells.map(normalizeCell);
    if (values.every((value) => value === '')) continue;
    const name: TableCell = { filled: isFilled(values[1] ?? ''), value: values[1] ?? '' };
    const backup: TableCell = { filled: isFilled(values[2] ?? ''), value: values[2] ?? '' };
    const channel: TableCell = { filled: isFilled(values[3] ?? ''), value: values[3] ?? '' };
    const keysFilled = [name, backup, channel].filter((cell) => cell.filled).length;
    rows.push({
      index: rows.length + 1,
      role: values[0] ?? '',
      name,
      backup,
      channel,
      keysFilled,
      state: rowState(keysFilled),
    });
  }
  if (rows.length === 0) {
    return { ok: false, reason: 'the table holds no row to fill' };
  }
  return { ok: true, headers, rows };
}

/** ⭐⭐⭐ Read the table of a file and report on it. */
export function readReport(file: string): TableReport {
  let markdown: string;
  try {
    markdown = fs.readFileSync(file, 'utf8');
  } catch (error) {
    const reason = String((error as NodeJS.ErrnoException)?.code ?? error);
    return {
      state: 'missing',
      file,
      headers: [],
      rows: [],
      assigned: 0,
      partial: 0,
      empty: 0,
      reason: `the file cannot be read (${reason})`,
    };
  }
  const block = extractBlock(markdown);
  if (block === null) {
    return {
      state: 'missing',
      file,
      headers: [],
      rows: [],
      assigned: 0,
      partial: 0,
      empty: 0,
      reason: `the table has no block between the markers ${TABLE_BEGIN} and ${TABLE_END}`,
    };
  }
  const parsed = parseTable(block);
  if (!parsed.ok) {
    return {
      state: 'missing',
      file,
      headers: [],
      rows: [],
      assigned: 0,
      partial: 0,
      empty: 0,
      reason: parsed.reason,
    };
  }
  const state = classify(parsed.rows);
  return {
    state,
    file,
    headers: parsed.headers,
    rows: parsed.rows,
    assigned: parsed.rows.filter((row) => row.state === 'assigned').length,
    partial: parsed.rows.filter((row) => row.state === 'partial').length,
    empty: parsed.rows.filter((row) => row.state === 'empty').length,
    reason: null,
  };
}

// ============================================================
// ⭐ The rendering — the lines the owner reads
// ============================================================

const ROW_SYMBOL: Readonly<Record<RowState, string>> = {
  assigned: '✅',
  partial: '⚠️',
  empty: '☐',
};

const STATE_LINE: Readonly<Record<TableState, string>> = {
  complete: 'every row carries its three keys',
  partial: 'some rows are still missing a key',
  empty: 'no row carries a name ⇒ pf-31 stays "not started"',
  missing: 'the table is not readable',
};

/** ⭐ The value of a cell as it reads (the empty cell says so). */
export function cellText(cell: TableCell): string {
  return cell.filled ? cell.value : '(empty)';
}

/** ⭐⭐⭐ The report as the lines of the terminal. */
export function renderReport(report: TableReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the on-call table of the runbook (read-only)');
  lines.push('');
  lines.push(`  the table: ${report.file}`);
  lines.push(`  the state: ${report.state} — ${STATE_LINE[report.state]}`);
  if (report.reason !== null) lines.push(`  the reason: ${report.reason}`);
  lines.push(
    `  the rows: ${report.rows.length} — ${report.assigned} assigned · ${report.partial} partial · ${report.empty} empty`,
  );
  lines.push('');
  for (const row of report.rows) {
    lines.push(
      `  ${ROW_SYMBOL[row.state]} row ${row.index} — name: ${cellText(row.name)} · backup: ${cellText(row.backup)} · channel: ${cellText(row.channel)}`,
    );
    if (row.role !== '') lines.push(`      ${row.role}`);
  }
  if (report.state === 'missing') {
    lines.push('');
    lines.push(
      `  fix: the table lives in ${DEFAULT_RUNBOOK} between the markers ${TABLE_BEGIN} and ${TABLE_END} — with the four keys: الدور · Name · البديل · قناة النداء`,
    );
  } else if (report.state === 'partial') {
    lines.push('');
    lines.push(
      '  fix: the owner fills the three keys of every row — the name, the backup and the call channel',
    );
  } else if (report.state === 'empty') {
    lines.push('');
    lines.push(
      '  fix: the owner writes the name, the backup and the call channel in every row — the choice of the channel is a decision of the owner',
    );
  }
  lines.push('');
  return lines.join('\n');
}

// ============================================================
// ⭐ The command line
// ============================================================

const USAGE = [
  'usage: node --experimental-strip-types tools/oncall-table-check.ts [--json] [--file <path>] [--repo <path>]',
  '',
  '  --json      print the report as JSON (for a script that reads it)',
  '  --file      the file that holds the table (default: <repo>/docs/operations/ON-CALL-RUNBOOK-v2.md)',
  '  --repo      the root of the repository (default: the parent of tools/)',
  '',
  '⛔ the command is READ-ONLY: it reads one file and prints.',
  '⛔ the exit code is 0 complete · 1 partial · 2 empty · 3 the table is missing or unreadable.',
].join('\n');

export async function main(argv: readonly string[]): Promise<number> {
  let repoRoot = path.resolve(import.meta.dirname, '..');
  let file: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
    } else if (argument === '--file') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('oncall_check_file_missing: --file needs a path\n');
        return 3;
      }
      file = path.resolve(value);
      index += 1;
    } else if (argument === '--repo') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('oncall_check_repo_missing: --repo needs a path\n');
        return 3;
      }
      repoRoot = path.resolve(value);
      index += 1;
    } else if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    } else {
      process.stderr.write(`oncall_check_unknown_argument: ${argument}\n${USAGE}\n`);
      return 3;
    }
  }

  const target = file ?? path.join(repoRoot, DEFAULT_RUNBOOK);
  const report = readReport(target);
  const code = exitCodeFor(report.state);
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ...report, exit_code: code }, null, 2)}\n`);
  } else {
    process.stdout.write(renderReport(report));
  }
  return code;
}

/**
 * ⭐⭐⭐ Is this file the one the command ran?
 * ⭐⭐⭐ The comparison goes through the REAL path of both sides ⇒
 *   ⭐⭐⭐ so the tool answers even when it is called by a link or
 *   ⭐⭐⭐ by any other path that points at the same file ⇒ ⭐⭐⭐ and
 *   ⭐⭐⭐ it never answers when it is only imported.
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
      process.exitCode = 3;
    },
  );
}
