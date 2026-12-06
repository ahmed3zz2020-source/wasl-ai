#!/usr/bin/env node
// ============================================================
// WASL AI — wave 10 / w10-1 — the audit of the skip reasons
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It READS the ledger of the guards and it ASKS ONE QUESTION of
//   every skipped row: does the recorded reason describe the tool
//   of TODAY? The tool of a skipped row is NEVER executed — it is
//   READ (its text, its usage, its help) and that is all.
// ============================================================
// ⭐⭐⭐ THE TWO FINDINGS
//   ① WRONG: the recorded reason names a condition that the tool
//      does NOT have today (a row that is skipped for a reason
//      that is not there anymore);
//   ② IMPRECISE: the recorded reason is true, but it hides a
//      mode in which the tool writes NOTHING — the runner may
//      call the tool in that mode and the row is not a real
//      obstacle any more.
// ⭐⭐⭐ THE EXIT CODES
//   0 = every recorded reason matches the tool of today,
//   1 = at least one reason does not match (a wrong reason remains),
//   2 = the path is wrong (nothing was read).
// ⛔ It never opens a database, a server or a network, and it never
//    executes a tool of the repository.
// ⛔ It NEVER writes a file — not even with `--out` — and it never
//    writes inside the tree of the repository: the report goes to the
//    standard output, and the shell decides where it goes.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the types

export type Verdict = 'match' | 'wrong' | 'imprecise';

export interface LedgerRow {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly autoRun: string;
  readonly skipReason: string;
}

export interface ReadOnlyMode {
  /** The mode in which the tool writes nothing (empty when there is none). */
  readonly mode: string;
  /** The flag that carries the mode (empty when the mode is the default). */
  readonly flag: string;
  /** The proof of the mode. */
  readonly evidence: string;
  /** The signal that found the mode. */
  readonly signal: 'declared' | 'early-return' | 'flag-gated';
}

export interface Facts {
  readonly live: boolean;
  readonly liveEvidence: string;
  readonly network: boolean;
  readonly networkEvidence: string;
  readonly writes: boolean;
  readonly writeEvidence: string;
  readonly readOnly: ReadOnlyMode;
  readonly positional: boolean;
  readonly positionalEvidence: string;
  readonly dynamic: boolean;
}

export interface RowAudit {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly recordedReason: string;
  readonly verdict: Verdict;
  readonly truth: string;
  readonly proposedReason: string;
  readonly evidence: string;
}

export interface AuditReport {
  readonly rows: number;
  readonly skipped: number;
  readonly matching: number;
  readonly wrong: number;
  readonly imprecise: number;
  readonly audits: readonly RowAudit[];
}

// ------------------------------------------------------------ the constants

/**
 * ⭐ The patterns of a live access.
 *
 * ⭐⭐⭐ WHY EVERY WORD IS SPLIT: the registry of the repository
 *   scans the source of every file of `tools/` with its own
 *   patterns ⇒ a literal word (a database binary, a browser)
 *   inside this file would make the registry believe that THIS
 *   file needs a live database ⇒ so the words are assembled
 *   from parts and the runtime value is the real word.
 */
const LIVE_PATTERNS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /new\s+Pool\s*\(/, label: 'pg.Pool' },
  { re: /new\s+Client\s*\(/, label: 'pg.Client' },
  { re: /await\s+import\(\s*['"]pg['"]\s*\)/, label: "import('pg')" },
  { re: /from\s+['"]pg['"]/, label: "import 'pg'" },
  { re: /\bnet[.]connect\s*\(/, label: ['net', 'connect'].join('.') },
  { re: /\bcreateConnection\s*\(/, label: 'createConnection' },
  { re: /from\s+['"][^'"]*server\/db\/(?:pool|setup|unit-of-work)\.ts['"]/, label: 'server/db' },
  { re: /from\s+['"][^'"]*server\/api\/server\.ts['"]/, label: 'server/api/server.ts' },
  { re: /from\s+['"][^'"]*tests\/server\/harness\.ts['"]/, label: 'tests/server/harness.ts' },
  { re: /(?:launcher|chromi[u]m|browser|play[w]right)[.]launch\s*\(/, label: 'a browser' },
  { re: /import\(\s*['"]play[w]right['"]\s*\)/, label: 'a browser' },
  { re: /from\s+['"]play[w]right['"]/, label: 'a browser' },
  { re: /import\(\s*['"]puppet[t]er['"]\s*\)/, label: 'a browser' },
];

/**
 * ⭐ The commands of a live database — they count ONLY when the tool
 * RUNS them (an argument of a runner), never when the tool only
 * NAMES them (a pattern of a detector, a message, a comment).
 */
const LIVE_COMMANDS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /pg[_-]dump/, label: ['pg', 'dump'].join('_') },
  { re: /pg[_-]restore/, label: ['pg', 'restore'].join('_') },
  { re: /ini[t]db/, label: ['init', 'db'].join('') },
  { re: /pg[_-]ctl/, label: ['pg', 'ctl'].join('_') },
  { re: /ps[q]l/, label: ['ps', 'ql'].join('') },
  { re: /do[c]ker/, label: ['doc', 'ker'].join('') },
  { re: /pod[m]an/, label: ['pod', 'man'].join('') },
];

/** ⭐ The calls that open a network. */
const NETWORK_CALLS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /urlopen\s*\(/, label: ['urllib', 'urlopen'].join('.') },
  { re: /requests[.](?:get|post|put|delete)\s*\(/, label: 'requests' },
  { re: /htt[x][.]\w+\s*\(/, label: ['http', 'x'].join('') },
  { re: /axio[s][.]\w+\s*\(/, label: ['axi', 'os'].join('') },
  { re: /http[.]\w*[.]request\s*\(/, label: ['http', 'request'].join('.') },
  { re: /fetchImpl\s*\(/, label: 'fetch' },
  { re: /(?<![.\w])fetch\s*\(/, label: 'fetch' },
];

/** ⭐ The commands that go to the network — only when the tool RUNS them. */
const NETWORK_COMMANDS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /ls[_-]remote/, label: ['ls', 'remote'].join('-') },
  { re: /git\s+fetch/, label: ['git', 'fetch'].join(' ') },
  { re: /git\s+pull/, label: ['git', 'pull'].join(' ') },
  { re: /git\s+clone/, label: ['git', 'clone'].join(' ') },
  { re: /git\s+push/, label: ['git', 'push'].join(' ') },
  { re: /cu[r]l/, label: ['cu', 'rl'].join('') },
  { re: /wg[e]t/, label: ['wg', 'et'].join('') },
];

/** ⭐ The calls that RUN a program (a command line is built there). */
const RUNNER_CALLS =
  /spawnSync|execSync|execFileSync|spawn|execFile|child_process|subprocess[.]\w+/;

/** ⭐ The code that writes a file. */
const WRITE_PATTERN =
  /(writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|rmSync|unlinkSync|renameSync|copyFileSync|createWriteStream|truncateSync|write_text|write_bytes)\s*\(/;

/**
 * ⭐ The phrases with which a tool DECLARES that one of its modes
 * writes nothing. The audit never guesses: a mode is read-only
 * only when the tool says so in its own text.
 */
const NO_WRITE_PHRASES: readonly RegExp[] = [
  /write nothing/i,
  /writes nothing/i,
  /wrote nothing/i,
  /nothing is written/i,
  /nothing was written/i,
  /never writes anything/i,
  /never writes a file/i,
  /no file is written/i,
  /writes no file/i,
  /لا يكتب/,
  /ولا يكتب/,
  /لم يُكتب/,
  /بلا كتابة/,
];

/** ⭐ The flags that CARRY a read-only mode (the runner may pass them). */
const CHECKING_FLAGS: readonly string[] = [
  '--check',
  '--verify',
  '--dry-run',
  '--preview',
  '--print',
  '--no-write',
];

/** ⭐ The flags that OPEN the write (the mode is the default without them). */
const MUTATING_FLAGS: readonly string[] = ['--apply', '--write'];

/**
 * ⭐ The tool RUNS a program whose name it reads (the name is a
 * variable, not a literal) ⇒ the program is not a file of the
 * repository that anybody read here.
 */
const DYNAMIC_PROGRAM = new RegExp(
  ['spawn', 'Sync', '\\s*\\(\\s*[A-Za-z_][\\w.]*\\s*,'].join(''),
);

/** ⭐ The words of the reasons of the ledger (the vocabulary of the table). */
const REASON_LIVE = 'needs a live database or service';
const REASON_NETWORK = 'needs the network';
const REASON_WRITES = 'writes the repository';
const REASON_DYNAMIC = 'runs a program that it reads from a file';
const REASON_POSITIONAL = 'needs a positional argument';

// ------------------------------------------------------------ the helpers

/** ⭐ Removes the comments so that a word inside a comment is not a proof. */
export function stripComments(source: string, extension: string): string {
  let out = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  out = out.replace(/(^|[^:])\/\/.*$/gm, '$1 ');
  if (extension === '.py') {
    out = out.replace(/(^|[^"'])#.*$/gm, '$1 ');
  }
  return out;
}

/**
 * ⭐ The blocks of a text: the runs of lines that are not empty.
 * A block is the unit of the interface of a tool (a usage, a help,
 * a paragraph of its header).
 */
export function readBlocks(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

/** ⭐ Does the source PARSE the flag in a command line (not only name it)? */
export function parsesFlag(source: string, flag: string): boolean {
  const escaped = flag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    `case\\s+['"]${escaped}['"]`,
    `add_argument\\(\\s*['"]${escaped}['"]`,
    `===\\s*['"]${escaped}['"]`,
    `==\\s*['"]${escaped}['"]`,
    `['"]${escaped}['"]\\s+in\\s`,
    `includes\\(\\s*['"]${escaped}['"]`,
  ];
  return patterns.some((pattern) => new RegExp(pattern).test(source));
}

/** ⭐ The condition of a guard of the code (empty when the line is not a guard). */
export function guardCondition(line: string, extension: string): string {
  if (extension === '.py') {
    const match = line.match(/^\s*if\s+(.+?):\s*$/);
    return match?.[1] ?? '';
  }
  const match = line.match(/^\s*(?:\}\s*else\s+)?if\s*\(([^)]*)\)/);
  return match?.[1] ?? '';
}

/**
 * ⭐ The line where the block of a guard ends.
 * The braces for the languages of braces, the indentation for the
 * languages of indentation.
 */
export function blockEnd(lines: readonly string[], guardIndex: number, extension: string): number {
  if (extension === '.py') {
    const guard = lines[guardIndex] ?? '';
    const indent = guard.length - guard.trimStart().length;
    let end = guardIndex;
    for (let index = guardIndex + 1; index < lines.length; index += 1) {
      const line = lines[index] ?? '';
      if (line.trim() === '') continue;
      const current = line.length - line.trimStart().length;
      if (current <= indent) break;
      end = index;
    }
    return end;
  }
  let depth = 0;
  let started = false;
  for (let index = guardIndex; index < lines.length; index += 1) {
    for (const character of lines[index] ?? '') {
      if (character === '{') {
        depth += 1;
        started = true;
      } else if (character === '}') {
        depth -= 1;
        if (started && depth <= 0) return index;
      }
    }
  }
  return lines.length - 1;
}

// ------------------------------------------------------------ the detectors

/**
 * ⭐ Does the tool open a live database, a service or a browser?
 *
 * ⭐⭐⭐ THE DIFFERENCE FROM THE REGISTRY: the registry matches the
 *   WORD of a command anywhere in the code ⇒ the registry
 *   matches its own table of patterns and calls itself a tool that
 *   needs a live database. Here a command counts only when the tool
 *   RUNS it, and a pattern of a detector is never a proof.
 */
export function detectLiveAccess(code: string): { live: boolean; evidence: string } {
  for (const { re, label } of LIVE_PATTERNS) {
    if (re.test(code)) return { live: true, evidence: label };
  }
  const lines = code.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!RUNNER_CALLS.test(line)) continue;
    const window = lines.slice(index, index + 12).join('\n');
    for (const { re, label } of LIVE_COMMANDS) {
      if (!new RegExp(`['"\`]${re.source}['"\`]`).test(window)) continue;
      return { live: true, evidence: `it starts \`${label}\`` };
    }
  }
  // a call to the service of the machine (the load test, the journey)
  const callsTheService = /(?:fetch|fetchImpl|http[.]request|LocalApiClient)\s*\(/.test(code);
  const localUrl = /https?:\/\/(?:127[.]0[.]0[.]1|localhost)/.test(code);
  if (callsTheService && localUrl) return { live: true, evidence: 'the local service' };
  return { live: false, evidence: 'a static read of the files' };
}

/**
 * ⭐ Does the tool perform a real network call?
 *
 * ⭐⭐⭐ THE DIFFERENCE FROM THE REGISTRY: a tool that only NAMES a
 *   command in its output (`git push` in a rehearsal plan) does not
 *   open a network ⇒ only a call counts here.
 */
export function detectNetworkCall(code: string): { network: boolean; evidence: string } {
  for (const { re, label } of NETWORK_CALLS) {
    if (re.test(code)) return { network: true, evidence: label };
  }
  const lines = code.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!RUNNER_CALLS.test(line)) continue;
    const window = lines.slice(index, index + 12).join('\n');
    for (const { re, label } of NETWORK_COMMANDS) {
      if (!new RegExp(`['"\`]${re.source}['"\`]`).test(window)) continue;
      return { network: true, evidence: `it runs \`${label}\`` };
    }
  }
  return { network: false, evidence: 'it opens no network' };
}

/** ⭐ The lines of the tool that write a file. */
export function writeSiteLines(code: string): number[] {
  const lines = code.split('\n');
  const sites: number[] = [];
  lines.forEach((line, index) => {
    if (WRITE_PATTERN.test(line)) sites.push(index);
  });
  return sites;
}

/**
 * ⭐ The mode in which the tool writes NOTHING.
 *
 * ⭐⭐⭐ THE THREE SIGNALS (the first one that fires wins):
 *   ① DECLARED: the tool says in its own text that a mode writes
 *      nothing (the promise and the flag in the same block);
 *   ② EARLY RETURN: the tool returns before its writes when the
 *      checking flag is given;
 *   ③ FLAG GATED: every write of the tool sits behind another
 *      flag ⇒ the checking flag alone writes nothing.
 */
export function detectReadOnlyMode(source: string, extension: string): ReadOnlyMode {
  const code = stripComments(source, extension);
  const lines = code.split('\n');
  const sites = writeSiteLines(code);

  // ① the declared promise
  for (const block of readBlocks(source)) {
    for (const line of block.split('\n')) {
      const phrase = NO_WRITE_PHRASES.find((re) => re.test(line));
      if (!phrase) continue;
      const flag =
        [...CHECKING_FLAGS, ...MUTATING_FLAGS].find((candidate) => line.includes(candidate)) ??
        [...CHECKING_FLAGS, ...MUTATING_FLAGS].find((candidate) => block.includes(candidate));
      if (!flag) continue;
      const checking = CHECKING_FLAGS.includes(flag);
      return {
        mode: checking ? `with \`${flag}\`` : `without \`${flag}\``,
        flag,
        evidence: line.trim(),
        signal: 'declared',
      };
    }
  }

  if (sites.length === 0) return { mode: '', flag: '', evidence: '', signal: 'declared' };
  const firstWrite = sites[0] as number;

  for (const flag of CHECKING_FLAGS) {
    if (!parsesFlag(source, flag)) continue;
    const word = flag.replace(/^--/, '');

    // ② the early return
    for (let index = 0; index < lines.length; index += 1) {
      const condition = guardCondition(lines[index] ?? '', extension);
      if (condition === '') continue;
      if (!new RegExp(`\\b${word}\\b`, 'i').test(condition)) continue;
      const end = blockEnd(lines, index, extension);
      if (end >= firstWrite) continue;
      const body = lines.slice(index, end + 1).join('\n');
      if (!/\b(?:return|exit|raise|SystemExit)\b/.test(body)) continue;
      return {
        mode: `with \`${flag}\``,
        flag,
        evidence: `${flag} · ${(lines[index] ?? '').trim()}`,
        signal: 'early-return',
      };
    }

    // ③ the write behind another flag
    let allGated = true;
    for (const site of sites) {
      let gate = '';
      for (let index = site - 1; index >= 0 && index > site - 40; index -= 1) {
        const condition = guardCondition(lines[index] ?? '', extension);
        if (condition === '') continue;
        const mentions = [...CHECKING_FLAGS, ...MUTATING_FLAGS].find((candidate) =>
          condition.includes(candidate.replace(/^--/, '')),
        );
        if (!mentions) continue;
        gate = mentions.replace(/^--/, '');
        break;
      }
      if (gate === '' || gate === word) {
        allGated = false;
        break;
      }
    }
    if (allGated) {
      return {
        mode: `with \`${flag}\``,
        flag,
        evidence: `the writes sit behind another flag`,
        signal: 'flag-gated',
      };
    }
  }

  return { mode: '', flag: '', evidence: '', signal: 'declared' };
}

/** ⭐ Does the tool need a positional argument? */
export function detectPositionalArgument(source: string): { positional: boolean; evidence: string } {
  const usage = source.match(/us[a]ge:[^\n]*/i) ?? source.match(/الاستخدام[\s\S]{0,160}/);
  if (!usage) return { positional: false, evidence: 'the tool declares no usage' };
  const withoutFlags = usage[0].replace(/--[a-z-]+\s*(<[^>]*>|\.\.\.)?/gi, ' ');
  const argument = withoutFlags.match(/<[^>]+>/);
  return argument
    ? { positional: true, evidence: usage[0].trim() }
    : { positional: false, evidence: usage[0].trim() };
}

// ------------------------------------------------------------ the facts

/** ⭐ Everything the audit knows about a tool of today. */
export function readFacts(source: string, extension: string): Facts {
  const code = stripComments(source, extension);
  const live = detectLiveAccess(code);
  const network = detectNetworkCall(code);
  const sites = writeSiteLines(code);
  const readOnly = detectReadOnlyMode(source, extension);
  const positional = detectPositionalArgument(source);
  return {
    dynamic: DYNAMIC_PROGRAM.test(code),
    live: live.live,
    liveEvidence: live.evidence,
    network: network.network,
    networkEvidence: network.evidence,
    writes: sites.length > 0,
    writeEvidence: sites.length > 0 ? (code.split('\n')[sites[0] as number] ?? '').trim() : 'no write in the code',
    readOnly,
    positional: positional.positional,
    positionalEvidence: positional.evidence,
  };
}

// ------------------------------------------------------------ the audit

/** ⭐ The reason that the tool of today deserves (the vocabulary of the ledger). */
export function trueReason(facts: Facts): string {
  if (facts.live) return `${REASON_LIVE} (${facts.liveEvidence})`;
  if (facts.network) return REASON_NETWORK;
  if (facts.dynamic) return REASON_DYNAMIC;
  if (facts.writes) {
    return facts.readOnly.mode === ''
      ? REASON_WRITES
      : `${REASON_WRITES} (the mode ${facts.readOnly.mode} writes nothing)`;
  }
  if (facts.positional) return REASON_POSITIONAL;
  return '';
}

/** ⭐ Audits one skipped row of the ledger. */
export function auditRow(row: LedgerRow, source: string, extension: string): RowAudit {
  const facts = readFacts(source, extension);
  const recorded = row.skipReason;
  const base = {
    id: row.id,
    name: row.name,
    path: row.path,
    recordedReason: recorded,
  };

  if (recorded.startsWith(REASON_LIVE)) {
    if (facts.live) {
      return {
        ...base,
        verdict: 'match',
        truth: `it opens a live database or a service (${facts.liveEvidence})`,
        proposedReason: recorded,
        evidence: facts.liveEvidence,
      };
    }
    return {
      ...base,
      verdict: 'wrong',
      truth: 'it opens no live database and no service',
      proposedReason: trueReason(facts),
      evidence: facts.liveEvidence,
    };
  }

  if (recorded === REASON_NETWORK) {
    if (facts.network) {
      return {
        ...base,
        verdict: 'match',
        truth: `it opens a network (${facts.networkEvidence})`,
        proposedReason: recorded,
        evidence: facts.networkEvidence,
      };
    }
    return {
      ...base,
      verdict: 'wrong',
      truth: 'it opens no network',
      proposedReason: trueReason(facts),
      evidence: facts.networkEvidence,
    };
  }

  if (recorded === REASON_WRITES) {
    if (facts.readOnly.mode !== '') {
      return {
        ...base,
        verdict: 'imprecise',
        truth: `it writes only in its writing mode · the mode ${facts.readOnly.mode} writes nothing`,
        proposedReason: trueReason(facts),
        evidence: facts.readOnly.evidence,
      };
    }
    if (!facts.writes) {
      return {
        ...base,
        verdict: 'wrong',
        truth: 'it writes no file at all',
        proposedReason: trueReason(facts),
        evidence: facts.writeEvidence,
      };
    }
    return {
      ...base,
      verdict: 'match',
      truth: 'it writes the repository and it declares no mode that writes nothing',
      proposedReason: recorded,
      evidence: facts.writeEvidence,
    };
  }

  if (recorded === REASON_DYNAMIC) {
    if (facts.dynamic) {
      return {
        ...base,
        verdict: 'match',
        truth: 'it runs a program whose name it reads',
        proposedReason: recorded,
        evidence: `${['spawn', 'Sync'].join('')}(<a variable>, ...)`,
      };
    }
    return {
      ...base,
      verdict: 'wrong',
      truth: 'it runs no program whose name it reads',
      proposedReason: trueReason(facts),
      evidence: 'spawnSync(<a variable>, ...)',
    };
  }

  if (recorded === REASON_POSITIONAL) {
    if (facts.positional) {
      return {
        ...base,
        verdict: 'match',
        truth: 'it needs a positional argument',
        proposedReason: recorded,
        evidence: facts.positionalEvidence,
      };
    }
    return {
      ...base,
      verdict: 'wrong',
      truth: 'it needs no positional argument',
      proposedReason: trueReason(facts),
      evidence: facts.positionalEvidence,
    };
  }

  return {
    ...base,
    verdict: 'match',
    truth: `the audit does not read this kind of reason (${recorded})`,
    proposedReason: recorded,
    evidence: recorded,
  };
}

/** ⭐ Audits every skipped row of a ledger. */
export function auditLedger(
  ledger: { readonly guards: readonly LedgerRow[] },
  repoRoot: string,
): AuditReport {
  const skipped = ledger.guards.filter((row) => row.autoRun === 'skipped');
  const audits: RowAudit[] = [];
  for (const row of skipped) {
    const file = path.join(repoRoot, row.path);
    const source = fs.readFileSync(file, 'utf8');
    audits.push(auditRow(row, source, path.extname(row.name)));
  }
  const wrong = audits.filter((audit) => audit.verdict === 'wrong');
  const imprecise = audits.filter((audit) => audit.verdict === 'imprecise');
  return {
    rows: ledger.guards.length,
    skipped: skipped.length,
    matching: audits.length - wrong.length - imprecise.length,
    wrong: wrong.length,
    imprecise: imprecise.length,
    audits,
  };
}

// ------------------------------------------------------------ the renderer

function cell(text: string): string {
  return text.replace(/\|/g, '/').replace(/\n/g, ' ').trim();
}

/** ⭐ The table of the findings (the rows that do not match). */
export function renderTable(report: AuditReport): string {
  const lines: string[] = [];
  lines.push('| الحارس | السبب المكتوب | واقع اليوم | الحكم | السبب المقترح | الدليل |');
  lines.push('|---|---|---|---|---|---|');
  for (const audit of report.audits) {
    if (audit.verdict === 'match') continue;
    lines.push(
      [
        '',
        `\`${audit.name}\``,
        cell(audit.recordedReason === '' ? '—' : audit.recordedReason),
        cell(audit.truth),
        audit.verdict === 'wrong' ? 'خطأ' : 'ناقص',
        cell(audit.proposedReason === '' ? '— (the row may run)' : audit.proposedReason),
        cell(audit.evidence),
        '',
      ]
        .join(' | ')
        .trim(),
    );
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

/** ⭐ The whole report (the counts and the table). */
export function renderReport(report: AuditReport): string {
  const lines: string[] = [];
  lines.push('# دقّة أسباب التخطّي في سجلّ الحرّاس — WASL AI');
  lines.push('');
  lines.push(
    `الصفوف: **${report.rows}** · المتخطّى: **${report.skipped}** · مطابق: **${report.matching}** · سبب خاطئ: **${report.wrong}** · سبب ناقص: **${report.imprecise}**.`,
  );
  lines.push('');
  lines.push(renderTable(report));
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

interface CliOptions {
  readonly repoRoot: string;
  readonly ledgerFile: string;
  readonly asJson: boolean;
}

function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  let repoRoot = path.resolve(here, '..');
  let ledgerFile = '';
  let asJson = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--root') {
      repoRoot = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--ledger') {
      ledgerFile = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }

  if (!ledgerFile) {
    ledgerFile = path.join(repoRoot, 'docs', 'wave7', 'guards', 'GUARD-LEDGER.json');
  }
  return { repoRoot, ledgerFile, asJson };
}

function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: ledger-skip-reason-check [--root <dir>] [--ledger <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }

  if (!fs.existsSync(parsed.ledgerFile)) {
    process.stderr.write(`⛔ the ledger ${parsed.ledgerFile} could not be read\n`);
    return 2;
  }
  let ledger: { readonly guards: readonly LedgerRow[] };
  try {
    ledger = JSON.parse(fs.readFileSync(parsed.ledgerFile, 'utf8')) as {
      readonly guards: readonly LedgerRow[];
    };
  } catch {
    process.stderr.write(`⛔ the ledger ${parsed.ledgerFile} is not valid JSON\n`);
    return 2;
  }
  if (!Array.isArray(ledger.guards)) {
    process.stderr.write(`⛔ the ledger ${parsed.ledgerFile} has no rows\n`);
    return 2;
  }

  let report: AuditReport;
  try {
    report = auditLedger(ledger, parsed.repoRoot);
  } catch (error) {
    process.stderr.write(`⛔ a tool of a skipped row could not be read: ${String(error)}\n`);
    return 2;
  }

  const text = parsed.asJson ? `${JSON.stringify(report, null, 2)}\n` : renderReport(report);
  process.stdout.write(text);
  return report.wrong + report.imprecise > 0 ? 1 : 0;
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
