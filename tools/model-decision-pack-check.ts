#!/usr/bin/env node
// ============================================================
// WASL AI — WAVE 14 (w14-e2) — the guard of the pack of the model
// ------------------------------------------------------------
// WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/model-decision-pack-check.ts [--root <dir>] [--doc <file>] [--json]
//
// THE CONTRACT
//   (1) THE DOCUMENT IS THE SINGLE SOURCE — the item pf-14, the three
//       options, the signed decision D-6, the limits that the owner
//       signed and the blanks that the owner fills are all read from
//       docs/model-pilot-package/model-decision-pack.md
//       => and this tool never chooses an option and never orders
//       them;
//   (2) EVERY NUMBER CARRIES A SOURCE AND A DATE => so a number that
//       nobody can verify never reaches the page;
//   (3) THE BLANKS OF THE OWNER STAY EMPTY => so nobody signs in the
//       name of the owner;
//   (4) EVERY CITATION RESOLVES => so a source that moved away is
//       named, not believed;
//   (5) NO NAME OF A MODEL IS WRITTEN => and the list of the names that
//       may not be written is read from tools/trial-scope-check.ts
//       => so this file names none of them.
//
// THE EXIT CODES
//   0 = every check passed,
//   1 = at least one defect in the document,
//   2 = a bad call (the document cannot be read).
//
// LOCAL ONLY: no network, no database, no test run.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** THE DOCUMENT that this tool judges — the path is declared here, plainly. */
export const DOCUMENT = path.join('docs', 'model-pilot-package', 'model-decision-pack.md');

/** THE GUARD itself — the document has to name it. */
export const GUARD = 'tools/model-decision-pack-check.ts';

/** THE FILE that carries the list of the names that may not be written. */
export const FORBIDDEN_NAMES_SOURCE = path.join('tools', 'trial-scope-check.ts');

/** THE MARKER that opens the block of the numbers. */
export const NUMBERS_BEGIN = '<!-- MODEL-NUMBERS:BEGIN -->';

/** THE MARKER that closes the block of the numbers. */
export const NUMBERS_END = '<!-- MODEL-NUMBERS:END -->';

/** THE MARKER that opens the block of the blanks of the owner. */
export const DECISION_BEGIN = '<!-- DECISION-FIELDS:BEGIN -->';

/** THE MARKER that closes the block of the blanks of the owner. */
export const DECISION_END = '<!-- DECISION-FIELDS:END -->';

/** THE VALUE that says that the owner did not decide yet. */
export const EMPTY_FIELD = '____';

/** THE SECTIONS that the document must carry — a marker inside a heading. */
export const REQUIRED_SECTIONS: readonly string[] = [
  'ما هذا الملف',
  'البند وحالته اليوم',
  'ما الذي يوجد اليوم في الكود',
  'القرار الموقّع سابقاً',
  'الخيارات الثلاثة',
  'نقل البيانات عبر الحدود',
  'الأرقام بمصادرها',
  'ما الذي لن يعمل',
  'خانات المالك',
  'حدود هذا الملف',
];

/** THE THREE OPTIONS that the document must expose — it never orders them. */
export const REQUIRED_OPTIONS: readonly string[] = [
  'بلا نموذج خارجي',
  'نموذج محلي',
  'نموذج خارجي',
];

/** THE LIMITS that the owner signed — they must be word for word. */
export const REQUIRED_LIMITS: readonly string[] = [
  'الردود بشرية بلا أتمتة',
  'لا نموذج لغوي خارجي',
];

/** THE SIGNED DECISION that the document builds on. */
export const REQUIRED_SIGNED: readonly string[] = ['D-6', 'owner.pf-14', 'OWNER-SIGNED-KEYS.json'];

/** THE BLANKS that only the owner fills. */
export const OWNER_FIELDS: readonly string[] = [
  'الخيار المختار',
  'اسم المزوّد',
  'تدريب النموذج',
  'الدول المستقبِلة',
  'سقف التكلفة',
  'تاريخ التوقيع',
];

/** THE WORDS that would be a recommendation — the choice is the decision of the owner. */
export const FORBIDDEN_WORDS: readonly string[] = ['الأفضل', 'أنصح', 'أوصي'];

/** THE COMMANDS that a line may carry as its source. */
export const SOURCE_COMMANDS: readonly string[] = [
  'git ',
  'python3 ',
  'python ',
  'node ',
  'npm ',
  'grep ',
  'sed ',
  'find ',
  'ls ',
];

/** THE EXTENSIONS that make a quoted token a pointer to a file. */
export const SOURCE_EXTENSIONS = /\.(ts|tsx|js|mjs|py|md|json|sql|yml|yaml|html|css|txt)$/;

/** A digit in any of the scripts of the project. */
const DIGIT = /[0-9\u0660-\u0669\u06f0-\u06f9]/;

/** One defect of the document. */
export interface Defect {
  readonly code: string;
  readonly subject: string;
  readonly detail: string;
}

/** The report of the tool. */
export interface Report {
  readonly ok: boolean;
  readonly sections: number;
  readonly options: number;
  readonly limits: number;
  readonly owner_fields: number;
  readonly owner_fields_empty: number;
  readonly numbers: number;
  readonly citations: number;
  readonly defects: readonly Defect[];
}

/** The Arabic digits and the Western ones — the reader takes both. */
function toWestern(text: string): string {
  const digits = '٠١٢٣٤٥٦٧٨٩';
  return text.replace(/[٠-٩]/g, (digit) => {
    const index = digits.indexOf(digit);
    return index >= 0 ? String(index) : digit;
  });
}

/** The text without the decoration, the marks and the extra spaces. */
export function normalize(text: string): string {
  return text
    .replace(/[*`]/g, '')
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The cells of one line of a table of markdown. */
export function cellsOf(raw: string): string[] {
  const trimmed = raw.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/** Is this line the separator of a table? */
export function isSeparator(raw: string): boolean {
  return /^\s*\|?[\s:\-|]+\|?\s*$/.test(raw) && raw.includes('-');
}

/** Is this cell a pure number — an index of a row or a scale? */
export function isPureNumber(cell: string): boolean {
  const clean = normalize(cell);
  return clean.length > 0 && /^[0-9٠-٩]+$/.test(clean);
}

/** Does the line carry a date of any shape? */
export function hasDate(text: string): boolean {
  return /\d{4}-\d{2}-\d{2}/.test(toWestern(text));
}

/** Does this text carry a source — a path of the tree or a command of measurement? */
export function looksLikeSource(text: string): boolean {
  const clean = normalize(text);
  if (clean === '') return false;
  if (clean.includes('/')) return true;
  if (/\.(ts|tsx|js|mjs|py|md|json|sql|yml|yaml|html|css|txt)(:\d+)?(\s|$)/.test(clean)) return true;
  return SOURCE_COMMANDS.some((command) => clean.startsWith(command));
}

/** The text between two markers — null when a marker is missing. */
export function blockBetween(text: string, begin: string, end: string): string | null {
  const from = text.indexOf(begin);
  if (from < 0) return null;
  const to = text.indexOf(end, from + begin.length);
  if (to < 0) return null;
  return text.slice(from + begin.length, to);
}

/** Is there a heading that carries the marker? */
export function hasSection(text: string, marker: string): boolean {
  for (const line of text.split('\n')) {
    const match = /^\s*#{1,6}\s+(.*)$/.exec(line);
    if (!match) continue;
    if (normalize(match[1] ?? '').includes(normalize(marker))) return true;
  }
  return false;
}

/** The numbers of the sections of the document — the references to them are sources. */
export function knownSections(text: string): string[] {
  const sections: string[] = [];
  for (const line of text.split('\n')) {
    const match = /^\s*#{1,6}\s+([٠-٩0-9]+)/.exec(line);
    if (match) sections.push(toWestern(match[1] ?? ''));
  }
  return sections;
}

/** Does this line carry a source? */
export function hasSource(line: string, sections: readonly string[]): boolean {
  if (line.includes('المصدر')) return true;
  for (const token of line.match(/`([^`]+)`/g) ?? []) {
    if (looksLikeSource(token)) return true;
  }
  for (const match of line.matchAll(/§\s*([٠-٩0-9]+)/g)) {
    if (sections.includes(toWestern(match[1] ?? ''))) return true;
  }
  return false;
}

/** One number of the document that carries no source. */
export interface UnsourcedNumber {
  readonly line: number;
  readonly text: string;
}

/** The numbers of the document that carry no source. */
export function findUnsourcedNumbers(
  lines: readonly string[],
  sections: readonly string[],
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
    if (hasSource(line, sections)) return;
    found.push({ line: index + 1, text: line.trim() });
  });
  return found;
}

/** One row of the table of the numbers. */
export interface NumbersRow {
  readonly number: string;
  readonly what: string;
  readonly source: string;
  readonly date: string;
}

/** The rows of the block of the numbers — null when the block is absent. */
export function parseNumbersRows(text: string): NumbersRow[] | null {
  const block = blockBetween(text, NUMBERS_BEGIN, NUMBERS_END);
  if (block === null) return null;
  const rows: NumbersRow[] = [];
  let seenHeader = false;
  for (const line of block.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    if (isSeparator(line)) continue;
    if (!seenHeader) {
      seenHeader = true;
      continue;
    }
    const cells = cellsOf(line);
    const last = cells.length - 1;
    rows.push({
      number: normalize(cells[last - 3] ?? ''),
      what: normalize(cells[last - 2] ?? ''),
      source: normalize(cells[last - 1] ?? ''),
      date: normalize(cells[last] ?? ''),
    });
  }
  return rows;
}

/** One blank of the owner. */
export interface DecisionField {
  readonly label: string;
  readonly value: string;
}

/** The blanks of the owner — null when the block is absent. */
export function parseDecisionFields(text: string): DecisionField[] | null {
  const block = blockBetween(text, DECISION_BEGIN, DECISION_END);
  if (block === null) return null;
  const fields: DecisionField[] = [];
  let seenHeader = false;
  for (const line of block.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    if (isSeparator(line)) continue;
    if (!seenHeader) {
      seenHeader = true;
      continue;
    }
    const cells = cellsOf(line);
    const label = normalize(cells[cells.length - 2] ?? '');
    const value = normalize(cells[cells.length - 1] ?? '');
    if (label === '') continue;
    fields.push({ label, value });
  }
  return fields;
}

/** One citation of the form file:line. */
export interface Citation {
  readonly file: string;
  readonly line: number;
}

/** Every citation that the document writes. */
export function parseCitations(text: string): Citation[] {
  const found: Citation[] = [];
  const pattern = /([A-Za-z0-9_.\-/]+\.(?:md|ts|sql|json|html|yml|yaml|py|js|txt)):(\d+)/g;
  let match = pattern.exec(text);
  while (match) {
    const file = match[1] ?? '';
    const line = Number.parseInt(match[2] ?? '0', 10);
    if (file !== '' && Number.isFinite(line) && line > 0) found.push({ file, line });
    match = pattern.exec(text);
  }
  return found;
}

/**
 * THE LIST OF THE NAMES THAT MAY NOT BE WRITTEN.
 * It is read from the file that already carries it in the tree
 * (tools/trial-scope-check.ts) => so this file names none of them
 * and the list of the project stays in one place.
 */
export function forbiddenNames(root: string): string[] {
  const file = path.join(root, FORBIDDEN_NAMES_SOURCE);
  if (!fs.existsSync(file)) return [];
  const source = fs.readFileSync(file, 'utf8');
  const marker = source.indexOf('FORBIDDEN_MODEL_NAMES');
  if (marker < 0) return [];
  const open = source.indexOf('[', marker);
  const close = source.indexOf('];', open);
  if (open < 0 || close < 0) return [];
  const names: string[] = [];
  const pattern = /'([^']+)'/g;
  let match = pattern.exec(source.slice(open, close));
  while (match) {
    names.push(match[1] ?? '');
    match = pattern.exec(source.slice(open, close));
  }
  return names;
}

/** The judgement of the document. */
export function judge(text: string, docPath = '', root = ''): Report {
  const defects: Defect[] = [];
  const tree = root !== '' ? root : path.resolve(path.dirname(docPath), '..', '..');

  // (1) the sections of the document.
  let sections = 0;
  for (const marker of REQUIRED_SECTIONS) {
    if (hasSection(text, marker)) {
      sections += 1;
      continue;
    }
    defects.push({
      code: 'section_missing',
      subject: marker,
      detail: 'the section is not in the document',
    });
  }

  // (1) the three options.
  let options = 0;
  for (const option of REQUIRED_OPTIONS) {
    if (text.includes(option)) {
      options += 1;
      continue;
    }
    defects.push({
      code: 'option_missing',
      subject: option,
      detail: 'the option is not in the document',
    });
  }

  // (1) the limits that the owner signed — word for word.
  let limits = 0;
  for (const limit of REQUIRED_LIMITS) {
    if (text.includes(limit)) {
      limits += 1;
      continue;
    }
    defects.push({
      code: 'limit_missing',
      subject: limit,
      detail: 'the signed limit is not in the document, word for word',
    });
  }

  // (1) the decision that the owner signed before.
  for (const marker of REQUIRED_SIGNED) {
    if (text.includes(marker)) continue;
    defects.push({
      code: 'signed_decision_missing',
      subject: marker,
      detail: 'the document does not name the decision that the owner signed',
    });
  }

  // (3) the blanks of the owner.
  let ownerFields = 0;
  let ownerEmpty = 0;
  const fields = parseDecisionFields(text);
  if (fields === null) {
    defects.push({
      code: 'decision_block_missing',
      subject: 'the blanks of the owner',
      detail: 'the block of the blanks of the owner is not in the document',
    });
  } else {
    for (const label of OWNER_FIELDS) {
      const wanted = normalize(label);
      const field = fields.find((entry) => entry.label.includes(wanted));
      if (field === undefined) {
        defects.push({
          code: 'owner_field_missing',
          subject: label,
          detail: 'the blank of the owner is not in the block',
        });
        continue;
      }
      ownerFields += 1;
      if (field.value === EMPTY_FIELD) {
        ownerEmpty += 1;
        continue;
      }
      defects.push({
        code: 'owner_field_filled',
        subject: label,
        detail: 'the blank of the owner is filled — the decision belongs to the owner',
      });
    }
  }

  // (2) the numbers and their sources and their dates.
  const rows = parseNumbersRows(text);
  if (rows === null) {
    defects.push({
      code: 'numbers_block_missing',
      subject: 'the numbers of the page',
      detail: 'the block of the numbers is not in the document',
    });
  } else {
    for (const row of rows) {
      if (row.number === '') {
        defects.push({
          code: 'number_without_value',
          subject: 'a row of the numbers',
          detail: 'the row carries no number',
        });
      }
      if (!looksLikeSource(row.source)) {
        defects.push({
          code: 'number_without_source',
          subject: row.number || 'a row of the numbers',
          detail: 'the number carries no source of the tree',
        });
      }
      if (!hasDate(row.date)) {
        defects.push({
          code: 'number_without_date',
          subject: row.number || 'a row of the numbers',
          detail: 'the number carries no date of its source',
        });
      }
    }
  }

  // (2) every number of the document carries a source.
  const sections_known = knownSections(text);
  const unsourced = findUnsourcedNumbers(text.split('\n'), sections_known);
  for (const entry of unsourced) {
    defects.push({
      code: 'number_without_source',
      subject: 'line ' + String(entry.line),
      detail: 'a number carries no source — ' + entry.text.slice(0, 80),
    });
  }

  // (4) the citations of the document resolve.
  const citations = parseCitations(text);
  for (const citation of citations) {
    const file = path.join(tree, citation.file.split('/').join(path.sep));
    if (!fs.existsSync(file)) {
      defects.push({
        code: 'citation_stale',
        subject: citation.file + ':' + String(citation.line),
        detail: 'the citation points at a file that the tree does not carry',
      });
      continue;
    }
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    if (citation.line > lines.length) {
      defects.push({
        code: 'citation_stale',
        subject: citation.file + ':' + String(citation.line),
        detail: 'the citation points at a line that the file does not carry',
      });
    }
  }

  // (1) the document names the guard that reads it.
  if (!text.includes(GUARD)) {
    defects.push({
      code: 'guard_not_named',
      subject: GUARD,
      detail: 'the document does not name the guard that reads it',
    });
  }

  // (1) no recommendation is written.
  for (const word of FORBIDDEN_WORDS) {
    if (!text.includes(word)) continue;
    defects.push({
      code: 'recommendation_written',
      subject: word,
      detail: 'the document carries a recommendation — the choice is the decision of the owner',
    });
  }

  // (5) no name of a model is written.
  const names = forbiddenNames(tree);
  if (names.length === 0) {
    defects.push({
      code: 'forbidden_names_unavailable',
      subject: FORBIDDEN_NAMES_SOURCE,
      detail: 'the list of the names that may not be written is not in the tree',
    });
  } else {
    const lower = text.toLowerCase();
    for (const name of names) {
      const pattern = new RegExp('(^|[^a-z])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)', 'i');
      if (!pattern.test(lower)) continue;
      defects.push({
        code: 'model_name_written',
        subject: name,
        detail: 'the document names a helper that may not be named',
      });
    }
  }

  return {
    ok: defects.length === 0,
    sections,
    options,
    limits,
    owner_fields: ownerFields,
    owner_fields_empty: ownerEmpty,
    numbers: rows?.length ?? 0,
    citations: citations.length,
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
  let doc = path.resolve(root, ...DOCUMENT.split(path.sep));
  let docIsExplicit = false;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      docIsExplicit = true;
      index += 1;
    } else if (argument === '--root') {
      root = path.resolve(argv[index + 1] ?? '');
      // the root moves the document with it — unless the caller named
      // the document on the line ⇒ so the two flags never fight.
      if (!docIsExplicit) doc = path.resolve(root, ...DOCUMENT.split(path.sep));
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: 'unknown argument: ' + String(argument) };
    }
  }
  return { root, doc, asJson };
}

/** The run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: model-decision-pack-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(parsed.error + '\n');
    return 2;
  }
  if (!fs.existsSync(parsed.doc)) {
    process.stderr.write('the document cannot be read: ' + parsed.doc + '\n');
    return 2;
  }
  const report = judge(fs.readFileSync(parsed.doc, 'utf8'), parsed.doc, parsed.root);
  if (parsed.asJson) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      'لا ملاحظة: ' +
        String(report.sections) + ' قسماً · ' +
        String(report.options) + ' خيارات · ' +
        String(report.limits) + ' حدّاً موقّعاً · ' +
        String(report.owner_fields_empty) + ' خانة فاضية للمالك · ' +
        String(report.numbers) + ' رقماً بمصدره وتاريخه · ' +
        String(report.citations) + ' مصدراً يحلّ.\n',
    );
    return 0;
  }
  process.stdout.write('عيب: ' + String(report.defects.length) + '\n');
  for (const defect of report.defects) {
    process.stdout.write('   - ' + defect.code + ' · ' + defect.subject + ' — ' + defect.detail + '\n');
  }
  return 1;
}

/**
 * Is this file the one that the command ran?
 * The comparison goes through the REAL path of both sides
 * => so the tool answers even when it is called by a link.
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
