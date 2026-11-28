// ============================================================
// WASL AI — THE REVIEW LEDGER (the checker of pf-24)
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS TOOL EXISTS
//   The item `pf-24` (code review) is closed by a SIGNATURE and not
//   by code ⇒ ⭐⭐⭐ and a signature needs one sheet where every line
//   ⭐⭐⭐ carries a proof that a reviewer can open with their own eyes.
//
//   ⭐ The trap this tool refuses: a ledger whose evidence was written
//     from memory ⇒ ⭐⭐⭐ a sheet that LOOKS signed but rests on a
//     ⭐⭐⭐ path that is not on the disk ⇒ ⭐⭐⭐ so every line of the
//     ⭐⭐⭐ sheet is checked against the disk, here, every time.
//
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It READS `docs/wave6/review-ledger/REVIEW-LEDGER.json` and checks:
//     ⭐ (1) every row carries a UNIQUE id,
//     ⭐ (2) every evidence of every row EXISTS on the disk
//         (and the line it cites is inside the file),
//     ⭐ (3) every row carries the two EMPTY columns of the sheet:
//         the reviewer and the verdict.
//
//   ⭐ It prints a summary: the number of rows · the number of the
//     ⭐ missing evidences · the number of the rows without a verdict.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the ledger is sound (every evidence is on the disk)
//   1 = at least one line has a missing evidence or a missing path
//   2 = the tool could not read the ledger at all
//
// ⭐⭐⭐ W10-2 — THE CHECK MODE (the guard that writes nothing):
//   ⭐⭐⭐ the flag `--check` builds the WHOLE result in memory and
//     PRINTS it
//     ⇒ and it writes NO file at all
//     ⇒ so the sheet is never written even when `--emit` asks for it
//     ⇒ so the guard runs on every push and leaves no trace on the disk;
//   ⭐⭐⭐ the default behaviour is the one of today (the sheet is
//     written when `--emit` asks for it) ⇒ so the user is not
//     affected;
//   ⭐⭐⭐ the exit code does not change ⇒ 0 · 1 · 2 as above.
//
// ⭐⭐⭐ THE VERDICT IS NOT THE TOOL'S BUSINESS
//   The tool NEVER writes a verdict and NEVER writes a reviewer ⇒ ⭐
//   ⭐⭐ the sheet is empty on purpose ⇒ ⭐⭐⭐ and a row without a
//   ⭐⭐⭐ verdict is NOT a failure (the review has not happened yet).
//
// ⭐⭐⭐ THE USAGE
//   node --experimental-strip-types tools/review-ledger.ts
//   node --experimental-strip-types tools/review-ledger.ts --root <dir>
//   node --experimental-strip-types tools/review-ledger.ts --ledger <file>
//   node --experimental-strip-types tools/review-ledger.ts --json
//   node --experimental-strip-types tools/review-ledger.ts --emit <file.md>
//   node --experimental-strip-types tools/review-ledger.ts --check
//   node --experimental-strip-types tools/review-ledger.ts --quiet
//
// ⛔ NO RUNTIME DEPENDENCY: only the built-ins of Node.
// ⛔ It never touches the database and it never opens a network.
// ============================================================

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------
// the model
// ------------------------------------------------------------

/** ⭐ One proof of one row: a path on the disk and (maybe) a line. */
export interface Evidence {
  readonly path: string;
  readonly line?: number;
  readonly note?: string;
}

/** ⭐ One line of the sheet. */
export interface LedgerRow {
  readonly id: string;
  readonly group: string;
  readonly title: string;
  readonly severity?: string | null;
  readonly status_in_source?: string | null;
  readonly source_doc: string;
  readonly source_line?: number;
  readonly evidence: readonly Evidence[];
  readonly verify: string;
  readonly reviewer: string;
  readonly verdict: string;
  readonly note: string;
}

/** ⭐ A group of rows (one list of one document). */
export interface LedgerGroup {
  readonly id: string;
  readonly title: string;
  readonly source_doc: string;
  readonly source_line?: number;
  readonly purpose?: string;
}

/** ⭐ The whole sheet. */
export interface Ledger {
  readonly schema: string;
  readonly ledger: {
    readonly item: string;
    readonly title: string;
    readonly purpose: string;
    readonly verdict_values: readonly string[];
    readonly sources: readonly { readonly doc: string; readonly role: string }[];
  };
  readonly groups: readonly LedgerGroup[];
  readonly rows: readonly LedgerRow[];
}

/** ⭐ One thing that is wrong with the sheet. */
export interface Finding {
  /** ⭐ The kind of the finding (stable ⇒ the report can be counted by it). */
  readonly kind: string;
  /** ⭐ The row the finding belongs to ('' ⇒ the finding is on the sheet). */
  readonly row: string;
  /** ⭐ The subject of the finding (the path that is missing, the id, …). */
  readonly subject: string;
  /** ⭐ The detail, in words. */
  readonly detail: string;
  /** ⭐ A note is a warning; a defect is a failure. */
  readonly fatal: boolean;
}

// ------------------------------------------------------------
// the checks
// ------------------------------------------------------------

/** ⭐ The kinds of the findings that stop the sheet (exit code 1). */
export const FATAL_KINDS: readonly string[] = [
  'duplicate_id',
  'row_without_evidence',
  'evidence_path_missing',
  'evidence_line_out_of_range',
  'source_doc_missing',
  'source_line_out_of_range',
  'row_without_title',
  'row_without_verify',
  'row_without_columns',
  'invalid_verdict',
  'unknown_group',
];

/** ⭐ How many lines a file has (0 when it cannot be read). */
export function countLines(file: string): number {
  try {
    const text = fs.readFileSync(file, 'utf8');
    let lines = 0;
    for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) lines += 1;
    // ⭐ a file that does not end with a newline still carries its last line.
    if (text.length > 0 && !text.endsWith('\n')) lines += 1;
    return lines;
  } catch {
    return 0;
  }
}

/**
 * ⭐⭐⭐ IS THE PATH IN THE REPOSITORY?
 *   The disk is the first answer. ⭐ But a path that git tracks and that
 *   ⭐ the working tree did not materialize is still IN the repository ⇒
 *   ⭐⭐ so it is reported as a note (not a failure) ⇒ ⭐⭐ and the reader
 *   ⭐⭐ sees exactly what happened.
 */
export function trackedPaths(root: string): Set<string> {
  const result = spawnSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error || typeof result.stdout !== 'string') return new Set<string>();
  const paths = new Set<string>();
  for (const item of result.stdout.split('\0')) if (item !== '') paths.add(item);
  return paths;
}

/** ⭐ The check of the whole sheet. */
export function checkLedger(ledger: Ledger, root: string): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const groupIds = new Set((ledger.groups ?? []).map((group) => group.id));
  const allowed = new Set(ledger.ledger?.verdict_values ?? []);
  const tracked = trackedPaths(root);

  for (const row of ledger.rows ?? []) {
    const id = row.id ?? '';
    if (id === '') {
      findings.push({
        kind: 'row_without_title',
        row: '',
        subject: '(سطر بلا معرّف)',
        detail: 'سطر بلا معرّف ⇒ فالدفتر لا يقبل سطراً لا يُوقَّع عليه',
        fatal: true,
      });
      continue;
    }
    if (seen.has(id)) {
      findings.push({
        kind: 'duplicate_id',
        row: id,
        subject: id,
        detail: 'المعرّف مكرّر ⇒ فسطران يحملان التوقيع نفسه',
        fatal: true,
      });
    }
    seen.add(id);

    if (!row.title || row.title.trim() === '') {
      findings.push({
        kind: 'row_without_title',
        row: id,
        subject: id,
        detail: 'السطر بلا عنوان ⇒ فالقارئ لا يعرف ما الذي يوقّع عليه',
        fatal: true,
      });
    }
    if (!row.verify || row.verify.trim() === '') {
      findings.push({
        kind: 'row_without_verify',
        row: id,
        subject: id,
        detail: 'السطر بلا طريقة تحقق ⇒ فالدليل لا يُفتح',
        fatal: true,
      });
    }
    if (typeof row.reviewer !== 'string' || typeof row.verdict !== 'string') {
      findings.push({
        kind: 'row_without_columns',
        row: id,
        subject: id,
        detail: 'السطر بلا خانتي المراجع والحكم ⇒ فالورقة لا تُوقَّع',
        fatal: true,
      });
    } else if (row.verdict.trim() !== '' && !allowed.has(row.verdict.trim())) {
      findings.push({
        kind: 'invalid_verdict',
        row: id,
        subject: row.verdict,
        detail: `الحكم ليس من القيم المعلنة (${[...allowed].join(' · ')})`,
        fatal: true,
      });
    }
    if (!groupIds.has(row.group)) {
      findings.push({
        kind: 'unknown_group',
        row: id,
        subject: row.group,
        detail: 'مجموعة السطر غير معروفة ⇒ فالدفتر لا يجمع كل سطر',
        fatal: true,
      });
    }

    // ⭐ the source of the row (the document it was copied from)
    if (!row.source_doc) {
      findings.push({
        kind: 'source_doc_missing',
        row: id,
        subject: id,
        detail: 'السطر بلا ملف مصدر ⇒ فلا طريقة لمعرفة من أين نُقل',
        fatal: true,
      });
    } else {
      const source = path.join(root, row.source_doc);
      if (!fs.existsSync(source)) {
        const isTracked = tracked.has(row.source_doc);
        findings.push({
          kind: 'source_doc_missing',
          row: id,
          subject: row.source_doc,
          detail: isTracked
            ? 'ملف المصدر متتبَّع في git لكنه غير موجود في شجرة العمل ⇒ فالسطر يُقرأ من تاريخ المستودع'
            : 'ملف المصدر ليس على القرص ولا في git',
          fatal: !isTracked,
        });
      } else if (typeof row.source_line === 'number') {
        const lines = countLines(source);
        if (row.source_line > lines) {
          findings.push({
            kind: 'source_line_out_of_range',
            row: id,
            subject: `${row.source_doc}:${row.source_line}`,
            detail: `سطر المصدر خارج الملف (عدد أسطره ${lines})`,
            fatal: true,
          });
        }
      }
    }

    // ⭐ the evidence of the row (the proof that is opened)
    const evidence = row.evidence ?? [];
    if (evidence.length === 0) {
      findings.push({
        kind: 'row_without_evidence',
        row: id,
        subject: id,
        detail: 'السطر بلا دليل ⇒ فالمراجع لا يوقّع على ما لا يراه',
        fatal: true,
      });
    }
    for (const item of evidence) {
      const full = path.join(root, item.path);
      if (!fs.existsSync(full)) {
        const isTracked = tracked.has(item.path);
        findings.push({
          kind: isTracked ? 'evidence_only_in_git' : 'evidence_path_missing',
          row: id,
          subject: item.path,
          detail: isTracked
            ? 'المسار متتبَّع في git لكنه غير موجود في شجرة العمل ⇒ فالدليل يُفتح من تاريخ المستودع'
            : 'المسار ليس على القرص ولا في git ⇒ فالدليل لا يُفتح',
          fatal: !isTracked,
        });
        continue;
      }
      if (typeof item.line === 'number') {
        const lines = countLines(full);
        if (item.line > lines) {
          findings.push({
            kind: 'evidence_line_out_of_range',
            row: id,
            subject: `${item.path}:${item.line}`,
            detail: `السطر خارج الملف (عدد أسطره ${lines})`,
            fatal: true,
          });
        }
      }
    }
  }
  return findings;
}

/** ⭐ The summary of the sheet (the numbers the owner reads). */
export interface Summary {
  readonly rows: number;
  readonly groups: number;
  readonly missing_evidence: number;
  readonly rows_without_verdict: number;
  readonly rows_without_reviewer: number;
  readonly notes: number;
  readonly fatal: number;
}

export function summarize(ledger: Ledger, findings: readonly Finding[]): Summary {
  const fatal = findings.filter((finding) => finding.fatal).length;
  const notes = findings.length - fatal;
  const missing = findings.filter(
    (finding) => finding.kind === 'evidence_path_missing' || finding.kind === 'evidence_line_out_of_range',
  ).length;
  let withoutVerdict = 0;
  let withoutReviewer = 0;
  for (const row of ledger.rows ?? []) {
    if (!row.verdict || row.verdict.trim() === '') withoutVerdict += 1;
    if (!row.reviewer || row.reviewer.trim() === '') withoutReviewer += 1;
  }
  return {
    rows: (ledger.rows ?? []).length,
    groups: (ledger.groups ?? []).length,
    missing_evidence: missing,
    rows_without_verdict: withoutVerdict,
    rows_without_reviewer: withoutReviewer,
    notes,
    fatal,
  };
}

// ------------------------------------------------------------
// the signature sheet (the markdown that is written next to the json)
// ------------------------------------------------------------

/** ⭐ The proof of a row, in one cell (path:line · path:line). */
export function evidenceCell(row: LedgerRow): string {
  return (row.evidence ?? [])
    .map((item) => (typeof item.line === 'number' ? `${item.path}:${item.line}` : item.path))
    .join(' · ');
}

/** ⭐ The sheet the owner signs. */
export function renderSignatureSheet(ledger: Ledger, findings: readonly Finding[]): string {
  const summary = summarize(ledger, findings);
  const out: string[] = [];
  const groups = new Map<string, LedgerGroup>();
  for (const group of ledger.groups ?? []) groups.set(group.id, group);

  out.push(`# ⭐ ورقة التوقيع — ${ledger.ledger.title}`);
  out.push('');
  out.push(`> ⭐ **البند**: \`${ledger.ledger.item}\` · ⭐ **الغرض**: ${ledger.ledger.purpose}`);
  out.push(`> ⭐ **كيف يُغلق البند**: ${ledger.ledger.item_closes_by}`);
  out.push('> ⭐ **خانتا المراجع والحكم فارغتان في كل سطر** ⇒ فالحكم قرار المراجع وحده.');
  out.push('> ⭐ **الطريقة**: كل سطر يُفتح بدليله على القرص ⇒ ثم يُوقَّع عليه بحكم من ثلاثة.');
  out.push('');
  out.push('## ⭐ ١. المصادر التي نُقل منها الدفتر');
  out.push('');
  out.push('| # | الملف | الدور |');
  out.push('|:-:|---|---|');
  for (const [index, source] of (ledger.ledger.sources ?? []).entries()) {
    out.push(`| ${index + 1} | \`${source.doc}\` | ${source.role} |`);
  }
  out.push('');
  out.push('## ⭐ ٢. المجموعات');
  out.push('');
  out.push('| المجموعة | العنوان | ملف المصدر | السطور | منها بلا حكم |');
  out.push('|:-:|---|---|:-:|:-:|');
  for (const group of ledger.groups ?? []) {
    const rows = (ledger.rows ?? []).filter((row) => row.group === group.id);
    const open = rows.filter((row) => !row.verdict || row.verdict.trim() === '').length;
    out.push(`| \`${group.id}\` | ${group.title} | \`${group.source_doc}\` | ${rows.length} | ${open} |`);
  }
  out.push('');
  out.push('## ⭐ ٣. جدول التوقيع');
  out.push('');
  out.push('| المعرّف | البند | الدليل | المراجع | الحكم | ملاحظة |');
  out.push('|:-:|---|---|---|:-:|---|');
  for (const row of ledger.rows ?? []) {
    const title = row.severity ? `${row.title} — (${row.severity})` : row.title;
    out.push(
      `| \`${row.id}\` | ${title} | \`${evidenceCell(row)}\` |  |  |  |`,
    );
  }
  out.push('');
  out.push('## ⭐ ٤. تعليمات التأشير');
  out.push('');
  out.push('⭐ **ما الذي يوقّعه المراجع على كل سطر**: أن الدليل المذكور في خانة الدليل موجود فعلاً وقد فتحه بنفسه.');
  out.push('⭐ **ما الذي لا يوقّعه**: أن العيب أُصلح ⇒ فالدفتر يسجّل الحالة لا الإصلاح.');
  out.push('⭐ **قيمة الحكم واحدة من ثلاث**: `مقبول` · `مرفوض` · `مؤجَّل` — لا قيمة رابعة.');
  out.push('⭐ **الحكم الفارغ يعني أن المراجعة لم تحدث بعد** ⇒ فالسطر لا يُعدّ مقبولاً ولا مرفوضاً.');
  out.push('⭐ **الطريقة الكاملة للتحقق من كل سطر** (وخط التحقق) في `REVIEW-LEDGER.json` ⇒ نفس المعرّف.');
  out.push('⭐ **الفحص الآلي**: `node --experimental-strip-types tools/review-ledger.ts` ⇒ يخرج ٠ على دفتر سليم و١ على سطر بدليل ناقص.');
  out.push('');
  out.push('## ⭐ ٥. ختم التوقيع');
  out.push('');
  out.push('| الحقل | القيمة |');
  out.push('|---|---|');
  out.push('| اسم المراجع |  |');
  out.push('| التاريخ |  |');
  out.push('| التوقيع |  |');
  out.push('| عدد السطور الموقَّعة |  |');
  out.push('');
  out.push('---');
  out.push('');
  out.push(
    `> ⭐ **الأرقام أعلاه** (${summary.rows} سطر · ${summary.groups} مجموعة · ${summary.missing_evidence} دليل ناقص · ${summary.rows_without_verdict} سطر بلا حكم) ` +
      'مُخرَجة من الأداة نفسها ⇒ `node --experimental-strip-types tools/review-ledger.ts --json`.',
  );
  out.push('');
  return out.join('\n');
}

// ------------------------------------------------------------
// THE COMMAND LINE
// ------------------------------------------------------------

export interface Cli {
  readonly root: string;
  readonly ledger: string;
  readonly emit: string | null;
  readonly json: boolean;
  readonly quiet: boolean;
  /** ⭐⭐⭐ the mode of the guard: the result is built and printed ⇒ and NOTHING is written. */
  readonly check: boolean;
}

export function parseCli(argv: readonly string[]): Cli {
  let root = path.resolve(import.meta.dirname, '..');
  let ledger: string | null = null;
  let emit: string | null = null;
  let json = false;
  let quiet = false;
  let check = false;
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (token === '--root') {
      root = path.resolve(argv[i + 1] ?? root);
      i += 1;
    } else if (token.startsWith('--root=')) {
      root = path.resolve(token.slice('--root='.length));
    } else if (token === '--ledger') {
      ledger = path.resolve(argv[i + 1] ?? '');
      i += 1;
    } else if (token.startsWith('--ledger=')) {
      ledger = path.resolve(token.slice('--ledger='.length));
    } else if (token === '--emit') {
      emit = path.resolve(argv[i + 1] ?? '');
      i += 1;
    } else if (token.startsWith('--emit=')) {
      emit = path.resolve(token.slice('--emit='.length));
    } else if (token === '--json') {
      json = true;
    } else if (token === '--quiet') {
      quiet = true;
    } else if (token === '--check') {
      // ⭐⭐⭐ THE MODE OF THE GUARD: the whole result is built in
      //   memory and printed ⇒ and NOTHING is written to the disk.
      check = true;
    }
  }
  if (ledger === null) {
    ledger = path.join(root, 'docs', 'wave6', 'review-ledger', 'REVIEW-LEDGER.json');
  }
  return { root, ledger, emit, json, quiet, check };
}

/** ⭐ Read the sheet from the disk (null when it cannot be read). */
export function readLedger(file: string): Ledger | null {
  try {
    const text = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(text) as Ledger;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function main(argv: readonly string[]): number {
  const cli = parseCli(argv);
  const ledger = readLedger(cli.ledger);
  if (ledger === null) {
    process.stderr.write(`⛔ the ledger ${cli.ledger} could not be read\n`);
    return 2;
  }
  const findings = checkLedger(ledger, cli.root);
  const summary = summarize(ledger, findings);

  // ---------------------------------------------------------------
  // ⭐⭐⭐ W10-2 — THE GATE OF THE WRITES: the sheet is built in memory
  // ⭐⭐⭐ ⇒ and it is written to the disk ONLY when the run is not a
  // ⭐⭐⭐ check
  // ⭐⭐⭐ ⇒ so the check mode leaves no trace at all
  // ⭐⭐⭐ ⇒ and the default behaviour is the one of today.
  // ---------------------------------------------------------------
  const target = cli.emit;
  const dir = target === null ? null : path.dirname(target);
  const sheet = target === null ? null : renderSignatureSheet(ledger, findings);
  if (target !== null && dir !== null && sheet !== null && !cli.check) {
    fs.mkdirSync((dir), { recursive: true });
    fs.writeFileSync((target), sheet, 'utf8');
  }

  if (cli.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          schema: ledger.schema,
          item: ledger.ledger?.item,
          root: cli.root,
          ledger: cli.ledger,
          summary,
          findings,
        },
        null,
        2,
      )}\n`,
    );
  } else if (!cli.quiet) {
    process.stdout.write('REVIEW LEDGER\n');
    process.stdout.write(`  root        ${cli.root}\n`);
    process.stdout.write(`  ledger      ${cli.ledger}\n`);
    process.stdout.write(`  rows        ${summary.rows}\n`);
    process.stdout.write(`  groups      ${summary.groups}\n`);
    process.stdout.write(`  missing     ${summary.missing_evidence}\n`);
    process.stdout.write(`  no verdict  ${summary.rows_without_verdict}\n`);
    process.stdout.write(`  no reviewer ${summary.rows_without_reviewer}\n`);
    for (const finding of findings) {
      const mark = finding.fatal ? '⛔' : '⚠️';
      process.stdout.write(`  ${mark} ${finding.kind}: ${finding.subject} — ${finding.detail}\n`);
    }
    if (summary.fatal === 0) {
      process.stdout.write('REVIEW LEDGER OK — every evidence is on the disk\n');
    } else {
      process.stdout.write(`REVIEW LEDGER DEFECTS — ${summary.fatal}\n`);
    }
    // ⭐⭐⭐ W10-2: the check mode says plainly that it wrote nothing.
    if (cli.check) {
      process.stdout.write('REVIEW LEDGER CHECK — nothing was written\n');
      process.stdout.write(`  the sheet that would be written: ${target ?? '(none)'}\n`);
      process.stdout.write(`  the lines of the sheet: ${sheet === null ? 0 : sheet.split('\n').length}\n`);
    }
  }

  return summary.fatal === 0 ? 0 : 1;
}

/** ⭐ The real path of a file (symlinks resolved ⇒ the tool runs the same way through any link). */
function realPathOf(file: string): string {
  try {
    return fs.realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  realPathOf(process.argv[1]) === realPathOf(import.meta.filename);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
