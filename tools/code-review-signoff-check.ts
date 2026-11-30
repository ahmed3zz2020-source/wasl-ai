#!/usr/bin/env node
// ============================================================
// WASL AI — الموجة الثانية عشرة (w12-1) — حارس ورقة توقيع مراجعة الكود
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads THREE files of the repository — the list of the findings
//   (`docs/wave3/code-review/findings.json`), the sheet that the owner
//   signed (`docs/quality-pilot-package/code-review-signoff.md`) and
//   the official sheet of the signature (`docs/wave9/review/signature.json`)
//   — and it proves ONE thing: THE SHEET IS SIGNED EXACTLY AS THE OWNER
//   SIGNED IT.
//
// ⭐⭐⭐ الشروط الستة (كل واحد يبحث عن عيوب)
//   ① كل ملاحظة مرة واحدة: كل معرّف من التسعة في الورقة مرة واحدة فقط،
//     وفي صفّه خانة واحدة موقّعة `☑` هي «موافق على الإصلاح» بالذات.
//   ② ملاحظة المالك مكتوبة: عمود «ملاحظة المالك» في كل صفّ ليس فارغاً
//     ويحمل تاريخ القرار.
//   ③ القرارات الثلاثة موقّعة: `D-8` و`D-9` و`D-10` لكلٍّ منها خيار
//     واحد موقّع وقرار مكتوب وتاريخ — لا `____` ولا خانة فارغة.
//   ④ جدول التوقيع مكتمل: التاريخ والاسم والبصمة في كل سطر من سطوره.
//   ⑤ لا علامة موقّعة خارج التسعة: كل `☑` داخل صفّ من صفوف التسع أو
//     داخل خانة قرار من القرارات الثلاثة.
//   ⑥ الورقة الموقّعة تطابق ورقة المستودع: الحكم في ورقة التوقيع يطابق
//     الخانة في الورقة، وبصمة القائمة اليوم تطابق البصمة الموقّعة، وبصمة
//     الأحكام تُعاد حسابيها ⇒ ⇒ ⇒ فالتزوير بعد التوقيع يُرفض.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the sheet is signed as the owner signed it
//   1 = at least one defect (a missing finding · a duplicated one · a row
//       without a ticked box · two ticked boxes · a wrong ticked box · an
//       empty owner note · a missing decision · a mismatch of the verdict ·
//       a broken fingerprint)
//   2 = a bad call (a file that cannot be read · a bad argument)
// ⭐⭐⭐ THE COMMAND:
//   usage: node --experimental-strip-types tools/code-review-signoff-check.ts [--root <dir>] [--doc <file>] [--json]
// ⭐⭐⭐ THE TOOL NEVER WRITES: it reads three files and it prints.
// ⛔ NO SECRET, NO DATABASE, NO NETWORK, NO SERVER.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERDICTS, decisionsDigest, listFingerprint, readSheet, shortFingerprint } from './review-signature.ts';
import type { SignatureSheet } from './review-signature.ts';

// ============================================================
// ⭐ ثوابت الورقة
// ============================================================

/** ⭐⭐⭐ The list of the findings (the path inside the repository). */
export const FINDINGS_RELATIVE = path.join('docs', 'wave3', 'code-review', 'findings.json');

/** ⭐⭐⭐ The sheet that the owner signs (the path inside the repository). */
export const SHEET_RELATIVE = path.join('docs', 'quality-pilot-package', 'code-review-signoff.md');

/** ⭐⭐⭐ The official sheet of the signature (the path inside the repository). */
export const SIGNATURE_RELATIVE = path.join('docs', 'wave9', 'review', 'signature.json');

/** ⭐⭐⭐ The three pending decisions that the sheet must carry. */
export const REQUIRED_DECISIONS = ['D-8', 'D-9', 'D-10'] as const;

/** ⭐⭐⭐ The three boxes of the decision of one finding. */
export const CHOICE_LABELS = ['موافق على الإصلاح', 'مؤجَّل', 'مرفوض'] as const;

/** ⭐⭐⭐ The box of the owner that means «fix it». */
export const APPROVE_LABEL = 'موافق على الإصلاح';

/** ⭐⭐⭐ The box of the owner that means «refuse it». */
export const REJECT_LABEL = 'مرفوض';

/** ⭐⭐⭐ The empty box (the one the owner ticks). */
export const EMPTY_BOX = '☐';

/** ⭐⭐⭐ The tick of the owner (the only mark that counts as a signature). */
export const TICK_MARK = '☑';

/** ⭐⭐⭐ The other marks of a filled box (the contract knows only the tick). */
export const FILLED_MARKS = ['☑', '☒', '✔', '❎', '✅'] as const;

/** ⭐⭐⭐ Every mark a box may carry (the empty one and the filled ones). */
export const BOX_MARKS: readonly string[] = [EMPTY_BOX, ...FILLED_MARKS];

/** ⭐⭐⭐ The shape of an identifier of a finding (the shape of `R2-01`). */
export const FINDING_ID_PATTERN = /R\d+-\d+/g;

/** ⭐⭐⭐ The shape of one identifier (the same shape, without the repetition). */
export const FINDING_ID = /R\d+-\d+/;

/** ⭐⭐⭐ The name of the column of the identifier. */
export const COLUMN_ID = 'المعرّف';

/** ⭐⭐⭐ The name of the column of the decision of the finding. */
export const COLUMN_DECISION = 'القرار';

/** ⭐⭐⭐ The name of the column of the note of the owner. */
export const COLUMN_NOTE = 'ملاحظة المالك';

/** ⭐⭐⭐ The name of the row of the options (inside every pending decision). */
export const ROW_OPTIONS = 'الخيارات';

/** ⭐⭐⭐ The name of the row of the decision of the owner (inside every pending decision). */
export const ROW_DECISION = 'قرار المالك';

/** ⭐⭐⭐ The name of the column of the date (in the table of the signature). */
export const COLUMN_DATE = 'التاريخ';

/** ⭐⭐⭐ The name of the column of the name (in the table of the signature). */
export const COLUMN_NAME = 'الاسم';

/** ⭐⭐⭐ The name of the column of the signature (in the table of the signature). */
export const COLUMN_SIGNATURE = 'التوقيع';

/** ⭐⭐⭐ The two boxes of the decision of one pending decision. */
export const DECISION_LABELS = ['موافق بالتوصية', 'آخر'] as const;

/** ⭐⭐⭐ The two options of one pending decision. */
export const OPTION_LABELS = ['الخيار (أ)', 'الخيار (ب)'] as const;

/** ⭐⭐⭐ The sign of the option that is the recommendation of the repository. */
export const RECOMMENDED_OPTION = 'الخيار (أ)';

/**
 * ⭐⭐⭐ The Arabic marks that the comparison ignores.
 * ⭐ The range holds the marks only ⇒ and it leaves the digits of the
 *   Arabic-Indic writing (٠-٩) alone ⇒ because a date is a date and
 *   the guard has to read it.
 */
const ARABIC_MARKS = /[ً-ٟـٰ]/g;

/** ⭐⭐⭐ The digits of the Arabic-Indic writing and their value. */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

// ============================================================
// ⭐ النموذج
// ============================================================

/** ⭐ One finding of the list. */
export interface FindingEntry {
  /** ⭐⭐⭐ The identifier of the finding (the key of the sheet). */
  readonly id: string;
  /** ⭐ The severity as the list writes it. */
  readonly severity: string;
  /** ⭐ The title as the list writes it. */
  readonly title: string;
  /** ⭐ The file the finding is about. */
  readonly file: string;
  /** ⭐ The line the finding is about. */
  readonly line: number;
  /** ⭐⭐⭐ The object as it is in the file (the fingerprint covers it). */
  readonly raw: Readonly<Record<string, unknown>>;
}

/** ⭐⭐⭐ One defect of the sheet. */
export interface SignoffDefect {
  /** ⭐⭐⭐ The code of the defect (the machine name). */
  readonly code: string;
  /** ⭐⭐⭐ What the defect is about (the identifier · the decision · the mark). */
  readonly subject: string;
  /** ⭐⭐⭐ The sentence that says what is wrong. */
  readonly detail: string;
}

/** ⭐⭐⭐ One decision of the sheet and its state. */
export interface DecisionState {
  /** ⭐⭐⭐ The key of the decision (`D-8`). */
  readonly key: string;
  /** ⭐⭐⭐ Is the decision in the sheet? */
  readonly present: boolean;
  /** ⭐⭐⭐ How many times the sheet names it. */
  readonly count: number;
  /** ⭐⭐⭐ Is the decision signed (a ticked box and a written text)? */
  readonly signed: boolean;
  /** ⭐⭐⭐ The option that the owner chose (the empty string when there is none). */
  readonly option: string;
}

/** ⭐⭐⭐ The state of the official sheet of the signature. */
export interface SignatureSummary {
  /** ⭐⭐⭐ Is the official sheet of the signature there? */
  readonly present: boolean;
  /** ⭐⭐⭐ How many findings the owner accepted. */
  readonly accepted: number;
  /** ⭐⭐⭐ How many findings the owner rejected. */
  readonly rejected: number;
  /** ⭐⭐⭐ The fingerprint of the list that was signed. */
  readonly fingerprint: string;
  /** ⭐⭐⭐ The signature of the owner (the digest of the decisions). */
  readonly signature: string;
}

/** ⭐⭐⭐ The whole report of the sheet. */
export interface SignoffReport {
  /** ⭐⭐⭐ Does the sheet hold no defect? */
  readonly ok: boolean;
  /** ⭐⭐⭐ How many findings the list carries. */
  readonly findings: number;
  /** ⭐⭐⭐ The defects of the sheet. */
  readonly defects: readonly SignoffDefect[];
  /** ⭐⭐⭐ The three decisions and their state. */
  readonly decisions: readonly DecisionState[];
  /** ⭐⭐⭐ The state of the official sheet of the signature. */
  readonly signature: SignatureSummary;
}

// ============================================================
// ⭐ القراء
// ============================================================

/** ⭐⭐⭐ Strips the Arabic marks and folds the spaces (the comparison). */
export function stripMarks(text: string): string {
  return text.replace(ARABIC_MARKS, '').replace(/\s+/g, ' ').trim();
}

/** ⭐⭐⭐ Removes the backticks of a cell and folds its spaces (the comparison). */
export function normalizeCell(cell: string): string {
  return stripMarks(cell.replace(/`/g, ''));
}

/** ⭐⭐⭐ How many times the token stands in the text (with its borders). */
export function countOccurrences(text: string, token: string): number {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`, 'g');
  return (text.match(pattern) ?? []).length;
}

/** ⭐⭐⭐ Reads the list of the findings (and it refuses a broken one). */
export function parseFindings(text: string): FindingEntry[] {
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed)) throw new Error('the list of the findings is not an array');
  const out: FindingEntry[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    const record = (item ?? {}) as Record<string, unknown>;
    const id = typeof record['id'] === 'string' ? record['id'].trim() : '';
    if (id === '') throw new Error('a finding of the list carries no identifier');
    if (seen.has(id)) throw new Error(`the finding \`${id}\` appears twice in the list`);
    seen.add(id);
    out.push({
      id,
      severity: typeof record['severity'] === 'string' ? record['severity'] : '',
      title: typeof record['title'] === 'string' ? record['title'] : '',
      file: typeof record['file'] === 'string' ? record['file'] : '',
      line: typeof record['line'] === 'number' ? record['line'] : 0,
      raw: record,
    });
  }
  return out;
}

/** ⭐⭐⭐ The rows of the table of the sheet (every line that is a row). */
export function tableRows(sheetText: string): string[] {
  return sheetText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|') && line.endsWith('|'));
}

/** ⭐⭐⭐ The cells of one line of a table (the empty list when it is not a row). */
export function cellsOf(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return [];
  return trimmed.slice(1, -1).split('|').map((cell) => cell.trim());
}

/** ⭐⭐⭐ Is this line the separator of a table (a row of dashes)? */
export function isSeparatorRow(line: string): boolean {
  return /^\|[\s|:-]+\|$/.test(line.trim());
}

/** ⭐⭐⭐ The name of a cell without its marks of writing (the stars and the backticks). */
export function bareCell(cell: string): string {
  return cell.replace(/[*`]/g, '').trim();
}

/** ⭐⭐⭐ The identifier that a cell carries (the empty string when it carries none). */
export function idIn(cell: string): string {
  const match = cell.match(FINDING_ID);
  return match ? match[0] : '';
}

/** ⭐⭐⭐ The mark that stands right before the label in the cell (empty when there is none). */
export function markBefore(cell: string, label: string): string {
  const at = cell.indexOf(stripMarks(label));
  if (at < 0) return '';
  const before = cell.slice(0, at).trimEnd();
  const last = before.slice(-1);
  return BOX_MARKS.includes(last) ? last : '';
}

/** ⭐⭐⭐ The date of a text in the form `YYYY-MM-DD` (empty when there is no date). */
export function normalizeDate(text: string): string {
  const western = text.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
  const iso = western.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad2(iso[2] as string)}-${pad2(iso[3] as string)}`;
  const other = western.match(/(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})/);
  if (other) return `${other[3]}-${pad2(other[2] as string)}-${pad2(other[1] as string)}`;
  return '';
}

/** ⭐⭐⭐ Two digits (the zero of the month and the zero of the day). */
function pad2(value: string): string {
  return value.length === 1 ? `0${value}` : value;
}

/** ⭐⭐⭐ The columns of the table of the findings (the row that names them). */
export interface FindingsColumns {
  /** ⭐⭐⭐ The line of the header of the table. */
  readonly header: number;
  /** ⭐⭐⭐ The column of the identifier. */
  readonly id: number;
  /** ⭐⭐⭐ The column of the decision. */
  readonly decision: number;
  /** ⭐⭐⭐ The column of the note of the owner. */
  readonly note: number;
}

/** ⭐⭐⭐ Finds the columns of the table of the findings (the null when there is no table). */
export function findingsColumns(sheetText: string): FindingsColumns | null {
  const lines = sheetText.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const cells = cellsOf(lines[index] ?? '').map(bareCell);
    const id = cells.indexOf(COLUMN_ID);
    const decision = cells.indexOf(COLUMN_DECISION);
    const note = cells.indexOf(COLUMN_NOTE);
    if (id < 0 || decision < 0 || note < 0) continue;
    return { header: index, id, decision, note };
  }
  return null;
}

/** ⭐ One row of a table with its cells. */
export interface SheetRow {
  /** ⭐⭐⭐ The line of the row. */
  readonly line: string;
  /** ⭐⭐⭐ The cells of the row. */
  readonly cells: readonly string[];
}

/** ⭐⭐⭐ The rows of the table of the findings (the ones that follow its header). */
export function findingRows(sheetText: string, columns: FindingsColumns): SheetRow[] {
  const lines = sheetText.split('\n');
  const out: SheetRow[] = [];
  for (let index = columns.header + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!line.trim().startsWith('|')) break;
    if (isSeparatorRow(line)) continue;
    out.push({ line, cells: cellsOf(line) });
  }
  return out;
}

/** ⭐ One section of the sheet (a heading and the lines that follow it). */
export interface SheetSection {
  /** ⭐⭐⭐ The heading of the section. */
  readonly heading: string;
  /** ⭐⭐⭐ The lines of the section. */
  readonly lines: readonly string[];
}

/** ⭐⭐⭐ Splits the sheet into its sections (the headings of `###`). */
export function sectionsOf(sheetText: string): SheetSection[] {
  const out: SheetSection[] = [];
  let current: SheetSection | null = null;
  for (const line of sheetText.split('\n')) {
    if (line.trim().startsWith('###')) {
      current = { heading: line.trim(), lines: [] };
      out.push(current);
      continue;
    }
    if (current !== null) current.lines.push(line);
  }
  return out;
}

/** ⭐⭐⭐ The row of the section whose first cell is the label (the null when there is none). */
export function rowByLabel(section: SheetSection, label: string): SheetRow | null {
  for (const line of section.lines) {
    const cells = cellsOf(line);
    if (cells.length < 2) continue;
    if (bareCell(cells[0] ?? '') !== label) continue;
    return { line, cells };
  }
  return null;
}

/** ⭐⭐⭐ The rows of the table of the signature (the ones that follow its header). */
export function signatureRows(sheetText: string): SheetRow[] {
  const lines = sheetText.split('\n');
  let start = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const names = cellsOf(lines[index] ?? '').map(bareCell);
    if (!names.includes(COLUMN_DATE)) continue;
    if (!names.includes(COLUMN_NAME)) continue;
    if (!names.includes(COLUMN_SIGNATURE)) continue;
    start = index;
    break;
  }
  if (start < 0) return [];
  const out: SheetRow[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!line.trim().startsWith('|')) break;
    if (isSeparatorRow(line)) continue;
    out.push({ line, cells: cellsOf(line) });
  }
  return out;
}

/** ⭐⭐⭐ The columns of the table of the signature (the names and their places). */
export function signatureColumns(sheetText: string): { date: number; name: number; seal: number } | null {
  const lines = sheetText.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const names = cellsOf(lines[index] ?? '').map(bareCell);
    const date = names.indexOf(COLUMN_DATE);
    const name = names.indexOf(COLUMN_NAME);
    const seal = names.indexOf(COLUMN_SIGNATURE);
    if (date < 0 || name < 0 || seal < 0) continue;
    return { date, name, seal };
  }
  return null;
}

/** ⭐⭐⭐ The text of the decision of the owner (the marks and the labels are gone). */
export function decisionText(cell: string): string {
  return normalizeCell(cell)
    .replace(/[☐☑☒✔❎✅]/g, ' ')
    .replace(/موافق بالتوصية/g, ' ')
    .replace(/آخر/g, ' ')
    .replace(/\(اكتبه\)/g, ' ')
    .replace(/____/g, ' ')
    .replace(/[·:—–\-()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// ⭐⭐⭐ THE CHECK — the six proofs
// ============================================================

/**
 * ⭐⭐⭐ THE CHECK OF THE SHEET.
 * ⭐ It takes the text of the sheet, the list of the findings and the
 *   official sheet of the signature ⇒ and it returns the defects it
 *   finds (an empty list means that the sheet is signed as the owner
 *   signed it).
 */
export function checkSignoffSheet(
  sheetText: string,
  findings: readonly FindingEntry[],
  signature: SignatureSheet | null,
  currentFingerprint: string,
): SignoffReport {
  const defects: SignoffDefect[] = [];
  const known = new Set(findings.map((finding) => finding.id));
  const columns = findingsColumns(sheetText);
  const rows = columns ? findingRows(sheetText, columns) : [];
  const rowOf = new Map<string, SheetRow>();
  const tickedOf = new Map<string, string>();

  // ① every finding exactly once, and in a row that carries one ticked box.
  for (const finding of findings) {
    const count = countOccurrences(sheetText, finding.id);
    if (count === 0) {
      defects.push({
        code: 'finding_missing',
        subject: finding.id,
        detail: 'the sheet does not carry this finding',
      });
      continue;
    }
    if (count > 1) {
      defects.push({
        code: 'finding_duplicated',
        subject: finding.id,
        detail: `the sheet carries this finding ${count} times`,
      });
    }
    const row = rows.find((entry) => idIn(entry.cells[columns?.id ?? 0] ?? '') === finding.id);
    if (!row || !columns) {
      defects.push({
        code: 'finding_row_absent',
        subject: finding.id,
        detail: 'the finding is not presented in a row of the table',
      });
      continue;
    }
    rowOf.set(finding.id, row);
    const cell = normalizeCell(row.cells[columns.decision] ?? '');
    const ticks: string[] = [];
    for (const label of CHOICE_LABELS) {
      const mark = markBefore(cell, label);
      if (mark === '') {
        defects.push({
          code: 'choice_box_absent',
          subject: `${finding.id} · ${label}`,
          detail: 'the row of the finding does not carry a box for this decision',
        });
        continue;
      }
      if (mark === TICK_MARK) ticks.push(label);
    }
    if (ticks.length === 0) {
      defects.push({
        code: 'choice_not_ticked',
        subject: finding.id,
        detail: 'the row of the finding carries no ticked box',
      });
    } else if (ticks.length > 1) {
      defects.push({
        code: 'choice_ticked_twice',
        subject: finding.id,
        detail: `the row of the finding carries ${ticks.length} ticked boxes`,
      });
    } else if (ticks[0] !== APPROVE_LABEL) {
      defects.push({
        code: 'choice_ticked_wrong',
        subject: `${finding.id} · ${ticks[0]}`,
        detail: 'the ticked box of the row is not the box of the owner that fixes the finding',
      });
    }
    tickedOf.set(finding.id, ticks[0] ?? '');
  }

  // ② the note of the owner is written, and it carries the date.
  const signatureDate = signature ? normalizeDate(signature.signed_at) : '';
  for (const finding of findings) {
    const row = rowOf.get(finding.id);
    if (!row || !columns) continue;
    const note = normalizeCell(row.cells[columns.note] ?? '');
    if (note === '') {
      defects.push({
        code: 'owner_note_empty',
        subject: finding.id,
        detail: 'the note of the owner is empty',
      });
      continue;
    }
    const date = normalizeDate(note);
    if (date === '') {
      defects.push({
        code: 'owner_note_without_date',
        subject: finding.id,
        detail: 'the note of the owner carries no date',
      });
      continue;
    }
    if (signatureDate !== '' && date !== signatureDate) {
      defects.push({
        code: 'owner_note_date_mismatch',
        subject: finding.id,
        detail: `the note of the owner carries the date ${date} and the signature carries ${signatureDate}`,
      });
    }
  }

  // ③ the three pending decisions are there, and every one of them is signed.
  const sections = sectionsOf(sheetText);
  const decisions: DecisionState[] = [];
  for (const key of REQUIRED_DECISIONS) {
    const count = countOccurrences(sheetText, key);
    const section = sections.find((entry) => entry.heading.includes(key));
    if (!section) {
      defects.push({
        code: 'decision_missing',
        subject: key,
        detail: 'the pending decision is not in the sheet',
      });
      decisions.push({ key, present: false, count, signed: false, option: '' });
      continue;
    }
    const options = rowByLabel(section, ROW_OPTIONS);
    const decision = rowByLabel(section, ROW_DECISION);
    if (!options) {
      defects.push({
        code: 'decision_options_absent',
        subject: key,
        detail: 'the decision carries no row of its options',
      });
    }
    if (!decision) {
      defects.push({
        code: 'decision_row_absent',
        subject: key,
        detail: 'the decision carries no row of the decision of the owner',
      });
      decisions.push({ key, present: true, count, signed: false, option: '' });
      continue;
    }
    const optionCell = normalizeCell(options.cells[1] ?? '');
    const optionTicks = OPTION_LABELS.filter((label) => markBefore(optionCell, label) === TICK_MARK);
    if (optionTicks.length === 0) {
      defects.push({
        code: 'decision_option_absent',
        subject: key,
        detail: 'the options of the decision carry no ticked option',
      });
    } else if (optionTicks.length > 1) {
      defects.push({
        code: 'decision_option_twice',
        subject: key,
        detail: 'the options of the decision carry two ticked options',
      });
    }
    const decisionCell = normalizeCell(decision.cells[1] ?? '');
    const decisionTicks = DECISION_LABELS.filter((label) => markBefore(decisionCell, label) === TICK_MARK);
    if (decisionTicks.length === 0) {
      defects.push({
        code: 'decision_box_absent',
        subject: key,
        detail: 'the decision of the owner carries no ticked box',
      });
    } else if (decisionTicks.length > 1) {
      defects.push({
        code: 'decision_box_twice',
        subject: key,
        detail: 'the decision of the owner carries two ticked boxes',
      });
    }
    const recommended = decisionTicks.includes(DECISION_LABELS[0]);
    if (optionTicks.length === 1 && recommended !== (optionTicks[0] === RECOMMENDED_OPTION)) {
      defects.push({
        code: 'decision_inconsistent',
        subject: key,
        detail: 'the ticked box of the owner does not agree with the option that he chose',
      });
    }
    if (decisionCell.includes('____')) {
      defects.push({
        code: 'decision_placeholder',
        subject: key,
        detail: 'the decision of the owner still carries the empty line of the template',
      });
    }
    const written = decisionText(decision.cells[1] ?? '');
    if (written === '') {
      defects.push({
        code: 'decision_not_written',
        subject: key,
        detail: 'the decision of the owner carries no written decision',
      });
    }
    if (normalizeDate(decision.cells[1] ?? '') === '') {
      defects.push({
        code: 'decision_without_date',
        subject: key,
        detail: 'the decision of the owner carries no date',
      });
    }
    decisions.push({
      key,
      present: true,
      count,
      signed: optionTicks.length === 1 && decisionTicks.length === 1 && written !== '',
      option: optionTicks[0] ?? '',
    });
  }

  // ④ the table of the signature is complete.
  const sealColumns = signatureColumns(sheetText);
  const seals = signatureRows(sheetText);
  if (!sealColumns || seals.length === 0) {
    defects.push({
      code: 'signature_table_absent',
      subject: 'جدول التوقيع',
      detail: 'the sheet carries no table of the signature',
    });
  }
  for (const row of seals) {
    const label = bareCell(row.cells[0] ?? '');
    const date = sealColumns ? normalizeDate(row.cells[sealColumns.date] ?? '') : '';
    const name = sealColumns ? normalizeCell(row.cells[sealColumns.name] ?? '') : '';
    const seal = sealColumns ? normalizeCell(row.cells[sealColumns.seal] ?? '') : '';
    if (date === '') {
      defects.push({
        code: 'signature_date_empty',
        subject: label,
        detail: 'the row of the table of the signature carries no date',
      });
    }
    if (name === '') {
      defects.push({
        code: 'signature_name_empty',
        subject: label,
        detail: 'the row of the table of the signature carries no name',
      });
    }
    if (seal === '') {
      defects.push({
        code: 'signature_empty',
        subject: label,
        detail: 'the row of the table of the signature carries no signature',
      });
    } else if (signature && signature.signature !== '' && seal !== signature.signature) {
      defects.push({
        code: 'signature_cell_mismatch',
        subject: label,
        detail: 'the signature of the row is not the signature of the official sheet',
      });
    }
    if (date !== '' && signatureDate !== '' && date !== signatureDate) {
      defects.push({
        code: 'signature_date_mismatch',
        subject: label,
        detail: `the row carries the date ${date} and the signature carries ${signatureDate}`,
      });
    }
    if (name !== '' && signature && signature.signed_by !== '' && name !== signature.signed_by) {
      defects.push({
        code: 'signature_name_mismatch',
        subject: label,
        detail: 'the name of the row is not the name that signed the official sheet',
      });
    }
  }

  // ⑤ no ticked mark outside the nine rows and the three decisions.
  const allowed = new Set<string>();
  for (const row of rows) {
    const id = idIn(row.cells[columns?.id ?? 0] ?? '');
    if (id !== '' && known.has(id)) allowed.add(row.line);
  }
  for (const section of sections) {
    for (const label of [ROW_OPTIONS, ROW_DECISION]) {
      const row = rowByLabel(section, label);
      if (row) allowed.add(row.line);
    }
  }
  for (const line of sheetText.split('\n')) {
    const mark = FILLED_MARKS.find((entry) => line.includes(entry));
    if (mark === undefined) continue;
    if (allowed.has(line)) continue;
    defects.push({
      code: 'mark_outside',
      subject: mark,
      detail: 'a ticked mark stands outside the rows of the findings and the cells of the decisions',
    });
  }

  // ⑥ the signed sheet agrees with the official sheet of the signature.
  let accepted = 0;
  let rejected = 0;
  if (!signature) {
    defects.push({
      code: 'signature_sheet_absent',
      subject: SIGNATURE_RELATIVE,
      detail: 'the official sheet of the signature is not there',
    });
  } else {
    if (signature.valid === false) {
      defects.push({
        code: 'signature_voided',
        subject: 'ورقة التوقيع الرسمية',
        detail: 'the official sheet of the signature was voided',
      });
    }
    if (signature.signed_by.trim() === '') {
      defects.push({
        code: 'signature_owner_missing',
        subject: 'ورقة التوقيع الرسمية',
        detail: 'the official sheet of the signature carries no name of the owner',
      });
    }
    if (signature.signed_at.trim() === '') {
      defects.push({
        code: 'signature_date_missing',
        subject: 'ورقة التوقيع الرسمية',
        detail: 'the official sheet of the signature carries no date',
      });
    }
    if (signature.list_fingerprint !== currentFingerprint) {
      defects.push({
        code: 'signature_list_changed',
        subject: 'قائمة الملاحظات',
        detail: 'the fingerprint of the list changed after the signature',
      });
    }
    const expected = decisionsDigest({
      list_fingerprint: signature.list_fingerprint,
      signed_by: signature.signed_by,
      signed_at: signature.signed_at,
      decisions: signature.decisions,
    });
    if (signature.signature !== expected) {
      defects.push({
        code: 'signature_tampered',
        subject: 'ورقة التوقيع الرسمية',
        detail: 'the digest of the decisions does not match the sheet — the sheet was written after the signature',
      });
    }
    const verdicts = new Map<string, string[]>();
    for (const row of signature.decisions) {
      const list = verdicts.get(row.id) ?? [];
      list.push(row.verdict);
      verdicts.set(row.id, list);
    }
    for (const finding of findings) {
      const list = verdicts.get(finding.id) ?? [];
      if (list.length === 0) {
        defects.push({
          code: 'verdict_missing',
          subject: finding.id,
          detail: 'the official sheet of the signature carries no verdict for this finding',
        });
        continue;
      }
      if (list.length > 1) {
        defects.push({
          code: 'verdict_duplicated',
          subject: finding.id,
          detail: 'the official sheet of the signature carries two verdicts for this finding',
        });
      }
      const verdict = list[0] ?? '';
      if (!VERDICTS.includes(verdict as 'accepted')) {
        defects.push({
          code: 'verdict_invalid',
          subject: finding.id,
          detail: `the verdict \`${verdict}\` is outside the closed set (${VERDICTS.join(' · ')})`,
        });
        continue;
      }
      if (verdict === 'accepted') accepted += 1;
      else rejected += 1;
      const ticked = tickedOf.get(finding.id) ?? '';
      const expectedLabel = verdict === 'accepted' ? APPROVE_LABEL : REJECT_LABEL;
      if (ticked !== expectedLabel) {
        defects.push({
          code: 'verdict_mismatch',
          subject: finding.id,
          detail: `the verdict is \`${verdict}\` and the sheet ticks \`${ticked}\``,
        });
      }
      const row = signature.decisions.find((entry) => entry.id === finding.id);
      if (row && row.fingerprint !== '' && row.fingerprint !== shortFingerprint(finding)) {
        defects.push({
          code: 'verdict_fingerprint_mismatch',
          subject: finding.id,
          detail: 'the finding changed after the signature — the fingerprint of the verdict is old',
        });
      }
    }
    for (const row of signature.decisions) {
      if (known.has(row.id)) continue;
      defects.push({
        code: 'verdict_unknown',
        subject: row.id,
        detail: 'the official sheet of the signature carries a verdict for a finding that the list does not hold',
      });
    }
  }

  // the identifiers of the sheet that the list does not carry.
  for (const match of sheetText.matchAll(FINDING_ID_PATTERN)) {
    if (known.has(match[0])) continue;
    defects.push({
      code: 'finding_unknown',
      subject: match[0],
      detail: 'the sheet carries an identifier that the list of the findings does not carry',
    });
  }

  return {
    ok: defects.length === 0,
    findings: findings.length,
    defects,
    decisions,
    signature: {
      present: signature !== null,
      accepted,
      rejected,
      fingerprint: signature?.list_fingerprint ?? '',
      signature: signature?.signature ?? '',
    },
  };
}

// ============================================================
// ⭐⭐⭐ THE ROOT OF THE REPOSITORY
// ============================================================

/** ⭐⭐⭐ Does the directory hold the three files that the tool reads? */
export function looksLikeRepository(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, 'tools')) &&
    fs.existsSync(path.join(directory, FINDINGS_RELATIVE))
  );
}

/**
 * ⭐⭐⭐ Finds the root of the repository.
 * ⭐ The walk goes UP ⇒ and at every level it looks at the CHILDREN
 *   too ⇒ because the folder of a wave sits BESIDE the repository
 *   and not inside it ⇒ and the hidden folders are skipped ⇒ because
 *   a shadow of the tree is a copy that must not be measured.
 */
export function findRepositoryRoot(start: string): string | null {
  let current = path.resolve(start);
  for (let level = 0; level < 8; level += 1) {
    if (looksLikeRepository(current)) return current;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const child = path.join(current, entry.name);
      if (looksLikeRepository(child)) return child;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

// ============================================================
// ⭐⭐⭐ THE COMMAND
// ============================================================

/** ⭐⭐⭐ The text of the report. */
export function formatReport(report: SignoffReport): string {
  const lines: string[] = [];
  if (report.ok) {
    lines.push(
      `✅ the sheet is signed as the owner signed it — ${report.findings} findings · ` +
        `${report.decisions.filter((decision) => decision.present).length} decisions · ` +
        `${report.signature.accepted} accepted · 0 defects`,
    );
    return lines.join('\n');
  }
  lines.push(`⛔ the sheet is NOT signed as the owner signed it — ${report.defects.length} defects`);
  report.defects.forEach((defect, index) => {
    lines.push(`  ${index + 1}. \`${defect.code}\` · ${defect.subject} · ${defect.detail}`);
  });
  return lines.join('\n');
}

/** ⭐⭐⭐ The usage of the tool. */
function usage(): string {
  return [
    'usage: node --experimental-strip-types tools/code-review-signoff-check.ts [--root <dir>] [--doc <file>] [--json]',
    '  --root <dir>   the root of the repository (the three files are read inside it)',
    '  --doc <file>   the sheet itself (the default is the one of the repository)',
    '  --json         the report as a machine object',
  ].join('\n');
}

/** ⭐⭐⭐ The entry of the command. */
export function main(argv: readonly string[]): number {
  let root = '';
  let doc = '';
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--root' || argument === '--repo') {
      root = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (argument === '--doc') {
      doc = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      console.log(usage());
      return 0;
    }
    console.error(`⛔ the argument is not known: ${argument}`);
    console.error(usage());
    return 2;
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const repositoryRoot = root !== '' ? path.resolve(root) : (findRepositoryRoot(here) ?? '');
  if (repositoryRoot === '') {
    console.error('⛔ the root of the repository was not found — pass --root <dir>');
    return 2;
  }

  const findingsPath = path.join(repositoryRoot, FINDINGS_RELATIVE);
  const sheetPath = doc !== '' ? path.resolve(doc) : path.join(repositoryRoot, SHEET_RELATIVE);
  const signaturePath = path.join(repositoryRoot, SIGNATURE_RELATIVE);

  let findingsText = '';
  try {
    findingsText = fs.readFileSync(findingsPath, 'utf8');
  } catch {
    console.error(`⛔ the list of the findings could not be read: ${findingsPath}`);
    return 2;
  }
  let sheetText = '';
  try {
    sheetText = fs.readFileSync(sheetPath, 'utf8');
  } catch {
    console.error(`⛔ the sheet could not be read: ${sheetPath}`);
    return 2;
  }
  let findings: FindingEntry[];
  try {
    findings = parseFindings(findingsText);
  } catch (error) {
    console.error(`⛔ the list of the findings is broken: ${(error as Error).message}`);
    return 2;
  }
  const state = readSheet(signaturePath);
  if (state.status === 'missing') {
    console.error(`⛔ the sheet of the signature could not be read: ${signaturePath}`);
    return 2;
  }
  if (state.status === 'broken') {
    console.error(`⛔ the sheet of the signature is broken: ${state.reason}`);
    return 2;
  }

  const currentFingerprint = listFingerprint(findings);
  const report = checkSignoffSheet(sheetText, findings, state.sheet, currentFingerprint);
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatReport(report));
  }
  return report.ok ? 0 : 1;
}

/** ⭐⭐⭐ Is this file the one that the command runs? */
function invokedDirectly(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(entry) === fileURLToPath(import.meta.url);
  }
}

if (invokedDirectly()) {
  process.exit(main(process.argv.slice(2)));
}
