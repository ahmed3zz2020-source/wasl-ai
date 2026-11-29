// ============================================================
// WASL AI — wave 11 — the guard of the cost ceiling worksheet
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES:
//   ① it reads the worksheet of the cost ceiling and it proves
//     that EVERY item of the template of the costs is there with
//     its own label, its own category, its own unit and its own
//     quantity, and that no item of its own was added,
//   ② it proves that EVERY cell that the owner signs is still
//     empty (the ceiling, the three names of the on-call, the
//     channel, the two recovery values and the cell of every
//     item of the costs),
//   ③ it proves that EVERY price carries a source and a date,
//   ④ it proves that NO number sits in a value cell without a
//     source in its own row,
//   ⑤ it proves that the two recovery numbers ARE the numbers of
//     the proposal file and not numbers of the author,
//   ⑥ it proves that the four alert channels ARE the options of
//     the monitoring file,
//   ⑦ it proves that the on-call table of the runbook is only
//     REFERENCED and never copied into the worksheet.
// ⭐ THE COMMAND:
//     node --experimental-strip-types tools/cost-ceiling-worksheet-check.ts
// ⭐ THE FILE IT JUDGES:
//     docs/ops-pilot-package/cost-ceiling-worksheet.md
// ⭐ THE OTHER FILES IT READS (the sources of the truth):
//     docs/ops-pilot-package/cost-config.example.json — the
//     template of the items ·
//     docs/ops-pilot-package/rpo-rto-proposal.md — the two
//     recovery values ·
//     docs/ops-pilot-package/monitoring-design.md — the four
//     alert channels ·
//     docs/operations/ON-CALL-RUNBOOK-v2.md — the on-call table
//     that must NOT be copied.
// ⛔ IT NEVER FILLS A CELL: the tool reads and it reports, so the
//   signature of the owner stays the signature of the owner.
// ⛔ IT IS READ-ONLY: it reads five files and it prints. It never
//   writes, never opens a socket, never touches a database.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package is added.
// ⭐⭐⭐ EXIT CODES (the exit code is part of the contract):
//   0 => the worksheet is ready for the signature of the owner,
//   1 => the worksheet breaks a rule (every break is printed),
//   2 => the check could not read its sources (it fails closed).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// ⭐ The paths of the tree — the same paths in the repository
// ============================================================

export const WORKSHEET_REL = path.join('docs', 'ops-pilot-package', 'cost-ceiling-worksheet.md');
export const TEMPLATE_REL = path.join('docs', 'ops-pilot-package', 'cost-config.example.json');
export const PROPOSAL_REL = path.join('docs', 'ops-pilot-package', 'rpo-rto-proposal.md');
export const MONITORING_REL = path.join('docs', 'ops-pilot-package', 'monitoring-design.md');
export const RUNBOOK_REL = path.join('docs', 'operations', 'ON-CALL-RUNBOOK-v2.md');

/** ⭐ The variable that points at the root of the tree (it wins). */
export const REPO_ROOT_ENV = 'WASL_COST_CEILING_REPO_ROOT';

// ============================================================
// ⭐ The blocks of the worksheet — the markers and the columns
// ============================================================

export const COST_BEGIN = 'COST-TABLE:BEGIN';
export const COST_END = 'COST-TABLE:END';
export const FACTS_BEGIN = 'FACTS:BEGIN';
export const FACTS_END = 'FACTS:END';
export const CEILING_BEGIN = 'CEILING:BEGIN';
export const CEILING_END = 'CEILING:END';
export const ONCALL_BEGIN = 'ONCALL:BEGIN';
export const ONCALL_END = 'ONCALL:END';
export const CHANNEL_BEGIN = 'CHANNEL:BEGIN';
export const CHANNEL_END = 'CHANNEL:END';
export const RECOVERY_BEGIN = 'RECOVERY:BEGIN';
export const RECOVERY_END = 'RECOVERY:END';

/** ⭐ One column of a table of the form: its key and its headers. */
export interface ColumnSpec {
  readonly key: string;
  readonly headers: readonly string[];
}

export const COST_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', headers: ['#'] },
  { key: 'id', headers: ['المعرّف', 'المعرف'] },
  { key: 'label', headers: ['البند'] },
  { key: 'category', headers: ['الفئة'] },
  { key: 'unit', headers: ['الوحدة'] },
  { key: 'quantity', headers: ['الكمية'] },
  { key: 'price', headers: ['السعر', 'سعر الوحدة'] },
  { key: 'source', headers: ['مصدر السعر', 'المصدر'] },
  { key: 'date', headers: ['تاريخ السعر', 'التاريخ'] },
  { key: 'owner', headers: ['خانة المالك', 'قرار المالك'] },
];

export const FACTS_COLUMNS: readonly ColumnSpec[] = [
  { key: 'name', headers: ['القياس'] },
  { key: 'value', headers: ['القيمة'] },
  { key: 'source', headers: ['المصدر', 'مصدر الرقم'] },
  { key: 'status', headers: ['الحالة'] },
];

export const CEILING_COLUMNS: readonly ColumnSpec[] = [
  { key: 'label', headers: ['الخانة'] },
  { key: 'currency', headers: ['العملة'] },
  { key: 'value', headers: ['القيمة'] },
  { key: 'date', headers: ['تاريخ القرار', 'التاريخ'] },
  { key: 'signature', headers: ['توقيع المالك', 'خانة المالك'] },
];

export const ONCALL_COLUMNS: readonly ColumnSpec[] = [
  { key: 'name', headers: ['اسم المستجيب', 'المستجيب'] },
  { key: 'backup', headers: ['اسم البديل', 'البديل'] },
  { key: 'channel', headers: ['قناة النداء'] },
];

export const CHANNEL_COLUMNS: readonly ColumnSpec[] = [
  { key: 'code', headers: ['الرمز', '#'] },
  { key: 'channel', headers: ['القناة', 'الخيار'] },
  { key: 'choice', headers: ['الاختيار', 'خانة المالك'] },
];

export const RECOVERY_COLUMNS: readonly ColumnSpec[] = [
  { key: 'name', headers: ['القيمة'] },
  { key: 'proposed', headers: ['الرقم المقترح', 'الرقم'] },
  { key: 'source', headers: ['مصدر الرقم', 'المصدر'] },
  { key: 'status', headers: ['الحالة'] },
  { key: 'approved', headers: ['القيمة المعتمدة'] },
  { key: 'signature', headers: ['توقيع المالك', 'خانة المالك'] },
];

// ============================================================
// ⭐ The values that mean "nobody wrote here"
// ============================================================

/** ⭐ The mark of a cell that the owner has NOT signed yet. */
export const EMPTY_CELL: ReadonlySet<string> = new Set([
  '',
  '-',
  '--',
  '–',
  '—',
  '―',
  '?',
  '؟',
  '_',
  '__',
  '___',
  '____',
  '***',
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
  'فارغة',
  'غير محدد',
  'غير معروف',
  'قرار المالك',
  '«قرار المالك»',
]);

/** ⭐ The mark of a price that nobody verified. */
export const UNVERIFIED = 'غير متحقق';

/** ⭐ The values that carry NO source and NO date. */
export const NO_SOURCE: ReadonlySet<string> = new Set([...EMPTY_CELL, UNVERIFIED]);

/** ⭐ The shape of a date that a source can carry. */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** ⭐ The shape of a number (the digits of the Western Arabic ones). */
export const NUMBER_PATTERN = /\d/;

/** ⭐ The marker that opens and closes the on-call table of the runbook. */
export const RUNBOOK_TABLE_BEGIN = 'ONCALL-TABLE:BEGIN';
export const RUNBOOK_TABLE_END = 'ONCALL-TABLE:END';

// ============================================================
// ⭐ The small readers of the markdown
// ============================================================

/**
 * ⭐⭐⭐ Strip the decorations of a cell and return its plain value.
 * ⭐⭐⭐ THE UNDERSCORE IS NOT A DECORATION HERE: the identifiers of
 *   the items carry one (`hosting_server`) ⇒ so it stays.
 * ⭐⭐⭐ The pair of the underscores of the markdown emphasis is the
 *   only one that goes.
 */
export function normalizeCell(raw: string): string {
  const trimmed = raw.trim();
  const inner = trimmed.replace(/^_+/, '').replace(/_+$/, '');
  const emphasized =
    trimmed.startsWith('_') && trimmed.endsWith('_') && inner.trim() !== '' ? inner : trimmed;
  return emphasized
    .replace(/⭐/g, '')
    .replace(/[*`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * ⭐⭐⭐ The value of a cell: the FIRST bold group when the cell holds
 * one, and the plain cell otherwise.
 * ⭐ WHY: the proposal file writes `60 دقيقة` and then the words
 *   `على خادم آخر` OUTSIDE the bold ⇒ the bold group is the value.
 */
export function valueOf(raw: string): string {
  const bold = /\*\*([^*]+)\*\*/.exec(raw);
  return normalizeCell(bold?.[1] ?? raw);
}

/** ⭐ Is the cell still the mark of a cell that nobody signed? */
export function isEmptyCell(raw: string): boolean {
  return EMPTY_CELL.has(normalizeCell(raw));
}

/** ⭐ Is the cell the mark of a price that nobody verified? */
export function isUnverified(raw: string): boolean {
  return normalizeCell(raw) === UNVERIFIED;
}

/** ⭐ Does the cell carry a real source (not a mark and not a gap)? */
export function hasSource(raw: string): boolean {
  const value = normalizeCell(raw);
  if (NO_SOURCE.has(value)) return false;
  return value.length > 0;
}

/** ⭐ Does the cell carry a digit? */
export function hasDigit(raw: string): boolean {
  return NUMBER_PATTERN.test(normalizeCell(raw));
}

/**
 * ⭐ Is the line the separator of a markdown table?
 * ⭐⭐⭐ The cell of an aligned column is `:-:` ⇒ so the pattern
 *   holds ONE dash as well as many.
 */
export function isSeparatorRow(cells: readonly string[]): boolean {
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
}

/** ⭐⭐⭐ Split a markdown row into its cells (the escaped pipe stays). */
export function splitRow(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const body = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

/** ⭐ One table of a markdown file. */
export interface MarkdownTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/** ⭐⭐⭐ Every table of a markdown file (in the order they appear). */
export function scanTables(markdown: string): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let headers: string[] | null = null;
  let rows: string[][] = [];
  const flush = (): void => {
    if (headers !== null) tables.push({ headers, rows });
    headers = null;
    rows = [];
  };
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      flush();
      continue;
    }
    const cells = splitRow(line);
    if (isSeparatorRow(cells)) continue;
    if (headers === null) {
      headers = cells;
      continue;
    }
    rows.push(cells);
  }
  flush();
  return tables;
}

/**
 * ⭐⭐⭐ The table whose headers satisfy the predicate — null when
 * there is no such table.
 */
export function findTable(
  markdown: string,
  predicate: (headers: readonly string[]) => boolean,
): MarkdownTable | null {
  for (const table of scanTables(markdown)) {
    const headers = table.headers.map((header) => normalizeCell(header));
    if (predicate(headers)) return { headers, rows: table.rows };
  }
  return null;
}

/** ⭐ The block of the markdown between the two markers (null when absent). */
export function extractBlock(markdown: string, begin: string, end: string): string | null {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes(begin));
  if (start < 0) return null;
  const stop = lines.findIndex((line, index) => index > start && line.includes(end));
  if (stop < 0) return null;
  return lines.slice(start + 1, stop).join('\n');
}

// ============================================================
// ⭐ The table of the form — the columns that the guard expects
// ============================================================

/** ⭐ The table of the form with its columns (the cells are raw). */
export interface FormTable {
  readonly columns: Readonly<Record<string, number>>;
  readonly rows: readonly (readonly string[])[];
}

export type FormTableResult =
  | { readonly ok: true; readonly table: FormTable }
  | { readonly ok: false; readonly reason: string };

/**
 * ⭐⭐⭐ Read the table of a block and map its headers to the keys of
 * the contract.
 * ⭐⭐⭐ EVERY key of the contract must be there EXACTLY once ⇒ a
 *   table that lost a column is a broken table and not a table that
 *   passes by accident.
 */
export function parseFormTable(block: string, specs: readonly ColumnSpec[]): FormTableResult {
  const lines = block.split(/\r?\n/).filter((line) => line.trim().startsWith('|'));
  if (lines.length === 0) return { ok: false, reason: 'the block holds no table' };
  const headers = splitRow(lines[0]!).map((header) => normalizeCell(header));
  if (lines.length < 2 || !isSeparatorRow(splitRow(lines[1]!))) {
    return { ok: false, reason: 'the table has no separator row' };
  }
  const columns: Record<string, number> = {};
  for (const spec of specs) {
    const matches = headers
      .map((header, index) => (spec.headers.includes(header) ? index : -1))
      .filter((index) => index >= 0);
    if (matches.length === 0) {
      return { ok: false, reason: `the column «${spec.headers[0]}» is missing` };
    }
    if (matches.length > 1) {
      return { ok: false, reason: `the column «${spec.headers[0]}» is written twice` };
    }
    columns[spec.key] = matches[0]!;
  }
  const rows: string[][] = [];
  for (const line of lines.slice(2)) {
    const cells = splitRow(line);
    if (cells.every((cell) => cell.trim() === '')) continue;
    if (cells.length !== headers.length) {
      return { ok: false, reason: `a row holds ${cells.length} cells and not ${headers.length}` };
    }
    rows.push(cells);
  }
  if (rows.length === 0) return { ok: false, reason: 'the table holds no row' };
  return { ok: true, table: { columns, rows } };
}

/** ⭐ The cell of the row under the key of the column. */
export function cellOf(table: FormTable, row: readonly string[], key: string): string {
  const index = table.columns[key];
  if (index === undefined) return '';
  return row[index] ?? '';
}

// ============================================================
// ⭐ The sources of the truth — the files of the repository
// ============================================================

/** ⭐ One item of the template of the costs. */
export interface TemplateItem {
  readonly id: string;
  readonly category: string;
  readonly label: string;
  readonly quantity: number;
  readonly unit: string;
}

/** ⭐⭐⭐ Read the template of the costs (null when it cannot be read). */
export function readTemplate(file: string): readonly TemplateItem[] | null {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const items = (parsed as { items?: unknown }).items;
  if (!Array.isArray(items)) return null;
  const out: TemplateItem[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) return null;
    const record = item as Record<string, unknown>;
    if (typeof record['id'] !== 'string' || typeof record['label'] !== 'string') return null;
    if (typeof record['category'] !== 'string' || typeof record['unit'] !== 'string') return null;
    if (typeof record['quantity'] !== 'number') return null;
    out.push({
      id: record['id'],
      category: record['category'],
      label: record['label'],
      quantity: record['quantity'],
      unit: record['unit'],
    });
  }
  return out;
}

/** ⭐⭐⭐ The two recovery values of the proposal file (null when absent). */
export function readRecoveryValues(markdown: string): Map<string, string> | null {
  const table = findTable(
    markdown,
    (headers) => headers.includes('القرار') && headers.includes('القيمة المقترحة'),
  );
  if (table === null) return null;
  const nameIndex = table.headers.indexOf('القرار');
  const valueIndex = table.headers.indexOf('القيمة المقترحة');
  if (nameIndex < 0 || valueIndex < 0) return null;
  const out = new Map<string, string>();
  for (const row of table.rows) {
    const name = valueOf(row[nameIndex] ?? '');
    if (name !== 'RPO' && name !== 'RTO') continue;
    out.set(name, valueOf(row[valueIndex] ?? ''));
  }
  if (!out.has('RPO') || !out.has('RTO')) return null;
  return out;
}

/** ⭐⭐⭐ The four alert channels of the monitoring file (null when absent). */
export function readChannels(markdown: string): { code: string; channel: string }[] | null {
  const table = findTable(
    markdown,
    (headers) => headers.includes('القناة') && headers.includes('المزايا'),
  );
  if (table === null) return null;
  const channelIndex = table.headers.indexOf('القناة');
  if (channelIndex < 0) return null;
  const codeIndex = table.headers.indexOf('#');
  const out: { code: string; channel: string }[] = [];
  for (const row of table.rows) {
    const code = codeIndex >= 0 ? valueOf(row[codeIndex] ?? '') : '';
    const channel = valueOf(row[channelIndex] ?? '');
    if (channel === '') continue;
    out.push({ code, channel });
  }
  if (out.length === 0) return null;
  return out;
}

/** ⭐⭐⭐ The headers of the on-call table of the runbook (null when absent). */
export function readRunbookHeaders(markdown: string): string[] | null {
  const block = extractBlock(markdown, RUNBOOK_TABLE_BEGIN, RUNBOOK_TABLE_END);
  if (block === null) return null;
  const tables = scanTables(block);
  const first = tables[0];
  if (first === undefined) return null;
  return first.headers.map((header) => normalizeCell(header));
}

// ============================================================
// ⭐ The findings — what the guard reports
// ============================================================

export interface Finding {
  readonly rule: string;
  readonly where: string;
  readonly detail: string;
}

export type CheckState = 'ready' | 'broken' | 'unreadable';

export interface CheckReport {
  readonly file: string;
  readonly repoRoot: string | null;
  readonly state: CheckState;
  readonly findings: readonly Finding[];
  readonly rules: readonly string[];
  readonly reason: string | null;
}

export interface CheckOptions {
  /** ⭐ The file that holds the worksheet (the default is in the tree). */
  readonly file?: string;
  /** ⭐ The root of the tree (the default is found around the tool). */
  readonly repoRoot?: string;
}

// ============================================================
// ⭐⭐⭐ The root of the tree — it is found and it is never guessed
// ============================================================

/**
 * ⭐⭐⭐ Find the root of the tree.
 * ⭐⭐⭐ The walk goes UP and it looks at the CHILDREN of every level
 *   ⇒ so the tool works both inside the tree and in a delivery
 *   folder that sits BESIDE the tree.
 * ⭐⭐⭐ The hidden folders are skipped ⇒ because a shadow copy of
 *   the tree must never be measured in place of the tree.
 * ⭐⭐⭐ When nothing holds the template the answer is NULL ⇒ and
 *   the tool fails closed (the exit code 2) instead of guessing.
 */
export function resolveRepoRoot(
  start: string,
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const override = env[REPO_ROOT_ENV];
  if (override !== undefined && override !== '') {
    const resolved = path.resolve(override);
    if (fs.existsSync(path.join(resolved, TEMPLATE_REL))) return resolved;
  }
  const candidates: string[] = [];
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    candidates.push(current);
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      candidates.push(path.join(current, entry.name));
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  candidates.push(path.resolve(cwd));
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, TEMPLATE_REL))) return candidate;
  }
  return null;
}

// ============================================================
// ⭐⭐⭐ THE RULES — the seven checks of the worksheet
// ============================================================

/**
 * ⭐⭐⭐ RULE 1 — every item of the template is in the table, with its
 *   own label, its own category, its own unit and its own quantity,
 *   and the table holds nothing else.
 */
export function checkItems(
  items: readonly TemplateItem[],
  table: FormTable,
  findings: Finding[],
): void {
  const seen = new Map<string, readonly string[]>();
  table.rows.forEach((row, index) => {
    const id = normalizeCell(cellOf(table, row, 'id'));
    if (id === '') {
      findings.push({ rule: 'items', where: `الصف ${index + 1}`, detail: 'صف بلا معرّف' });
      return;
    }
    if (seen.has(id)) {
      findings.push({ rule: 'items', where: `الصف ${index + 1}`, detail: `المعرّف «${id}» مكرّر` });
      return;
    }
    seen.set(id, row);
  });
  for (const item of items) {
    const row = seen.get(item.id);
    if (row === undefined) {
      findings.push({
        rule: 'items',
        where: 'جدول التكلفة',
        detail: `البند «${item.id}» غير موجود`,
      });
      continue;
    }
    const label = normalizeCell(cellOf(table, row, 'label'));
    if (label !== normalizeCell(item.label)) {
      findings.push({
        rule: 'items',
        where: item.id,
        detail: `اسم البند «${label}» ويختلف عن القالب «${item.label}»`,
      });
    }
    const category = normalizeCell(cellOf(table, row, 'category'));
    if (category !== normalizeCell(item.category)) {
      findings.push({
        rule: 'items',
        where: item.id,
        detail: `الفئة «${category}» ويختلف عن القالب «${item.category}»`,
      });
    }
    const unit = normalizeCell(cellOf(table, row, 'unit'));
    if (unit !== normalizeCell(item.unit)) {
      findings.push({
        rule: 'items',
        where: item.id,
        detail: `الوحدة «${unit}» ويختلف عن القالب «${item.unit}»`,
      });
    }
    const quantity = normalizeCell(cellOf(table, row, 'quantity'));
    if (quantity !== String(item.quantity)) {
      findings.push({
        rule: 'items',
        where: item.id,
        detail: `الكمية «${quantity}» وتختلف عن القالب «${item.quantity}»`,
      });
    }
  }
  for (const id of seen.keys()) {
    if (!items.some((item) => item.id === id)) {
      findings.push({
        rule: 'items',
        where: 'جدول التكلفة',
        detail: `بند «${id}» ليس في القالب`,
      });
    }
  }
}

/**
 * ⭐⭐⭐ RULE 2 — every cell that the owner signs is still empty.
 * ⭐⭐⭐ The columns of the report are the ARABIC headers of the
 *   table ⇒ because the report is read by the owner.
 */
export function checkOwnerCells(
  tables: Readonly<Record<string, FormTable | null>>,
  labels: Readonly<Record<string, Readonly<Record<string, string>>>>,
  findings: Finding[],
): void {
  const ownerCells: { table: string; column: string; where: string }[] = [
    { table: 'cost', column: 'owner', where: 'جدول التكلفة' },
    { table: 'ceiling', column: 'value', where: 'جدول السقف' },
    { table: 'ceiling', column: 'date', where: 'جدول السقف' },
    { table: 'ceiling', column: 'signature', where: 'جدول السقف' },
    { table: 'oncall', column: 'name', where: 'جدول المناوبة' },
    { table: 'oncall', column: 'backup', where: 'جدول المناوبة' },
    { table: 'oncall', column: 'channel', where: 'جدول المناوبة' },
    { table: 'channel', column: 'choice', where: 'جدول القنوات' },
    { table: 'recovery', column: 'approved', where: 'جدول التعافي' },
    { table: 'recovery', column: 'signature', where: 'جدول التعافي' },
  ];
  for (const target of ownerCells) {
    const table = tables[target.table];
    if (table === null) continue;
    const label = labels[target.table]?.[target.column] ?? target.column;
    table.rows.forEach((row, index) => {
      const cell = cellOf(table, row, target.column);
      if (!isEmptyCell(cell)) {
        findings.push({
          rule: 'owner-cells',
          where: `${target.where} · الصف ${index + 1}`,
          detail: `خانة المالك «${label}» تحمل «${normalizeCell(cell)}» بدل خانة فارغة`,
        });
      }
    });
  }
}

/**
 * ⭐⭐⭐ RULE 3 — every price carries a source and a date.
 * ⭐⭐⭐ A price that nobody verified carries NO source and NO date ⇒
 *   a source that hangs on nothing is as bad as an invented price.
 */
export function checkPrices(table: FormTable, findings: Finding[]): void {
  table.rows.forEach((row, index) => {
    const price = normalizeCell(cellOf(table, row, 'price'));
    const source = normalizeCell(cellOf(table, row, 'source'));
    const date = normalizeCell(cellOf(table, row, 'date'));
    const where = `الصف ${index + 1}`;
    if (price === '' || isUnverified(price)) {
      if (hasSource(source)) {
        findings.push({
          rule: 'prices',
          where,
          detail: `سعر غير متحقق ومعلَّق عليه مصدر «${source}»`,
        });
      }
      if (hasSource(date)) {
        findings.push({
          rule: 'prices',
          where,
          detail: `سعر غير متحقق ومعلَّق عليه تاريخ «${date}»`,
        });
      }
      return;
    }
    if (!hasDigit(price)) {
      findings.push({
        rule: 'prices',
        where,
        detail: `السعر «${price}» ليس رقماً ولا «${UNVERIFIED}»`,
      });
      return;
    }
    if (!hasSource(source)) {
      findings.push({ rule: 'prices', where, detail: 'سعر بلا مصدر' });
    }
    if (!hasSource(date)) {
      findings.push({ rule: 'prices', where, detail: 'سعر بلا تاريخ' });
    } else if (!DATE_PATTERN.test(date)) {
      findings.push({ rule: 'prices', where, detail: `تاريخ السعر «${date}» ليس تاريخاً` });
    }
  });
}

/**
 * ⭐⭐⭐ RULE 4 — no number sits in a value cell without a source in
 *   its own row.
 */
export function checkNumbersWithoutSource(
  tables: Readonly<Record<string, FormTable | null>>,
  findings: Finding[],
): void {
  const targets: { key: string; column: string; where: string }[] = [
    { key: 'cost', column: 'price', where: 'جدول التكلفة' },
    { key: 'recovery', column: 'proposed', where: 'جدول التعافي' },
    { key: 'facts', column: 'value', where: 'جدول الأرقام' },
  ];
  for (const target of targets) {
    const table = tables[target.key];
    if (table === null) continue;
    table.rows.forEach((row, index) => {
      const value = normalizeCell(cellOf(table, row, target.column));
      if (!hasDigit(value)) return;
      const source = normalizeCell(cellOf(table, row, 'source'));
      if (hasSource(source)) return;
      findings.push({
        rule: 'no-number-without-source',
        where: `${target.where} · الصف ${index + 1}`,
        detail: `رقم «${value}» بلا مصدر في صفّه`,
      });
    });
  }
}

/**
 * ⭐⭐⭐ RULE 5 — the two recovery numbers ARE the numbers of the
 *   proposal file.
 */
export function checkRecoveryNumbers(
  table: FormTable,
  expected: ReadonlyMap<string, string>,
  findings: Finding[],
): void {
  const names = new Set<string>();
  table.rows.forEach((row, index) => {
    const name = normalizeCell(cellOf(table, row, 'name'));
    names.add(name);
    const proposed = normalizeCell(cellOf(table, row, 'proposed'));
    const wanted = expected.get(name);
    if (wanted === undefined) {
      findings.push({
        rule: 'recovery-numbers',
        where: `الصف ${index + 1}`,
        detail: `«${name}» ليست قيمة من ملف المقترح`,
      });
      return;
    }
    if (proposed !== wanted) {
      findings.push({
        rule: 'recovery-numbers',
        where: name,
        detail: `الرقم «${proposed}» ويختلف عن ملف المقترح «${wanted}»`,
      });
    }
    const status = normalizeCell(cellOf(table, row, 'status'));
    if (!status.includes('مقترح')) {
      findings.push({
        rule: 'recovery-numbers',
        where: name,
        detail: `الحالة «${status}» ولا تحمل «مقترح»`,
      });
    }
  });
  for (const name of expected.keys()) {
    if (!names.has(name)) {
      findings.push({
        rule: 'recovery-numbers',
        where: 'جدول التعافي',
        detail: `القيمة «${name}» غير موجودة`,
      });
    }
  }
}

/**
 * ⭐⭐⭐ RULE 6 — the four alert channels ARE the options of the
 *   monitoring file.
 */
export function checkChannels(
  table: FormTable,
  expected: readonly { code: string; channel: string }[],
  findings: Finding[],
): void {
  if (table.rows.length !== expected.length) {
    findings.push({
      rule: 'channels',
      where: 'جدول القنوات',
      detail: `القنوات ${table.rows.length} والخيارات في ملف الرصد ${expected.length}`,
    });
  }
  expected.forEach((option, index) => {
    const row = table.rows[index];
    if (row === undefined) {
      findings.push({
        rule: 'channels',
        where: 'جدول القنوات',
        detail: `الخيار «${option.channel}» غير موجود`,
      });
      return;
    }
    const code = normalizeCell(cellOf(table, row, 'code'));
    const channel = normalizeCell(cellOf(table, row, 'channel'));
    if (code !== option.code) {
      findings.push({
        rule: 'channels',
        where: `الخيار ${index + 1}`,
        detail: `الرمز «${code}» ويختلف عن ملف الرصد «${option.code}»`,
      });
    }
    if (channel !== option.channel) {
      findings.push({
        rule: 'channels',
        where: `الخيار ${index + 1}`,
        detail: `القناة «${channel}» وتختلف عن ملف الرصد «${option.channel}»`,
      });
    }
  });
}

/**
 * ⭐⭐⭐ RULE 7 — the on-call table of the runbook is only REFERENCED
 *   and never copied into the worksheet.
 */
export function checkNoCopiedTable(
  markdown: string,
  runbookHeaders: readonly string[],
  findings: Finding[],
): void {
  const reference = RUNBOOK_REL.split(path.sep).join('/');
  if (!markdown.includes(reference)) {
    findings.push({
      rule: 'no-copied-table',
      where: 'الورشة',
      detail: `لا مرجع إلى جدول المناوبة «${reference}»`,
    });
  }
  for (const table of scanTables(markdown)) {
    const headers = table.headers.map((header) => normalizeCell(header));
    const same = headers.length === runbookHeaders.length &&
      headers.every((header, index) => header === runbookHeaders[index]);
    if (!same) continue;
    findings.push({
      rule: 'no-copied-table',
      where: 'الورشة',
      detail: 'جدول المناوبة من الـrunbook مُنسخ داخل الورشة',
    });
  }
}

// ============================================================
// ⭐⭐⭐ THE CHECK — the whole contract in one call
// ============================================================

export const RULES = [
  'items',
  'owner-cells',
  'prices',
  'no-number-without-source',
  'recovery-numbers',
  'channels',
  'no-copied-table',
] as const;

/**
 * ⭐⭐⭐ Read every source and judge the worksheet.
 * ⭐⭐⭐ It fails CLOSED: when a source cannot be read the state is
 *   `unreadable` and the exit code is 2 ⇒ a silent pass is impossible.
 */
export function checkWorksheet(options: CheckOptions = {}): CheckReport {
  const findings: Finding[] = [];
  const repoRoot = options.repoRoot ?? resolveRepoRoot(import.meta.dirname) ?? null;
  if (repoRoot === null) {
    return {
      file: options.file ?? '',
      repoRoot: null,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the root of the tree was not found ⇒ the template «${TEMPLATE_REL}» is not reachable`,
    };
  }
  const file = options.file ?? path.join(repoRoot, WORKSHEET_REL);
  let markdown: string;
  try {
    markdown = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the worksheet cannot be read (${String((error as NodeJS.ErrnoException)?.code ?? error)})`,
    };
  }
  const items = readTemplate(path.join(repoRoot, TEMPLATE_REL));
  if (items === null) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the template of the costs cannot be read (${TEMPLATE_REL})`,
    };
  }
  let proposal = '';
  let monitoring = '';
  let runbook = '';
  try {
    proposal = fs.readFileSync(path.join(repoRoot, PROPOSAL_REL), 'utf8');
    monitoring = fs.readFileSync(path.join(repoRoot, MONITORING_REL), 'utf8');
    runbook = fs.readFileSync(path.join(repoRoot, RUNBOOK_REL), 'utf8');
  } catch (error) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `a source of the worksheet cannot be read (${String((error as NodeJS.ErrnoException)?.code ?? error)})`,
    };
  }
  const recovery = readRecoveryValues(proposal);
  if (recovery === null) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the two recovery values cannot be read (${PROPOSAL_REL})`,
    };
  }
  const channels = readChannels(monitoring);
  if (channels === null) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the alert channels cannot be read (${MONITORING_REL})`,
    };
  }
  const runbookHeaders = readRunbookHeaders(runbook);
  if (runbookHeaders === null) {
    return {
      file,
      repoRoot,
      state: 'unreadable',
      findings,
      rules: RULES,
      reason: `the on-call table of the runbook cannot be read (${RUNBOOK_REL})`,
    };
  }

  const blocks: { key: string; begin: string; end: string; specs: readonly ColumnSpec[] }[] = [
    { key: 'cost', begin: COST_BEGIN, end: COST_END, specs: COST_COLUMNS },
    { key: 'facts', begin: FACTS_BEGIN, end: FACTS_END, specs: FACTS_COLUMNS },
    { key: 'ceiling', begin: CEILING_BEGIN, end: CEILING_END, specs: CEILING_COLUMNS },
    { key: 'oncall', begin: ONCALL_BEGIN, end: ONCALL_END, specs: ONCALL_COLUMNS },
    { key: 'channel', begin: CHANNEL_BEGIN, end: CHANNEL_END, specs: CHANNEL_COLUMNS },
    { key: 'recovery', begin: RECOVERY_BEGIN, end: RECOVERY_END, specs: RECOVERY_COLUMNS },
  ];
  const tables: Record<string, FormTable | null> = {};
  for (const block of blocks) {
    const body = extractBlock(markdown, block.begin, block.end);
    if (body === null) {
      findings.push({
        rule: 'items',
        where: block.key,
        detail: `الكتلة «${block.begin}» غير موجودة`,
      });
      tables[block.key] = null;
      continue;
    }
    const parsed = parseFormTable(body, block.specs);
    if (!parsed.ok) {
      findings.push({ rule: 'items', where: block.key, detail: parsed.reason });
      tables[block.key] = null;
      continue;
    }
    tables[block.key] = parsed.table;
  }

  const cost = tables['cost'];
  if (cost !== null) checkItems(items, cost, findings);
  const labels: Record<string, Record<string, string>> = {};
  for (const block of blocks) {
    const map: Record<string, string> = {};
    for (const spec of block.specs) map[spec.key] = spec.headers[0] ?? spec.key;
    labels[block.key] = map;
  }
  checkOwnerCells(tables, labels, findings);
  if (cost !== null) checkPrices(cost, findings);
  checkNumbersWithoutSource(tables, findings);
  const recoveryTable = tables['recovery'];
  if (recoveryTable !== null) checkRecoveryNumbers(recoveryTable, recovery, findings);
  const channelTable = tables['channel'];
  if (channelTable !== null) checkChannels(channelTable, channels, findings);
  checkNoCopiedTable(markdown, runbookHeaders, findings);

  return {
    file,
    repoRoot,
    state: findings.length === 0 ? 'ready' : 'broken',
    findings,
    rules: RULES,
    reason: null,
  };
}

// ============================================================
// ⭐ The rendering — the lines the owner reads
// ============================================================

export function renderReport(report: CheckReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the worksheet of the cost ceiling (read-only)');
  lines.push('');
  lines.push(`  the worksheet: ${report.file}`);
  lines.push(`  the root of the tree: ${report.repoRoot ?? '(not found)'}`);
  lines.push(`  the state: ${report.state}`);
  if (report.reason !== null) lines.push(`  the reason: ${report.reason}`);
  lines.push(`  the findings: ${report.findings.length}`);
  lines.push('');
  for (const finding of report.findings) {
    lines.push(`  ⛔ [${finding.rule}] ${finding.where} — ${finding.detail}`);
  }
  if (report.findings.length > 0) {
    lines.push('');
    lines.push('  fix: the cells of the owner stay empty and every number carries its source.');
  }
  lines.push('');
  return lines.join('\n');
}

/** ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT. */
export function exitCodeFor(state: CheckState): number {
  if (state === 'ready') return 0;
  if (state === 'broken') return 1;
  return 2;
}

// ============================================================
// ⭐ The command line
// ============================================================

const USAGE = [
  'usage: node --experimental-strip-types tools/cost-ceiling-worksheet-check.ts [--file <path>] [--repo <path>] [--json]',
  '',
  '  --json      print the report as JSON (for a script that reads it)',
  '  --file      the worksheet that is judged (default: <repo>/docs/ops-pilot-package/cost-ceiling-worksheet.md)',
  '  --repo      the root of the tree (default: the tree that holds the tool)',
  '',
  '⛔ the command is READ-ONLY: it reads five files and prints.',
  '⛔ the exit code is 0 ready · 1 broken · 2 a source cannot be read.',
].join('\n');

export function main(argv: readonly string[]): number {
  let repoRoot: string | null = null;
  let file: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--file') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('cost_ceiling_check_file_missing: --file needs a path\n');
        return 2;
      }
      file = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--repo') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('cost_ceiling_check_repo_missing: --repo needs a path\n');
        return 2;
      }
      repoRoot = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    process.stderr.write(`cost_ceiling_check_unknown_argument: ${argument}\n${USAGE}\n`);
    return 2;
  }
  const report = checkWorksheet({
    ...(repoRoot === null ? {} : { repoRoot }),
    ...(file === null ? {} : { file }),
  });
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
 *   ⭐⭐⭐ the tool answers even when it is called by a link or by any
 *   ⭐⭐⭐ other path that points at the same file.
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
