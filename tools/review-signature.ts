#!/usr/bin/env node
// ============================================================
// WASL AI — wave 9 / w9-8 — the signature of the list of the review
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the list of the findings of the review (the nine findings
//   of `docs/wave3/code-review/findings.json`) and it makes ONE
//   question answerable: is the signature of the owner still valid
//   for THIS list?
//   The list carries a FINGERPRINT that is derived from its own
//   content (never written by hand) and the sheet of the signature
//   carries that same fingerprint, so a list that changed after the
//   signature is DETECTED and the old signature is VOID.
//
// ⭐⭐⭐ THE THREE MODES
//   ① `--list` prints every finding: its number, its file, its line,
//   its severity and its short fingerprint;
//   ② `--sign <file>` writes the sheet of the decision: for every
//   finding the verdict of the owner (`accepted` or `rejected`) and
//   the fingerprint of the list that was signed, and the tool NEVER
//   chooses: every verdict comes from the owner;
//   ③ (the default) verifies the sheet that is on the disk: does it
//   match the fingerprint of the list of today, and if the list
//   changed it MARKS THE OLD SIGNATURE AS VOID.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the signature is valid, or there is no signature yet
//   1 = the signature is void, or the list changed, or the sheet is broken
//   2 = a bad call (the list cannot be read, or the arguments are wrong)
//
// ⭐⭐⭐ THE TOOL NEVER WRITES THE TREE
//   The only file it writes is the sheet of the signature that the user
//   names (`--out`, `--sign`), and the invalidation writes that same
//   sheet and nothing else.
//
// ⛔ NO SECRET, NO DATABASE, NO NETWORK: it reads one JSON file and it
//    computes two digests with the built-ins of Node.
// ⛔ It never decides: the verdict of every finding belongs to the
//    owner of the product.
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the vocabulary

/** ⭐⭐⭐ THE SCHEMA of the sheet of the signature. */
export const SIGNATURE_SCHEMA = 'wasl.review.signature.v1';

/** ⭐⭐⭐ THE TWO VERDICTS of the owner (there is no third). */
export const VERDICTS = ['accepted', 'rejected'] as const;

/** ⭐⭐⭐ THE LIST of the findings (the path inside the repository). */
export const DEFAULT_FINDINGS = 'docs/wave3/code-review/findings.json';

/** ⭐⭐⭐ THE SHEET of the signature (the path inside the repository). */
export const DEFAULT_SHEET = 'docs/wave9/review/signature.json';

/** ⭐⭐⭐ THE LENGTH of the short fingerprint of one finding. */
export const SHORT_FINGERPRINT_LENGTH = 12;

// ------------------------------------------------------------ the model

/** ⭐ One finding of the list, with the object it came from. */
export interface Finding {
  /** ⭐⭐⭐ The object as it is in the file (the fingerprint covers it). */
  readonly raw: Readonly<Record<string, unknown>>;
  /** ⭐ The identifier of the finding. */
  readonly id: string;
  /** ⭐ The severity of the finding. */
  readonly severity: string;
  /** ⭐ The file the finding is about. */
  readonly file: string;
  /** ⭐ The line the finding is about. */
  readonly line: number;
  /** ⭐ The title of the finding. */
  readonly title: string;
}

/** ⭐ One verdict of the owner (one finding of the list). */
export interface Decision {
  /** ⭐ The identifier of the finding. */
  readonly id: string;
  /** ⭐⭐⭐ The verdict of the owner (`accepted` · `rejected` · empty). */
  readonly verdict: string;
  /** ⭐⭐⭐ The short fingerprint of the finding the verdict is about. */
  readonly fingerprint: string;
}

/** ⭐⭐⭐ THE SHEET of the signature (the file the owner signs). */
export interface SignatureSheet {
  /** ⭐ The schema of the sheet. */
  readonly schema: string;
  /** ⭐ The list the sheet is about. */
  readonly list_source: string;
  /** ⭐⭐⭐ The fingerprint of the list that was signed. */
  readonly list_fingerprint: string;
  /** ⭐⭐⭐ The fingerprint of the list that was signed before (the void). */
  readonly previous_fingerprint: string;
  /** ⭐ The name of the owner who signed. */
  readonly signed_by: string;
  /** ⭐ The moment of the signature. */
  readonly signed_at: string;
  /** ⭐⭐⭐ The digest of the decisions (the signature itself). */
  readonly signature: string;
  /** ⭐⭐⭐ False when the signature was voided (the list changed). */
  readonly valid: boolean;
  /** ⭐ The moment the signature was voided. */
  readonly invalidated_at: string;
  /** ⭐ The reason the signature was voided. */
  readonly invalidated_reason: string;
  /** ⭐⭐⭐ The fingerprint of the list of today (the proof of the change). */
  readonly current_fingerprint: string;
  /** ⭐⭐⭐ One verdict per finding of the list. */
  readonly decisions: readonly Decision[];
}

/** ⭐⭐⭐ THE REFUSAL of the tool (it carries a code and a reason). */
export class ReviewSignatureError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ReviewSignatureError';
    this.code = code;
  }
}

// ------------------------------------------------------------ the digests

/** ⭐⭐⭐ THE CANONICAL FORM of a value (the keys of an object are sorted). */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const parts = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${parts.join(',')}}`;
}

/** ⭐⭐⭐ THE DIGEST of a text (sha256 · the built-ins of Node only). */
export function digest(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/** ⭐⭐⭐ THE SHORT FINGERPRINT of one finding (derived from its content). */
export function shortFingerprint(finding: Finding): string {
  return digest(canonicalJson(finding.raw)).slice(0, SHORT_FINGERPRINT_LENGTH);
}

/** ⭐⭐⭐ THE ORDER of the rows (the identifier decides, never the position). */
function byId(left: { id: string }, right: { id: string }): number {
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

/** ⭐⭐⭐ THE FINGERPRINT of the whole list (the rows are sorted by id). */
export function listFingerprint(findings: readonly Finding[]): string {
  const rows = [...findings]
    .sort(byId)
    .map((finding) => `${finding.id}=${canonicalJson(finding.raw)}`);
  return digest([`schema=${SIGNATURE_SCHEMA}`, `list=${rows.join('|')}`].join('\n'));
}

/** ⭐⭐⭐ THE DIGEST of the decisions (the signature of the owner). */
export function decisionsDigest(sheet: {
  readonly list_fingerprint: string;
  readonly signed_by: string;
  readonly signed_at: string;
  readonly decisions: readonly Decision[];
}): string {
  const rows = [...sheet.decisions].sort(byId).map((row) => `${row.id}=${row.verdict}`);
  return digest(
    [
      `schema=${SIGNATURE_SCHEMA}`,
      `list_fingerprint=${sheet.list_fingerprint}`,
      `signed_by=${sheet.signed_by}`,
      `signed_at=${sheet.signed_at}`,
      `decisions=${rows.join('|')}`,
    ].join('\n'),
  );
}

// ------------------------------------------------------------ the reading

/** ⭐⭐⭐ READ THE LIST OF THE FINDINGS (it fails closed). */
export function readFindings(file: string): Finding[] {
  if (!fs.existsSync(file)) {
    throw new ReviewSignatureError(
      'review_signature_list_missing',
      `the list of the findings does not exist: ${file}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    throw new ReviewSignatureError(
      'review_signature_list_unreadable',
      `the list of the findings is not a JSON document: ${(error as Error).message}`,
    );
  }
  if (!Array.isArray(parsed)) {
    throw new ReviewSignatureError(
      'review_signature_list_unreadable',
      'the list of the findings is not a list of findings',
    );
  }
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new ReviewSignatureError(
        'review_signature_finding_invalid',
        'a finding of the list is not an object',
      );
    }
    const record = entry as Record<string, unknown>;
    const id = typeof record['id'] === 'string' ? record['id'] : '';
    if (id === '') {
      throw new ReviewSignatureError(
        'review_signature_finding_invalid',
        'a finding of the list carries no identifier',
      );
    }
    if (seen.has(id)) {
      throw new ReviewSignatureError(
        'review_signature_finding_invalid',
        `the finding \`${id}\` appears twice in the list`,
      );
    }
    seen.add(id);
    findings.push({
      raw: record,
      id,
      severity: typeof record['severity'] === 'string' ? record['severity'] : '',
      file: typeof record['file'] === 'string' ? record['file'] : '',
      line: typeof record['line'] === 'number' ? record['line'] : 0,
      title: typeof record['title'] === 'string' ? record['title'] : '',
    });
  }
  return findings;
}

/** ⭐⭐⭐ THE THREE STATES OF THE SHEET ON THE DISK. */
export type SheetState =
  | { readonly status: 'missing' }
  | { readonly status: 'broken'; readonly reason: string }
  | { readonly status: 'ok'; readonly sheet: SignatureSheet };

/** ⭐⭐⭐ READ THE SHEET OF THE SIGNATURE (it never throws). */
export function readSheet(file: string): SheetState {
  if (!fs.existsSync(file)) return { status: 'missing' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    return {
      status: 'broken',
      reason: `the sheet of the signature is not a JSON document: ${(error as Error).message}`,
    };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { status: 'broken', reason: 'the sheet of the signature is not an object' };
  }
  const record = parsed as Record<string, unknown>;
  const decisions = Array.isArray(record['decisions']) ? (record['decisions'] as unknown[]) : [];
  const rows: Decision[] = [];
  for (const entry of decisions) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return { status: 'broken', reason: 'a decision of the sheet is not an object' };
    }
    const row = entry as Record<string, unknown>;
    const id = typeof row['id'] === 'string' ? row['id'] : '';
    if (id === '') {
      return { status: 'broken', reason: 'a decision of the sheet carries no identifier' };
    }
    rows.push({
      id,
      verdict: typeof row['verdict'] === 'string' ? row['verdict'] : '',
      fingerprint: typeof row['fingerprint'] === 'string' ? row['fingerprint'] : '',
    });
  }
  const text = (name: string): string =>
    typeof record[name] === 'string' ? (record[name] as string) : '';
  return {
    status: 'ok',
    sheet: {
      schema: text('schema'),
      list_source: text('list_source'),
      list_fingerprint: text('list_fingerprint'),
      previous_fingerprint: text('previous_fingerprint'),
      signed_by: text('signed_by'),
      signed_at: text('signed_at'),
      signature: text('signature'),
      valid: record['valid'] !== false,
      invalidated_at: text('invalidated_at'),
      invalidated_reason: text('invalidated_reason'),
      current_fingerprint: text('current_fingerprint'),
      decisions: rows,
    },
  };
}

// ------------------------------------------------------------ the sheet

/** ⭐⭐⭐ AN EMPTY SHEET (the list of today, no verdict yet). */
export function emptySheet(
  listSource: string,
  fingerprint: string,
  findings: readonly Finding[],
): SignatureSheet {
  return {
    schema: SIGNATURE_SCHEMA,
    list_source: listSource,
    list_fingerprint: fingerprint,
    previous_fingerprint: '',
    signed_by: '',
    signed_at: '',
    signature: '',
    valid: true,
    invalidated_at: '',
    invalidated_reason: '',
    current_fingerprint: fingerprint,
    decisions: findings.map((finding) => ({
      id: finding.id,
      verdict: '',
      fingerprint: shortFingerprint(finding),
    })),
  };
}

/** ⭐⭐⭐ THE SHEET WITH ITS VOIDED SIGNATURE (the list changed). */
export function voidSheet(
  sheet: SignatureSheet,
  currentFingerprint: string,
  reason: string,
  at: string,
): SignatureSheet {
  return {
    ...sheet,
    valid: false,
    invalidated_at: at,
    invalidated_reason: reason,
    current_fingerprint: currentFingerprint,
  };
}

/** ⭐⭐⭐ THE TEXT OF THE SHEET (the file the owner signs). */
export function renderSheet(sheet: SignatureSheet): string {
  return `${JSON.stringify(sheet, null, 2)}\n`;
}

/** ⭐⭐⭐ WRITE THE SHEET (the only file the tool ever writes). */
export function writeSheet(target: string, sheet: SignatureSheet): boolean {
  if (target === '') return false;
  const folder = path.dirname(target);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(target, renderSheet(sheet), 'utf8');
  return true;
}

// ------------------------------------------------------------ the verification

/** ⭐⭐⭐ THE SIX STATES OF A VERIFICATION. */
export type VerifyStatus =
  | 'valid'
  | 'missing'
  | 'changed'
  | 'incomplete'
  | 'tampered'
  | 'voided';

/** ⭐⭐⭐ THE RESULT OF A VERIFICATION (every number is counted here). */
export interface VerifyResult {
  /** ⭐ The state of the sheet. */
  readonly status: VerifyStatus;
  /** ⭐ The reason of the state (one sentence). */
  readonly detail: string;
  /** ⭐ The findings the owner accepted. */
  readonly accepted: number;
  /** ⭐ The findings the owner rejected. */
  readonly rejected: number;
  /** ⭐ The findings that carry no verdict yet. */
  readonly pending: number;
  /** ⭐ The findings that carry a verdict outside the closed set. */
  readonly wrong: number;
  /** ⭐ The fingerprint of the list of today. */
  readonly currentFingerprint: string;
  /** ⭐ The fingerprint the sheet carries. */
  readonly signedFingerprint: string;
  /** ⭐ The findings whose text changed after the signature. */
  readonly changedFindings: readonly string[];
}

/** ⭐⭐⭐ CHECK THE SHEET AGAINST THE LIST OF TODAY. */
export function verifySheet(
  sheet: SignatureSheet,
  findings: readonly Finding[],
  currentFingerprint: string,
): VerifyResult {
  const base = {
    accepted: 0,
    rejected: 0,
    pending: 0,
    wrong: 0,
    currentFingerprint,
    signedFingerprint: sheet.list_fingerprint,
    changedFindings: [] as readonly string[],
  };

  // ⭐⭐⭐ THE LIST ITSELF: its fingerprint is the proof of its content.
  if (sheet.list_fingerprint !== currentFingerprint) {
    return {
      ...base,
      status: 'changed',
      detail: 'the fingerprint of the list changed after the signature',
    };
  }

  // ⭐⭐⭐ THE FINDINGS ONE BY ONE: the verdict is bound to the text.
  const byId = new Map<string, Decision>();
  for (const row of sheet.decisions) byId.set(row.id, row);
  const changed: string[] = [];
  let accepted = 0;
  let rejected = 0;
  let pending = 0;
  let wrong = 0;
  for (const finding of findings) {
    const row = byId.get(finding.id);
    if (!row) {
      return {
        ...base,
        status: 'changed',
        detail: `the sheet carries no verdict for the finding \`${finding.id}\``,
      };
    }
    if (row.fingerprint !== '' && row.fingerprint !== shortFingerprint(finding)) {
      changed.push(finding.id);
    }
    if (row.verdict === '') pending += 1;
    else if (row.verdict === 'accepted') accepted += 1;
    else if (row.verdict === 'rejected') rejected += 1;
    else wrong += 1;
  }
  if (changed.length > 0) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      changedFindings: changed,
      status: 'changed',
      detail: `the text of the findings changed after the signature: ${changed.join(' · ')}`,
    };
  }
  if (sheet.decisions.length !== findings.length) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'changed',
      detail: 'the sheet carries a verdict for a finding that the list does not hold',
    };
  }

  // ⭐⭐⭐ THE VERDICTS: the closed set, and every finding of the list.
  if (wrong > 0) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'incomplete',
      detail: `${wrong} finding(s) carry a verdict outside the closed set (${VERDICTS.join(' · ')})`,
    };
  }
  if (pending > 0) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'incomplete',
      detail: `${pending} finding(s) carry no verdict yet`,
    };
  }
  if (sheet.signed_by.trim() === '') {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'incomplete',
      detail: 'the sheet carries no name of the owner',
    };
  }

  // ⭐⭐⭐ THE SIGNATURE ITSELF: the digest of the decisions.
  const expected = decisionsDigest({
    list_fingerprint: sheet.list_fingerprint,
    signed_by: sheet.signed_by,
    signed_at: sheet.signed_at,
    decisions: sheet.decisions,
  });
  if (sheet.signature !== expected) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'tampered',
      detail: 'the sheet was written after the signature (the digest of the decisions does not match)',
    };
  }
  if (sheet.valid === false) {
    return {
      ...base,
      accepted,
      rejected,
      pending,
      wrong,
      status: 'voided',
      detail:
        sheet.invalidated_reason === ''
          ? 'the signature was voided'
          : `the signature was voided: ${sheet.invalidated_reason}`,
    };
  }
  return { ...base, accepted, rejected, pending, wrong, status: 'valid', detail: 'the signature matches the list' };
}

// ------------------------------------------------------------ the command line

/** ⭐⭐⭐ WHAT THE COMMAND LINE CARRIES. */
export interface Cli {
  /** ⭐ The root of the tree. */
  readonly root: string;
  /** ⭐ The list of the findings. */
  readonly findings: string;
  /** ⭐ The sheet of the signature. */
  readonly sheet: string;
  /** ⭐ The mode of the run. */
  readonly mode: 'list' | 'sign' | 'verify';
  /** ⭐ The findings the owner accepted on the command line. */
  readonly accept: readonly string[];
  /** ⭐ The findings the owner rejected on the command line. */
  readonly reject: readonly string[];
  /** ⭐ The name of the owner (when the run carries it). */
  readonly signedBy: string;
  /** ⭐ The moment of the signature (when the run carries it). */
  readonly signedAt: string;
  /** ⭐ The machine output. */
  readonly json: boolean;
  /** ⭐ The quiet output. */
  readonly quiet: boolean;
}

/** ⭐⭐⭐ THE USAGE OF THE TOOL. */
export const USAGE =
  'usage: review-signature [--root <dir>] [--findings <file>] [--sign <file>] [--out <file>] [--accept <ids>] [--reject <ids>] [--signed-by <name>] [--signed-at <moment>] [--list] [--json] [--quiet]';

/** ⭐⭐⭐ READ THE COMMAND LINE (it refuses what it does not know). */
export function parseCli(argv: readonly string[]): Cli {
  const root0 = path.resolve(import.meta.dirname, '..');
  let root = root0;
  let findings: string | null = null;
  let sheet: string | null = null;
  let listRequested = false;
  let signRequested = false;
  const accept: string[] = [];
  const reject: string[] = [];
  let signedBy = '';
  let signedAt = '';
  let json = false;
  let quiet = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? '';
    const value = (): string => {
      const next = argv[index + 1];
      if (next === undefined) {
        throw new ReviewSignatureError('review_signature_argument_invalid', `the argument \`${token}\` needs a value`);
      }
      index += 1;
      return next;
    };
    if (token === '--root') {
      root = path.resolve(process.cwd(), value());
    } else if (token === '--findings') {
      findings = path.resolve(process.cwd(), value());
    } else if (token === '--sign') {
      signRequested = true;
      sheet = path.resolve(process.cwd(), value());
    } else if (token === '--out') {
      sheet = path.resolve(process.cwd(), value());
    } else if (token === '--accept') {
      accept.push(...splitIds(value()));
    } else if (token === '--reject') {
      reject.push(...splitIds(value()));
    } else if (token === '--signed-by') {
      signedBy = value();
    } else if (token === '--signed-at') {
      signedAt = value();
    } else if (token === '--list') {
      listRequested = true;
    } else if (token === '--json') {
      json = true;
    } else if (token === '--quiet') {
      quiet = true;
    } else if (token === '--help' || token === '-h') {
      throw new ReviewSignatureError('review_signature_help', USAGE);
    } else {
      throw new ReviewSignatureError('review_signature_argument_invalid', `the argument \`${token}\` is not known`);
    }
  }

  if (listRequested && signRequested) {
    throw new ReviewSignatureError('review_signature_argument_invalid', 'the run cannot list and sign at the same time');
  }
  // ⭐⭐⭐ THE LIST FOLLOWS THE ROOT (unless the run names it).
  if (findings === null) findings = path.join(root, DEFAULT_FINDINGS);
  const mode: 'list' | 'sign' | 'verify' = signRequested
    ? 'sign'
    : listRequested
      ? 'list'
      : 'verify';
  if (sheet === null) sheet = path.join(root, DEFAULT_SHEET);
  return { root, findings, sheet, mode, accept, reject, signedBy, signedAt, json, quiet };
}

/** ⭐⭐⭐ THE IDENTIFIERS OF ONE ARGUMENT (a list separated by a comma). */
function splitIds(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

/** ⭐⭐⭐ THE PATH OF A FILE AS THE OWNER SEES IT (inside the root it is relative). */
export function relativeTo(root: string, file: string): string {
  const relative = path.relative(root, file);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return file;
  return relative.split(path.sep).join('/');
}

// ------------------------------------------------------------ the printing

/** ⭐⭐⭐ PRINT THE LIST (every finding, with its short fingerprint). */
function printList(
  findings: readonly Finding[],
  currentFingerprint: string,
  verdicts: ReadonlyMap<string, string>,
): void {
  process.stdout.write('REVIEW LIST\n');
  process.stdout.write(`  findings    ${findings.length}\n`);
  process.stdout.write(`  fingerprint ${currentFingerprint}\n`);
  for (const [index, finding] of findings.entries()) {
    const verdict = verdicts.get(finding.id) ?? '';
    const mark = verdict === '' ? '·' : verdict;
    process.stdout.write(
      `  ${String(index + 1).padStart(2, ' ')} ${finding.id} ${finding.file}:${finding.line} ${finding.severity} fp=${shortFingerprint(finding)} ${mark}\n`,
    );
  }
}

// ------------------------------------------------------------ the modes

/** ⭐⭐⭐ THE MODE OF THE VERIFICATION (the default of the tool). */
function verifyMode(cli: Cli, findings: readonly Finding[], currentFingerprint: string): number {
  const state = readSheet(cli.sheet);
  if (state.status === 'missing') {
    if (cli.json) {
      process.stdout.write(
        `${JSON.stringify({ status: 'missing', findings: findings.length, fingerprint: currentFingerprint, sheet: cli.sheet }, null, 2)}\n`,
      );
    } else if (!cli.quiet) {
      process.stdout.write('REVIEW SIGNATURE\n');
      process.stdout.write(`  sheet       ${cli.sheet}\n`);
      printList(findings, currentFingerprint, new Map());
      process.stdout.write('THE LIST IS NOT SIGNED YET — there is no signature to void\n');
    }
    return 0;
  }
  if (state.status === 'broken') {
    process.stderr.write(`⛔ ${state.reason}\n`);
    return 1;
  }

  const sheet = state.sheet;
  const result = verifySheet(sheet, findings, currentFingerprint);
  const verdicts = new Map(sheet.decisions.map((row) => [row.id, row.verdict]));

  if (result.status === 'changed') {
    const reason = 'the list changed after the signature';
    const already = sheet.valid === false && sheet.invalidated_reason === reason;
    if (!already) writeSheet(cli.sheet, voidSheet(sheet, currentFingerprint, reason, new Date().toISOString()));
    if (cli.json) {
      process.stdout.write(
        `${JSON.stringify({ status: 'changed', detail: result.detail, sheet: cli.sheet, ...result }, null, 2)}\n`,
      );
    } else {
      process.stderr.write(`⛔ ${result.detail}\n`);
      process.stderr.write('⛔ the old signature is void — the sheet was marked as invalid\n');
      printList(findings, currentFingerprint, verdicts);
    }
    return 1;
  }

  if (result.status !== 'valid') {
    if (cli.json) {
      process.stdout.write(`${JSON.stringify({ status: result.status, detail: result.detail, sheet: cli.sheet, ...result }, null, 2)}\n`);
    } else {
      process.stderr.write(`⛔ ${result.detail}\n`);
      printList(findings, currentFingerprint, verdicts);
    }
    return 1;
  }

  if (cli.json) {
    process.stdout.write(`${JSON.stringify({ status: 'valid', sheet: cli.sheet, ...result }, null, 2)}\n`);
  } else if (!cli.quiet) {
    process.stdout.write('REVIEW SIGNATURE\n');
    process.stdout.write(`  sheet       ${cli.sheet}\n`);
    process.stdout.write(`  signed by   ${sheet.signed_by}\n`);
    process.stdout.write(`  signed at   ${sheet.signed_at}\n`);
    process.stdout.write(`  fingerprint ${currentFingerprint}\n`);
    process.stdout.write(`  accepted    ${result.accepted}\n`);
    process.stdout.write(`  rejected    ${result.rejected}\n`);
    printList(findings, currentFingerprint, verdicts);
    process.stdout.write('REVIEW SIGNATURE OK — the signature matches the list\n');
  }
  return 0;
}

/** ⭐⭐⭐ THE MODE OF THE SIGNATURE (the tool never chooses a verdict). */
function signMode(cli: Cli, findings: readonly Finding[], currentFingerprint: string): number {
  const state = readSheet(cli.sheet);
  if (state.status === 'broken') {
    process.stderr.write(`⛔ ${state.reason}\n`);
    return 1;
  }

  const known = new Set(findings.map((finding) => finding.id));
  for (const id of [...cli.accept, ...cli.reject]) {
    if (!known.has(id)) {
      process.stderr.write(`⛔ the finding \`${id}\` is not in the list\n`);
      return 1;
    }
  }
  for (const id of cli.accept) {
    if (cli.reject.includes(id)) {
      process.stderr.write(`⛔ the finding \`${id}\` is accepted and rejected at the same time\n`);
      return 1;
    }
  }

  const base: SignatureSheet =
    state.status === 'ok'
      ? state.sheet
      : emptySheet(relativeTo(cli.root, cli.findings), currentFingerprint, findings);
  const listChanged = state.status === 'ok' && base.list_fingerprint !== currentFingerprint;

  // ⭐⭐⭐ THE VERDICTS: the sheet first, the command line over it.
  // ⭐⭐⭐ When the list changed the old verdicts are DROPPED: they were
  //     made about the old list, so the owner decides again.
  const verdicts = new Map<string, string>();
  if (!listChanged) {
    for (const row of base.decisions) verdicts.set(row.id, row.verdict);
  }
  for (const id of cli.accept) verdicts.set(id, 'accepted');
  for (const id of cli.reject) verdicts.set(id, 'rejected');
  const decisions: Decision[] = findings.map((finding) => ({
    id: finding.id,
    verdict: verdicts.get(finding.id) ?? '',
    fingerprint: shortFingerprint(finding),
  }));

  const signedBy = cli.signedBy !== '' ? cli.signedBy : base.signed_by;
  const signedAt = cli.signedAt !== '' ? cli.signedAt : base.signed_at;

  const pending = decisions.filter((row) => row.verdict === '');
  const wrong = decisions.filter((row) => row.verdict !== '' && !VERDICTS.includes(row.verdict as 'accepted'));
  if (wrong.length > 0) {
    process.stderr.write('⛔ a verdict of the sheet is outside the closed set (accepted · rejected)\n');
    return 1;
  }

  const draft: SignatureSheet = {
    ...base,
    schema: SIGNATURE_SCHEMA,
    list_source: relativeTo(cli.root, cli.findings),
    list_fingerprint: currentFingerprint,
    previous_fingerprint: listChanged ? base.list_fingerprint : base.previous_fingerprint,
    signed_by: signedBy,
    signed_at: signedAt,
    signature: '',
    valid: true,
    invalidated_at: listChanged
      ? base.invalidated_reason === ''
        ? new Date().toISOString()
        : base.invalidated_at
      : '',
    invalidated_reason: listChanged
      ? base.invalidated_reason === ''
        ? 'the list changed after the signature'
        : base.invalidated_reason
      : '',
    current_fingerprint: currentFingerprint,
    decisions,
  };

  if (listChanged) {
    process.stderr.write('⛔ the list changed after the signature — the old signature is void\n');
  }

  if (pending.length > 0) {
    writeSheet(cli.sheet, draft);
    process.stderr.write(`⛔ ${pending.length} finding(s) carry no verdict yet\n`);
    process.stderr.write(`⛔ the missing ones: ${pending.map((row) => row.id).join(' · ')}\n`);
    process.stderr.write('⛔ the sheet was written with the verdicts of the owner so far\n');
    return 1;
  }
  if (signedBy.trim() === '') {
    writeSheet(cli.sheet, draft);
    process.stderr.write('⛔ the sheet carries no name of the owner\n');
    process.stderr.write('⛔ the sheet was written — the owner signs it, then the tool seals it\n');
    return 1;
  }

  // ⭐⭐⭐ THE MOMENT OF THE SIGNATURE (one value, never two).
  const at = signedAt !== '' ? signedAt : new Date().toISOString();
  const sealed: SignatureSheet = {
    ...draft,
    signed_at: at,
    signature: decisionsDigest({
      list_fingerprint: currentFingerprint,
      signed_by: signedBy,
      signed_at: at,
      decisions,
    }),
  };
  writeSheet(cli.sheet, sealed);

  const accepted = decisions.filter((row) => row.verdict === 'accepted').length;
  const rejected = decisions.filter((row) => row.verdict === 'rejected').length;
  if (cli.json) {
    process.stdout.write(
      `${JSON.stringify({ status: 'signed', sheet: cli.sheet, fingerprint: currentFingerprint, accepted, rejected, findings: findings.length, signature: sealed.signature }, null, 2)}\n`,
    );
  } else {
    process.stdout.write('REVIEW SIGNATURE\n');
    process.stdout.write(`  sheet       ${cli.sheet}\n`);
    process.stdout.write(`  signed by   ${signedBy}\n`);
    process.stdout.write(`  fingerprint ${currentFingerprint}\n`);
    process.stdout.write(`  accepted    ${accepted}\n`);
    process.stdout.write(`  rejected    ${rejected}\n`);
    printList(findings, currentFingerprint, new Map(decisions.map((row) => [row.id, row.verdict])));
    process.stdout.write('THE SHEET IS SEALED — the signature matches the list\n');
  }
  return 0;
}

// ------------------------------------------------------------ the command

/** ⭐⭐⭐ THE COMMAND OF THE TOOL. */
export function main(argv: readonly string[]): number {
  let cli: Cli;
  try {
    cli = parseCli(argv);
  } catch (error) {
    const failure = error as ReviewSignatureError;
    if (failure.code === 'review_signature_help') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    process.stderr.write(`⛔ ${failure.message}\n${USAGE}\n`);
    return 2;
  }

  let findings: Finding[];
  try {
    findings = readFindings(cli.findings);
  } catch (error) {
    const failure = error as ReviewSignatureError;
    process.stderr.write(`⛔ ${failure.message}\n`);
    return 2;
  }
  const currentFingerprint = listFingerprint(findings);

  if (cli.mode === 'list') {
    if (cli.json) {
      process.stdout.write(
        `${JSON.stringify({ findings: findings.length, fingerprint: currentFingerprint, list: findings.map((finding) => ({ id: finding.id, file: finding.file, line: finding.line, severity: finding.severity, fingerprint: shortFingerprint(finding) })) }, null, 2)}\n`,
      );
    } else {
      printList(findings, currentFingerprint, new Map());
    }
    return 0;
  }
  if (cli.mode === 'sign') return signMode(cli, findings, currentFingerprint);
  return verifyMode(cli, findings, currentFingerprint);
}

/** ⭐⭐⭐ THE REAL PATH OF A FILE (the tool runs the same way through any link). */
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
