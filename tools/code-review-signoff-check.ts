#!/usr/bin/env node
// ============================================================
// WASL AI — wave 11 / w11-2 — the sheet of the signature of the review
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads TWO files of the repository — the list of the findings
//   (`docs/wave3/code-review/findings.json`) and the sheet that the
//   owner signs (`docs/quality-pilot-package/code-review-signoff.md`)
//   — and it proves ONE thing: THE SHEET IS STILL READY TO BE SIGNED.
//
// ⭐⭐⭐ THE THREE PROOFS
//   ① EVERY FINDING IS PRESENTED EXACTLY ONCE: every identifier of
//     the list appears in the sheet one time and one time only ⇒ so
//     no finding was dropped and no finding was counted twice;
//   ② EVERY CHOICE BOX IS STILL EMPTY: the sheet carries no filled
//     box at all, and the row of every finding carries the three
//     boxes of the decision ⇒ so nobody signed in the name of the
//     owner;
//   ③ THE THREE PENDING DECISIONS ARE THERE: `D-8` · `D-9` · `D-10`
//     are in the sheet ⇒ so every pending decision has a file.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the sheet is ready to be signed
//   1 = at least one defect (a missing finding · a duplicated one · a
//       filled box · a missing decision)
//   2 = a bad call (a file that cannot be read · a bad argument)
// ⭐⭐⭐ THE COMMAND:
//   usage: node --experimental-strip-types tools/code-review-signoff-check.ts [--root <dir>] [--doc <file>] [--json]
// ⭐⭐⭐ THE TOOL NEVER WRITES: it reads two files and it prints.
// ⛔ NO SECRET, NO DATABASE, NO NETWORK, NO SERVER.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================================
// ⭐ The constants of the sheet
// ============================================================

/** ⭐⭐⭐ The list of the findings (the path inside the repository). */
export const FINDINGS_RELATIVE = path.join('docs', 'wave3', 'code-review', 'findings.json');

/** ⭐⭐⭐ The sheet that the owner signs (the path inside the repository). */
export const SHEET_RELATIVE = path.join('docs', 'quality-pilot-package', 'code-review-signoff.md');

/** ⭐⭐⭐ The three pending decisions that the sheet must carry. */
export const REQUIRED_DECISIONS = ['D-8', 'D-9', 'D-10'] as const;

/** ⭐⭐⭐ The three boxes of the decision of one finding. */
export const CHOICE_LABELS = ['موافق على الإصلاح', 'مؤجَّل', 'مرفوض'] as const;

/** ⭐⭐⭐ The empty box (the one the owner ticks). */
export const EMPTY_BOX = '☐';

/** ⭐⭐⭐ The marks of a filled box — the sheet must carry none of them. */
export const FILLED_MARKS = ['☑', '☒', '✔', '❎', '✅'] as const;

/** ⭐⭐⭐ The shape of an identifier of a finding (the shape of `R2-01`). */
export const FINDING_ID_PATTERN = /R\d+-\d+/g;

/**
 * ⭐⭐⭐ The Arabic marks that the comparison ignores.
 * ⭐ The range holds the marks only (the Arabic-Indic digits are
 *   above it) ⇒ so a number written in the sheet is never touched.
 */
const ARABIC_MARKS = /[ً-ٰٟـ]/g;

// ============================================================
// ⭐ The model
// ============================================================

/** ⭐ One finding of the list. */
export interface FindingEntry {
  /** ⭐⭐⭐ The identifier of the finding (the key of the sheet). */
  readonly id: string;
  /** ⭐ The severity as the list writes it. */
  readonly severity: string;
  /** ⭐ The title as the list writes it. */
  readonly title: string;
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
}

// ============================================================
// ⭐ The readers
// ============================================================

/** ⭐⭐⭐ Strips the Arabic marks and folds the spaces (the comparison). */
export function stripMarks(text: string): string {
  return text.replace(ARABIC_MARKS, '').replace(/\s+/g, ' ').trim();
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
  for (const item of parsed) {
    const record = (item ?? {}) as Record<string, unknown>;
    const id = typeof record['id'] === 'string' ? record['id'].trim() : '';
    if (id === '') throw new Error('a finding of the list carries no identifier');
    out.push({
      id,
      severity: typeof record['severity'] === 'string' ? record['severity'] : '',
      title: typeof record['title'] === 'string' ? record['title'] : '',
    });
  }
  return out;
}

/** ⭐⭐⭐ The rows of the table of the sheet. */
export function tableRows(sheetText: string): string[] {
  return sheetText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|') && line.endsWith('|'));
}

// ============================================================
// ⭐⭐⭐ THE CHECK — the three proofs
// ============================================================

/**
 * ⭐⭐⭐ THE CHECK OF THE SHEET.
 * ⭐ It takes the text of the sheet and the list of the findings ⇒
 *   and it returns the defects it finds (an empty list means that
 *   the sheet is ready to be signed).
 */
export function checkSignoffSheet(
  sheetText: string,
  findings: readonly FindingEntry[],
): SignoffReport {
  const defects: SignoffDefect[] = [];
  const rows = tableRows(sheetText);
  const known = new Set(findings.map((finding) => finding.id));

  // ① every finding exactly once, and in a row that carries the boxes.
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
    const row = rows.find((line) => countOccurrences(line, finding.id) > 0);
    if (!row) {
      defects.push({
        code: 'finding_row_absent',
        subject: finding.id,
        detail: 'the finding is not presented in a row of the table',
      });
      continue;
    }
    const normalizedRow = stripMarks(row);
    for (const label of CHOICE_LABELS) {
      const needle = `${EMPTY_BOX} ${stripMarks(label)}`;
      if (!normalizedRow.includes(needle)) {
        defects.push({
          code: 'choice_box_absent',
          subject: `${finding.id} · ${label}`,
          detail: 'the row of the finding does not carry an empty box for this decision',
        });
      }
    }
  }

  // ② no box is filled, and no identifier that the list does not carry.
  for (const mark of FILLED_MARKS) {
    if (sheetText.includes(mark)) {
      defects.push({
        code: 'choice_box_filled',
        subject: mark,
        detail: 'a box of the sheet is filled — the signature belongs to the owner',
      });
    }
  }
  for (const match of sheetText.matchAll(/\[[xX*]\]/g)) {
    defects.push({
      code: 'choice_box_filled',
      subject: match[0],
      detail: 'a box of the sheet is filled — the signature belongs to the owner',
    });
  }
  for (const match of sheetText.matchAll(FINDING_ID_PATTERN)) {
    if (!known.has(match[0])) {
      defects.push({
        code: 'finding_unknown',
        subject: match[0],
        detail: 'the sheet carries an identifier that the list of the findings does not carry',
      });
    }
  }

  // ③ the three decisions are there.
  const decisions: DecisionState[] = REQUIRED_DECISIONS.map((key) => {
    const count = countOccurrences(sheetText, key);
    return { key, present: count > 0, count };
  });
  for (const decision of decisions) {
    if (!decision.present) {
      defects.push({
        code: 'decision_missing',
        subject: decision.key,
        detail: 'the pending decision is not in the sheet',
      });
    }
  }

  return { ok: defects.length === 0, findings: findings.length, defects, decisions };
}

// ============================================================
// ⭐⭐⭐ THE ROOT OF THE REPOSITORY
// ============================================================

/** ⭐⭐⭐ Does the directory hold the two files that the tool reads? */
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
      `✅ the sheet is ready to be signed — ${report.findings} findings · ` +
        `${report.decisions.filter((decision) => decision.present).length} decisions · 0 defects`,
    );
    return lines.join('\n');
  }
  lines.push(`⛔ the sheet is NOT ready to be signed — ${report.defects.length} defects`);
  report.defects.forEach((defect, index) => {
    lines.push(`  ${index + 1}. \`${defect.code}\` · ${defect.subject} · ${defect.detail}`);
  });
  return lines.join('\n');
}

/** ⭐⭐⭐ The usage of the tool. */
function usage(): string {
  return [
    'usage: node --experimental-strip-types tools/code-review-signoff-check.ts [--root <dir>] [--doc <file>] [--json]',
    '  --root <dir>   the root of the repository (the two files are read inside it)',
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

  const report = checkSignoffSheet(sheetText, findings);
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
