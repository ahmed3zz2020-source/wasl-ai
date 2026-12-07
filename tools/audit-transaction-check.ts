// ============================================================
// WASL AI — wave 8 / w8-8 — the guard of the transaction of the audit
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads every `.ts` file of `server/` and of `src/` and it finds
//   EVERY PLACE THAT WRITES AN AUDIT EVENT. For each one it answers
//   ONE question:
//   ⭐⭐⭐ IS THE EVENT WRITTEN IN THE SAME TRANSACTION AS THE WRITE
//   ⭐⭐⭐ THAT IT DOCUMENTS?
//
// ⭐⭐⭐ THE FOUR VERDICTS
//   ① `same-transaction` the event and the write it documents commit
//                          TOGETHER (the event is written through the
//                          unit of work of the caller);
//   ② `split-transaction` the event is written in ANOTHER transaction
//                          than the write ⇒ ⇒ ⇒ a failure between them
//                          leaves the trail saying WHAT DID NOT HAPPEN;
//   ③ `no-write`          the event documents no write (a refusal or a
//                          read) ⇒ ⇒ ⇒ there is nothing to commit with;
//   ④ `unanalysed`        the text does not allow an answer ⇒ ⇒ ⇒ the
//                          site is SHOWN, never dropped from the report.
//
// ⭐⭐⭐ THE TWO KINDS OF SITE
//   ① a CALL of an audit writer (`this.#audit(…)`) ⇒ ⇒ ⇒ the event is
//      written by the writer ⇒ ⇒ ⇒ and the question is whether the
//      writer opens a transaction of its own;
//   ② a WRITE of an audit table inside a function ⇒ ⇒ ⇒ the event is
//      written by the function itself ⇒ ⇒ ⇒ and the question is
//      whether that function holds the unit of work.
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ The pairing of an event with its write is the ENCLOSING
//      FUNCTION ⇒ ⇒ ⇒ and the tool does NOT follow the control flow
//      between the branches (a refusal written before the write is
//      paired with the write of the same function);
//   ⛔ A call to a function that the tree does not define is not
//      followed ⇒ ⇒ ⇒ and when it may hide a write, the site is
//      `unanalysed` (it is not counted as clean);
//   ⛔ The SQL that a module holds as DATA (a constant that no
//      function runs where it stands) cannot be followed either
//      ⇒ ⇒ ⇒ and it is reported apart, as `held`;
//   ⛔ The scope of `tools/atomicity-guard.ts` is NOT touched here
//      ⇒ ⇒ ⇒ and its contract is NOT changed ⇒ ⇒ ⇒ this guard has
//      its own contract, its own exit code and its own report.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = every event of the audit commits with the write it documents
//   1 = at least one event is written in ANOTHER transaction
//   2 = a bad call (a path that does not exist, a bad argument)
//
// ⛔ It never opens a network, it never opens a database and it NEVER
//    writes a file of the tree.
// ⭐⭐ Every number it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The verdict of one site of the audit. */
export type AuditVerdict = 'same-transaction' | 'split-transaction' | 'no-write' | 'unanalysed';

/** ⭐⭐ What the event of the site documents. */
export type AuditDocuments = 'write' | 'refusal' | 'read' | 'unknown';

/** ⭐⭐ One site that writes (or calls) an event of the audit. */
export interface AuditSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line of the site (1-based). */
  readonly line: number;
  /** ⭐ The kind of the site (a call of a writer, or a write). */
  readonly kind: 'call' | 'write';
  /** ⭐ The name of the function that holds the site. */
  readonly function: string;
  /** ⭐ The name of the writer of the event (the writer of the site). */
  readonly writer: string;
  /** ⭐ The file of the writer. */
  readonly writerFile: string;
  /** ⭐ The line of the writer. */
  readonly writerLine: number;
  /** ⭐ The operation that the event documents. */
  readonly operation: string;
  /** ⭐ The result that the event carries (`allowed` / `denied`). */
  readonly result: 'allowed' | 'denied' | null;
  /** ⭐ What the event documents. */
  readonly documents: AuditDocuments;
  /** ⭐ The verdict. */
  readonly verdict: AuditVerdict;
  /** ⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
  /** ⭐ The number of the writes that are paired with the event. */
  readonly writes: number;
  /** ⭐ The number of those writes that share the transaction of the event. */
  readonly writesInSameTransaction: number;
}

/** ⭐⭐ One table of the trail of the audit. */
export interface AuditTable {
  /** ⭐ The name of the table. */
  readonly name: string;
  /** ⭐ The file and the line where the table was found. */
  readonly foundIn: string;
  /** ⭐ Where the name was found (a migration or a statement of the code). */
  readonly source: 'migration' | 'code';
}

/** ⭐⭐ One function that writes an event of the audit. */
export interface AuditWriter {
  /** ⭐ The name of the function. */
  readonly name: string;
  /** ⭐ The file of the function. */
  readonly file: string;
  /** ⭐ The line of the function (1-based). */
  readonly line: number;
  /** ⭐ Does the function open a transaction of its own? */
  readonly opensOwnTransaction: boolean;
  /** ⭐ Does the function take a unit of work as a parameter? */
  readonly takesUnitOfWork: boolean;
  /** ⭐ The number of the events that the function writes. */
  readonly events: number;
}

/** ⭐⭐ The SQL of the trail that the modules hold as DATA. */
export interface HeldAudit {
  /** ⭐ The file that holds it. */
  readonly file: string;
  /** ⭐ The line of the statement. */
  readonly line: number;
  /** ⭐ The table of the trail. */
  readonly table: string;
  /** ⭐ The first line of the statement. */
  readonly snippet: string;
}

/** ⭐⭐ The whole report of one run of the guard. */
export interface AuditReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The folders that were scanned. */
  readonly folders: readonly string[];
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The tables of the trail that were found. */
  readonly tables: readonly AuditTable[];
  /** ⭐ The functions that write an event of the audit. */
  readonly writers: readonly AuditWriter[];
  /** ⭐ The sites, sorted by file then line. */
  readonly sites: readonly AuditSite[];
  /** ⭐ The number of the sites per verdict. */
  readonly byVerdict: Readonly<Record<AuditVerdict, number>>;
  /** ⭐ The number of the sites that are written in another transaction. */
  readonly violations: number;
  /** ⭐⭐ The SQL that the modules hold as DATA (no function runs it where it stands). */
  readonly held: readonly HeldAudit[];
  /** ⭐⭐⭐ The state of the proposal of the wave six against the tree of today. */
  readonly proposal: ProposalReading;
  /** ⭐⭐⭐ What the generator of the proposal agrees with. */
  readonly generator: GeneratorReading;
}

// ------------------------------------------------------------ the proposal

/** ⭐⭐⭐ THE PROPOSAL of the wave six — the patch that puts the audit inside the transaction. */
export const AUDIT_PROPOSAL = nodePath.join('proposed', 'audit-in-the-same-transaction.patch');

/** ⭐⭐⭐ THE GENERATOR of the proposal — the script that rebuilds it from the file of today. */
export const AUDIT_PROPOSAL_GENERATOR = nodePath.join('proposed', 'make-audit-patch.py');

/** ⭐⭐⭐ THE STATE of a proposal against the tree that it was made for. */
export type ProposalState = 'applied' | 'open' | 'stale' | 'missing';

/** ⭐⭐⭐ WHAT THE GUARD READS OF A PROPOSAL. */
export interface ProposalReading {
  /** ⭐ The path of the proposal, relative to the root. */
  readonly proposal: string;
  /** ⭐ The file of the tree that the proposal changes. */
  readonly target: string;
  /** ⭐ The number of the lines that the proposal adds. */
  readonly added: number;
  /** ⭐ The number of the lines that the proposal removes. */
  readonly removed: number;
  /** ⭐ The state of the proposal against the tree of today. */
  readonly state: ProposalState;
  /** ⭐ The sentence that says what the state is. */
  readonly detail: string;
}

/** ⭐⭐⭐ WHAT THE GUARD READS OF THE GENERATOR of a proposal. */
export interface GeneratorReading {
  /** ⭐ The path of the generator, relative to the root. */
  readonly generator: string;
  /** ⭐ Does the generator name the file that the proposal changes? */
  readonly namesTarget: boolean;
  /** ⭐ Does the generator name the patch that the proposal is? */
  readonly namesPatch: boolean;
  /** ⭐ The sentence that says what the generator agrees with. */
  readonly detail: string;
}

/**
* ⭐⭐⭐ THE READING OF A PROPOSAL — a unified diff and the tree of today.
* ⭐⭐ WHY: ⭐⭐ a proposal is a promise about a file ⇒ ⭐⭐ and a promise
* ⭐⭐ that the file does not keep any more is a STALE proposal ⇒ ⭐⭐ and
* ⭐⭐ a stale proposal is a trap for the owner ⇒ ⭐⭐ so the guard reads
* ⭐⭐ the diff and the file and it says which of the three states it is:
* ⭐⭐   ① `applied` every line that the proposal adds is in the tree ⇒
* ⭐⭐      the change is already there ⇒
* ⭐⭐   ② `open`    every line that the proposal removes is still in the
* ⭐⭐      tree ⇒ the change is still to be made ⇒
* ⭐⭐   ③ `stale`   neither ⇒ the file moved and the proposal must be
* ⭐⭐      rebuilt by its generator ⇒
*/
export function readProposal(root: string, relative: string): ProposalReading {
  const absolute = nodePath.join(root, relative);
  if (!fs.existsSync(absolute)) {
    return {
      proposal: relative,
      target: '',
      added: 0,
      removed: 0,
      state: 'missing',
      detail: 'the proposal is not on the disk',
    };
  }
  const added: string[] = [];
  const removed: string[] = [];
  let target = '';
  for (const line of fs.readFileSync(absolute, 'utf8').split('\n')) {
    if (line.startsWith('--- a/')) {
      target = line.slice('--- a/'.length).trim();
      continue;
    }
    if (line.startsWith('+++ b/') || line.startsWith('@@')) continue;
    if (line.startsWith('+')) {
      const text = line.slice(1);
      if (text.trim() !== '') added.push(text);
      continue;
    }
    if (line.startsWith('-')) {
      const text = line.slice(1);
      if (text.trim() !== '') removed.push(text);
      continue;
    }
  }
  const targetFile = nodePath.join(root, target);
  if (target === '' || !fs.existsSync(targetFile)) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'stale',
      detail: `the file of the proposal (${target}) is not on the disk`,
    };
  }
  const text = fs.readFileSync(targetFile, 'utf8');
  const allAdded = added.length > 0 && added.every((line) => text.includes(line));
  const allRemoved = removed.length > 0 && removed.every((line) => text.includes(line));
  if (allAdded) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'applied',
      detail: `every line that the proposal adds (${added.length}) is in ${target}`,
    };
  }
  if (allRemoved) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'open',
      detail: `every line that the proposal removes (${removed.length}) is still in ${target}`,
    };
  }
  return {
    proposal: relative,
    target,
    added: added.length,
    removed: removed.length,
    state: 'stale',
    detail: `the file ${target} moved: the proposal must be rebuilt by its generator`,
  };
}

/**
* ⭐⭐⭐ THE READING OF THE GENERATOR of a proposal.
* ⭐⭐ WHY: ⭐⭐ the generator is the promise that the proposal can be
* ⭐⭐ rebuilt ⇒ ⭐⭐ and a generator that builds another patch is a
* ⭐⭐ generator that lies ⇒ ⭐⭐ so the guard reads it and it checks
* ⭐⭐ the two names that matter: the file it reads and the patch it
* ⭐⭐ writes.
*/
export function readGenerator(
  root: string,
  relative: string,
  proposal: ProposalReading,
): GeneratorReading {
  const absolute = nodePath.join(root, relative);
  if (!fs.existsSync(absolute)) {
    return {
      generator: relative,
      namesTarget: false,
      namesPatch: false,
      detail: 'the generator of the proposal is not on the disk',
    };
  }
  const text = fs.readFileSync(absolute, 'utf8');
  const namesTarget = proposal.target !== '' && text.includes(proposal.target);
  const namesPatch = text.includes(nodePath.basename(proposal.proposal));
  return {
    generator: relative,
    namesTarget,
    namesPatch,
    detail:
      namesTarget && namesPatch
        ? `it builds ${nodePath.basename(proposal.proposal)} from ${proposal.target}`
        : namesTarget
          ? `it names ${proposal.target} but not the patch of the proposal`
          : 'it does not name the file that the proposal changes',
  };
}
// ------------------------------------------------------------ the tokens

/** ⭐⭐ The kind of a token of the file. */
type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

/** ⭐⭐ One token of the file (the strings and the templates stay whole). */
interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

/** ⭐⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/**
 * ⭐⭐⭐ THE PARAMETERS OF THE TYPE, WHEN THERE ARE SOME
 *   A call may carry the type of its answer (`query<{ … }>(…)`) ⇒ ⇒ ⇒
 *   and the bracket of the call is NOT the one that follows the name
 *   ⇒ ⇒ ⇒ and the type is skipped.
 */
export function skipGenerics(tokens: readonly Token[], index: number): number {
  if (tokens[index]?.value !== '<') return index;
  let depth = 0;
  let cursor = index;
  while (cursor < tokens.length) {
    const token = tokens[cursor]!;
    if (token.type === 'punct') {
      if (token.value === '<') {
        depth += 1;
        cursor += 1;
        continue;
      }
      if (token.value === '>') {
        depth -= 1;
        cursor += 1;
        if (depth === 0) return cursor;
        continue;
      }
      // ⭐⭐ The type may hold a bracket and a semicolon ⇒ ⇒ ⇒ and the
      // ⭐⭐ walk stops only OUTSIDE the type.
      if (
        depth === 0 &&
        ['(', ')', '{', '}', ';'].includes(token.value)
      ) {
        return index;
      }
    }
    cursor += 1;
  }
  return index;
}

/**
 * ⭐⭐⭐ THE TOKENIZER OF THE GUARD
 *   It is local to this file on purpose: the guard of the transaction
 *   of the audit must run ALONE (on a scratch tree, on a copy of the
 *   repository) ⇒ ⇒ ⇒ and it does not borrow a file of another task.
 *   ⭐⭐ It follows the tokenizer of `tools/atomicity-guard.ts` (the
 *   same project, the same licence) ⇒ ⇒ ⇒ and the two tools never
 *   change the contract of each other.
 */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let previous: Token | null = null;

  const push = (type: TokenType, value: string, start: number, end: number): void => {
    const token: Token = { type, value, start, end };
    tokens.push(token);
    previous = token;
  };

  const regexAllowed = (): boolean => {
    if (previous === null) return true;
    if (previous.type === 'num' || previous.type === 'str' || previous.type === 'tmpl') return false;
    if (previous.type === 'name') return KEYWORDS_BEFORE_REGEX.has(previous.value);
    if (previous.type === 'punct') return previous.value !== ')' && previous.value !== ']';
    return true;
  };

  while (index < text.length) {
    const char = text[index]!;

    // ⭐ a line comment
    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      index = end < 0 ? text.length : end;
      continue;
    }
    // ⭐ a block comment
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    // ⭐ a white space
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    // ⭐ a string
    if (char === "'" || char === '"') {
      const start = index;
      index += 1;
      let value = '';
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          value += text[index + 1] ?? '';
          index += 2;
          continue;
        }
        if (current === char) {
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      push('str', value, start, index);
      continue;
    }
    // ⭐ a template
    if (char === '`') {
      const start = index;
      index += 1;
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === '$' && text[index + 1] === '{') {
          index = skipHole(text, index + 2);
          continue;
        }
        if (current === '`') {
          index += 1;
          break;
        }
        index += 1;
      }
      push('tmpl', text.slice(start + 1, Math.max(start + 1, index - 1)), start, index);
      continue;
    }
    // ⭐ a regular expression
    if (char === '/' && regexAllowed()) {
      const start = index;
      index += 1;
      let inClass = false;
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === '[') inClass = true;
        else if (current === ']') inClass = false;
        else if (current === '/' && !inClass) {
          index += 1;
          break;
        } else if (current === '\n') {
          break;
        }
        index += 1;
      }
      while (index < text.length && /[a-z]/.test(text[index]!)) index += 1;
      push('punct', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a number
    if (/[0-9]/.test(char)) {
      const start = index;
      while (index < text.length && /[0-9a-fA-FxXoObBeE._]/.test(text[index]!)) index += 1;
      push('num', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a name
    if (/[A-Za-z_$#]/.test(char)) {
      const start = index;
      while (index < text.length && /[A-Za-z0-9_$#]/.test(text[index]!)) index += 1;
      push('name', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a punctuation
    const three = text.slice(index, index + 3);
    const two = text.slice(index, index + 2);
    if (['===', '!==', '**=', '...'].includes(three)) {
      push('punct', three, index, index + 3);
      index += 3;
      continue;
    }
    if (
      [
        '==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=',
        '=>', '?.', '++', '--', '**', '>>', '<<',
      ].includes(two)
    ) {
      push('punct', two, index, index + 2);
      index += 2;
      continue;
    }
    push('punct', char, index, index + 1);
    index += 1;
  }
  return tokens;
}

/** ⭐⭐ The end of a hole of a template (`${ … }`) ⇒ the index after its `}`. */
function skipHole(text: string, from: number): number {
  let index = from;
  let depth = 1;
  while (index < text.length) {
    const current = text[index]!;
    if (current === '\\') {
      index += 2;
      continue;
    }
    if (current === '{') {
      depth += 1;
      index += 1;
      continue;
    }
    if (current === '}') {
      depth -= 1;
      index += 1;
      if (depth === 0) return index;
      continue;
    }
    if (current === "'" || current === '"') {
      index += 1;
      while (index < text.length) {
        const inner = text[index]!;
        if (inner === '\\') {
          index += 2;
          continue;
        }
        if (inner === current) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (current === '`') {
      index += 1;
      while (index < text.length) {
        const inner = text[index]!;
        if (inner === '\\') {
          index += 2;
          continue;
        }
        if (inner === '$' && text[index + 1] === '{') {
          index = skipHole(text, index + 2);
          continue;
        }
        if (inner === '`') {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    index += 1;
  }
  return index;
}

// ------------------------------------------------------------ the helpers

/** ⭐⭐ The line of an offset (1-based). */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text[index] === '\n') line += 1;
  }
  return line;
}

/** ⭐⭐ One line of a text (the white spaces become one space). */
export function oneLine(text: string, limit = 96): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
}

/** ⭐⭐ The pair of every bracket of a file (`(` ⇄ `)`, `[` ⇄ `]`, `{` ⇄ `}`). */
function matchBrackets(tokens: readonly Token[]): Map<number, number> {
  const pairs = new Map<number, number>();
  const stack: number[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === '(' || token.value === '[' || token.value === '{') {
      stack.push(index);
      continue;
    }
    if (token.value === ')' || token.value === ']' || token.value === '}') {
      const open = stack.pop();
      if (open === undefined) continue;
      pairs.set(open, index);
      pairs.set(index, open);
    }
  }
  return pairs;
}

/** ⭐⭐ The name of a table, without the quotes and without the schema. */
function cleanTable(raw: string): string {
  const withoutQuotes = raw.replace(/[`"]/g, '');
  const parts = withoutQuotes.split('.');
  return (parts[parts.length - 1] ?? withoutQuotes).toLowerCase();
}

/** ⭐⭐⭐ THE STATEMENT THAT WRITES, AND THE TABLE THAT IT WRITES. */
export interface WriteTarget {
  readonly kind: 'insert' | 'update' | 'delete';
  readonly table: string;
}

/**
 * ⭐⭐⭐ THE PARSE OF A STATEMENT THAT WRITES
 *   It returns the kind of the statement and the table that it writes
 *   ⇒ ⇒ ⇒ and `null` when the text does not write.
 *   ⭐⭐ A common table expression that writes is read at the level of
 *   the brackets (the statement inside a bracket is not the one that
 *   the module runs).
 */
export function parseWrite(sql: string): WriteTarget | null {
  const text = sql.trim();
  if (text.length === 0) return null;

  const insert = /^insert\s+into\s+([A-Za-z_"`][A-Za-z0-9_."`]*)/i.exec(text);
  if (insert !== null) return { kind: 'insert', table: cleanTable(insert[1]!) };

  const update = /^update\s+([A-Za-z_"`][A-Za-z0-9_."`]*)\s+set\b/i.exec(text);
  if (update !== null) return { kind: 'update', table: cleanTable(update[1]!) };

  const del = /^delete\s+from\s+([A-Za-z_"`][A-Za-z0-9_."`]*)/i.exec(text);
  if (del !== null) return { kind: 'delete', table: cleanTable(del[1]!) };

  // ⭐⭐ A common table expression that writes (`with x as (…) insert …`).
  const cte = /^\s*with\b/i.test(text) ? text : null;
  if (cte === null) return null;
  let depth = 0;
  const pattern = /\b(insert\s+into|update|delete\s+from)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cte)) !== null) {
    const before = cte.slice(0, match.index);
    const opened = (before.match(/\(/g) ?? []).length;
    const closed = (before.match(/\)/g) ?? []).length;
    if (opened !== closed) continue;
    const rest = cte.slice(match.index);
    const inner = parseWrite(rest);
    if (inner !== null) return inner;
  }
  return null;
}

// ------------------------------------------------------------ the scopes

interface FnScope {
  readonly id: number;
  readonly name: string;
  readonly kind: 'function' | 'method' | 'arrow';
  readonly nameOffset: number;
  readonly paramOpen: number | null;
  readonly paramClose: number | null;
  readonly bodyStart: number;
  readonly bodyEnd: number;
  parent: FnScope | null;
}

/** ⭐⭐ The `{` that opens the body of a function, after its `)`. */
function bodyOpenAfter(tokens: readonly Token[], closeIndex: number): number | null {
  let index = closeIndex + 1;
  const first = tokens[index];
  if (first === undefined) return null;
  if (first.type === 'punct' && first.value === ':') {
    // ⭐ The type of the return comes before the body: it is skipped.
    index += 1;
    let depth = 0;
    let previousValue = ':';
    while (index < tokens.length) {
      const token = tokens[index]!;
      if (token.type === 'punct') {
        if (['<', '[', '('].includes(token.value)) {
          depth += 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (['>', ']', ')'].includes(token.value)) {
          depth -= 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (token.value === '{') {
          const inType = [':', '|', '&', ',', '=>', '<', '('].includes(previousValue);
          if (depth <= 0 && !inType) return index;
          depth += 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (['}', ')'].includes(token.value)) {
          depth -= 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (depth <= 0) {
          if (['=', ';', ',', '=>'].includes(token.value)) return null;
        }
        previousValue = token.value;
        index += 1;
        continue;
      }
      if (token.type === 'name' || token.type === 'str' || token.type === 'num') {
        previousValue = token.type;
        index += 1;
        continue;
      }
      return null;
    }
    return null;
  }
  if (first.type === 'punct' && first.value === '{') return index;
  return null;
}

/**
 * ⭐⭐ The `(` of the parameters of an arrow function.
 *   The list is the one that the bracket BEFORE the `=>` opens ⇒ ⇒ ⇒
 *   and not the first `(` that the walk meets ⇒ ⇒ ⇒ (the walk would
 *   stop at the `(` of the call that holds the callback ⇒ ⇒ ⇒ and the
 *   parameters of the arrow would be the arguments of the call).
 */
function paramOpenBefore(
  tokens: readonly Token[],
  pairs: Map<number, number>,
  arrowIndex: number,
): number | null {
  const token = tokens[arrowIndex - 1];
  if (token === undefined) return null;
  if (token.type === 'punct' && (token.value === ')' || token.value === ']')) {
    const open = pairs.get(arrowIndex - 1);
    return open ?? null;
  }
  // ⭐⭐ An arrow with ONE parameter and no brackets (`x => …`).
  return null;
}

/** ⭐⭐ The name that a value is given (`const fn = …` ⇒ `fn`). */
function assignedNameBefore(tokens: readonly Token[], fromIndex: number): string | null {
  for (let index = fromIndex - 1; index >= 0; index -= 1) {
    const token = tokens[index]!;
    if (token.type === 'punct' && [';', '{', '}', ')', '(', '[', ','].includes(token.value)) break;
    if (token.type === 'punct' && token.value === '=') {
      const name = tokens[index - 1];
      if (name !== undefined && name.type === 'name' && !['const', 'let', 'var', 'return', 'await', 'async'].includes(name.value)) {
        return name.value;
      }
      break;
    }
  }
  return null;
}

/** ⭐⭐ The words that open a control block and NOT a function. */
const CONTROL_WORDS: ReadonlySet<string> = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'do', 'else', 'try', 'finally',
  'function', 'class', 'const', 'let', 'var', 'return', 'typeof', 'new',
  'await', 'case', 'default', 'in', 'of', 'yield', 'throw', 'delete',
  'void', 'instanceof', 'import', 'export', 'extends', 'super', 'this',
  'async', 'satisfies',
]);

/** ⭐⭐⭐ THE CLASS THAT OPENS A TRANSACTION. */
export const UOW_CLASS = 'UnitOfWork';

/** ⭐⭐ The names of the static methods that open a transaction. */
export const UOW_METHODS: ReadonlySet<string> = new Set(['run', 'runAsOwner']);

/** ⭐⭐ Cut the scopes of a text (the functions and the methods). */
function cutScopes(tokens: readonly Token[], pairs: Map<number, number>): FnScope[] {
  const scopes: FnScope[] = [];
  let counter = 0;
  // ⭐⭐ The names that a DECLARATION already took ⇒ ⇒ ⇒ a declaration
  // ⭐⭐ is not a method a second time (`function name(…) {` is one
  // ⭐⭐ scope and not two).
  const declared = new Set<number>();
  const push = (scope: Omit<FnScope, 'id' | 'parent'>): void => {
    counter += 1;
    scopes.push({ ...scope, id: counter, parent: null });
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;

    // ① a declared function (`function name(…) {`)
    if (token.type === 'name' && token.value === 'function') {
      let cursor = index + 1;
      if (tokens[cursor]?.type === 'punct' && tokens[cursor]!.value === '*') cursor += 1;
      const nameToken = tokens[cursor];
      const name = nameToken !== undefined && nameToken.type === 'name' ? nameToken.value : '<anonymous>';
      const nameOffset = nameToken !== undefined ? nameToken.start : token.start;
      if (nameToken !== undefined) declared.add(cursor);
      if (tokens[cursor + 1]?.type === 'punct' && tokens[cursor + 1]!.value === '(') {
        cursor += 1;
      } else {
        while (cursor < tokens.length && !(tokens[cursor]!.type === 'punct' && tokens[cursor]!.value === '(')) cursor += 1;
      }
      const open = cursor;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === undefined) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name,
        kind: 'function',
        nameOffset,
        paramOpen: open,
        paramClose: close,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    // ② an arrow function (`… ⇒ {`)
    if (token.type === 'punct' && token.value === '=>') {
      const next = tokens[index + 1];
      if (next === undefined || next.type !== 'punct' || next.value !== '{') continue;
      const bodyIndex = index + 1;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      const open = paramOpenBefore(tokens, pairs, index);
      const close = open !== null ? pairs.get(open) : undefined;
      const assigned = open !== null ? assignedNameBefore(tokens, open) : assignedNameBefore(tokens, index);
      push({
        name: assigned ?? '<arrow>',
        kind: 'arrow',
        nameOffset: token.start,
        paramOpen: open,
        paramClose: close ?? null,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    // ③ a method (`name(…) {` and `async name(…) {`)
    if (token.type === 'name' && !CONTROL_WORDS.has(token.value) && !declared.has(index)) {
      const open = index + 1;
      if (tokens[open]?.type !== 'punct' || tokens[open]!.value !== '(') continue;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === undefined) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name: token.value,
        kind: 'method',
        nameOffset: token.start,
        paramOpen: open,
        paramClose: close,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
    }
  }

  // ⭐ The scopes are sorted by their body, so a parent is always before its child.
  scopes.sort((left, right) => left.bodyStart - right.bodyStart || right.bodyEnd - left.bodyEnd);
  const stack: FnScope[] = [];
  for (const scope of scopes) {
    while (stack.length > 0 && stack[stack.length - 1]!.bodyEnd <= scope.bodyStart) stack.pop();
    scope.parent = stack.length > 0 ? stack[stack.length - 1]! : null;
    stack.push(scope);
  }
  return scopes;
}

// ------------------------------------------------------------ the file

/** ⭐⭐ One statement that writes. */
interface WriteHit {
  readonly offset: number;
  readonly kind: 'insert' | 'update' | 'delete';
  readonly table: string;
  readonly sql: string;
}

/** ⭐⭐ One file of the tree, read and cut into scopes and writes. */
interface FileScan {
  readonly file: string;
  readonly text: string;
  readonly tokens: readonly Token[];
  readonly pairs: Map<number, number>;
  readonly scopes: readonly FnScope[];
  readonly uowNames: ReadonlySet<string>;
  readonly writes: readonly WriteHit[];
}

/** ⭐⭐ The local names of the class `UnitOfWork` inside a file. */
export function uowNamesOf(text: string): Set<string> {
  const names = new Set<string>([UOW_CLASS]);
  const pattern = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"][^'"]+['"]/gs;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    for (const spec of match[1]!.split(',')) {
      const parts = spec.trim().split(/\s+as\s+/);
      const original = parts[0]!.trim();
      if (original !== UOW_CLASS) continue;
      const alias = parts[1]?.trim();
      names.add(alias !== undefined && alias.length > 0 ? alias : UOW_CLASS);
    }
  }
  return names;
}

/** ⭐⭐ Read a text and cut it into scopes and writes. */
function scanSource(text: string, file: string): FileScan {
  const tokens = tokenize(text);
  const pairs = matchBrackets(tokens);
  const scopes = cutScopes(tokens, pairs);
  const writes: WriteHit[] = [];
  for (const token of tokens) {
    if (token.type !== 'str' && token.type !== 'tmpl') continue;
    const target = parseWrite(token.value);
    if (target === null) continue;
    writes.push({ offset: token.start, kind: target.kind, table: target.table, sql: token.value });
  }
  return { file, text, tokens, pairs, scopes, uowNames: uowNamesOf(text), writes };
}

// ------------------------------------------------------------ the proof

/** ⭐⭐ The scope that holds an offset (the innermost one). */
function scopeAt(scopes: readonly FnScope[], offset: number): FnScope | null {
  let found: FnScope | null = null;
  for (const scope of scopes) {
    if (scope.bodyStart <= offset && offset <= scope.bodyEnd) {
      if (found === null || scope.bodyStart >= found.bodyStart) found = scope;
    }
  }
  return found;
}

/** ⭐⭐ The parameters of a scope, split at the commas of the first level. */
function paramsOf(scan: FileScan, scope: FnScope): string[] {
  if (scope.paramOpen === null || scope.paramClose === null) return [];
  const parts: string[] = [];
  let depth = 0;
  let start = scope.paramOpen + 1;
  for (let index = scope.paramOpen + 1; index < scope.paramClose; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'punct') continue;
    if (['(', '[', '{'].includes(token.value)) depth += 1;
    else if ([')', ']', '}'].includes(token.value)) depth -= 1;
    else if (token.value === ',' && depth === 0) {
      parts.push(scan.text.slice(scan.tokens[start]!.start, token.start));
      start = index + 1;
    }
  }
  const last = scan.text.slice(scan.tokens[start]!.start, scan.tokens[scope.paramClose]!.start);
  if (last.trim().length > 0) parts.push(last);
  return parts;
}

/** ⭐⭐ The type of a parameter (the part after the `:` and before the `=`). */
function typeOfParameter(raw: string): string {
  const withoutDefault = raw.split('=')[0] ?? '';
  const colon = withoutDefault.indexOf(':');
  if (colon < 0) return withoutDefault.trim();
  return withoutDefault.slice(colon + 1).trim();
}

/** ⭐⭐ The name of a parameter (the part before the `:`). */
function nameOfParameter(raw: string): string {
  const withoutDefault = raw.split('=')[0] ?? '';
  const colon = withoutDefault.indexOf(':');
  const name = colon < 0 ? withoutDefault : withoutDefault.slice(0, colon);
  return name.trim();
}

/**
 * ⭐⭐ Does the scope take a unit of work as a parameter?
 *   The TYPE of the parameter is the proof (`uow: UnitOfWork`) ⇒ ⇒ ⇒
 *   and a parameter that is NAMED like a handle (`uow`) is accepted
 *   too ⇒ ⇒ ⇒ because the callback of a transaction has no type.
 */
function takesUowParam(scan: FileScan, scope: FnScope): boolean {
  for (const raw of paramsOf(scan, scope)) {
    const type = typeOfParameter(raw);
    const name = nameOfParameter(raw);
    if (/^(uow|tx|transaction|work)$/i.test(name)) return true;
    if (type.length === 0) continue;
    for (const uow of scan.uowNames) {
      if (new RegExp(`\\b${uow}\\b`).test(type)) return true;
    }
  }
  return false;
}

/**
 * ⭐⭐⭐ THE RANGE OF A TRANSACTION
 *   The range is the range of the CALL (`UnitOfWork.run(…)`) ⇒ ⇒ ⇒ and
 *   not only the body of the callback ⇒ ⇒ ⇒ because the callback runs
 *   inside the transaction whatever its body is (a block or an
 *   expression) ⇒ ⇒ ⇒ and a write that the callback does through an
 *   expression body is inside the transaction too.
 */
function transactionRanges(scan: FileScan): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  for (let index = 0; index < scan.tokens.length; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'name' || !scan.uowNames.has(token.value)) continue;
    if (scan.tokens[index + 1]?.value !== '.') continue;
    const method = scan.tokens[index + 2];
    if (method === undefined || method.type !== 'name' || !UOW_METHODS.has(method.value)) continue;
    const open = skipGenerics(scan.tokens, index + 3);
    if (scan.tokens[open]?.value !== '(') continue;
    const close = scan.pairs.get(open);
    if (close === undefined) continue;
    ranges.push({ start: scan.tokens[open]!.end, end: scan.tokens[close]!.start });
  }
  return ranges;
}

/** ⭐⭐ The innermost range of a transaction that holds an offset. */
function transactionAt(ranges: readonly { start: number; end: number }[], offset: number): { start: number; end: number } | null {
  let found: { start: number; end: number } | null = null;
  for (const range of ranges) {
    if (range.start <= offset && offset <= range.end) {
      if (found === null || range.start >= found.start) found = range;
    }
  }
  return found;
}

/** ⭐⭐ Does the scope open a transaction of its own? */
function opensOwnTransaction(scan: FileScan, scope: FnScope): boolean {
  for (const range of transactionRanges(scan)) {
    if (range.start >= scope.bodyStart && range.end <= scope.bodyEnd) return true;
  }
  return false;
}

/**
 * ⭐⭐⭐ THE NAME THAT THE READER SEES
 *   A callback that the code does not name (`async (uow) => { … }`) is
 *   shown with the name of the function that holds it.
 */
function displayNameOf(scope: FnScope | null): string {
  if (scope === null) return '<module>';
  if (scope.name !== '<arrow>') return scope.name;
  let parent = scope.parent;
  while (parent !== null && parent.name === '<arrow>') parent = parent.parent;
  return parent === null ? '<callback>' : `${parent.name} › <callback>`;
}

// ------------------------------------------------------------ the trail

/** ⭐⭐⭐ THE TABLES OF THE TRAIL. */
export const TRAIL_NAME = /audit/i;

/** ⭐⭐ The tables of the trail that the migrations declare. */
export function tablesOfMigrations(text: string): { name: string; line: number }[] {
  const found: { name: string; line: number }[] = [];
  const pattern = /create\s+table\s+(?:if\s+not\s+exists\s+)?([A-Za-z_][A-Za-z0-9_]*)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const name = cleanTable(match[1]!);
    if (!TRAIL_NAME.test(name)) continue;
    found.push({ name, line: lineOf(text, match.index) });
  }
  return found;
}

// ------------------------------------------------------------ the calls

/** ⭐⭐ One call of a function (the arguments are kept whole). */
interface CallSite {
  readonly offset: number;
  readonly name: string;
  readonly args: string[];
  readonly strArgs: (string | null)[];
}

/** ⭐⭐⭐ THE CALLS OF A NAME (the arguments are split at the commas of the first level). */
function callsOf(scan: FileScan, name: string): CallSite[] {
  const calls: CallSite[] = [];
  for (let index = 0; index < scan.tokens.length; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'name' || token.value !== name) continue;
    const open = index + 1;
    if (scan.tokens[open]?.value !== '(') continue;
    const close = scan.pairs.get(open);
    if (close === undefined) continue;
    const args: string[] = [];
    const strArgs: (string | null)[] = [];
    let depth = 0;
    let current: string[] = [];
    let currentIsString: string | null = null;
    for (let cursor = open + 1; cursor < close; cursor += 1) {
      const item = scan.tokens[cursor]!;
      if (item.type === 'punct') {
        if (['(', '[', '{'].includes(item.value)) {
          depth += 1;
          current.push(item.value);
          continue;
        }
        if ([')', ']', '}'].includes(item.value)) {
          depth -= 1;
          current.push(item.value);
          continue;
        }
        if (item.value === ',' && depth === 0) {
          args.push(current.join(' '));
          strArgs.push(currentIsString);
          current = [];
          currentIsString = null;
          continue;
        }
      }
      if (item.type === 'str' || item.type === 'tmpl') currentIsString = item.value;
      current.push(item.value);
    }
    const last = current.join(' ');
    if (last.trim().length > 0) {
      args.push(last);
      strArgs.push(currentIsString);
    }
    calls.push({ offset: token.start, name, args, strArgs });
  }
  return calls;
}

/** ⭐⭐ The result that an event carries (`allowed` or `denied`). */
function resultOf(strArgs: readonly (string | null)[]): 'allowed' | 'denied' | null {
  for (const value of strArgs) {
    if (value === 'allowed' || value === 'denied') return value;
  }
  return null;
}

/** ⭐⭐ The operation that an event documents (the string before the result). */
function operationOf(strArgs: readonly (string | null)[]): string {
  const index = strArgs.findIndex((value) => value === 'allowed' || value === 'denied');
  if (index < 0) return '(not a literal)';
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const value = strArgs[cursor];
    if (value !== null && value.length > 0) return value;
  }
  return '(not a literal)';
}

// ------------------------------------------------------------ the scan

/** ⭐⭐ The folders that the guard reads. */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server', 'src']);

/** ⭐⭐ The files of a folder (the `.ts` files only). */
export function filesOf(root: string, folders: readonly string[]): string[] {
  const files: string[] = [];
  for (const folder of folders) {
    const base = nodePath.join(root, folder);
    if (!fs.existsSync(base)) continue;
    const walk = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const absolute = nodePath.join(directory, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'migrations') continue;
          walk(absolute);
          continue;
        }
        if (entry.isFile() && entry.name.endsWith('.ts')) files.push(absolute);
      }
    };
    walk(base);
  }
  return files.sort();
}

/** ⭐⭐⭐ THE WRITERS OF THE TREE (the functions that write a row of the business). */
function writersOf(scans: readonly FileScan[]): Map<string, number> {
  const writers = new Map<string, number>();
  for (const scan of scans) {
    for (const scope of scan.scopes) {
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(scope.name)) continue;
      let writes = 0;
      for (const write of scan.writes) {
        if (TRAIL_NAME.test(write.table)) continue;
        if (scope.bodyStart <= write.offset && write.offset <= scope.bodyEnd) writes += 1;
      }
      if (writes === 0) continue;
      writers.set(scope.name, Math.max(writers.get(scope.name) ?? 0, writes));
    }
  }
  return writers;
}

// ------------------------------------------------------------ the sites

/** ⭐⭐ One write that is paired with an event of the audit. */
interface PairedWrite {
  readonly offset: number;
  readonly count: number;
}

/** ⭐⭐⭐ THE WRITES THAT ARE PAIRED WITH AN EVENT.
 *   Two kinds of places are counted:
 *   ① the STATEMENTS that write, inside the function;
 *   ② the CALLS of the functions that the tree proves write
 *      (a call is a name that is followed by a bracket ⇒ ⇒ ⇒ and the
 *      name alone is never a write).
 */
function pairedWrites(
  scan: FileScan,
  scope: FnScope,
  writers: ReadonlyMap<string, number>,
): PairedWrite[] {
  const paired: PairedWrite[] = [];
  // ⭐⭐ The literal statements that write, inside the scope.
  for (const write of scan.writes) {
    if (TRAIL_NAME.test(write.table)) continue;
    if (scope.bodyStart <= write.offset && write.offset <= scope.bodyEnd) {
      paired.push({ offset: write.offset, count: 1 });
    }
  }
  // ⭐⭐ The calls of the functions that the tree proves write.
  for (let index = 0; index < scan.tokens.length; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'name') continue;
    if (token.start < scope.bodyStart || token.start > scope.bodyEnd) continue;
    const count = writers.get(token.value);
    if (count === undefined || count <= 0) continue;
    if (scan.tokens[index + 1]?.value !== '(') continue;
    paired.push({ offset: token.start, count: 1 });
  }
  return paired;
}

/**
 * ⭐⭐⭐ THE STATEMENTS THAT THE MODULE HOLDS AS DATA
 *   A call of `…query(…)` whose first argument is NOT a literal ⇒ ⇒ ⇒
 *   the statement is a value ⇒ ⇒ ⇒ and the tool cannot read it ⇒ ⇒ ⇒
 *   and the function that holds it MAY write ⇒ ⇒ ⇒ and the site is
 *   `unanalysed` (the tool says that it does not know ⇒ ⇒ ⇒ and it
 *   does not count the site as clean).
 */
function dataHeldQueries(scan: FileScan, scope: FnScope): number {
  let held = 0;
  for (let index = 0; index < scan.tokens.length; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'name') continue;
    if (token.start < scope.bodyStart || token.start > scope.bodyEnd) continue;
    if (scan.tokens[index + 1]?.value !== '.') continue;
    const method = scan.tokens[index + 2];
    if (method === undefined || method.type !== 'name' || method.value !== 'query') continue;
    const open = skipGenerics(scan.tokens, index + 3);
    if (scan.tokens[open]?.value !== '(') continue;
    const close = scan.pairs.get(open);
    if (close === undefined) continue;
    const first = scan.tokens[open + 1];
    if (first === undefined) continue;
    if (first.type === 'str' || first.type === 'tmpl') continue;
    held += 1;
  }
  return held;
}

/**
 * ⭐⭐ Does the scope (or one of its parents) hold the unit of work?
 *   A callback inherits the handle of the function that holds it ⇒ ⇒ ⇒
 *   and a function that takes it passes it down ⇒ ⇒ ⇒.
 */
function scopeTakesUow(scan: FileScan, scope: FnScope): boolean {
  let holder: FnScope | null = scope;
  while (holder !== null) {
    if (takesUowParam(scan, holder)) return true;
    holder = holder.parent;
  }
  return false;
}

/**
 * ⭐⭐⭐ ARE THE PLACES INSIDE ONE AND THE SAME TRANSACTION?
 *   The ranges are the ranges of the calls that open a transaction
 *   ⇒ ⇒ ⇒ and the answer is YES when every place is inside ONE of
 *   them ⇒ ⇒ ⇒ (and not inside two different ones).
 */
function inOneTransaction(
  ranges: readonly { start: number; end: number }[],
  offsets: readonly number[],
): boolean {
  if (offsets.length === 0) return false;
  const first = transactionAt(ranges, offsets[0]!);
  if (first === null) return false;
  for (const offset of offsets) {
    const range = transactionAt(ranges, offset);
    if (range === null) return false;
    if (range.start !== first.start || range.end !== first.end) return false;
  }
  return true;
}

/** ⭐⭐⭐ THE ANALYSIS OF ONE TREE. */
export function scanRoot(root: string, folders: readonly string[] = SCANNED_FOLDERS): AuditReport {
  const scans: FileScan[] = [];
  for (const absolute of filesOf(root, folders)) {
    const relative = nodePath.relative(root, absolute).split(nodePath.sep).join('/');
    const text = fs.readFileSync(absolute, 'utf8');
    scans.push(scanSource(text, relative));
  }

  // ------------------------------------------------------------ the trail
  const tables: AuditTable[] = [];
  const seenTables = new Set<string>();
  for (const folder of folders) {
    const migrations = nodePath.join(root, folder, 'db', 'migrations');
    if (!fs.existsSync(migrations)) continue;
    for (const name of fs.readdirSync(migrations).sort()) {
      if (!name.endsWith('.sql')) continue;
      const relative = nodePath.relative(root, nodePath.join(migrations, name)).split(nodePath.sep).join('/');
      const text = fs.readFileSync(nodePath.join(migrations, name), 'utf8');
      for (const item of tablesOfMigrations(text)) {
        if (seenTables.has(item.name)) continue;
        seenTables.add(item.name);
        tables.push({ name: item.name, foundIn: `${relative}:${item.line}`, source: 'migration' });
      }
    }
  }
  for (const scan of scans) {
    for (const write of scan.writes) {
      if (!TRAIL_NAME.test(write.table)) continue;
      if (seenTables.has(write.table)) continue;
      seenTables.add(write.table);
      tables.push({
        name: write.table,
        foundIn: `${scan.file}:${lineOf(scan.text, write.offset)}`,
        source: 'code',
      });
    }
  }

  // ------------------------------------------------------------ the writers
  const writers = writersOf(scans);
  /**
   * ⭐⭐⭐ THE WRITER OF AN EVENT
   *   It is the OUTERMOST function that holds the statement ⇒ ⇒ ⇒ (a
   *   callback inside a writer is a part of the writer ⇒ ⇒ ⇒ and not a
   *   writer of its own).
   */
  const outerScopeOf = (scan: FileScan, offset: number): FnScope | null => {
    const scope = scopeAt(scan.scopes, offset);
    if (scope === null) return null;
    let outer = scope;
    while (
      outer.parent !== null &&
      outer.parent.bodyStart <= offset &&
      offset <= outer.parent.bodyEnd
    ) {
      outer = outer.parent;
    }
    return outer;
  };

  const auditWriters: AuditWriter[] = [];
  const writerScopes: { writer: AuditWriter; scan: FileScan; scope: FnScope }[] = [];
  const baseWriterNames = new Set<string>();
  for (const scan of scans) {
    const eventsOf = new Map<FnScope, number>();
    for (const write of scan.writes) {
      if (!TRAIL_NAME.test(write.table)) continue;
      const scope = outerScopeOf(scan, write.offset);
      if (scope === null) continue;
      eventsOf.set(scope, (eventsOf.get(scope) ?? 0) + 1);
    }
    for (const [scope, events] of eventsOf) {
      const writer: AuditWriter = {
        name: scope.name,
        file: scan.file,
        line: lineOf(scan.text, scope.bodyStart),
        opensOwnTransaction: opensOwnTransaction(scan, scope),
        takesUnitOfWork: takesUowParam(scan, scope),
        events,
      };
      auditWriters.push(writer);
      writerScopes.push({ writer, scan, scope });
      baseWriterNames.add(scope.name);
    }
  }

  // ------------------------------------------------------------ the delegates
  // ⭐⭐⭐ A FUNCTION THAT WRITES THE TRAIL ONLY THROUGH A WRITER
  //   A recorder may hold no statement of the trail of its own ⇒ ⇒ ⇒
  //   and call a writer instead ⇒ ⇒ ⇒ and then the calls of the
  //   recorder are calls of the trail too ⇒ ⇒ ⇒ and they are reported
  //   ⇒ ⇒ ⇒ (the tool never hides a place that writes an event).
  //   ⛔ A scope that does anything ELSE is not a delegate ⇒ ⇒ ⇒ and
  //   ⛔ the rule is one level deep ⇒ ⇒ ⇒ (a route that calls a
  //   recorder is not a recorder of the trail).
  const allowedInDelegate = new Set<string>([...baseWriterNames, ...UOW_METHODS]);
  for (const scan of scans) {
    for (const scope of scan.scopes) {
      if (baseWriterNames.has(scope.name)) continue;
      // ⭐⭐ A callback that the code does not name is a part of the
      // ⭐⭐ function that holds it ⇒ ⇒ ⇒ and it is not a writer of
      // ⭐⭐ its own.
      if (scope.name === '<arrow>') continue;
      // ⭐⭐ The scope must hold no write of the business.
      let business = 0;
      for (const write of scan.writes) {
        if (TRAIL_NAME.test(write.table)) continue;
        if (scope.bodyStart <= write.offset && write.offset <= scope.bodyEnd) business += 1;
      }
      if (business > 0) continue;
      // ⭐⭐ Every call of the scope must be a writer of the trail or
      // ⭐⭐ the opening of a transaction.
      let events = 0;
      let allowed = true;
      for (let index = 0; index < scan.tokens.length; index += 1) {
        const token = scan.tokens[index]!;
        if (token.type !== 'name') continue;
        if (token.start < scope.bodyStart || token.start > scope.bodyEnd) continue;
        if (scan.tokens[index + 1]?.value !== '(') continue;
        // ⭐⭐ A keyword that is followed by a bracket is not a call.
        if (CONTROL_WORDS.has(token.value)) continue;
        if (!allowedInDelegate.has(token.value)) {
          allowed = false;
          break;
        }
        if (baseWriterNames.has(token.value)) events += 1;
      }
      if (!allowed || events === 0) continue;
      const writer: AuditWriter = {
        name: scope.name,
        file: scan.file,
        line: lineOf(scan.text, scope.bodyStart),
        opensOwnTransaction: opensOwnTransaction(scan, scope),
        takesUnitOfWork: takesUowParam(scan, scope),
        events,
      };
      auditWriters.push(writer);
      writerScopes.push({ writer, scan, scope });
    }
  }

  // ------------------------------------------------------------ the sites
  const sites: AuditSite[] = [];
  const held: HeldAudit[] = [];

  // ① the sites that are a WRITE of a table of the trail.
  for (const scan of scans) {
    for (const write of scan.writes) {
      if (!TRAIL_NAME.test(write.table)) continue;
      const scope = outerScopeOf(scan, write.offset);
      if (scope === null) {
        // ⭐⭐⭐ The SQL that the module holds as DATA: the tool cannot
        // ⭐⭐⭐ follow it into the function that runs it ⇒ ⇒ ⇒ and it is
        // ⭐⭐⭐ reported, not hidden.
        held.push({
          file: scan.file,
          line: lineOf(scan.text, write.offset),
          table: write.table,
          snippet: oneLine(write.sql),
        });
        continue;
      }
      const ranges = transactionRanges(scan);
      const writes = pairedWrites(scan, scope, writers);
      const hides = dataHeldQueries(scan, scope) > 0;
      const takesUow = scopeTakesUow(scan, scope);
      const offsets = [write.offset, ...writes.map((item) => item.offset)];
      const together = inOneTransaction(ranges, offsets);
      let verdict: AuditVerdict;
      let reason: string;
      if (takesUow) {
        // ⭐⭐⭐ The handle is the proof: the event and the writes of the
        // ⭐⭐⭐ caller go through the SAME unit of work ⇒ ⇒ ⇒ they
        // ⭐⭐⭐ commit together (even when the tool cannot read them).
        verdict = 'same-transaction';
        reason = 'the event is written through the unit of work that the function holds ⇒ ⇒ ⇒ it commits with the writes of the caller.';
      } else if (writes.length === 0 && hides) {
        verdict = 'unanalysed';
        reason = 'the function holds a statement as data ⇒ ⇒ ⇒ the tool cannot read it ⇒ ⇒ ⇒ and it cannot tell the write that the event documents.';
      } else if (writes.length === 0) {
        verdict = 'no-write';
        reason = 'the function writes the event and nothing else ⇒ ⇒ ⇒ there is no write to commit with.';
      } else if (together) {
        verdict = 'same-transaction';
        reason = `the event and the ${writes.length} write(s) it documents are inside ONE transaction ⇒ ⇒ ⇒ they commit together.`;
      } else {
        verdict = 'split-transaction';
        reason = `the event is written outside the transaction of the ${writes.length} write(s) it documents ⇒ ⇒ ⇒ they do not commit together.`;
      }
      sites.push({
        file: scan.file,
        line: lineOf(scan.text, write.offset),
        kind: 'write',
        function: displayNameOf(scope),
        writer: scope.name,
        writerFile: scan.file,
        writerLine: lineOf(scan.text, scope.bodyStart),
        operation: '(a statement of the trail)',
        result: null,
        documents: writes.length === 0 ? 'read' : 'write',
        verdict,
        reason,
        writes: writes.length,
        writesInSameTransaction: together ? writes.length : 0,
      });
    }
  }

  // ② the sites that are a CALL of a writer of the trail.
  // ⭐⭐ The writers are grouped by their name ⇒ ⇒ ⇒ and a call is
  // ⭐⭐ paired with the writer of the SAME file (or with the first
  // ⭐⭐ one when the name is not in that file).
  const writerByName = new Map<string, { writer: AuditWriter; scan: FileScan; scope: FnScope }[]>();
  for (const item of writerScopes) {
    const bucket = writerByName.get(item.writer.name);
    if (bucket === undefined) writerByName.set(item.writer.name, [item]);
    else bucket.push(item);
  }
  for (const [name, bucket] of writerByName) {
    for (const scan of scans) {
      for (const call of callsOf(scan, name)) {
        // ⭐⭐ The definition of the writer is not a call of it.
        if (bucket.some((item) => item.scope.nameOffset === call.offset)) continue;
        const target = bucket.find((item) => item.writer.file === scan.file) ?? bucket[0]!;
        const writer = target.writer;
        const scope = scopeAt(scan.scopes, call.offset);
        const result = resultOf(call.strArgs);
        const operation = operationOf(call.strArgs);
        const base = {
          file: scan.file,
          line: lineOf(scan.text, call.offset),
          kind: 'call' as const,
          function: displayNameOf(scope),
          writer: writer.name,
          writerFile: writer.file,
          writerLine: writer.line,
          operation,
          result,
        };
        if (scope === null) {
          sites.push({
            ...base,
            documents: 'unknown',
            verdict: 'unanalysed',
            reason: 'the call is not inside a function ⇒ ⇒ ⇒ the tool cannot tell which write it documents.',
            writes: 0,
            writesInSameTransaction: 0,
          });
          continue;
        }
        const ranges = transactionRanges(scan);
        const callRange = transactionAt(ranges, call.offset);
        // ⭐⭐⭐ THE WRITES THAT THE EVENT DOCUMENTS:
        // ⭐⭐⭐ ① the writes of the WRITER (when the writer writes a
        // ⭐⭐⭐    row of the business and the event together ⇒ ⇒ ⇒ the
        // ⭐⭐⭐    event documents its own write);
        // ⭐⭐⭐ ② the writes of the CALLER (when the writer only
        // ⭐⭐⭐    records ⇒ ⇒ ⇒ the event documents the write of the
        // ⭐⭐⭐    caller).
        const writerWrites = pairedWrites(target.scan, target.scope, writers);
        const callerWrites = pairedWrites(scan, scope, writers);
        const own = writerWrites.length > 0;
        const writes = own ? writerWrites : callerWrites;
        const hides = dataHeldQueries(target.scan, target.scope) > 0 || dataHeldQueries(scan, scope) > 0;
        const callerHolds = scopeTakesUow(scan, scope);

        if (result === 'denied') {
          sites.push({
            ...base,
            documents: 'refusal',
            verdict: 'no-write',
            reason: 'the event documents a refusal ⇒ ⇒ ⇒ there is no write to commit with.',
            writes: writes.length,
            writesInSameTransaction: 0,
          });
          continue;
        }
        // ① the writer writes the row of the business AND the event.
        if (own) {
          const together = inOneTransaction(transactionRanges(target.scan), [
            ...writerWrites.map((item) => item.offset),
            ...target.scan.writes
              .filter((item) => TRAIL_NAME.test(item.table))
              .filter((item) => target.scope.bodyStart <= item.offset && item.offset <= target.scope.bodyEnd)
              .map((item) => item.offset),
          ]);
          if (writer.takesUnitOfWork) {
            sites.push({
              ...base,
              documents: 'write',
              verdict: 'same-transaction',
              reason: `the event and the ${writes.length} write(s) it documents go through the unit of work of the writer ⇒ ⇒ ⇒ they commit together.`,
              writes: writes.length,
              writesInSameTransaction: writes.length,
            });
            continue;
          }
          if (together) {
            sites.push({
              ...base,
              documents: 'write',
              verdict: 'same-transaction',
              reason: `the event and the ${writes.length} write(s) it documents are inside ONE transaction ⇒ ⇒ ⇒ they commit together.`,
              writes: writes.length,
              writesInSameTransaction: writes.length,
            });
            continue;
          }
          sites.push({
            ...base,
            documents: 'write',
            verdict: 'split-transaction',
            reason: `the event is written outside the transaction of the ${writes.length} write(s) it documents ⇒ ⇒ ⇒ they do not commit together.`,
            writes: writes.length,
            writesInSameTransaction: 0,
          });
          continue;
        }
        // ② the writer only records ⇒ ⇒ ⇒ the event documents the
        // ② write of the caller.
        if (writes.length === 0) {
          if (hides) {
            sites.push({
              ...base,
              documents: 'unknown',
              verdict: 'unanalysed',
              reason: 'the function holds a statement as data ⇒ ⇒ ⇒ the tool cannot read it ⇒ ⇒ ⇒ and it cannot tell the write that the event documents.',
              writes: 0,
              writesInSameTransaction: 0,
            });
            continue;
          }
          sites.push({
            ...base,
            documents: 'read',
            verdict: 'no-write',
            reason: 'the function writes nothing ⇒ ⇒ ⇒ the event documents a read ⇒ ⇒ ⇒ and there is no write to commit with.',
            writes: 0,
            writesInSameTransaction: 0,
          });
          continue;
        }
        if (writer.opensOwnTransaction) {
          sites.push({
            ...base,
            documents: 'write',
            verdict: 'split-transaction',
            reason: `the writer \`${writer.name}\` opens a transaction of its own (${writer.file}:${writer.line}) ⇒ ⇒ ⇒ the event cannot commit with the ${writes.length} write(s) it documents.`,
            writes: writes.length,
            writesInSameTransaction: 0,
          });
          continue;
        }
        if (writer.takesUnitOfWork) {
          if (callRange !== null || callerHolds) {
            sites.push({
              ...base,
              documents: 'write',
              verdict: 'same-transaction',
              reason: `the event is written through the unit of work of the caller ⇒ ⇒ ⇒ it commits with the ${writes.length} write(s) it documents.`,
              writes: writes.length,
              writesInSameTransaction: writes.length,
            });
            continue;
          }
          sites.push({
            ...base,
            documents: 'unknown',
            verdict: 'unanalysed',
            reason: 'the writer takes a unit of work but the call is not inside a transaction and the caller does not hold one ⇒ ⇒ ⇒ the tool cannot see where the handle comes from.',
            writes: writes.length,
            writesInSameTransaction: 0,
          });
          continue;
        }
        if (callRange !== null && inOneTransaction(ranges, [call.offset, ...callerWrites.map((item) => item.offset)])) {
          sites.push({
            ...base,
            documents: 'write',
            verdict: 'same-transaction',
            reason: `the event and the ${writes.length} write(s) it documents are inside ONE transaction ⇒ ⇒ ⇒ they commit together.`,
            writes: writes.length,
            writesInSameTransaction: writes.length,
          });
          continue;
        }
        sites.push({
          ...base,
          documents: 'write',
          verdict: 'split-transaction',
          reason: `the event is written outside the transaction of the ${writes.length} write(s) it documents ⇒ ⇒ ⇒ they do not commit together.`,
          writes: writes.length,
          writesInSameTransaction: 0,
        });
      }
    }
  }

  sites.sort((left, right) =>
    left.file.localeCompare(right.file) || left.line - right.line || left.function.localeCompare(right.function),
  );
  held.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);

  const byVerdict: Record<AuditVerdict, number> = {
    'same-transaction': 0,
    'split-transaction': 0,
    'no-write': 0,
    unanalysed: 0,
  };
  for (const site of sites) byVerdict[site.verdict] += 1;

  auditWriters.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);

  // ⭐⭐⭐ THE PROPOSAL OF THE WAVE SIX ⇒ ⇒ ⇒ the guard reads it and
  //   it says whether the change it proposes is in the tree or is
  //   still to be made ⇒ ⇒ ⇒ (the owner must know it before he
  //   decides ⇒ ⇒ ⇒ and a proposal that drifted is a trap).
  const proposal = readProposal(root, AUDIT_PROPOSAL);
  const generator = readGenerator(root, AUDIT_PROPOSAL_GENERATOR, proposal);

  return {
    root,
    folders: [...folders],
    files: scans.length,
    tables,
    writers: auditWriters,
    sites,
    byVerdict,
    violations: byVerdict['split-transaction'],
    held,
    proposal,
    generator,
  };
}


// ------------------------------------------------------------ the report

/** ⭐⭐ The report as text (one line per site). */
export function formatReport(report: AuditReport): string {
  const lines: string[] = [];
  lines.push(
    `audit-transaction-check · ${report.files} files · ${report.tables.length} tables of the trail · ${report.writers.length} writers`,
  );
  lines.push(
    `same-transaction ${report.byVerdict['same-transaction']} · split-transaction ${report.byVerdict['split-transaction']}` +
      ` · no-write ${report.byVerdict['no-write']} · unanalysed ${report.byVerdict.unanalysed}` +
      (report.held.length > 0 ? ` · held as data ${report.held.length}` : ''),
  );
  // ⭐⭐⭐ THE PROPOSAL AND THE TREE — the state of the proposal of
  //   the wave six against the tree of today ⇒ ⇒ ⇒ and the verdict
  //   of the guard against it ⇒ ⇒ ⇒ (the two must agree).
  const agreement =
    report.proposal.state === 'applied' && report.violations === 0
      ? 'the tree holds the change of the proposal and the guard finds no place that needs it'
      : report.proposal.state === 'open' && report.violations > 0
        ? `the proposal is still open and the guard finds ${report.violations} place(s) that need it`
        : 'the proposal and the tree do not agree';
  lines.push('');
  lines.push(`the proposal of the wave six (${report.proposal.proposal}): ${report.proposal.state} — ${report.proposal.detail}`);
  lines.push(`the generator of the proposal (${report.generator.generator}): ${report.generator.detail}`);
  lines.push(`the proposal and the tree: ${agreement}`);
  if (report.tables.length > 0) {
    lines.push('');
    lines.push('the tables of the trail (the name of every one of them is read from a real file):');
    for (const table of report.tables) {
      lines.push(`  ${table.name}  ${table.source}  ${table.foundIn}`);
    }
  }
  if (report.writers.length > 0) {
    lines.push('');
    lines.push('the writers of the trail:');
    for (const writer of report.writers) {
      const own = writer.opensOwnTransaction ? 'opens a transaction of its own' : 'takes the unit of work of the caller';
      lines.push(`  ${writer.file}:${writer.line}  ${writer.name}  events=${writer.events}  ${own}`);
    }
  }
  for (const site of report.sites) {
    lines.push('');
    lines.push(
      `${site.file}:${site.line}  ${site.function}  ${site.operation}  ${site.verdict.toUpperCase()}`,
    );
    lines.push(`  ${site.reason}`);
    lines.push(
      `  the writer: ${site.writer} (${site.writerFile}:${site.writerLine}) · the site is a ${site.kind}` +
        ` · the result: ${site.result ?? '(not a literal)'} · it documents: ${site.documents}` +
        ` · the writes: ${site.writes} · the writes in the same transaction: ${site.writesInSameTransaction}`,
    );
  }
  if (report.held.length > 0) {
    lines.push('');
    lines.push(
      `the SQL of the trail that the modules hold as DATA (${report.held.length}) — the guard cannot follow it into the function that runs it:`,
    );
    for (const item of report.held) {
      lines.push(`  ${item.file}:${item.line}  ${item.table}  ${item.snippet}`);
    }
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/**
 * ⭐⭐ Is this file the one that was asked for on the command line?
 *   The two paths are compared AFTER their real path ⇒ ⇒ ⇒ the guard
 *   answers the same when it is called through a symbolic link.
 */
export function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

/** ⭐⭐ Run the guard as a command and return the exit code. */
export function runGuard(argv: readonly string[]): number {
  let root = process.cwd();
  let json = false;
  let folders: string[] = [...SCANNED_FOLDERS];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: audit-transaction-check [--json] [--root <dir>] [--folders a,b]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('audit-transaction-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('audit-transaction-check: --folders needs a list\n');
        return 2;
      }
      folders = value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
      index += 1;
      continue;
    }
    process.stderr.write(`audit-transaction-check: unknown argument \`${argument}\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`audit-transaction-check: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const report = scanRoot(root, folders);
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.violations > 0 ? 1 : 0;
}

if (isMainModule()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
