// ============================================================
// WASL AI — wave 10 / w10-7 — the guard of the ceilings of the limit
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads ONE file (`server/auth/rate-limit.ts`) and it asks
//   THREE questions about EVERY number of the module:
//   ⭐⭐⭐ IS THE NUMBER DECLARED? a number that acts as a ceiling
//      must come from the TABLE (the object of the defaults) or from
//      a constant that this tool declares;
//   ⭐⭐⭐ DOES THE CEILING CARRY ITS UNIT? a ceiling of a time must
//      name its unit in its own name, and a count must be bounded by
//      a window (or by a rate) that carries a unit of time;
//   ⭐⭐⭐ IS EVERY CEILING IN THE TABLE? a field of the
//      configuration that the table does not declare is a ceiling
//      with no value, and a value that the configuration does not
//      declare is a number that nobody can change.
//
// ⭐⭐⭐ THE TABLE IS ONE OBJECT
//   ⭐ `DEFAULT_RATE_LIMIT` is the table: it is the only place where
//   a ceiling of the module carries its value.
//   ⭐⭐ The tool PRINTS that table ⇒ the ceiling of the
//   protection is read from ONE line.
//
// ⭐⭐⭐ THE FIVE DEFECTS
//   ① `magic-number` a number of the code with no declared source;
//   ② `unit-missing` a ceiling whose unit of time is not declared;
//   ③ `config-not-in-table` a field of the configuration that the
//      table does not declare;
//   ④ `table-not-in-config` a key of the table that the
//      configuration does not declare;
//   ⑤ `ceiling-not-in-table` a ceiling that the code reads from the
//      configuration and that the table does not declare.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no defect · 1 = at least one defect · 2 = a bad call (the
//   file is not there, an unknown argument).
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ It reads ONE file and it writes NOTHING ⇒ it never opens
//   a database, a network or a socket.
//   ⛔ It does not follow the control flow ⇒ every number is
//   judged by its own text.
//   ⛔ The declared constants are the ones of THIS module ⇒ a
//   number of another module is not its business.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ What a number of the table bounds. */
export type CeilingKind =
  | 'budget'
  | 'window'
  | 'rate'
  | 'burst'
  | 'wait'
  | 'switch'
  | 'unknown';

/** ⭐⭐ The ways the module breaks the contract of its ceilings. */
export type DefectKind =
  | 'magic-number'
  | 'unit-missing'
  | 'config-not-in-table'
  | 'table-not-in-config'
  | 'ceiling-not-in-table';

/** ⭐⭐ The role that a literal plays in the code. */
export type LiteralRole = 'table' | 'bound' | 'status' | 'fallback' | 'index' | 'other';

/** ⭐⭐ One entry of the table of the ceilings. */
export interface Ceiling {
  /** ⭐ The name of the entry (the name of the field). */
  readonly key: string;
  /** ⭐ The value of the entry (a number, a switch or a text). */
  readonly value: number | boolean | string;
  /** ⭐ What the number bounds. */
  readonly kind: CeilingKind;
  /** ⭐ The unit of the ceiling (null when the unit is not declared). */
  readonly unit: string | null;
  /** ⭐ The scope of the ceiling (the words before the kind). */
  readonly scope: readonly string[];
  /** ⭐ The line of the entry (1-based). */
  readonly line: number;
  /** ⭐ The column of the entry (1-based). */
  readonly column: number;
  /** ⭐⭐ Is the unit of the ceiling declared? */
  readonly declared: boolean;
  /** ⭐⭐ Why the unit is (or is not) declared (one sentence). */
  readonly unitReason: string;
}

/** ⭐⭐ One field of the configuration (the interface). */
export interface ConfigField {
  /** ⭐ The name of the field. */
  readonly name: string;
  /** ⭐ The line of the field (1-based). */
  readonly line: number;
  /** ⭐ The type of the field, as it is written. */
  readonly type: string;
}

/** ⭐⭐ One ceiling that the code reads from the configuration. */
export interface ConfigRead {
  /** ⭐ The name of the field that the code reads. */
  readonly field: string;
  /** ⭐ The line of the read (1-based). */
  readonly line: number;
}

/** ⭐⭐ One number of the code and the source that declares it. */
export interface LiteralUse {
  /** ⭐ The value of the number. */
  readonly value: number;
  /** ⭐ The text of the number as it is written. */
  readonly raw: string;
  /** ⭐ The role of the number in the code. */
  readonly role: LiteralRole;
  /** ⭐ The line of the number (1-based). */
  readonly line: number;
  /** ⭐ The column of the number (1-based). */
  readonly column: number;
  /** ⭐⭐ The source that declares the number (null when there is none). */
  readonly source: string | null;
}

/** ⭐⭐ One defect of the module. */
export interface Defect {
  /** ⭐ The kind of the defect. */
  readonly kind: DefectKind;
  /** ⭐ The line of the defect (1-based). */
  readonly line: number;
  /** ⭐ The column of the defect (1-based). */
  readonly column: number;
  /** ⭐ The subject of the defect (the key or the text of the number). */
  readonly subject: string;
  /** ⭐⭐ What the defect is (one sentence). */
  readonly detail: string;
  /** ⭐⭐ Why the defect is a defect (one sentence). */
  readonly reason: string;
  /** ⭐ The line of the file, flattened into one line. */
  readonly snippet: string;
}

/** ⭐⭐ The result of one run of the guard. */
export interface RateLimitReport {
  /** ⭐ The root that was read. */
  readonly root: string;
  /** ⭐ The file that was read, relative to the root. */
  readonly file: string;
  /** ⭐⭐ Did the file exist? */
  readonly found: boolean;
  /** ⭐⭐ The entries of the table of the ceilings. */
  readonly ceilings: readonly Ceiling[];
  /** ⭐⭐ The fields of the configuration. */
  readonly configFields: readonly ConfigField[];
  /** ⭐⭐ The ceilings that the code reads from the configuration. */
  readonly configReads: readonly ConfigRead[];
  /** ⭐⭐ The numbers of the code outside the table. */
  readonly literals: readonly LiteralUse[];
  /** ⭐⭐ The defects of the module. */
  readonly defects: readonly Defect[];
  /** ⭐ The number of the defects per kind. */
  readonly byDefect: Readonly<Record<DefectKind, number>>;
}

// ------------------------------------------------------------ the constants

/** ⭐⭐ The file that the guard reads (relative to the root). */
export const TARGET_FILE = 'server/auth/rate-limit.ts';

/** ⭐⭐ The name of the table of the ceilings. */
export const TABLE_NAME = 'DEFAULT_RATE_LIMIT';

/** ⭐⭐ The name of the configuration (the interface of the ceilings). */
export const CONFIG_NAME = 'RateLimitConfig';

/** ⭐⭐ The words that carry a unit of COUNT in the name of a ceiling. */
export const COUNT_WORDS: ReadonlySet<string> = new Set([
  'attempt',
  'attempts',
  'burst',
  'bursts',
]);

/** ⭐⭐ The words that carry a unit of TIME in the name of a ceiling. */
export const TIME_WORDS: ReadonlySet<string> = new Set([
  'second',
  'seconds',
  'ms',
  'millisecond',
  'milliseconds',
  'minute',
  'minutes',
  'hour',
  'hours',
  'day',
  'days',
]);

/** ⭐⭐ The name of the unit of every word of time. */
export const TIME_UNIT_NAMES: Readonly<Record<string, string>> = Object.freeze({
  second: 'seconds',
  seconds: 'seconds',
  ms: 'milliseconds',
  millisecond: 'milliseconds',
  milliseconds: 'milliseconds',
  minute: 'minutes',
  minutes: 'minutes',
  hour: 'hours',
  hours: 'hours',
  day: 'days',
  days: 'days',
});

/** ⭐⭐ The word that names the kind of every ceiling. */
export const KIND_WORDS: Readonly<Record<string, string>> = Object.freeze({
  budget: 'attempts',
  window: 'window',
  rate: 'rate',
  burst: 'burst',
  wait: 'wait',
});

/** ⭐⭐ The role that a constant of the module may play. */
export interface DeclaredConstant {
  /** ⭐ The value of the constant. */
  readonly value: number;
  /** ⭐⭐ The roles in which the constant is declared. */
  readonly roles: readonly LiteralRole[];
  /** ⭐⭐ Why the constant is declared (one sentence). */
  readonly reason: string;
}

/** ⭐⭐⭐ THE CONSTANTS THAT THE MODULE DECLARES
 *   ⭐ They are the numbers of the module that are NOT ceilings:
 *   the zero of a counter, the status of a refusal.
 *   ⭐⭐ A constant is declared for a ROLE only ⇒ the number 500
 *   may stand for the status of a refusal and for NOTHING else.
 */
export const DECLARED_CONSTANTS: readonly DeclaredConstant[] = Object.freeze([
  {
    value: 0,
    roles: ['bound', 'fallback'],
    reason: 'the zero of a counter (no failure) and the value that switches the peer budget off',
  },
  {
    value: 1,
    roles: ['bound'],
    reason: 'the smallest positive budget (a budget of zero is refused: it would lock the tenant out)',
  },
  {
    value: 400,
    roles: ['status'],
    reason: 'the status of a refused request (the envelope of the server)',
  },
  {
    value: 500,
    roles: ['status'],
    reason: 'the status of a refused configuration (the envelope of the server)',
  },
]);

// ------------------------------------------------------------ the tokenizer

type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

/** ⭐⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'await',
  'do',
  'else',
  'case',
  'yield',
  'throw',
]);

/**
 * ⭐⭐⭐ THE TOKENIZER OF THE GUARD
 *   It is local to this file on purpose: the guard of the ceilings must
 *   run ALONE (on a scratch tree or on a copy of the repository)
 *   without borrowing a file of another task.
 *   ⭐ The comments disappear (a number inside a comment is not a
 *   ceiling), the strings and the templates stay whole, and the
 *   position of every token is exact.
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
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === char) {
          index += 1;
          break;
        }
        index += 1;
      }
      push('str', text.slice(start + 1, Math.max(start + 1, index - 1)), start, index);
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
      while (index < text.length && /[0-9_]/.test(text[index]!)) index += 1;
      if (text[index] === '.' && /[0-9]/.test(text[index + 1] ?? '')) {
        index += 1;
        while (index < text.length && /[0-9_]/.test(text[index]!)) index += 1;
      }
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
    if (['===', '!==', '**=', '...', '>>>'].includes(three)) {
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

/**
 * ⭐⭐⭐ THE COMMENTS ARE BLANKED, NEVER REMOVED
 *   The white spaces keep the offsets of the file ⇒ the line of a
 *   ceiling is the line of the real file.
 */
export function blankComments(text: string): string {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      const stop = end < 0 ? text.length : end;
      out += ' '.repeat(stop - index);
      index = stop;
      continue;
    }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      const stop = end < 0 ? text.length : end + 2;
      let blank = '';
      for (let inner = index; inner < stop; inner += 1) blank += text[inner] === '\n' ? '\n' : ' ';
      out += blank;
      index = stop;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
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

/** ⭐⭐ The column of an offset (1-based). */
export function columnOf(text: string, offset: number): number {
  let column = 1;
  for (let index = offset - 1; index >= 0 && text[index] !== '\n'; index -= 1) column += 1;
  return column;
}

/** ⭐⭐ One line of a text (the white spaces become one space). */
export function oneLine(text: string, limit = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
}

/** ⭐⭐ The words of a name (the name is split on the camel case first). */
export function segmentsOf(name: string): string[] {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return spaced
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((part) => part.length > 0);
}

/** ⭐⭐ What the name of a ceiling bounds. */
export function kindOf(segments: readonly string[]): CeilingKind {
  if (segments.includes('attempts') || segments.includes('attempt')) return 'budget';
  if (segments.includes('burst') || segments.includes('bursts')) return 'burst';
  if (segments.includes('window')) return 'window';
  if (segments.includes('wait')) return 'wait';
  if (segments.includes('rate')) return 'rate';
  if (segments.includes('per') && segments.some((part) => TIME_WORDS.has(part))) return 'rate';
  return 'unknown';
}

/** ⭐⭐ The scope of a ceiling (the words before the word of its kind). */
export function scopeOf(segments: readonly string[], kind: CeilingKind): string[] {
  const word = KIND_WORDS[kind];
  if (word === undefined) return [];
  const at = segments.indexOf(word);
  return at < 0 ? [] : segments.slice(0, at);
}

/** ⭐⭐ The word of time that the name of a ceiling carries (null when none). */
export function timeWordOf(segments: readonly string[]): string | null {
  for (const segment of segments) {
    if (TIME_WORDS.has(segment)) return segment;
  }
  return null;
}

/** ⭐⭐ The value of a number as it is written (`30_000` is 30000). */
export function valueOf(raw: string): number {
  const cleaned = raw.replace(/_/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/** ⭐⭐ Is the text a number written as a text? */
export function isNumericText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === '') return false;
  return /^[-+]?[0-9][0-9_]*(\.[0-9]+)?$/.test(trimmed);
}

/** ⭐⭐⭐ THE SOURCE OF A NUMBER THAT IS NOT A CEILING
 *   ⭐ The index of a row is the SHAPE of the answer ⇒ it is not
 *   a ceiling and it is not a magic number of the protection.
 *   ⭐⭐ The tool says so out loud ⇒ the limit of the guard is
 *   written and not hidden.
 */
export const STRUCTURAL_ROLES: readonly { readonly role: LiteralRole; readonly reason: string }[] =
  Object.freeze([
    { role: 'index', reason: 'the index of a row (the shape of the answer) and not a ceiling' },
  ]);

/** ⭐⭐ The source that declares a number of the code (null when none does). */
export function sourceOf(value: number, role: LiteralRole): string | null {
  for (const structural of STRUCTURAL_ROLES) {
    if (structural.role === role) return structural.reason;
  }
  for (const constant of DECLARED_CONSTANTS) {
    if (constant.value !== value) continue;
    if (!constant.roles.includes(role)) continue;
    return constant.reason;
  }
  return null;
}

// ------------------------------------------------------------ the parser

/** ⭐⭐ The range of the table inside the file. */
interface Range {
  readonly start: number;
  readonly end: number;
}

/** ⭐⭐ The opening brace that matches the one at `open` (or -1). */
export function matchingBrace(tokens: readonly Token[], open: number): number {
  let depth = 0;
  for (let index = open; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === '{' || token.value === '(' || token.value === '[') depth += 1;
    else if (token.value === '}' || token.value === ')' || token.value === ']') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** ⭐⭐ The index of the token that opens the body of a declaration. */
function bodyStart(tokens: readonly Token[], from: number): number {
  for (let index = from; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type === 'punct' && token.value === '{') return index;
    if (token.type === 'punct' && token.value === ';') return -1;
  }
  return -1;
}

/** ⭐⭐ One entry of the table, as it is written. */
interface TableEntry {
  readonly key: string;
  readonly value: number | boolean | string;
  readonly raw: string;
  readonly line: number;
  readonly column: number;
  readonly offset: number;
}

/**
 * ⭐⭐⭐ THE TABLE OF THE CEILINGS
 *   ⭐ The table is the object that the declaration of the defaults
 *   freezes ⇒ and it is the ONLY place where a ceiling has its value.
 *   ⭐⭐ The parser reads the entries as they are written ⇒ the
 *   value of the table is never guessed.
 */
export function readTable(text: string, tokens: readonly Token[]): {
  readonly entries: readonly TableEntry[];
  readonly range: Range | null;
} {
  const nameAt = tokens.findIndex(
    (token) => token.type === 'name' && token.value === TABLE_NAME,
  );
  if (nameAt < 0) return { entries: [], range: null };
  const open = bodyStart(tokens, nameAt);
  if (open < 0) return { entries: [], range: null };
  const close = matchingBrace(tokens, open);
  if (close < 0) return { entries: [], range: null };

  const entries: TableEntry[] = [];
  for (let index = open + 1; index < close; index += 1) {
    const key = tokens[index]!;
    const colon = tokens[index + 1];
    if (key.type !== 'name') continue;
    if (colon === undefined || colon.type !== 'punct' || colon.value !== ':') continue;
    const valueToken = tokens[index + 2];
    if (valueToken === undefined) continue;
    let value: number | boolean | string;
    if (valueToken.type === 'num') value = valueOf(valueToken.value);
    else if (valueToken.type === 'name' && (valueToken.value === 'true' || valueToken.value === 'false')) {
      value = valueToken.value === 'true';
    } else if (valueToken.type === 'str' || valueToken.type === 'tmpl') value = valueToken.value;
    else continue;
    entries.push({
      key: key.value,
      value,
      raw: valueToken.value,
      line: lineOf(text, key.start),
      column: columnOf(text, key.start),
      offset: key.start,
    });
    index += 2;
  }
  return { entries, range: { start: tokens[open]!.start, end: tokens[close]!.end } };
}

/**
 * ⭐⭐⭐ THE CONFIGURATION (the interface of the ceilings)
 *   ⭐ The interface is the CONTRACT of the configuration ⇒ and every
 *   field of it must have a value in the table.
 */
export function readConfigFields(text: string, tokens: readonly Token[]): ConfigField[] {
  const fields: ConfigField[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name' || token.value !== CONFIG_NAME) continue;
    const before = tokens[index - 1];
    if (before === undefined || before.type !== 'name' || before.value !== 'interface') continue;
    const open = bodyStart(tokens, index);
    if (open < 0) continue;
    const close = matchingBrace(tokens, open);
    if (close < 0) continue;
    for (let inner = open + 1; inner < close; inner += 1) {
      const current = tokens[inner]!;
      if (current.type !== 'name' || current.value !== 'readonly') continue;
      const name = tokens[inner + 1];
      const colon = tokens[inner + 2];
      if (name === undefined || name.type !== 'name') continue;
      if (colon === undefined || colon.type !== 'punct' || colon.value !== ':') continue;
      const type: string[] = [];
      for (let typeAt = inner + 3; typeAt < close; typeAt += 1) {
        const part = tokens[typeAt]!;
        if (part.type === 'punct' && part.value === ';') break;
        type.push(part.value);
      }
      fields.push({
        name: name.value,
        line: lineOf(text, name.start),
        type: type.join(' '),
      });
      inner += 1;
    }
    break;
  }
  return fields;
}

/** ⭐⭐⭐ THE CEILINGS THAT THE CODE READS
 *   ⭐ The code reads the ceilings from the configuration (`config.…`)
 *   ⇒ and every read must name a field that the table declares.
 */
export function readConfigReads(text: string, tokens: readonly Token[]): ConfigRead[] {
  const reads: ConfigRead[] = [];
  for (let index = 0; index + 2 < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name' || token.value !== 'config') continue;
    const dot = tokens[index + 1]!;
    const field = tokens[index + 2]!;
    if (dot.type !== 'punct' || dot.value !== '.') continue;
    if (field.type !== 'name') continue;
    reads.push({ field: field.value, line: lineOf(text, field.start) });
    index += 2;
  }
  return reads;
}

/** ⭐⭐ The parenthesis that opens the call of a token (or -1). */
function enclosingParen(tokens: readonly Token[], index: number): number {
  let depth = 0;
  for (let at = index - 1; at >= 0; at -= 1) {
    const token = tokens[at]!;
    if (token.type !== 'punct') continue;
    if (token.value === ')' || token.value === ']' || token.value === '}') depth += 1;
    else if (token.value === '(' || token.value === '[' || token.value === '{') {
      if (depth === 0) return at;
      depth -= 1;
    }
  }
  return -1;
}

/** ⭐⭐ The index of the argument of a call (0 is the first one). */
function argumentIndex(tokens: readonly Token[], open: number, index: number): number {
  let depth = 0;
  let count = 0;
  for (let at = open + 1; at < index; at += 1) {
    const token = tokens[at]!;
    if (token.type !== 'punct') continue;
    if (token.value === '(' || token.value === '[' || token.value === '{') depth += 1;
    else if (token.value === ')' || token.value === ']' || token.value === '}') depth -= 1;
    else if (token.value === ',' && depth === 0) count += 1;
  }
  return count;
}

/**
 * ⭐⭐⭐ THE ROLE OF A NUMBER
 *   ⭐ `table` the number is a value of the table;
 *   ⭐ `status` the number is the status of a refusal (the second
 *   argument of the error of the module);
 *   ⭐ `bound` the number is an operand of a comparison ⇒ it is
 *   a CEILING;
 *   ⭐ `fallback` the number is the value that stands for "nothing";
 *   ⭐ `other` the number is anywhere else.
 */
export function roleOf(
  tokens: readonly Token[],
  index: number,
  table: Range | null,
): LiteralRole {
  const token = tokens[index]!;
  if (table !== null && token.start >= table.start && token.end <= table.end) return 'table';

  const open = enclosingParen(tokens, index);
  if (open >= 0) {
    const callee = tokens[open - 1];
    const owner = tokens[open - 2];
    if (
      callee !== undefined &&
      callee.type === 'name' &&
      callee.value === 'SessionError' &&
      owner !== undefined &&
      owner.type === 'name' &&
      owner.value === 'new'
    ) {
      return argumentIndex(tokens, open, index) === 1 ? 'status' : 'other';
    }
  }

  const previous = tokens[index - 1];
  const next = tokens[index + 1];
  const comparisons = ['<', '<=', '>', '>='];
  if (previous !== undefined && previous.type === 'punct' && comparisons.includes(previous.value)) {
    return 'bound';
  }
  if (next !== undefined && next.type === 'punct' && comparisons.includes(next.value)) {
    return 'bound';
  }
  if (previous !== undefined && previous.type === 'punct' && previous.value === '[') {
    return 'index';
  }
  if (previous !== undefined && previous.type === 'punct' && (previous.value === '??' || previous.value === ':')) {
    return 'fallback';
  }
  if (previous !== undefined && previous.type === 'name' && previous.value === 'return') {
    return 'fallback';
  }
  return 'other';
}

// ------------------------------------------------------------ the analysis

/** ⭐⭐ The unit of a ceiling before the scope is resolved. */
interface BaseUnit {
  readonly unit: string | null;
  readonly declared: boolean;
  readonly reason: string;
  readonly needs: 'window' | 'rate' | null;
}

/**
 * ⭐⭐⭐ THE UNIT OF A CEILING
 *   ⭐ The unit is read from the NAME of the ceiling ⇒ the name is
 *   the declaration of the unit (the same contract as the guard of the
 *   clock of the wave nine).
 *   ⭐⭐ A count is bounded in time by the WINDOW of the table, and a
 *   burst is bounded in time by the RATE of its own scope ⇒ a
 *   count with no window (or a burst with no rate) has no unit of
 *   time at all.
 */
export function baseUnitOf(
  kind: CeilingKind,
  segments: readonly string[],
  value: number | boolean | string,
): BaseUnit {
  if (kind === 'switch') {
    return { unit: 'switch', declared: true, reason: 'the entry is a switch and not a ceiling', needs: null };
  }
  if (kind === 'unknown') {
    return {
      unit: null,
      declared: false,
      reason: 'the name of the ceiling carries no unit',
      needs: null,
    };
  }
  const word = timeWordOf(segments);
  if (kind === 'window' || kind === 'rate' || kind === 'wait') {
    if (word === null) {
      return {
        unit: null,
        declared: false,
        reason: 'the name of the ceiling carries no unit of time',
        needs: null,
      };
    }
    const name = TIME_UNIT_NAMES[word] ?? word;
    const unit = kind === 'rate' ? `per ${name.endsWith('s') ? name.slice(0, -1) : name}` : name;
    return {
      unit,
      declared: true,
      reason: `the name of the ceiling carries the unit of time (${name})`,
      needs: null,
    };
  }
  if (kind === 'budget') {
    return {
      unit: null,
      declared: false,
      reason: 'the count is bounded by the window of the table',
      needs: 'window',
    };
  }
  // ⭐ the burst: a count of derivations that the rate of the scope bounds
  return {
    unit: 'derivations',
    declared: false,
    reason: 'the burst is bounded by the rate of its own scope',
    needs: 'rate',
  };
}

/** ⭐⭐⭐ THE ANALYSIS OF THE MODULE
 *   ⭐ It is PURE: it takes the text of the file and it returns the
 *   table of the ceilings, the numbers of the code and the defects.
 */
export function analyse(text: string): {
  readonly ceilings: readonly Ceiling[];
  readonly configFields: readonly ConfigField[];
  readonly configReads: readonly ConfigRead[];
  readonly literals: readonly LiteralUse[];
  readonly defects: readonly Defect[];
} {
  const blanked = blankComments(text);
  const tokens = tokenize(blanked);
  const table = readTable(blanked, tokens);
  const configFields = readConfigFields(blanked, tokens);
  const configReads = readConfigReads(blanked, tokens);

  const defects: Defect[] = [];
  const ceilings: Ceiling[] = [];

  // ⭐⭐ the ceilings of the table, with the unit that their name declares
  const bases = table.entries.map((entry) => {
    const segments = segmentsOf(entry.key);
    // ⭐ a switch (a boolean) is not a ceiling: it bounds nothing.
    const kind: CeilingKind = typeof entry.value === 'boolean' ? 'switch' : kindOf(segments);
    const scope = scopeOf(segments, kind);
    const base = baseUnitOf(kind, segments, entry.value);
    return { entry, segments, kind, scope, base };
  });

  const windowBase = bases.find((item) => item.kind === 'window') ?? null;

  for (const item of bases) {
    let unit = item.base.unit;
    let declared = item.base.declared;
    let reason = item.base.reason;

    if (item.base.needs === 'window') {
      if (windowBase === null) {
        declared = false;
        reason = 'the count has no window in the table that carries a unit of time';
      } else if (!windowBase.base.declared) {
        declared = false;
        reason = 'the window of the table carries no unit of time';
      } else {
        const windowUnit = windowBase.base.unit ?? '';
        const windowValue = String(windowBase.entry.value);
        unit = `attempts per window (${windowValue} ${windowUnit})`;
        declared = true;
        reason = 'the count is bounded by the window of the table';
      }
    }

    if (item.base.needs === 'rate') {
      const rate = bases.find(
        (candidate) =>
          candidate.kind === 'rate' &&
          candidate.scope.join(' ') === item.scope.join(' '),
      );
      if (rate === undefined) {
        declared = false;
        reason = 'the burst has no rate of its own scope in the table';
      } else if (!rate.base.declared) {
        declared = false;
        reason = 'the rate of the scope carries no unit of time';
      } else {
        const rateUnit = rate.base.unit ?? '';
        const rateValue = String(rate.entry.value);
        unit = `derivations (${rateValue} ${rateUnit})`;
        declared = true;
        reason = 'the burst is bounded by the rate of its own scope';
      }
    }

    ceilings.push({
      key: item.entry.key,
      value: item.entry.value,
      kind: item.kind,
      unit,
      scope: item.scope,
      line: item.entry.line,
      column: item.entry.column,
      declared,
      unitReason: reason,
    });
  }

  // ⭐⭐⭐ the numbers of the code outside the table
  const literals: LiteralUse[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    let value: number | null = null;
    if (token.type === 'num') value = valueOf(token.value);
    else if (token.type === 'str' && isNumericText(token.value)) value = valueOf(token.value);
    if (value === null || Number.isNaN(value)) continue;
    const role = roleOf(tokens, index, table.range);
    if (role === 'table') continue;
    literals.push({
      value,
      raw: token.value,
      role,
      line: lineOf(blanked, token.start),
      column: columnOf(blanked, token.start),
      source: sourceOf(value, role),
    });
  }

  // ⭐⭐⭐ the defects
  for (const literal of literals) {
    if (literal.source !== null) continue;
    defects.push({
      kind: 'magic-number',
      line: literal.line,
      column: literal.column,
      subject: literal.raw,
      detail: `the number ${literal.raw} has no declared source`,
      reason:
        literal.role === 'bound'
          ? 'a number that bounds a counter is a ceiling: it must come from the table'
          : 'a number of the code must come from the table or from a constant that the module declares',
      snippet: oneLine(lineAt(blanked, literal.line)),
    });
  }

  for (const ceiling of ceilings) {
    if (ceiling.declared) continue;
    defects.push({
      kind: 'unit-missing',
      line: ceiling.line,
      column: ceiling.column,
      subject: ceiling.key,
      detail: `the ceiling \`${ceiling.key}\` carries no unit of time`,
      reason: ceiling.unitReason,
      snippet: oneLine(lineAt(blanked, ceiling.line)),
    });
  }

  const tableKeys = new Set(table.entries.map((entry) => entry.key));
  const configNames = new Set(configFields.map((field) => field.name));

  for (const field of configFields) {
    if (tableKeys.has(field.name)) continue;
    defects.push({
      kind: 'config-not-in-table',
      line: field.line,
      column: 1,
      subject: field.name,
      detail: `the field \`${field.name}\` of the configuration has no value in the table`,
      reason: 'a ceiling that the configuration declares and the table does not is a ceiling with no value',
      snippet: oneLine(lineAt(blanked, field.line)),
    });
  }

  for (const entry of table.entries) {
    if (configNames.has(entry.key)) continue;
    defects.push({
      kind: 'table-not-in-config',
      line: entry.line,
      column: entry.column,
      subject: entry.key,
      detail: `the key \`${entry.key}\` of the table is not a field of the configuration`,
      reason: 'a value that the configuration does not declare is a number that nobody can change',
      snippet: oneLine(lineAt(blanked, entry.line)),
    });
  }

  for (const read of configReads) {
    if (tableKeys.has(read.field)) continue;
    defects.push({
      kind: 'ceiling-not-in-table',
      line: read.line,
      column: 1,
      subject: read.field,
      detail: `the code reads the ceiling \`${read.field}\` and the table does not declare it`,
      reason: 'every ceiling that the code reads must carry its value in the table',
      snippet: oneLine(lineAt(blanked, read.line)),
    });
  }

  return { ceilings, configFields, configReads, literals, defects };
}

/** ⭐⭐ One line of a text (1-based). */
export function lineAt(text: string, line: number): string {
  const lines = text.split('\n');
  return lines[line - 1] ?? '';
}

/** ⭐⭐ The report of a file that was read. */
export function reportOf(
  root: string,
  text: string,
): RateLimitReport {
  const analysis = analyse(text);
  const byDefect: Record<DefectKind, number> = {
    'magic-number': 0,
    'unit-missing': 0,
    'config-not-in-table': 0,
    'table-not-in-config': 0,
    'ceiling-not-in-table': 0,
  };
  for (const defect of analysis.defects) byDefect[defect.kind] += 1;
  return {
    root,
    file: TARGET_FILE,
    found: true,
    ceilings: analysis.ceilings,
    configFields: analysis.configFields,
    configReads: analysis.configReads,
    literals: analysis.literals,
    defects: analysis.defects,
    byDefect,
  };
}

/** ⭐⭐ The report of a file that is not there. */
export function missingReport(root: string): RateLimitReport {
  return {
    root,
    file: TARGET_FILE,
    found: false,
    ceilings: [],
    configFields: [],
    configReads: [],
    literals: [],
    defects: [],
    byDefect: {
      'magic-number': 0,
      'unit-missing': 0,
      'config-not-in-table': 0,
      'table-not-in-config': 0,
      'ceiling-not-in-table': 0,
    },
  };
}

/** ⭐⭐⭐ THE SCAN OF THE ROOT
 *   ⭐ It reads ONE file and it writes NOTHING.
 */
export function scanRoot(root: string): RateLimitReport {
  const file = nodePath.join(root, ...TARGET_FILE.split('/'));
  if (!fs.existsSync(file)) return missingReport(root);
  return reportOf(root, fs.readFileSync(file, 'utf8'));
}

// ------------------------------------------------------------ the output

/** ⭐⭐ A text of a fixed width (the table of the report). */
function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

/** ⭐⭐⭐ THE TABLE OF THE CEILINGS (the report that a human reads). */
export function formatReport(report: RateLimitReport): string {
  const lines: string[] = [];
  const declared = report.ceilings.filter((ceiling) => ceiling.declared).length;
  lines.push(
    `rate-limit-check · ${report.file} · ${report.ceilings.length} ceilings · ${declared} declared · ${report.defects.length} defects`,
  );

  lines.push('');
  lines.push(`the table of the ceilings (${TABLE_NAME} is the only place that holds a value):`);
  lines.push(`  ${pad('key', 22)} | ${pad('value', 8)} | ${pad('unit', 34)} | ${pad('kind', 8)} | ${pad('source', 12)} | line`);
  for (const ceiling of report.ceilings) {
    const value = typeof ceiling.value === 'string' ? `'${ceiling.value}'` : String(ceiling.value);
    lines.push(
      `  ${pad(ceiling.key, 22)} | ${pad(value, 8)} | ${pad(ceiling.unit ?? '(no unit)', 34)} | ${pad(ceiling.kind, 8)} | ${pad('the table', 12)} | ${ceiling.line}`,
    );
  }

  lines.push('');
  lines.push(`the numbers outside the table (${report.literals.length}):`);
  lines.push(`  ${pad('value', 8)} | ${pad('role', 9)} | ${pad('source', 60)} | line`);
  for (const literal of report.literals) {
    lines.push(
      `  ${pad(literal.raw, 8)} | ${pad(literal.role, 9)} | ${pad(literal.source ?? '(no declared source)', 60)} | ${literal.line}`,
    );
  }

  lines.push('');
  lines.push(`the defects (${report.defects.length}):`);
  for (const defect of report.defects) {
    lines.push(
      `  ${report.file}:${defect.line}:${defect.column}  ${defect.kind}  ${defect.subject}`,
    );
    lines.push(`    ${defect.snippet}`);
    lines.push(`    ${defect.detail}`);
    lines.push(`    ${defect.reason}`);
  }

  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Is this file the one that was asked for on the command line? */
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
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: rate-limit-check [--json] [--root <dir>]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('rate-limit-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`rate-limit-check: unknown argument \`${argument}\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`rate-limit-check: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const file = nodePath.join(root, ...TARGET_FILE.split('/'));
  if (!fs.existsSync(file)) {
    process.stderr.write(`rate-limit-check: the file \`${TARGET_FILE}\` is not in \`${root}\`\n`);
    return 2;
  }
  const report = scanRoot(root);
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.defects.length > 0 ? 1 : 0;
}

if (isMainModule()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
