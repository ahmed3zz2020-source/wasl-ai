#!/usr/bin/env node
// ============================================================
// WASL AI — wave 7 / w7-8 — the registry of the guards
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It DISCOVERS the guards of the repository BY ITSELF (it never
//   reads a hand-written list) and it writes ONE ledger that shows
//   the owner, in one table: which guard protects what, and which
//   failure stops it from passing.
//
// ⭐⭐⭐ THE THREE SIGNALS OF THE DISCOVERY
//   ① the NAME of the file in `tools/` carries a verb of inspection
//      (`check` · `audit` · `guard` · `scan` · `verify` · `drift`);
//   ② a SCRIPT of `package.json` runs the file (the name of the
//      script is part of the row, and the check verifies that the
//      name is really in `package.json`);
//   ③ a DOCUMENT of the repository (the reports of the waves, the
//      plans, the operations) NAMES the file — the proof that the
//      tool is really part of the quality system.
//
// ⭐⭐⭐ THE ROW OF ONE GUARD
//   name · path · what it protects (one sentence, taken from the
//   header of the tool itself) · what stops it from passing (the
//   exit code 1 of the tool, taken from the header too) · does it
//   need a database (yes/no) · what it produces (a file or an exit
//   code).
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the ledger is sound (every guard of the ledger is on the disk)
//   1 = a name of the ledger has NO file (or a script that is not in
//       `package.json`)
//   2 = the arguments are wrong (nothing was read)
//
// ⭐⭐⭐ THE RUNNER NEVER TOUCHES A DATABASE
//   The runner passes on EVERY guard that declares that it needs no
//   database, and it MARKS the others as `skipped` with the reason.
//   A guard that needs a database is never started: the measurement
//   that runs on the live database must not be disturbed.
// ⛔ It never writes the repository (except the files of `--out`).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// ------------------------------------------------------------ the types

export type WriteRisk = 'never' | 'flag-gated' | 'always';

export interface GuardRow {
  /** The name of the guard without its extension (the id of the row). */
  readonly id: string;
  /** The file name with its extension. */
  readonly name: string;
  /** The path inside the repository, with a forward slash. */
  readonly path: string;
  /** `guard` = it declares an exit-code contract · `tool` = it does not. */
  readonly kind: 'guard' | 'tool';
  /** The scripts of `package.json` that run this file. */
  readonly packageScripts: readonly string[];
  /** One sentence: what the guard protects (taken from the tool). */
  readonly protects: string;
  /** The failure that stops the guard from passing (exit code 1). */
  readonly blocks: string;
  /** Yes when the tool opens a connection to a live database or service. */
  readonly needsDatabase: boolean;
  /** The proof of the answer above (the code that was found). */
  readonly databaseEvidence: string;
  /** Does the tool write inside the repository? */
  readonly writesRepo: WriteRisk;
  /** Does the tool have a mode that reads and writes nothing? */
  readonly readOnlyMode: 'check' | 'apply' | '';
  /** Does the tool need a positional argument to work? */
  readonly requiresArgs: boolean;
  /** Does the tool open a connection to the network? */
  readonly needsNetwork: boolean;
  /** Does the tool run a program that it reads from a file? */
  readonly runsDynamicProgram: boolean;
  /** What the tool produces (a file · a text · an exit code). */
  readonly produces: string;
  /** The command that runs the guard. */
  readonly runCommand: string;
  /** The signals that discovered the guard. */
  readonly discovery: readonly string[];
  /** Does the guard declare an exit-code contract? */
  readonly exitContract: boolean;
  /** May the runner start it without a database? */
  readonly autoRun: 'yes' | 'skipped';
  /** Why the runner does not start it (empty when it may). */
  readonly skipReason: string;
  /** The same reason, in Arabic (the language of the table). */
  readonly skipLabel: string;
}

export interface Ledger {
  readonly schemaVersion: number;
  readonly generatedBy: string;
  readonly repoRoot: string;
  readonly discoverySignals: readonly string[];
  readonly counts: {
    readonly rows: number;
    readonly guards: number;
    readonly tools: number;
    readonly needsDatabase: number;
    readonly runnable: number;
    readonly skipped: number;
  };
  readonly guards: readonly GuardRow[];
}

export interface LedgerViolation {
  readonly id: string;
  readonly reason: string;
}

export interface RunRecord {
  readonly id: string;
  readonly path: string;
  readonly status: 'ok' | 'failed' | 'skipped';
  readonly exitCode: number | null;
  readonly durationMs: number;
  readonly reason: string;
  readonly label: string;
  readonly outputHead: string;
}

// ------------------------------------------------------------ the constants

/** The verbs of inspection that make a file of `tools/` a guard. */
const NAME_SIGNATURE = /(check|audit|guard|scan|verify|drift)/i;

/** The tools of the repository that this file reads. */
const TOOL_EXTENSIONS = new Set(['.ts', '.py', '.mjs']);

/** The markers that say "this file explains what it does". */
const PURPOSE_MARKERS = [
  'WHY THIS TOOL EXISTS',
  'WHY THIS TOOL IS',
  'WHAT THIS TOOL DOES',
  'WHAT THIS TOOL IS',
  'WHAT THIS FILE DOES',
  'WHAT IT CHECKS',
  'WHAT IT IS',
  'WHAT THIS IS',
  'THE PURPOSE OF THIS TOOL',
];

/** ⭐ The code that opens a connection to a live database. */
const LIVE_PATTERNS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /new\s+Pool\s*\(/, label: 'pg.Pool' },
  { re: /new\s+Client\s*\(/, label: 'pg.Client' },
  { re: /await\s+import\(\s*['"]pg['"]\s*\)/, label: "import('pg')" },
  { re: /from\s+['"]pg['"]/, label: "import 'pg'" },
  { re: /\bnet\.connect\s*\(/, label: 'net.connect' },
  { re: /\bcreateConnection\s*\(/, label: 'net.createConnection' },
  { re: /from\s+['"][^'"]*server\/db\/(?:pool|setup|unit-of-work)\.ts['"]/, label: 'server/db' },
  { re: /from\s+['"][^'"]*server\/api\/server\.ts['"]/, label: 'server/api/server.ts' },
  { re: /from\s+['"][^'"]*tests\/server\/harness\.ts['"]/, label: 'tests/server/harness.ts' },
  { re: /from\s+['"][^'"]*(?:playwright|puppeteer)['"]/, label: 'a browser (the import)' },
];

/**
* ⭐⭐⭐ The programs that a tool really RUNS.
* ⭐⭐⭐ WHY: a program that appears in a TEXT or in a DATA structure is
* a MENTION ⇒ ⇒ ⇒ and not a call ⇒ ⇒ ⇒ and a mention must not make the
* tool look like it needs a database or the network ⇒ ⇒ ⇒ and the proof
* is the place where the command is handed to a runner.
*/
const RUNNER_CALL =
  /(?:spawnSync|execSync|execFileSync|spawn|execFile|os\.system|subprocess\.(?:run|Popen|call|check_output))\s*\(([^;]{0,800}?)\)/g;

/**
* ⭐⭐ The commands that open a live database — ⭐⭐ and they count only
* ⭐⭐ when a runner receives them.
*/
const LIVE_COMMANDS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /\bpg_dump\b/, label: 'pg_dump' },
  { re: /\bpg_restore\b/, label: 'pg_restore' },
  { re: /\binitdb\b/, label: 'initdb' },
  { re: /\bpg_ctl\b/, label: 'pg_ctl' },
  { re: /\bpsql\b/, label: 'psql' },
  { re: /\b(?:playwright|puppeteer|chromium)\b/, label: 'a browser' },
];

/** ⭐ The code that opens a connection to the network. */
const NETWORK_PATTERNS: readonly RegExp[] = [
  /urllib\.request|urllib\.urlopen/,
  /\bimport\s+requests\b|\brequests\.(get|post)\b/,
  /\bhttp\.client\b|\bhttpx\b|\baxios\b/,
];

/** ⭐⭐ The commands that open the network — ⭐⭐ and they count only when a runner receives them. */
const NETWORK_COMMANDS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /\bgit\s+(?:ls-remote|fetch|pull|clone|push)\b/, label: 'git' },
  { re: /\bcurl\b/, label: 'curl' },
  { re: /\bwget\b/, label: 'wget' },
];

/**
* ⭐⭐⭐ The calls that write a file — the content of a file, the removal
*   of one, or the creation of a DIRECTORY ⇒ ⇒ ⇒ and the target of the
*   call is READ from the code ⇒ ⇒ ⇒ (never guessed) ⇒ ⇒ ⇒.
* ⭐⭐⭐ THE FIX OF WAVE FOURTEEN: the pattern carries the global flag
*   ⭐⭐⭐ because the call may spread over SEVERAL lines ⇒ ⇒ ⇒ and the
*   ⭐⭐⭐ first line of the call alone does not carry its target ⇒ ⇒ ⇒.
*/
const WRITE_PATTERN =
  /(writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|rmSync|unlinkSync|renameSync|copyFileSync|createWriteStream|truncateSync|write_text|write_bytes)\s*\(/g;

// ------------------------------------------------------------ the helpers

function readText(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

function listFiles(dir: string, extensions: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!extensions.has(path.extname(entry.name))) continue;
    out.push(entry.name);
  }
  return out.sort();
}

/** ⭐ Removes the comments so that a word inside a comment is not a proof. */
export function stripComments(source: string, extension: string): string {
  let out = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  out = out.replace(/(^|[^:])\/\/.*$/gm, '$1 ');
  if (extension === '.py') {
    out = out.replace(/(^|[^"'])#.*$/gm, '$1 ');
  }
  return out;
}

/** ⭐ The header of the tool: the comment block that opens the file. */
export function readHeader(source: string, extension: string): string {
  if (extension === '.py') {
    const start = source.indexOf('"""');
    if (start >= 0) {
      const end = source.indexOf('"""', start + 3);
      if (end > start) return source.slice(start + 3, end);
    }
    return source.split('\n').slice(0, 60).join('\n');
  }
  const header: string[] = [];
  for (const line of source.split('\n').slice(0, 200)) {
    const trimmed = line.trim();
    if (trimmed === '') {
      if (header.length > 0 && header[header.length - 1] !== '') header.push('');
      continue;
    }
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      header.push(trimmed.replace(/^\/\/+\s*/, '').replace(/^\*+\/?\s*/, ''));
      continue;
    }
    if (header.length > 0) break;
  }
  return header.join('\n');
}

/** ⭐ Is the line only a decoration (a separator of the header)? */
function isDecoration(line: string): boolean {
  return /^[=\-–—*_~·.\s]+$/.test(line) && line.trim().length > 2;
}

/** ⭐ One line, no newline, no pipe (a pipe would break the table). */
export function oneLine(text: string, max = 240): string {
  const flat = text
    .replace(/\s+/g, ' ')
    .replace(/\|/g, '/')
    .replace(/[⭐]/g, '')
    .trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** ⭐ Does the block of the header only carry the command (not the purpose)? */
function isCommandBlock(block: string): boolean {
  return /^(?:node|python3?|npm|npx|\$)\b/.test(block.trim());
}

/** ⭐ The title of the tool: the lines that open the header. */
function extractTitle(header: string): string {
  const parts: string[] = [];
  for (const raw of header.split('\n')) {
    const line = raw.trim();
    if (line === '') {
      if (parts.length > 0) break;
      continue;
    }
    if (isDecoration(line)) continue;
    const upper = line.toUpperCase();
    if (PURPOSE_MARKERS.some((marker) => upper.includes(marker))) break;
    if (line.includes('⭐⭐⭐') || line.includes('⭐⭐')) break;
    parts.push(line.replace(/^[-–—:|*\s]+/, ''));
    if (parts.join(' ').length > 160) break;
  }
  return parts.join(' ').replace(/[=\-–—]+$/, '').trim();
}

/** ⭐ The sentence that says what the tool protects. */
export function extractProtects(header: string, extension: string): string {
  const upper = header.toUpperCase();
  for (const marker of PURPOSE_MARKERS) {
    const at = upper.indexOf(marker);
    if (at < 0) continue;
    const after = header.slice(at + marker.length);
    const stop = after.search(/\n\s*\n/);
    const block = (stop >= 0 ? after.slice(0, stop) : after.split('\n').slice(0, 12).join('\n'))
      .replace(/^\s*[-–—:|]\s*/, '')
      .trim();
    if (block.length > 0 && !isCommandBlock(block)) return oneLine(block);
  }
  if (extension === '.py') {
    const first = (header.split(/\n\s*\n/)[0] ?? '')
      .replace(/^\s*[⭐=\-–—:|]+\s*/, '')
      .trim();
    if (first.length > 0 && !isCommandBlock(first)) return oneLine(first);
  }
  const title = extractTitle(header);
  if (title.length > 0) return oneLine(title);
  for (const line of header.split('\n')) {
    if (isDecoration(line)) continue;
    const clean = line.replace(/^[=\-–—:|*\s]+/, '').trim();
    if (clean.length > 20) return oneLine(clean);
  }
  return 'the tool does not describe its purpose in its header';
}

/** ⭐ The clause of the exit code 1: the failure that stops the guard. */
export function extractBlocks(header: string): string {
  const lines = header.split('\n');
  // the heading of the section (a phrase in capitals) — a line that only
  // MENTIONS the exit code is not the section.
  let candidates = lines
    .map((line, index) => ({ line, index }))
    .filter((entry) => /EXIT CODE/.test(entry.line))
    .map((entry) => entry.index);
  if (candidates.length === 0) {
    candidates = lines
      .map((line, index) => ({ line, index }))
      .filter((entry) => /EXIT CODE/i.test(entry.line))
      .map((entry) => entry.index);
  }

  for (const start of candidates) {
    // the text of the heading itself may carry the codes.
    const heading = lines[start] ?? '';
    const tail = heading.replace(/^.*?EXIT CODES?/i, '').replace(/^\s*[:·]?\s*/, '');
    const window: string[] = [];
    if (tail.length > 0) window.push(tail);
    for (let index = start + 1; index < lines.length && window.length < 24; index += 1) {
      const line = (lines[index] ?? '').trim();
      if (line === '' || isDecoration(line)) break;
      window.push(line);
    }
    const text = window.join(' ').replace(/\s+/g, ' ').trim();
    // the entry of the code 1: it opens after the code 0 and it closes
    // where the next code opens.
    const opens = /(?:\s*[·,]\s*|\s+|^)1\s*(?:=>|⇒|→|»|=|:)\s*/.exec(text);
    if (!opens) continue;
    const after = text.slice(opens.index + opens[0].length);
    const closes = /(?:\s*[·,]\s*|\s+)([0-9])\s*(?:=>|⇒|→|»|=|:)/.exec(after);
    let clause = (closes ? after.slice(0, closes.index) : after)
      .split('⛔')[0]
      .split('⭐')[0]
      .replace(/[\s,·]+$/, '')
      .replace(/[=\-–—*_~]+$/, '')
      .trim();
    if (clause.length > 0) return oneLine(clause, 200);
  }

  const arabic = header.match(/رمز الخروج[^\n]*/);
  if (arabic) return oneLine(arabic[0], 200);
  return 'رمز الخروج 1 — الحارس وجد عيباً واحداً على الأقل';
}

/** ⭐ The usage line of the tool (it tells what the command accepts). */
export function extractUsage(source: string): string {
  const match = source.match(/usage:[^\n]*/i) ?? source.match(/الاستخدام[\s\S]{0,160}/);
  return match ? match[0].replace(/\s+/g, ' ').trim() : '';
}

/** ⭐ Does the tool need a positional argument to work? */
export function requiresPositionalArgument(usage: string, code: string): boolean {
  // a tool that owns a default target (the paths of the interface) works
  // without an argument.
  if (/DEFAULT_TARGETS|paths\.length\s*===\s*0/.test(code)) return false;
  if (!usage) return false;
  const withoutFlags = usage.replace(/--[a-z-]+\s*(<[^>]*>|\.\.\.)?/gi, ' ');
  return /<[^>]+>/.test(withoutFlags);
}

/**
* ⭐⭐⭐ THE NAMES THAT AN EXPRESSION CARRIES.
* ⭐⭐⭐ WHY: a string is NOT a name ⇒ ⇒ ⇒ and a name is a word of the
*   code ⇒ ⇒ ⇒ and nothing else ⇒ ⇒ ⇒ and the gate of a write is
*   ⭐⭐⭐ looked up by the names that its condition mentions ⇒ ⇒ ⇒.
*/
export function namesOf(expression: string): string[] {
  const names = new Set<string>();
  let quote = '';
  for (let index = 0; index < expression.length; index += 1) {
    const character = expression[index] ?? '';
    if (quote !== '') {
      if (character === quote) quote = '';
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      continue;
    }
    if (/[A-Za-z_]/.test(character)) {
      let end = index;
      while (end < expression.length && /[A-Za-z0-9_]/.test(expression[end] ?? '')) end += 1;
      names.add(expression.slice(index, end));
      index = end - 1;
    }
  }
  return [...names];
}

/**
* ⭐⭐⭐ THE FIRST ARGUMENT OF A CALL.
* ⭐⭐⭐ WHY: the call may spread over several lines ⇒ ⇒ ⇒ and the
*   ⭐⭐⭐ target of a call that starts on one line and names its
*   ⭐⭐⭐ target on the NEXT line is never found by a reader that
*   ⭐⭐⭐ stops at the end of the first line ⇒ ⇒ ⇒ and a target that
*   ⭐⭐⭐ is never found is a write that is never gated ⇒ ⇒ ⇒.
*/
export function firstArgumentOfCall(after: string): string {
  let depth = 0;
  let quote = '';
  let out = '';
  for (const character of after) {
    if (quote !== '') {
      out += character;
      if (character === quote) quote = '';
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      out += character;
      continue;
    }
    if (character === '(' || character === '[' || character === '{') {
      depth += 1;
      out += character;
      continue;
    }
    if (character === ')' || character === ']' || character === '}') {
      if (depth === 0) break;
      depth -= 1;
      out += character;
      continue;
    }
    if (character === ',' && depth === 0) break;
    out += character;
  }
  return out;
}

/** ⭐⭐⭐ ONE BLOCK — the names of the condition that opens it. */
export interface Block {
  /** The names the condition mentions (empty ⇒ the block never gates). */
  readonly names: readonly string[];
}

/**
* ⭐⭐⭐ THE BLOCKS THAT ENCLOSE EVERY LINE (the language of the braces).
* ⭐⭐⭐ THE RULE: only the TRUE branch of a condition gates ⇒ ⇒ ⇒ and
*   ⭐⭐⭐ the FALSE branch (the `else`) NEVER gates ⇒ ⇒ ⇒ because the
*   ⭐⭐⭐ condition is false there ⇒ ⇒ ⇒ and the write happens anyway
*   ⭐⭐⭐ ⇒ ⇒ ⇒ and a write in an `else` is a write that is not
*   ⭐⭐⭐ behind a flag ⇒ ⇒ ⇒.
*/
export function blocksOfBraces(lines: readonly string[]): Block[][] {
  const stack: Block[] = [];
  const perLine: Block[][] = [];
  // the condition that waits for the block that opens after it
  let waiting: string[] | null = null;
  // the `else` that waits for its block
  let elseWaiting = false;

  lines.forEach((line) => {
    let index = 0;
    while (index < line.length) {
      const character = line[index] ?? '';
      if (/[A-Za-z_]/.test(character)) {
        let end = index;
        while (end < line.length && /[A-Za-z0-9_]/.test(line[end] ?? '')) end += 1;
        const word = line.slice(index, end);
        index = end;
        if (word === 'if') {
          const open = line.indexOf('(', end);
          let close = -1;
          let depth = 0;
          if (open >= 0) {
            for (let at = open; at < line.length; at += 1) {
              if (line[at] === '(') depth += 1;
              else if (line[at] === ')') {
                depth -= 1;
                if (depth === 0) {
                  close = at;
                  break;
                }
              }
            }
          }
          waiting = namesOf(close > 0 ? line.slice(open + 1, close) : '');
          // an `else if` is a condition of its own ⇒ it gates its branch
          elseWaiting = false;
          continue;
        }
        if (word === 'else') {
          elseWaiting = true;
          waiting = null;
          continue;
        }
        continue;
      }
      if (character === '{') {
        stack.push({ names: elseWaiting ? [] : (waiting ?? []) });
        waiting = null;
        elseWaiting = false;
        index += 1;
        continue;
      }
      if (character === '}') {
        stack.pop();
        index += 1;
        continue;
      }
      index += 1;
    }
    // ⭐⭐⭐ a condition that opens no block must not gate the NEXT
    // ⭐⭐⭐ block of the file ⇒ ⇒ ⇒ and the block of a condition
    // ⭐⭐⭐ opens on the line of the condition ⇒ ⇒ ⇒.
    if (!/[,(\?&|:]$/.test(line.trim())) {
      waiting = null;
      elseWaiting = false;
    }
    perLine.push(stack.map((block) => ({ names: block.names })));
  });
  return perLine;
}

/**
* ⭐⭐⭐ THE BLOCKS THAT ENCLOSE EVERY LINE (the language of the indent).
* ⭐⭐⭐ THE RULE: the body of a function is a NEW SCOPE ⇒ ⇒ ⇒ and the
*   ⭐⭐⭐ conditions of the caller do not govern it ⇒ ⇒ ⇒.
*/
export function blocksOfIndent(lines: readonly string[]): Block[][] {
  const stack: { indent: number; names: string[] }[] = [];
  const perLine: Block[][] = [];
  lines.forEach((line) => {
    const trimmed = line.trim();
    const indent = line.length - line.trimStart().length;
    while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? -1) >= indent) stack.pop();
    perLine.push(stack.map((frame) => ({ names: frame.names })));
    if (trimmed === '') return;
    const condition = /^(?:if|elif)\s+(.*)$/.exec(trimmed);
    if (condition) {
      stack.push({ indent, names: namesOf(condition[1] ?? '') });
      return;
    }
    if (/^(?:else|except|finally)\b/.test(trimmed)) {
      stack.push({ indent, names: [] });
      return;
    }
    if (/^(?:def|class|async\s+def)\b/.test(trimmed)) {
      stack.length = 0;
      stack.push({ indent, names: [] });
      return;
    }
    if (/^(?:for|while|with|try)\b/.test(trimmed)) {
      stack.push({ indent, names: [] });
    }
  });
  return perLine;
}

/**
* ⭐⭐⭐ The writes of the file and the flag that holds them.
* ⭐⭐⭐ THE THREE RULES (the fix of wave fourteen):
*   ① ⭐⭐⭐ a write is a CALL that changes a file ⇒ ⇒ ⇒ and its
*      ⭐⭐⭐ target is READ from the call ⇒ ⇒ ⇒ (never guessed) ⇒ ⇒ ⇒;
*   ② ⭐⭐⭐ the write is GATED when a condition that ENCLOSES it
*      ⭐⭐⭐ mentions the target ⇒ ⇒ ⇒ and the `else` never gates ⇒ ⇒ ⇒;
*   ③ ⭐⭐⭐ the creation of a DIRECTORY is a write of its own ⇒ ⇒ ⇒
*      ⭐⭐⭐ and it is judged by the SAME gate ⇒ ⇒ ⇒ (the directory of
*      ⭐⭐⭐ the file that the flag holds ⇒ ⇒ ⇒ is the same gate).
* ⭐⭐⭐ THE DEFECT THAT THIS FIXES: the old reader took the first word
*   ⭐⭐⭐ AFTER the parenthesis of the call ⇒ ⇒ ⇒ and the parenthesis
*   ⭐⭐⭐ was already consumed ⇒ ⇒ ⇒ and the target was NEVER found
*   ⭐⭐⭐ ⇒ ⇒ ⇒ and the gate was never found ⇒ ⇒ ⇒ and EVERY tool that
*   ⭐⭐⭐ writes was recorded as `always` ⇒ ⇒ ⇒ and the runner
*   ⭐⭐⭐ skipped thirty-one tools that write nothing by default ⇒ ⇒ ⇒.
*/
function detectWrites(code: string, extension: string): { risk: WriteRisk; evidence: string } {
  const lines = code.split('\n');
  const blocks = extension === '.py' ? blocksOfIndent(lines) : blocksOfBraces(lines);
  const sites: { line: number; names: string[]; target: string }[] = [];
  for (const match of code.matchAll(WRITE_PATTERN)) {
    const line = code.slice(0, match.index).split('\n').length - 1;
    const target = firstArgumentOfCall(code.slice(match.index + match[0].length));
    sites.push({
      line,
      names: namesOf(target),
      target: target.replace(/\s+/g, ' ').trim().slice(0, 80),
    });
  }
  if (sites.length === 0) return { risk: 'never', evidence: 'no write in the code' };

  const ungated: string[] = [];
  for (const site of sites) {
    const enclosing = blocks[site.line] ?? [];
    const gated = enclosing.some((block) =>
      block.names.some((name) => site.names.includes(name)),
    );
    if (!gated) ungated.push(`line ${site.line + 1} (${site.target})`);
  }
  if (ungated.length === 0) {
    return { risk: 'flag-gated', evidence: `the writes are behind a flag (${sites.length} write)` };
  }
  return { risk: 'always', evidence: `a write that is not behind a flag: ${ungated[0] ?? ''}` };
}

/**
* ⭐⭐⭐ The commands that a runner really receives.
* ⭐⭐⭐ WHY: a command inside a text or inside a data structure is a
* MENTION ⇒ ⇒ ⇒ and a mention is not a call ⇒ ⇒ ⇒ and the runner is the
* only place where a command becomes an action.
*/
export function commandsInRunnerCalls(code: string): string {
  const found: string[] = [];
  for (const match of code.matchAll(RUNNER_CALL)) {
    found.push(match[1] ?? '');
  }
  return found.join('\n');
}

/** ⭐ The proof that the tool opens a connection to a live database. */
export function detectLiveAccess(code: string): { live: boolean; evidence: string } {
  for (const { re, label } of LIVE_PATTERNS) {
    if (re.test(code)) return { live: true, evidence: label };
  }
  const runs = commandsInRunnerCalls(code);
  for (const { re, label } of LIVE_COMMANDS) {
    if (re.test(runs)) return { live: true, evidence: label };
  }
  const callsTheService = /(?:fetch|fetchImpl|http\.request|https\.request|LocalApiClient)\s*\(/.test(code);
  const localUrl = /https?:\/\/(?:127\.0\.0\.1|localhost)/.test(code);
  if (callsTheService && localUrl) return { live: true, evidence: 'the local service' };
  return { live: false, evidence: 'a static read of the files' };
}

/** ⭐ The proof that the tool opens a connection to the network. */
export function detectNetworkAccess(code: string): boolean {
  for (const re of NETWORK_PATTERNS) {
    if (re.test(code)) return true;
  }
  const runs = commandsInRunnerCalls(code);
  for (const { re } of NETWORK_COMMANDS) {
    if (re.test(runs)) return true;
  }
  const remoteUrl = /https?:\/\/(?!127\.0\.0\.1|localhost)[A-Za-z0-9.-]+/.test(code);
  const remoteCall = /(?:fetch|fetchImpl|https?\.request|urllib\.request|urlopen)\s*\(/.test(code);
  return remoteUrl && remoteCall;
}

/** ⭐ Does the tool start a container or a database client? */
function detectDangerousSpawn(code: string): string | null {
  const names = (code.match(/spawnSync\s*\(\s*['"]([^'"]+)['"]/g) ?? []).map((entry) =>
    (entry.match(/['"]([^'"]+)['"]/)?.[1] ?? ''),
  );
  const dangerous = names.filter((name) => /^(docker|podman|psql|pg_dump|pg_restore|initdb|pg_ctl|npm|npx|make)$/.test(name));
  for (const name of dangerous) {
    const optIn = new RegExp(`argv\\.includes\\(\\s*['"][^'"]*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(code);
    if (!optIn) return name;
  }
  return null;
}

// ------------------------------------------------------------ the discovery

interface PackageScript {
  readonly name: string;
  readonly command: string;
}

export function readPackageScripts(repoRoot: string): PackageScript[] {
  const file = path.join(repoRoot, 'package.json');
  if (!fs.existsSync(file)) return [];
  let parsed: { scripts?: Record<string, string> };
  try {
    parsed = JSON.parse(readText(file)) as { scripts?: Record<string, string> };
  } catch {
    return [];
  }
  const scripts = parsed.scripts ?? {};
  return Object.keys(scripts)
    .sort()
    .map((name) => ({ name, command: scripts[name] ?? '' }));
}

/** ⭐ The documents of the repository that name a tool. */
export function readDocumentMentions(repoRoot: string): string[] {
  const found = new Set<string>();
  const textExtensions = new Set(['.md', '.json', '.tsv', '.txt', '.yaml', '.yml']);
  const directories = [path.join(repoRoot, 'docs')];
  for (const dir of directories) {
    if (!fs.existsSync(dir)) continue;
    for (const file of walkText(dir, textExtensions)) {
      for (const match of readText(file).matchAll(/tools\/[A-Za-z0-9_.-]+\.(?:ts|py|mjs)/g)) {
        found.add(path.basename(match[0]));
      }
    }
  }
  // the root documents of the repository (the state, the decisions, the plan).
  for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    for (const match of readText(path.join(repoRoot, entry.name)).matchAll(
      /tools\/[A-Za-z0-9_.-]+\.(?:ts|py|mjs)/g,
    )) {
      found.add(path.basename(match[0]));
    }
  }
  return [...found].sort();
}

function walkText(dir: string, extensions: Set<string>): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      out.push(...walkText(full, extensions));
    } else if (extensions.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out.sort();
}

// ------------------------------------------------------------ the analysis

function commandFor(name: string, usage: string): string {
  const extension = path.extname(name);
  const base = `tools/${name}`;
  let command =
    extension === '.py'
      ? `python3 ${base}`
      : extension === '.mjs'
        ? `node ${base}`
        : `node --experimental-strip-types ${base}`;
  if (/--root\s*<dir>/i.test(usage)) command += ' --root <repo>';
  return command;
}

function producesFor(usage: string, writeRisk: WriteRisk): string {
  const parts: string[] = [];
  if (writeRisk !== 'never') parts.push('ملف (`--out`)');
  parts.push(/--json/i.test(usage) ? 'نص و`--json`' : 'نص');
  parts.push('رمز الخروج');
  return parts.join(' · ');
}

export function analyseTool(
  repoRoot: string,
  name: string,
  sources: readonly string[],
  scripts: readonly string[],
): GuardRow {
  const file = path.join(repoRoot, 'tools', name);
  const extension = path.extname(name);
  const source = readText(file);
  const header = readHeader(source, extension);
  const code = stripComments(source, extension);

  const usage = extractUsage(source);
  const exitContract =
    extension === '.py' ? /sys\.exit|SystemExit/.test(code) : /EXIT CODE/i.test(header);
  const live = detectLiveAccess(code);
  const writes = detectWrites(code, extension);
  const spawn = detectDangerousSpawn(code);
  const needsNetwork = detectNetworkAccess(code);
  // a program that the tool reads from a file (a workflow, a plan) is a
  // program nobody read here ⇒ the runner does not start it.
  const runsDynamicProgram = /spawnSync\s*\(\s*[A-Za-z_][\w.]*\s*,/.test(code);

  const needsDatabase = live.live || spawn !== null;
  const databaseEvidence = live.live
    ? live.evidence
    : spawn !== null
      ? `it starts \`${spawn}\``
      : 'a static read of the files';

  const row: GuardRow = {
    id: name.replace(/\.(ts|py|mjs)$/, ''),
    name,
    path: `tools/${name}`,
    kind: exitContract ? 'guard' : 'tool',
    packageScripts: [...scripts].sort(),
    protects: extractProtects(header, extension),
    blocks: extractBlocks(header),
    needsDatabase,
    databaseEvidence,
    writesRepo: writes.risk,
    // ⭐⭐⭐ THE MODE THAT WRITES NOTHING: `--check` reads and writes
    // ⭐⭐⭐ nothing ⇒ ⇒ ⇒ and `--apply` is the mode that writes ⇒ ⇒ ⇒
    // ⭐⭐⭐ and the default is the one that reads only.
    readOnlyMode: /--check\b/.test(code)
      ? 'check'
      : /--apply\b/.test(code)
        ? 'apply'
        : '',
    requiresArgs: requiresPositionalArgument(usage, code),
    needsNetwork,
    runsDynamicProgram,
    produces: producesFor(usage, writes.risk),
    runCommand: commandFor(name, usage),
    discovery: [...sources].sort(),
    exitContract,
    autoRun: 'yes',
    skipReason: '',
    skipLabel: '',
  };
  const reason = skipReason(row);
  return reason === ''
    ? row
    : { ...row, autoRun: 'skipped', skipReason: reason, skipLabel: skipLabel(row) };
}

/** ⭐ Discovers every guard of the repository — without a hand-written list. */
export function discoverGuards(repoRoot: string): GuardRow[] {
  const toolsDir = path.join(repoRoot, 'tools');
  const present = new Set(listFiles(toolsDir, TOOL_EXTENSIONS));
  const scripts = readPackageScripts(repoRoot);
  const mentions = readDocumentMentions(repoRoot);

  const scriptsByTool = new Map<string, string[]>();
  for (const script of scripts) {
    for (const match of script.command.matchAll(/tools\/[A-Za-z0-9_.-]+\.(?:ts|py|mjs)/g)) {
      const base = path.basename(match[0]);
      const list = scriptsByTool.get(base) ?? [];
      list.push(script.name);
      scriptsByTool.set(base, list);
    }
  }

  const sourcesByTool = new Map<string, Set<string>>();
  const add = (name: string, signal: string): void => {
    const set = sourcesByTool.get(name) ?? new Set<string>();
    set.add(signal);
    sourcesByTool.set(name, set);
  };

  for (const name of present) {
    if (NAME_SIGNATURE.test(name)) add(name, 'name-signature');
    if (scriptsByTool.has(name)) add(name, 'package-script');
    if (mentions.includes(name)) add(name, 'documented');
  }

  const rows: GuardRow[] = [];
  for (const name of [...sourcesByTool.keys()].sort()) {
    if (!present.has(name)) continue;
    const signals = sourcesByTool.get(name) ?? new Set<string>();
    rows.push(analyseTool(repoRoot, name, [...signals], scriptsByTool.get(name) ?? []));
  }
  // the order of the ledger is the order of the id (the file name without
  // its extension) ⇒ the table does not move when a file is renamed.
  return rows.sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

// ------------------------------------------------------------ the ledger

/** ⭐ Why the runner does not start a guard (empty = it can start). */
export function skipReason(row: GuardRow): string {
  if (row.needsDatabase) return `needs a live database or service (${row.databaseEvidence})`;
  if (row.needsNetwork) return 'needs the network';
  if (row.runsDynamicProgram) return 'runs a program that it reads from a file';
  if (row.writesRepo === 'always') {
    // ⭐⭐⭐ THE REASON IS EXACT: the tool writes in its default mode ⇒
    // ⭐⭐⭐ and when it has a mode that writes nothing ⇒ ⇒ ⇒ then the
    // ⭐⭐⭐ reason says it ⇒ ⇒ ⇒ and the reader is not misled.
    return row.readOnlyMode === 'check'
      ? 'writes the repository (the mode with `--check` writes nothing)'
      : row.readOnlyMode === 'apply'
        ? 'writes the repository (the mode without `--apply` writes nothing)'
        : 'writes the repository';
  }
  if (row.requiresArgs) return 'needs a positional argument';
  return '';
}

export function isRunnable(row: GuardRow): boolean {
  return skipReason(row) === '';
}

/** ⭐ The same reason, in the language of the table. */
export function skipLabel(row: GuardRow): string {
  if (row.needsDatabase) return `يحتاج قاعدة بيانات حيّة أو خدمة (${row.databaseEvidence})`;
  if (row.needsNetwork) return 'يحتاج الشبكة';
  if (row.runsDynamicProgram) return 'يشغّل برنامجاً يقرأه من ملف';
  if (row.writesRepo === 'always') {
    // ⭐⭐⭐ THE LABEL IS EXACT — the same truth as the reason above.
    return row.readOnlyMode === 'check'
      ? 'يكتب في المستودع (وضع `--check` لا يكتب)'
      : row.readOnlyMode === 'apply'
        ? 'يكتب في المستودع (الوضع بلا `--apply` لا يكتب)'
        : 'يكتب في المستودع';
  }
  if (row.requiresArgs) return 'يحتاج وسيطاً';
  return '';
}

export function buildLedger(repoRoot: string): Ledger {
  const rows = discoverGuards(repoRoot);
  const runnable = rows.filter((row) => isRunnable(row)).length;
  return {
    schemaVersion: 1,
    generatedBy: 'tools/guard-registry.ts',
    repoRoot: '.',
    discoverySignals: ['name-signature', 'package-script', 'documented'],
    counts: {
      rows: rows.length,
      guards: rows.filter((row) => row.kind === 'guard').length,
      tools: rows.filter((row) => row.kind === 'tool').length,
      needsDatabase: rows.filter((row) => row.needsDatabase).length,
      runnable,
      skipped: rows.length - runnable,
    },
    guards: rows,
  };
}

// ------------------------------------------------------------ the verification

/** ⭐ Every guard of the ledger must be on the disk. */
export function verifyLedger(ledger: Ledger, repoRoot: string): LedgerViolation[] {
  const violations: LedgerViolation[] = [];
  const scriptNames = new Set(readPackageScripts(repoRoot).map((script) => script.name));
  for (const row of ledger.guards) {
    const file = path.join(repoRoot, row.path);
    if (!fs.existsSync(file)) {
      violations.push({ id: row.id, reason: `the file ${row.path} is not on the disk` });
      continue;
    }
    for (const script of row.packageScripts) {
      if (!scriptNames.has(script)) {
        violations.push({ id: row.id, reason: `the script ${script} is not in package.json` });
      }
    }
  }
  return violations;
}

// ------------------------------------------------------------ the renderer

function cell(text: string): string {
  return text.replace(/\|/g, '/').replace(/\n/g, ' ').trim();
}

export function renderMarkdown(ledger: Ledger): string {
  const lines: string[] = [];
  lines.push('# سجل الحرّاس — WASL AI');
  lines.push('');
  lines.push('> مُولَّد آلياً بـ`tools/guard-registry.ts` — لا تُكتب قائمة بخط اليد.');
  lines.push('> كل صف يقول: ما الذي يحميه الحارس · ما الذي يمنعُه من المرور · هل يحتاج قاعدة بيانات · ما الذي يُنتجه.');
  lines.push('');
  lines.push(
    `الصفوف: **${ledger.counts.rows}** · منها حرّاس (لها عقد رمز خروج): **${ledger.counts.guards}** · وأدوات أخرى: **${ledger.counts.tools}** · يحتاج قاعدة بيانات حيّة: **${ledger.counts.needsDatabase}** · يشغّله المُشغِّل بلا قاعدة بيانات: **${ledger.counts.runnable}** · متخطّى: **${ledger.counts.skipped}**.`,
  );
  lines.push('');
  lines.push('| # | الحارس | المسار | ما الذي يحميه | ما الذي يمنعُه من المرور | قاعدة البيانات والتشغيل | ما الذي يُنتجه | الأمر | السكربت |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  ledger.guards.forEach((row, index) => {
    const scripts = row.packageScripts.length > 0 ? row.packageScripts.map((name) => `\`${name}\``).join(' · ') : '—';
    const live = row.needsDatabase
      ? `نعم (${cell(row.databaseEvidence)}) ⇒ متخطّى`
      : row.autoRun === 'skipped'
        ? `لا · متخطّى: ${cell(row.skipLabel === '' ? row.skipReason : row.skipLabel)}`
        : 'لا ⇒ يُشغَّل آلياً';
    lines.push(
      [
        '',
        String(index + 1),
        `\`${row.name}\``,
        `\`${row.path}\``,
        cell(row.protects),
        cell(row.blocks),
        live,
        cell(row.produces),
        `\`${row.runCommand}\``,
        scripts,
        '',
      ]
        .join(' | ')
        .trim(),
    );
  });
  lines.push('');
  lines.push('## كيف تقرأ الجدول');
  lines.push('');
  lines.push('- **ما الذي يمنعُه من المرور** = حالة الفشل التي يُخرج بها الحارس رمز `1` (من رأس الأداة نفسها).');
  lines.push('- **قاعدة البيانات والتشغيل** = `نعم` تعني أن الأداة تفتح اتصالاً حيّاً ⇒ لا يُشغَّلها المُشغِّل أبداً.');
  lines.push('- **ما الذي يُنتجه** = مخرَج الأداة: ملف ونص أو نص فقط، ومع كلٍّ منها رمز الخروج.');
  lines.push('- **السكربت** = اسم سكربت `package.json` الذي يشغّل الأداة (يتحقق منه `tools/guard-registry.ts --check`).');
  lines.push('');
  lines.push('## كيف اكتُشفوا');
  lines.push('');
  lines.push('الثلاثة إشارات، ولا رابع لها:');
  lines.push('');
  lines.push('1. **اسم الملف** يحمل فعل فحص (`check` · `audit` · `guard` · `scan` · `verify` · `drift`).');
  lines.push('2. **سكربت في `package.json`** يشغّل الملف.');
  lines.push('3. **وثيقة من المستودع** (تقرير موجة، أو خطة، أو دليل تشغيل) تسمّي الملف.');
  lines.push('');
  lines.push('كل صف يُختبَر على القرص: الملف موجود، واسم السكربت موجود في `package.json`.');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the runner

/** ⭐ Runs the guards that need no database — and only those. */
export function runGuards(repoRoot: string, rows: readonly GuardRow[]): RunRecord[] {
  const records: RunRecord[] = [];
  for (const row of rows) {
    const reason = skipReason(row);
    if (reason !== '') {
      records.push({
        id: row.id,
        path: row.path,
        status: 'skipped',
        exitCode: null,
        durationMs: 0,
        reason,
        label: skipLabel(row),
        outputHead: '',
      });
      continue;
    }
    const parts = row.runCommand.split(' ');
    const binary = parts[0] ?? '';
    const args = parts.slice(1).map((argument) => (argument === '<repo>' ? repoRoot : argument));
    const started = Date.now();
    const result = spawnSync(binary, args, {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 180000,
      env: { ...process.env, DATABASE_URL: '', PGHOST: '', PGPASSWORD: '' },
    });
    const durationMs = Date.now() - started;
    const exitCode = typeof result.status === 'number' ? result.status : null;
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
    records.push({
      id: row.id,
      path: row.path,
      status: exitCode === 0 ? 'ok' : 'failed',
      exitCode,
      durationMs,
      reason: exitCode === 0 ? '' : `exit ${exitCode ?? 'null'}`,
      label: exitCode === 0 ? '' : `خرج برمز ${exitCode ?? 'null'}`,
      outputHead: output.slice(0, 160),
    });
  }
  return records;
}

export function renderRunTable(records: readonly RunRecord[]): string {
  const lines: string[] = [];
  lines.push('| الحارس | المسار | الحالة | رمز الخروج | الزمن (ms) | ملاحظة |');
  lines.push('|---|---|---|---|---|---|');
  for (const record of records) {
    lines.push(
      [
        '',
        `\`${record.id}\``,
        `\`${record.path}\``,
        record.status === 'skipped' ? '`skipped`' : record.status === 'ok' ? 'نجح' : 'فشل',
        record.exitCode === null ? '—' : String(record.exitCode),
        String(record.durationMs),
        cell(record.reason === '' ? record.outputHead || '—' : record.label || record.reason),
        '',
      ]
        .join(' | ')
        .trim(),
    );
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

interface CliOptions {
  readonly repoRoot: string;
  readonly outDir: string;
  readonly ledgerFile: string;
  readonly write: boolean;
  readonly check: boolean;
  readonly run: boolean;
  readonly asJson: boolean;
}

function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  const defaultRepo = path.resolve(here, '..');
  let repoRoot = defaultRepo;
  let outDir = '';
  let ledgerFile = '';
  let write = false;
  let check = false;
  let run = false;
  let asJson = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--repo') {
      repoRoot = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--out') {
      outDir = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--ledger') {
      ledgerFile = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--write') {
      write = true;
    } else if (argument === '--check') {
      check = true;
    } else if (argument === '--run') {
      run = true;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }

  if (!outDir) outDir = path.join(repoRoot, 'docs', 'wave7', 'guards');
  if (!ledgerFile) ledgerFile = path.join(outDir, 'GUARD-LEDGER.json');
  return { repoRoot, outDir, ledgerFile, write, check, run, asJson };
}

function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: guard-registry [--repo <dir>] [--out <dir>] [--ledger <file>] [--write] [--check] [--run] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }

  if (parsed.write) {
    const ledger = buildLedger(parsed.repoRoot);
    fs.mkdirSync(parsed.outDir, { recursive: true });
    fs.writeFileSync(
      path.join(parsed.outDir, 'GUARD-LEDGER.json'),
      `${JSON.stringify(ledger, null, 2)}\n`,
      'utf8',
    );
    fs.writeFileSync(path.join(parsed.outDir, 'GUARD-LEDGER.md'), renderMarkdown(ledger), 'utf8');
    if (parsed.asJson) {
      process.stdout.write(`${JSON.stringify({ written: parsed.outDir, counts: ledger.counts }, null, 2)}\n`);
    } else {
      process.stdout.write(
        `✅ the ledger is written: ${parsed.outDir} · ${ledger.counts.rows} rows · ${ledger.counts.guards} guards · ${ledger.counts.needsDatabase} need a database\n`,
      );
    }
  }

  if (parsed.check) {
    const ledgerFile = parsed.ledgerFile;
    if (!fs.existsSync(ledgerFile)) {
      process.stderr.write(`⛔ the ledger ${ledgerFile} could not be read\n`);
      return 2;
    }
    let ledger: Ledger;
    try {
      ledger = JSON.parse(readText(ledgerFile)) as Ledger;
    } catch {
      process.stderr.write(`⛔ the ledger ${ledgerFile} is not valid JSON\n`);
      return 2;
    }
    const violations = verifyLedger(ledger, parsed.repoRoot);
    if (parsed.asJson) {
      process.stdout.write(
        `${JSON.stringify({ ledger: ledgerFile, rows: ledger.guards.length, violations }, null, 2)}\n`,
      );
    } else if (violations.length === 0) {
      process.stdout.write(`✅ the ledger is sound — ${ledger.guards.length} guards are on the disk\n`);
    } else {
      process.stdout.write(`⛔ ${violations.length} violations in the ledger\n`);
      for (const violation of violations) {
        process.stdout.write(`   · ${violation.id} — ${violation.reason}\n`);
      }
    }
    if (violations.length > 0) return 1;
  }

  if (parsed.run) {
    const ledger = buildLedger(parsed.repoRoot);
    const records = runGuards(parsed.repoRoot, ledger.guards);
    if (parsed.asJson) {
      process.stdout.write(`${JSON.stringify({ records }, null, 2)}\n`);
    } else {
      process.stdout.write(renderRunTable(records));
      const ok = records.filter((record) => record.status === 'ok').length;
      const failed = records.filter((record) => record.status === 'failed').length;
      const skipped = records.filter((record) => record.status === 'skipped').length;
      process.stdout.write(`نجح ${ok} · فشل ${failed} · متخطّى ${skipped}\n`);
    }
  }

  if (!parsed.write && !parsed.check && !parsed.run) {
    const ledger = buildLedger(parsed.repoRoot);
    if (parsed.asJson) {
      process.stdout.write(`${JSON.stringify(ledger, null, 2)}\n`);
    } else {
      process.stdout.write(renderMarkdown(ledger));
    }
  }

  return 0;
}

/**
 * ⭐⭐⭐ THE ENTRY POINT: the comparison goes through the REAL path of
 *   both sides ⇒ ⇒ ⇒ so the tool answers even when it is called
 *   through a link ⇒ ⭐⭐⭐ and it never answers when it is only
 *   imported.
 * ⭐⭐⭐ WITHOUT IT THE GUARD WAS SILENT: it was called with an
 *   absolute path that goes through a symlink ⇒ ⇒ ⇒ the URL of the
 *   module and the path of the command were two different strings ⇒
 *   ⇒ ⇒ and the tool exited 0 WITHOUT CHECKING ANYTHING ⇒ ⇒ ⇒ ⇒
 *   ⇒ ⇒ a guard that never runs is a guard that always passes.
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
