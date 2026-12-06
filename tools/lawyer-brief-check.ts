#!/usr/bin/env node
// ============================================================
// WASL AI — wave 11 / w11-4 — the check of the brief of the lawyer
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads ONE file — the brief that the owner sends to the lawyer —
//   and it asks FOUR mechanical questions of it:
//     ① are the four questions of the brief there, word for word?
//     ② are the four empty fields still empty?
//     ③ does the brief attribute an opinion that is not ours?
//     ④ is the brief still a blank form?
//   It NEVER answers a question of the brief and it NEVER reads a
//   text of law: it reads a file of the repository and it compares.
// ============================================================
// ⭐⭐⭐ THE FOUR CHECKS AND WHAT EACH ONE STOPS
//   ① a question that was dropped or reworded ⇒ the lawyer would
//     answer a different question than the one we asked;
//   ② a field that was filled ⇒ a value of the owner or of the
//     lawyer was written by us, and a signature that is not ours
//     must never exist in this file;
//   ③ a sentence that attributes an opinion ⇒ the brief became a
//     legal conclusion, and this file is a question sheet;
//   ④ an answer that was written ⇒ the brief became an answered
//     letter, and the text of an opinion never lives in this
//     public repository.
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the brief is sound
//   1 = at least one violation
//   2 = the file could not be read
// ============================================================
// ⛔ It never opens a network, it never opens a database and it
//    NEVER writes a file — not even inside the tree of the repository.

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the types

/** ⭐ The kind of every violation that the guard reports. */
export type ViolationKind =
  | 'question-missing'
  | 'question-repeated'
  | 'field-missing'
  | 'field-ambiguous'
  | 'field-filled'
  | 'opinion-attributed'
  | 'marker-missing'
  | 'answer-filled'
  | 'answer-box-missing';

/** ⭐ One violation of the brief. */
export interface Violation {
  readonly kind: ViolationKind;
  /** ⭐ What failed (the id of the question or the id of the field). */
  readonly where: string;
  /** ⭐ One sentence that says why. */
  readonly detail: string;
}

/** ⭐ The whole report of one run of the guard. */
export interface BriefReport {
  /** ⭐ The file that was read. */
  readonly doc: string;
  /** ⭐ The number of the questions of the brief. */
  readonly questions: number;
  /** ⭐ The number of the questions that were found word for word. */
  readonly questionsPresent: number;
  /** ⭐ The number of the empty fields. */
  readonly fields: number;
  /** ⭐ The number of the empty fields that are still empty. */
  readonly fieldsBlank: number;
  /** ⭐ The number of the answer boxes of the four questions. */
  readonly answerBoxes: number;
  /** ⭐ The number of the answer boxes that are still empty. */
  readonly answerBoxesBlank: number;
  /** ⭐ The violations, in the order they were found. */
  readonly violations: readonly Violation[];
}

// ------------------------------------------------------------ the constants

/** ⭐ The path of the brief inside the repository. */
export const DOC_RELATIVE: readonly string[] = ['docs', 'legal-pilot-package', 'lawyer-brief.md'];

/** ⭐ One question of the brief (the word for word text of the question). */
export interface QuestionSpec {
  readonly id: string;
  readonly title: string;
  readonly text: string;
}

/** ⭐⭐⭐ THE FOUR QUESTIONS OF THE BRIEF — THE TEXT IS THE CONTRACT.
 *
 *  ⭐⭐ WHY THE TEXT LIVES HERE AND NOT IN THE FILE: the guard
 *    compares the file with the text below ⇒ and the text below
 *    is never read from the file ⇒ so the guard cannot pass by
 *    reading the file it is supposed to check.
 */
export const QUESTIONS: readonly QuestionSpec[] = Object.freeze([
  {
    id: 'q1',
    title: 'صفة WASL',
    text: 'هل WASL متحكّم في بيانات مستأجريه أم معالِج نيابةً عن العميل المنشئ؟',
  },
  {
    id: 'q2',
    title: 'نطاق اتفاقية المعالجة',
    text: 'ما نطاق اتفاقية معالجة البيانات الواجب اتّفاقه مع العميل المنشئ؟',
  },
  {
    id: 'q3',
    title: 'مدد الاحتفاظ المعتمدة',
    text: 'ما مدد الاحتفاظ المعتمدة لكل فئة من فئات البيانات، وأي فئة يجوز أن يبقى لها مدّة غير محدودة؟',
  },
  {
    id: 'q4',
    title: 'ترخيص الاعتماديات',
    text: 'هل تُقبل رخص الاعتماديات الواردة في سياسة الترخيص، وما الشروط التي يشترطها الترخيص على المشروع؟',
  },
]);

/** ⭐ One empty field of the brief. */
export interface BlankField {
  readonly id: string;
  /** ⭐ The label of the field, exactly as it is written in the table. */
  readonly label: string;
  /** ⭐ The marker that proves that the field is still empty. */
  readonly marker: string;
}

/** ⭐⭐⭐ THE FOUR EMPTY FIELDS — THEY STAY EMPTY TILL THE OWNER SIGNS. */
export const BLANK_FIELDS: readonly BlankField[] = Object.freeze([
  { id: 'lawyer-name', label: 'اسم المحامي', marker: '____' },
  { id: 'fees', label: 'الأتعاب', marker: '____' },
  { id: 'reply-date', label: 'تاريخ الرد', marker: '____' },
  { id: 'owner-approval', label: 'موافقة المالك على النص', marker: '«قرار المالك»' },
]);

/** ⭐ The label of the answer box of every question. */
export const ANSWER_LABEL = 'إجابة المحامي';

/** ⭐ The marker that proves that an answer box is still empty. */
export const ANSWER_MARKER = '____';

/** ⭐ The number of the answer boxes that the brief must carry. */
export const ANSWER_BOXES = 4;

/** ⭐⭐⭐ THE SENTENCES THAT ATTRIBUTE AN OPINION.
 *
 *  ⭐⭐ WHY THE LIST IS A CONSTANT: the words of the guard are its
 *    contract ⇒ and a phrase that is missing from this list is
 *    a phrase the guard does not know how to catch.
 */
export const OPINION_PHRASES: readonly string[] = Object.freeze([
  'نجد أن',
  'نرى أن',
  'نستنتج أن',
  'نعتبر أن',
  'الخلاصة أن',
  'في رأينا',
  'الرأي القانوني هو',
  'الخلاصة القانونية',
]);

/** ⭐⭐⭐ THE PHRASES THAT PROVE THAT THE BRIEF IS STILL A QUESTION SHEET. */
export const REQUIRED_MARKERS: readonly string[] = Object.freeze([
  'مذكرة أسئلة لا استشارة قانونية',
  'تجهّز الأسئلة ولا تجيب عنها',
]);

// ------------------------------------------------------------ the helpers

/** ⭐ The number of the times that a text appears inside another text. */
export function countOccurrences(text: string, needle: string): number {
  if (needle === '') return 0;
  let count = 0;
  let index = text.indexOf(needle);
  while (index >= 0) {
    count += 1;
    index = text.indexOf(needle, index + needle.length);
  }
  return count;
}

/** ⭐ The characters that decorate a cell of a table and mean nothing. */
const DECORATION = /[*`⭐✅❓⚠⛔☑☐]/g;

/** ⭐ The text of a cell of a table without the decoration of the markdown. */
export function plain(cell: string): string {
  return cell.replace(DECORATION, '').trim();
}

/** ⭐ The cells of a line of a table (an empty list when it is not a row). */
export function cellsOf(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const parts = trimmed.split('|');
  if (parts.length < 3) return [];
  return parts.slice(1, parts.length - 1).map((cell) => cell.trim());
}

/** ⭐ One row of a table of the brief. */
interface Row {
  readonly number: number;
  readonly cells: readonly string[];
}

/** ⭐ Every row of every table of the brief. */
export function rowsOf(text: string): Row[] {
  const rows: Row[] = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const cells = cellsOf(lines[index] ?? '');
    if (cells.length === 0) continue;
    rows.push({ number: index + 1, cells });
  }
  return rows;
}

/** ⭐ The value that follows a label inside a row (null when there is none). */
function valueAfter(row: Row, label: string): string | null {
  const at = row.cells.findIndex((cell) => plain(cell) === label);
  if (at < 0) return null;
  const next = row.cells[at + 1];
  if (next === undefined) return null;
  return next;
}

// ------------------------------------------------------------ the checks

/** ⭐⭐⭐ CHECK ① — the four questions, word for word, each of them once. */
export function checkQuestions(text: string): {
  readonly present: number;
  readonly violations: readonly Violation[];
} {
  const violations: Violation[] = [];
  let present = 0;
  for (const question of QUESTIONS) {
    const count = countOccurrences(text, question.text);
    if (count === 0) {
      violations.push({
        kind: 'question-missing',
        where: question.id,
        detail: `the question is not in the brief word for word: ${question.text}`,
      });
      continue;
    }
    if (count > 1) {
      violations.push({
        kind: 'question-repeated',
        where: question.id,
        detail: `the question appears ${count} times in the brief (it must appear once)`,
      });
      continue;
    }
    present += 1;
  }
  return { present, violations };
}

/** ⭐⭐⭐ CHECK ② — the four empty fields are still empty. */
export function checkFields(rows: readonly Row[]): {
  readonly blank: number;
  readonly violations: readonly Violation[];
} {
  const violations: Violation[] = [];
  let blank = 0;
  for (const field of BLANK_FIELDS) {
    const matches = rows.filter((row) => row.cells.some((cell) => plain(cell) === field.label));
    if (matches.length === 0) {
      violations.push({
        kind: 'field-missing',
        where: field.id,
        detail: `the field is not in the brief: ${field.label}`,
      });
      continue;
    }
    if (matches.length > 1) {
      violations.push({
        kind: 'field-ambiguous',
        where: field.id,
        detail: `the field is written ${matches.length} times (it must be written once): ${field.label}`,
      });
      continue;
    }
    const row = matches[0]!;
    const value = valueAfter(row, field.label);
    if (value === null) {
      violations.push({
        kind: 'field-missing',
        where: field.id,
        detail: `the field has no value cell: ${field.label}`,
      });
      continue;
    }
    if (plain(value) !== field.marker) {
      violations.push({
        kind: 'field-filled',
        where: field.id,
        detail: `the field is not empty any more (it must hold "${field.marker}"): ${field.label}`,
      });
      continue;
    }
    blank += 1;
  }
  return { blank, violations };
}

/** ⭐⭐⭐ CHECK ③ — no sentence of the brief attributes an opinion. */
export function checkOpinion(text: string): readonly Violation[] {
  const violations: Violation[] = [];
  for (const phrase of OPINION_PHRASES) {
    const count = countOccurrences(text, phrase);
    if (count === 0) continue;
    violations.push({
      kind: 'opinion-attributed',
      where: phrase,
      detail: `the brief attributes an opinion (the phrase "${phrase}" appears ${count} time(s))`,
    });
  }
  return violations;
}

/** ⭐⭐⭐ CHECK ④ — the brief is still a blank form. */
export function checkAnswers(rows: readonly Row[]): {
  readonly boxes: number;
  readonly blank: number;
  readonly violations: readonly Violation[];
} {
  const violations: Violation[] = [];
  let boxes = 0;
  let blank = 0;
  for (const row of rows) {
    const value = valueAfter(row, ANSWER_LABEL);
    if (value === null) continue;
    boxes += 1;
    if (plain(value) === ANSWER_MARKER) {
      blank += 1;
      continue;
    }
    violations.push({
      kind: 'answer-filled',
      where: `line ${row.number}`,
      detail: `the answer box of a question is not empty any more (it must hold "${ANSWER_MARKER}")`,
    });
  }
  if (boxes < ANSWER_BOXES) {
    violations.push({
      kind: 'answer-box-missing',
      where: ANSWER_LABEL,
      detail: `the brief carries ${boxes} answer boxes (it must carry ${ANSWER_BOXES})`,
    });
  }
  return { boxes, blank, violations };
}

/** ⭐⭐⭐ CHECK ⑤ — the brief still declares that it is a question sheet. */
export function checkMarkers(text: string): readonly Violation[] {
  const violations: Violation[] = [];
  for (const marker of REQUIRED_MARKERS) {
    if (countOccurrences(text, marker) > 0) continue;
    violations.push({
      kind: 'marker-missing',
      where: marker,
      detail: `the brief does not declare that it is a question sheet any more: "${marker}"`,
    });
  }
  return violations;
}

// ------------------------------------------------------------ the report

/** ⭐⭐⭐ The whole check of one brief. */
export function checkBrief(text: string, doc = DOC_RELATIVE.join('/')): BriefReport {
  const rows = rowsOf(text);
  const questions = checkQuestions(text);
  const fields = checkFields(rows);
  const answers = checkAnswers(rows);
  const opinion = checkOpinion(text);
  const markers = checkMarkers(text);
  const violations = [
    ...questions.violations,
    ...fields.violations,
    ...opinion,
    ...answers.violations,
    ...markers,
  ];
  return {
    doc,
    questions: QUESTIONS.length,
    questionsPresent: questions.present,
    fields: BLANK_FIELDS.length,
    fieldsBlank: fields.blank,
    answerBoxes: answers.boxes,
    answerBoxesBlank: answers.blank,
    violations,
  };
}

/** ⭐ The text of a violation (one line). */
export function describe(violation: Violation): string {
  return `⛔ [${violation.kind}] ${violation.where} — ${violation.detail}`;
}

/** ⭐ The report of the guard, in Arabic. */
export function renderReport(report: BriefReport): string {
  const lines: string[] = [];
  lines.push('# فحص مذكرة المحامي — WASL AI');
  lines.push('');
  lines.push(`الملف: \`${report.doc}\``);
  lines.push('');
  lines.push(
    `الأسئلة: **${report.questionsPresent}** من **${report.questions}** · الخانات الفارغة: **${report.fieldsBlank}** من **${report.fields}** · خانات الإجابة الفارغة: **${report.answerBoxesBlank}** من **${report.answerBoxes}** · المخالفات: **${report.violations.length}**.`,
  );
  lines.push('');
  if (report.violations.length === 0) {
    lines.push('✅ لا مخالفة: الأسئلة الأربعة بنصّها · والخانات الفارغة ما زالت فارغة · ولا جملة تنسب رأياً.');
    lines.push('');
    return `${lines.join('\n')}\n`;
  }
  for (const violation of report.violations) {
    lines.push(describe(violation));
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

interface CliOptions {
  readonly doc: string;
  readonly asJson: boolean;
}

function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  let doc = path.resolve(here, '..', ...DOC_RELATIVE);
  let asJson = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }

  return { doc, asJson };
}

function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write('usage: lawyer-brief-check [--doc <file>] [--json]\n');
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }

  if (!fs.existsSync(parsed.doc)) {
    process.stderr.write(`⛔ the brief ${parsed.doc} could not be read\n`);
    return 2;
  }
  let text: string;
  try {
    text = fs.readFileSync(parsed.doc, 'utf8');
  } catch (error) {
    process.stderr.write(`⛔ the brief ${parsed.doc} could not be read: ${String(error)}\n`);
    return 2;
  }
  if (text.trim() === '') {
    process.stderr.write(`⛔ the brief ${parsed.doc} is empty\n`);
    return 2;
  }

  const report = checkBrief(text, parsed.doc);
  const output = parsed.asJson ? `${JSON.stringify(report, null, 2)}\n` : renderReport(report);
  process.stdout.write(output);
  return report.violations.length > 0 ? 1 : 0;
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
