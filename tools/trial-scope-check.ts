#!/usr/bin/env node
// ============================================================
// WASL AI — wave 11 (w11-1) — the scope of the trial
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It reads the scope document of the trial — the sheet that the
//   owner signs — and it asks EIGHT questions of it:
//     ① are the eight required sections there?
//     ② do the signed limits sit in the list of what will not work,
//        word for word?
//     ③ is every field of the owner still EMPTY?
//     ④ does every number carry a source?
//     ⑤ do the three signed decisions appear?
//     ⑥ do the references of the document resolve?
//     ⑦ does no model of a helper get named?
//     ⑧ does no real mailbox appear?
// ⭐⭐⭐ WHAT IT NEVER DOES
//   It never decides. The success criteria and the cost ceiling are
//   proposals ⇒ the tool only checks that the field of the owner is
//   still empty ⇒ so the choice stays with the owner.
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the document passes every check
//   1 = the document has defects (they are printed, one by one)
//   2 = a bad call (the document cannot be read or the arguments are wrong)
// ⭐ رمز الخروج 1 — الحارس وجد عيباً واحداً على الأقل في وثيقة النطاق
// ⛔ IT NEVER WRITES: it reads one file and it prints.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package is added.
// ⛔ NO DATABASE AND NO SERVER AND NO NETWORK.
// ⭐ usage: trial-scope-check [--root <dir>] [--file <path>] [--json] [--quiet]
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================================
// ⭐ The contract
// ============================================================

/** ⭐ The schema of the report of this tool. */
export const SCOPE_SCHEMA = 'wasl.trial.scope.v1';

/** ⭐ The exit code of a clean run. */
export const SCOPE_EXIT_OK = 0;

/** ⭐ The exit code of a document that has defects. */
export const SCOPE_EXIT_DEFECT = 1;

/** ⭐ The exit code of a bad call. */
export const SCOPE_EXIT_BAD_CALL = 2;

/** ⭐ The document of the scope (its path inside the repository). */
export const DEFAULT_DOCUMENT = path.join('docs', 'pilot-scope', 'pilot-scope-document.md');

/** ⭐ The eight sections that the document must carry. */
export const REQUIRED_SECTIONS: readonly { readonly id: string; readonly marker: string }[] = [
  { id: 'goal', marker: 'هدف التجربة' },
  { id: 'scope', marker: 'ما هو مشمول' },
  { id: 'notworking', marker: 'ما لن يعمل' },
  { id: 'limits', marker: 'حدود الخدمة' },
  { id: 'success', marker: 'معايير النجاح' },
  { id: 'stop', marker: 'آلية الإيقاف' },
  { id: 'weekly', marker: 'التقرير الأسبوعي' },
  { id: 'owner', marker: 'خانات المالك' },
];

/** ⭐ The three limits that the owner signed (they must be word for word). */
export const SIGNED_LIMITS: readonly string[] = [
  'الردود بشرية بلا أتمتة',
  'لا نموذج لغوي خارجي',
  'لا قناة واتساب في التجربة',
];

/** ⭐ The six fields that only the owner fills. */
export const OWNER_FIELDS: readonly { readonly id: string; readonly marker: string }[] = [
  { id: 'client', marker: 'اسم العميل' },
  { id: 'start', marker: 'تاريخ البداية' },
  { id: 'responsible', marker: 'اسم المسؤول' },
  { id: 'success', marker: 'معيار النجاح' },
  { id: 'cost', marker: 'سقف التكلفة' },
  { id: 'signature', marker: 'تاريخ التوقيع' },
];

/** ⭐ The decisions that the owner signed (the document is built on them). */
export const REQUIRED_DECISIONS: readonly string[] = ['D-1', 'D-6', 'D-5'];

/** ⭐ The documents that the scope must lean on. */
export const REQUIRED_REFERENCES: readonly string[] = [
  'DECISIONS.md',
  'client-selection-criteria.md',
];

/** ⭐ The names of the helpers that no document of the project may name. */
export const FORBIDDEN_MODEL_NAMES: readonly string[] = [
  'openai',
  'anthropic',
  'claude',
  'chatgpt',
  'gemini',
  'llama',
  'mistral',
  'cohere',
  'deepseek',
  'qwen',
  'grok',
  'copilot',
  'huggingface',
];

/** ⭐ The one mailbox that the project accepts. */
export const ALLOWED_MAILBOX = '@example.invalid';

/** ⭐ The words that carry a source. */
export const SOURCE_WORDS: readonly string[] = ['المصدر', 'بلا رقم'];

/** ⭐ The extensions that make a quoted token a pointer to a file. */
export const SOURCE_EXTENSIONS = /\.(ts|tsx|js|mjs|py|md|json|sql|yml|yaml|sh|html|css|txt)$/;

/** ⭐ A digit in any of the three scripts of the project. */
export const DIGIT = /[0-9٠-٩۰-۹]/;

// ============================================================
// ⭐ The model of the report
// ============================================================

/** ⭐ One defect of the document. */
export interface ScopeDefect {
  /** ⭐ The rule that the document broke. */
  readonly rule: string;
  /** ⭐ The line of the defect (zero when the defect is not on a line). */
  readonly line: number;
  /** ⭐ What is wrong, in one sentence. */
  readonly message: string;
}

/** ⭐ One check that the tool ran. */
export interface ScopeCheck {
  /** ⭐ The id of the check. */
  readonly id: string;
  /** ⭐ The question that the check asks. */
  readonly question: string;
  /** ⭐ Did the check pass? */
  readonly ok: boolean;
  /** ⭐ The number of the defects of this check. */
  readonly defects: number;
}

/** ⭐ The whole report of one run. */
export interface ScopeReport {
  readonly schema: string;
  readonly document: string;
  readonly sections: number;
  readonly sections_found: number;
  readonly limits_found: number;
  readonly owner_fields: number;
  readonly owner_fields_empty: number;
  readonly numbers: number;
  readonly unsourced_numbers: number;
  readonly checks: readonly ScopeCheck[];
  readonly defects: readonly ScopeDefect[];
  readonly ok: boolean;
}

// ============================================================
// ⭐ The reading of the text
// ============================================================

/** ⭐ The diacritics and the marks that never change a meaning. */
const MARKS = /[ً-ْٰـ]/g;

/** ⭐ The decoration that never changes a word. */
const DECORATION = /[*`⭐]/g;

/** ⭐ One heading of the document. */
export interface Heading {
  readonly level: number;
  readonly text: string;
  readonly line: number;
}

/** ⭐ The text without the decoration, the marks and the extra spaces. */
export function normalize(text: string): string {
  return text
    .replace(MARKS, '')
    .replace(DECORATION, '')
    .replace(/[«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** ⭐ The headings of the document (in the order of the file). */
export function readHeadings(lines: readonly string[]): Heading[] {
  const headings: Heading[] = [];
  lines.forEach((raw, index) => {
    const match = /^\s*(#{1,6})\s+(.*)$/.exec(raw);
    if (!match) return;
    headings.push({ level: match[1].length, text: match[2].trim(), line: index + 1 });
  });
  return headings;
}

/** ⭐ The body of a section (from its heading to the next heading of its level). */
export function sectionBody(lines: readonly string[], heading: Heading): string[] {
  const headings = readHeadings(lines);
  const start = headings.findIndex((entry) => entry.line === heading.line);
  let end = lines.length;
  for (let index = start + 1; index < headings.length; index += 1) {
    if (headings[index].level <= heading.level) {
      end = headings[index].line - 1;
      break;
    }
  }
  return lines.slice(heading.line, end);
}

/** ⭐ The section whose heading carries the marker (the first one). */
export function findSection(
  lines: readonly string[],
  marker: string,
): { heading: Heading; body: string[] } | null {
  for (const heading of readHeadings(lines)) {
    if (normalize(heading.text).includes(normalize(marker))) {
      return { heading, body: sectionBody(lines, heading) };
    }
  }
  return null;
}

/** ⭐ One table of a block of lines. */
export interface Table {
  /** ⭐ The cells of the header row. */
  readonly header: readonly string[];
  /** ⭐ The rows of the table (each row carries the cells and its line). */
  readonly rows: readonly { readonly cells: readonly string[]; readonly line: number }[];
  /** ⭐ The line of the header row. */
  readonly line: number;
}

/** ⭐ The cells of a row of a table. */
export function cellsOf(raw: string): string[] {
  const trimmed = raw.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/** ⭐ Is this line the separator of a table? */
export function isSeparator(raw: string): boolean {
  return /^\s*\|?[\s:\-|]+\|?\s*$/.test(raw) && raw.includes('-');
}

/** ⭐ The tables of a block of lines. */
export function readTables(lines: readonly string[]): Table[] {
  const tables: Table[] = [];
  let index = 0;
  while (index < lines.length) {
    if (!lines[index].trim().startsWith('|')) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < lines.length && lines[index].trim().startsWith('|')) index += 1;
    const block = lines.slice(start, index);
    if (block.length < 2 || !isSeparator(block[1])) continue;
    const header = cellsOf(block[0]);
    const rows = block.slice(2).map((raw, offset) => ({
      cells: cellsOf(raw),
      line: start + 2 + offset + 1,
    }));
    tables.push({ header, rows, line: start + 1 });
  }
  return tables;
}

/** ⭐ Is this cell the pure number of an index or of a scale? */
export function isPureNumber(cell: string): boolean {
  const clean = normalize(cell);
  return clean.length > 0 && /^[0-9٠-٩۰-۹]+$/.test(clean);
}

/** ⭐ Is this cell empty (a blank of the owner)? */
export function isBlankCell(cell: string): boolean {
  const clean = cell.replace(DECORATION, '').trim();
  if (clean === '') return true;
  if (clean === '«قرار المالك»' || clean === '«قرار المالك»') return true;
  return /^[_\u2026.\u2014\u2013\-\u2610\s]+$/.test(clean);
}

/** ⭐ Does this line carry a source? */
export function hasSource(line: string, knownSections: readonly string[]): boolean {
  if (SOURCE_WORDS.some((word) => line.includes(word))) return true;
  const quoted = line.match(/`([^`]+)`/g) ?? [];
  for (const token of quoted) {
    const clean = token.replace(/`/g, '');
    if (clean.includes('/') || SOURCE_EXTENSIONS.test(clean)) return true;
  }
  for (const match of line.matchAll(/§\s*([٠-٩۰-۹0-9]+(?:\.[٠-٩۰-۹0-9]+)*)/g)) {
    if (knownSections.includes(match[1])) return true;
  }
  return false;
}

/** ⭐ One number of the document that carries no source. */
export interface UnsourcedNumber {
  readonly line: number;
  readonly text: string;
}

/** ⭐ The numbers of the document that carry no source. */
export function findUnsourcedNumbers(
  lines: readonly string[],
  knownSections: readonly string[],
): UnsourcedNumber[] {
  const found: UnsourcedNumber[] = [];
  let inFence = false;
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    if (/^\s*#{1,6}\s/.test(line)) return;
    if (isSeparator(line)) return;
    let probe = line;
    if (line.trim().startsWith('|')) {
      const cells = cellsOf(line).filter((cell) => !isPureNumber(cell));
      probe = cells.join(' ');
    }
    if (!DIGIT.test(probe)) return;
    if (hasSource(line, knownSections)) return;
    found.push({ line: index + 1, text: line.trim() });
  });
  return found;
}

// ============================================================
// ⭐ The eight checks
// ============================================================

/** ⭐ The result of the checks of one document. */
export function checkDocument(text: string): {
  checks: ScopeCheck[];
  defects: ScopeDefect[];
  sections_found: number;
  limits_found: number;
  owner_fields_empty: number;
  numbers: number;
  unsourced: number;
} {
  const lines = text.split('\n');
  const checks: ScopeCheck[] = [];
  const defects: ScopeDefect[] = [];

  const add = (rule: string, line: number, message: string): void => {
    defects.push({ rule, line, message });
  };

  // ---------------------------------------------------------- ① the sections
  let sectionsFound = 0;
  for (const section of REQUIRED_SECTIONS) {
    const found = findSection(lines, section.marker);
    if (found) {
      sectionsFound += 1;
    } else {
      add('a-missing-section', 0, `the section «${section.marker}» is missing`);
    }
  }
  checks.push({
    id: 'a-sections',
    question: 'are the eight sections there?',
    ok: sectionsFound === REQUIRED_SECTIONS.length,
    defects: REQUIRED_SECTIONS.length - sectionsFound,
  });

  // ---------------------------------------------------------- ② the limits
  const notWorking = findSection(lines, 'ما لن يعمل');
  let limitsFound = 0;
  if (!notWorking) {
    add('b-missing-section', 0, 'the list of what will not work is missing');
  } else {
    const body = notWorking.body.join('\n');
    for (const limit of SIGNED_LIMITS) {
      if (body.includes(limit)) {
        limitsFound += 1;
      } else {
        add(
          'b-missing-limit',
          notWorking.heading.line,
          `the signed limit «${limit}» is not in the list, word for word`,
        );
      }
    }
  }
  checks.push({
    id: 'b-limits',
    question: 'do the signed limits sit in the list, word for word?',
    ok: limitsFound === SIGNED_LIMITS.length,
    defects: SIGNED_LIMITS.length - limitsFound,
  });

  // ---------------------------------------------------------- ③ the owner
  const ownerSection = findSection(lines, 'خانات المالك');
  let ownerEmpty = 0;
  if (!ownerSection) {
    add('c-owner-table-missing', 0, 'the section of the fields of the owner is missing');
  } else {
    const tables = readTables(ownerSection.body);
    const table = tables.find((entry) => {
      const header = entry.header.map((cell) => normalize(cell));
      return header.some((cell) => cell.includes('القيمة')) && header.some((cell) => cell.includes('البند'));
    });
    if (!table) {
      add(
        'c-owner-table-missing',
        ownerSection.heading.line,
        'the table of the fields of the owner carries no column of the value',
      );
    } else {
      const header = table.header.map((cell) => normalize(cell));
      const valueIndex = header.findIndex((cell) => cell.includes('القيمة'));
      const labelIndex = header.findIndex((cell) => cell.includes('البند'));
      for (const field of OWNER_FIELDS) {
        const row = table.rows.find((entry) => {
          const label = normalize(entry.cells[labelIndex] ?? '');
          return label.includes(normalize(field.marker));
        });
        if (!row) {
          add(
            'c-owner-missing',
            table.line,
            `the field of the owner «${field.marker}» is not in the table`,
          );
          continue;
        }
        const value = row.cells[valueIndex] ?? '';
        if (isBlankCell(value)) {
          ownerEmpty += 1;
        } else {
          add(
            'c-owner-filled',
            row.line,
            `the field of the owner «${field.marker}» is filled ⇒ it must stay empty`,
          );
        }
      }
    }
  }
  checks.push({
    id: 'c-owner',
    question: 'is every field of the owner still empty?',
    ok: ownerEmpty === OWNER_FIELDS.length,
    defects: OWNER_FIELDS.length - ownerEmpty,
  });

  // ---------------------------------------------------------- ④ the numbers
  const knownSections: string[] = [];
  for (const heading of readHeadings(lines)) {
    const match = /^([٠-٩۰-۹0-9]+(?:\.[٠-٩۰-۹0-9]+)*)[.·\s]/.exec(normalize(heading.text));
    if (match) knownSections.push(match[1]);
  }
  const numbers = findUnsourcedNumbers(lines, knownSections);
  for (const entry of numbers) {
    add(
      'd-number-without-source',
      entry.line,
      `a number carries no source ⇒ ${entry.text.slice(0, 90)}`,
    );
  }
  checks.push({
    id: 'd-numbers',
    question: 'does every number carry a source?',
    ok: numbers.length === 0,
    defects: numbers.length,
  });

  // ---------------------------------------------------------- ⑤ the decisions
  const missingDecisions = REQUIRED_DECISIONS.filter((decision) => {
    const pattern = new RegExp(`(^|[^0-9])${decision}([^0-9]|$)`, 'm');
    return !pattern.test(text);
  });
  for (const decision of missingDecisions) {
    add('e-missing-decision', 0, `the signed decision ${decision} is not named`);
  }
  checks.push({
    id: 'e-decisions',
    question: 'do the three signed decisions appear?',
    ok: missingDecisions.length === 0,
    defects: missingDecisions.length,
  });

  // ---------------------------------------------------------- ⑥ the references
  const missingReferences = REQUIRED_REFERENCES.filter((reference) => !text.includes(reference));
  for (const reference of missingReferences) {
    add('f-missing-reference', 0, `the reference «${reference}» is missing`);
  }
  checks.push({
    id: 'f-references',
    question: 'do the references of the document resolve?',
    ok: missingReferences.length === 0,
    defects: missingReferences.length,
  });

  // ---------------------------------------------------------- ⑦ the helpers
  const lower = text.toLowerCase();
  const named = FORBIDDEN_MODEL_NAMES.filter((name) =>
    new RegExp(`(^|[^a-z])${name}([^a-z]|$)`, 'i').test(lower),
  );
  for (const name of named) {
    add('g-model-name', 0, `the document names a helper that may not be named: ${name}`);
  }
  checks.push({
    id: 'g-helpers',
    question: 'does no helper get named?',
    ok: named.length === 0,
    defects: named.length,
  });

  // ---------------------------------------------------------- ⑧ the mailboxes
  const mailboxes = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g) ?? [];
  const wrong = mailboxes.filter((mailbox) => !mailbox.endsWith(ALLOWED_MAILBOX));
  for (const mailbox of wrong) {
    add('h-real-email', 0, `the document carries a mailbox that is not the industrial one: ${mailbox}`);
  }
  checks.push({
    id: 'h-mailboxes',
    question: 'does no real mailbox appear?',
    ok: wrong.length === 0,
    defects: wrong.length,
  });

  return {
    checks,
    defects,
    sections_found: sectionsFound,
    limits_found: limitsFound,
    owner_fields_empty: ownerEmpty,
    numbers: numbers.length,
    unsourced: numbers.length,
  };
}

// ============================================================
// ⭐ The runner
// ============================================================

/** ⭐ The usage of the tool. */
export const USAGE = 'trial-scope-check [--root <dir>] [--file <path>] [--json] [--quiet]';

/** ⭐ The arguments of one run. */
export interface ScopeArgs {
  readonly root: string;
  readonly file: string | null;
  readonly json: boolean;
  readonly quiet: boolean;
}

/** ⭐ The arguments of the command line (the defaults of the tool). */
export function parseArgs(argv: readonly string[]): ScopeArgs | null {
  let root = process.cwd();
  let file: string | null = null;
  let json = false;
  let quiet = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--root') {
      const value = argv[index + 1];
      if (!value) return null;
      root = path.resolve(value);
      index += 1;
    } else if (arg === '--file') {
      const value = argv[index + 1];
      if (!value) return null;
      file = path.resolve(value);
      index += 1;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--quiet') {
      quiet = true;
    } else {
      return null;
    }
  }
  return { root, file, json, quiet };
}

/** ⭐ The run of the tool (it returns the exit code). */
export function main(argv: readonly string[]): number {
  const args = parseArgs(argv);
  if (!args) {
    process.stderr.write(`usage: ${USAGE}\n`);
    return SCOPE_EXIT_BAD_CALL;
  }
  const target = args.file ?? path.join(args.root, DEFAULT_DOCUMENT);
  let text: string;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    process.stderr.write(`⛔ the document cannot be read: ${target}\n`);
    return SCOPE_EXIT_BAD_CALL;
  }

  const result = checkDocument(text);
  const report: ScopeReport = {
    schema: SCOPE_SCHEMA,
    document: target,
    sections: REQUIRED_SECTIONS.length,
    sections_found: result.sections_found,
    limits_found: result.limits_found,
    owner_fields: OWNER_FIELDS.length,
    owner_fields_empty: result.owner_fields_empty,
    numbers: result.numbers,
    unsourced_numbers: result.unsourced,
    checks: result.checks,
    defects: result.defects,
    ok: result.defects.length === 0,
  };

  if (args.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.ok ? SCOPE_EXIT_OK : SCOPE_EXIT_DEFECT;
  }

  if (!args.quiet) {
    process.stdout.write('⭐ وثيقة نطاق التجربة — الفحص\n');
    process.stdout.write(`📄 ${target}\n`);
    for (const check of result.checks) {
      const mark = check.ok ? '✅' : '⛔';
      process.stdout.write(`${mark} ${check.question} (${check.defects} عيب)\n`);
    }
    for (const defect of result.defects) {
      const where = defect.line > 0 ? ` (السطر ${defect.line})` : '';
      process.stdout.write(`⛔ [${defect.rule}]${where} — ${defect.message}\n`);
    }
  }

  if (report.ok) {
    if (!args.quiet) {
      process.stdout.write('✅ الوثيقة سليمة: الأقسام الثمانية موجودة والحدود موقَّعة والخانات فارغة.\n');
    }
    return SCOPE_EXIT_OK;
  }
  if (!args.quiet) {
    process.stdout.write(`⛔ ${result.defects.length} عيباً في وثيقة النطاق.\n`);
  }
  return SCOPE_EXIT_DEFECT;
}

// ------------------------------------------------------------ the entry
/**
 * ⭐ Is this file the one that the command named?
 *
 * ⭐⭐ WHY THE REAL PATH: the tree of the waves lives behind a link ⇒
 *   so the path of the command and the path of the module may differ
 *   in their spelling ⇒ and the tool must still run.
 */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  process.exitCode = main(process.argv.slice(2));
}
