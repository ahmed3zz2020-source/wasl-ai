// ============================================================
// WASL AI — wave 9 / w9-4 — the guard of the contract of the clock
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the tree of the server and it finds EVERY PLACE THAT
//   WRITES OR READS A MOMENT OF TIME. For each one it checks the
//   contract of the clock: the unit of a duration must be named,
//   the zone of a moment must be explicit, and a column that holds
//   a moment must be a `timestamptz`.
//
// ⭐⭐⭐ THE FOUR DEFECTS
//   ① `unit-missing` a duration is written without its unit (an
//      `interval '1'`, a truncation whose unit is a parameter, a
//      scaled `extract` whose result is not named after a unit);
//   ② `zone-implicit` a moment is rendered into a form that loses
//      the zone (`now()::text`, a `to_char` with no `at time zone`);
//   ③ `column-not-timestamptz` a column that holds a moment is not
//      a `timestamptz` (in the schema or in the name of a column);
//   ④ `local-clock` a clock of the zone of the machine is read
//      (`localtimestamp`, `current_date`, `getHours`, a `new Date`
//      of a text that carries no offset).
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no defect · 1 = at least one defect · 2 = a bad call (a
//       path that does not exist, a bad argument).
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ It reads the files and NOTHING else ⇒ ⇒ ⇒ it never opens a
//      database, a network or a socket.
//   ⛔ It proves that a unit is NAMED ⇒ ⇒ ⇒ it does not prove that
//      the number matches the name.
//   ⛔ It does not follow the control flow ⇒ ⇒ ⇒ every fragment is
//      judged by its own text only.
//   ⛔ The scope is the tree of the server ⇒ ⇒ ⇒ `src/` is not read.
//
// ⭐⭐ Every value it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The kind of a place that touches a moment. */
export type TimeKind =
  | 'clock-read'
  | 'interval'
  | 'extract'
  | 'date-trunc'
  | 'time-column'
  | 'local-clock'
  | 'duration';

/** ⭐⭐ The four ways a place breaks the contract of the clock. */
export type TimeDefect =
  | 'unit-missing'
  | 'zone-implicit'
  | 'column-not-timestamptz'
  | 'local-clock';

/** ⭐⭐ One place that touches a moment. */
export interface TimeSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line of the place (1-based). */
  readonly line: number;
  /** ⭐ The column of the place (1-based). */
  readonly column: number;
  /** ⭐ The kind of the place. */
  readonly kind: TimeKind;
  /** ⭐ The defect of the place (null when the place keeps the contract). */
  readonly defect: TimeDefect | null;
  /** ⭐⭐ The line of the file, flattened into one line. */
  readonly snippet: string;
  /** ⭐⭐ What the place is (one sentence). */
  readonly detail: string;
  /** ⭐⭐ Why the verdict is what it is (one sentence, empty when it is clean). */
  readonly reason: string;
}

/** ⭐⭐ One column of the schema. */
export interface SchemaColumn {
  /** ⭐ The table that holds the column. */
  readonly table: string;
  /** ⭐ The name of the column. */
  readonly name: string;
  /** ⭐ The declared type, as it is written. */
  readonly type: string;
  /** ⭐ The file of the declaration. */
  readonly file: string;
  /** ⭐ The line of the declaration. */
  readonly line: number;
  /** ⭐⭐ Does the type hold a moment? */
  readonly isTime: boolean;
  /** ⭐⭐ Is the type a `timestamptz`? */
  readonly isTimestamptz: boolean;
}

/** ⭐⭐ The schema that the migrations declare. */
export interface Schema {
  /** ⭐ Every column of every table. */
  readonly columns: readonly SchemaColumn[];
  /** ⭐⭐ The columns that hold a moment, by the name of the column. */
  readonly timeColumnsByName: ReadonlyMap<string, readonly SchemaColumn[]>;
  /** ⭐ The names of the tables. */
  readonly tables: readonly string[];
}

/** ⭐⭐ The result of one run of the guard. */
export interface GuardReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The folders that were scanned. */
  readonly folders: readonly string[];
  /** ⭐ The files of the code that were read. */
  readonly files: number;
  /** ⭐ The files of the schema that were read. */
  readonly schemaFiles: number;
  /** ⭐ The number of the tables of the schema. */
  readonly tables: number;
  /** ⭐ The number of the columns of the schema. */
  readonly columns: number;
  /** ⭐⭐ The number of the columns that hold a moment. */
  readonly timeColumns: number;
  /** ⭐⭐ The number of the references to a time column in the code. */
  readonly references: number;
  /** ⭐⭐ Every place that touches a moment, sorted by file then line. */
  readonly sites: readonly TimeSite[];
  /** ⭐⭐ The places that break the contract. */
  readonly defects: readonly TimeSite[];
  /** ⭐ The number of the places per kind. */
  readonly byKind: Readonly<Record<TimeKind, number>>;
  /** ⭐ The number of the defects per kind. */
  readonly byDefect: Readonly<Record<TimeDefect, number>>;
}

// ------------------------------------------------------------ the constants

/** ⭐⭐ The folders of the tree that the guard reads. */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server']);

/** ⭐⭐ The words that name a unit of time (a segment of a name). */
export const UNIT_WORDS: ReadonlySet<string> = new Set([
  'ms', 'msec', 'msecs', 'millisecond', 'milliseconds',
  'sec', 'secs', 'second', 'seconds',
  'min', 'mins', 'minute', 'minutes',
  'hr', 'hrs', 'hour', 'hours',
  'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years',
  'microsecond', 'microseconds', 'decade', 'decades', 'century', 'millennium',
  'epoch',
]);

/** ⭐⭐ The fields that `extract` accepts in PostgreSQL (the closed list). */
export const EXTRACT_FIELDS: ReadonlySet<string> = new Set([
  'year', 'quarter', 'month', 'week', 'day', 'hour', 'minute', 'second',
  'epoch', 'dow', 'doy', 'isodow', 'isoyear', 'decade', 'century',
  'millennium', 'julian', 'timezone', 'timezone_hour', 'timezone_minute',
  'milliseconds', 'microseconds', 'seconds', 'minutes', 'hours', 'days',
  'months', 'weeks', 'years',
]);

/** ⭐⭐ The units that `date_trunc` accepts (the closed list). */
export const TRUNC_UNITS: ReadonlySet<string> = new Set([
  'microseconds', 'milliseconds', 'second', 'minute', 'hour', 'day', 'week',
  'month', 'quarter', 'year', 'decade', 'century', 'millennium',
]);

/** ⭐⭐ The named arguments of `make_interval` (the unit lives in them). */
export const MAKE_INTERVAL_ARGS: ReadonlySet<string> = new Set([
  'years', 'months', 'weeks', 'days', 'hours', 'mins', 'secs',
]);

/** ⭐⭐ The accessors of `Date` that read the zone of the machine. */
export const LOCAL_ACCESSORS: ReadonlySet<string> = new Set([
  'getHours', 'getMinutes', 'getSeconds', 'getMilliseconds', 'getMonth',
  'getFullYear', 'getDay', 'getDate', 'getTimezoneOffset', 'toLocaleString',
  'toLocaleDateString', 'toLocaleTimeString', 'setHours', 'setMinutes',
  'setSeconds', 'setMonth', 'setFullYear', 'setDate',
]);

/** ⭐⭐ The clocks of PostgreSQL that return a moment (`timestamptz`). */
export const CLOCK_FUNCTIONS: ReadonlySet<string> = new Set([
  'now', 'clock_timestamp', 'statement_timestamp', 'transaction_timestamp',
]);

/** ⭐⭐ The clocks of PostgreSQL that follow the zone of the session. */
export const LOCAL_CLOCKS: ReadonlySet<string> = new Set([
  'localtimestamp', 'localtime', 'current_date',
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
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/**
 * ⭐⭐⭐ THE TOKENIZER OF THE GUARD
 *   It is local to this file on purpose: the guard of the clock must
 *   run ALONE (on a scratch tree, on a copy of the repository, or
 *   inside another project) without borrowing a file of another task.
 *   The comments disappear, the strings and the templates stay whole
 *   (the text of a statement is read from them), and the position of
 *   every token is exact (a line is a line of the real file).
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
export function oneLine(text: string, limit = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
}

/**
 * ⭐⭐⭐ DOES THE NAME CARRY A UNIT?
 *   The unit is stated when a segment of the name is a word of the
 *   closed list (`duration_ms` ⇒ `ms` · `age_days` ⇒ `days`).
 *   ⭐ The name is split on `_` because a unit is a segment of the
 *   name, never a part of a word (`g_elapsed` carries no unit).
 */
export function namesAUnit(name: string): boolean {
  const segments = name.toLowerCase().split(/[^a-z0-9]+/).filter((part) => part.length > 0);
  return segments.some((segment) => UNIT_WORDS.has(segment));
}

/** ⭐⭐ Does the text carry an offset of a zone (`Z`, `+02:00`, `GMT`)? */
export function hasZoneOffset(text: string): boolean {
  return /(?:z|[+-]\d{2}:?\d{2}|gmt|utc)\s*$/i.test(text.trim());
}

/** ⭐⭐ Does the text name a zone (`utc`, `gmt`, `z`)? */
export function namesAZone(text: string): boolean {
  return /\b(?:utc|gmt)\b/i.test(text) || /['"]z['"]/i.test(text);
}

/** ⭐⭐ The unit that a literal of an interval names (null when it names none). */
export function unitOfInterval(literal: string): string | null {
  const segments = literal.toLowerCase().split(/[\s,]+/).filter((part) => part.length > 0);
  for (const segment of segments) {
    const word = segment.replace(/^\d+/, '');
    if (word.length === 0) continue;
    if (UNIT_WORDS.has(word)) return word;
  }
  return null;
}

/** ⭐⭐ The closing parenthesis that matches the one at `open`. */
export function matchingParen(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/**
 * ⭐⭐⭐ THE FRAGMENTS OF A STATEMENT
 *   A fragment is a piece of a statement that ends at a comma or at a
 *   semicolon of the FIRST level ⇒ ⇒ ⇒ the window of a place never
 *   runs into the next piece of the statement.
 */
export interface Fragment {
  readonly start: number;
  readonly end: number;
}

export function fragmentsOf(sql: string): Fragment[] {
  const fragments: Fragment[] = [];
  let depth = 0;
  let start = 0;
  let index = 0;
  while (index < sql.length) {
    const char = sql[index]!;
    if (char === "'" || char === '"') {
      index += 1;
      while (index < sql.length) {
        const inner = sql[index]!;
        if (inner === '\\') {
          index += 2;
          continue;
        }
        if (inner === char) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (depth <= 0 && (char === ',' || char === ';')) {
      fragments.push({ start, end: index });
      start = index + 1;
    }
    index += 1;
  }
  fragments.push({ start, end: sql.length });
  return fragments;
}

/** ⭐⭐ The fragment that holds an offset. */
export function fragmentOf(fragments: readonly Fragment[], offset: number): Fragment {
  for (const fragment of fragments) {
    if (offset >= fragment.start && offset <= fragment.end) return fragment;
  }
  return { start: 0, end: 0 };
}

/**
 * ⭐⭐⭐ DOES THE TEXT LOOK LIKE A STATEMENT OF SQL?
 *   The markers are the words that only a statement carries ⇒ ⇒ ⇒ a
 *   piece of a statement (a list of columns, a case) is read too ⇒
 *   ⇒ ⇒ and a text of the interface is not.
 */
export const SQL_MARKERS: readonly RegExp[] = Object.freeze([
  /\bselect\b/i,
  /\binsert\s+into\b/i,
  /\bupdate\s+[a-z_]/i,
  /\bdelete\s+from\b/i,
  /\bfrom\s+[a-z_]/i,
  /\bwhere\b/i,
  /\bvalues\b/i,
  /\bjoin\b/i,
  /\breturning\b/i,
  /\bcreate\s+table\b/i,
  /\balter\s+table\b/i,
  /\bextract\s*\(/i,
  /\bdate_trunc\s*\(/i,
  /\bmake_interval\s*\(/i,
  /\binterval\s+'/i,
  /\bat\s+time\s+zone\b/i,
  /\bwith\b/i,
  /\bunion\b/i,
  /\bcoalesce\s*\(/i,
  /\bfloor\s*\(/i,
  /\bto_char\s*\(/i,
  /\bnow\s*\(\s*\)/i,
]);

export function looksLikeSql(text: string): boolean {
  return SQL_MARKERS.some((marker) => marker.test(text));
}

/**
 * ⭐⭐⭐ THE COMMENTS ARE BLANKED, NEVER REMOVED
 *   The white spaces keep the offsets of the file ⇒ ⇒ ⇒ the line of a
 *   declaration of a column is the line of the real file.
 */
export function blankComments(text: string): string {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '-' && text[index + 1] === '-') {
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

// ------------------------------------------------------------ the schema

/** ⭐⭐ The types that hold a moment. */
const TIME_TYPES: ReadonlySet<string> = new Set([
  'timestamptz', 'timestamp', 'date', 'time', 'timetz',
]);

/** ⭐⭐ The leading words of the type of a column. */
const TYPE_PATTERN =
  /^\s*([a-z_][a-z0-9_ ]*?)\s*(?:\(\s*[^)]*\))?(?=\s*(?:not\s+null|null|default|primary\s+key|unique|check|references|generated|collate|constraint)\b|\s*$)/i;

/** ⭐⭐ The declaration of a table in a migration. */
const CREATE_TABLE = /create\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)\s*\(/gi;

/** ⭐⭐ The declaration of a column that an `alter table` adds. */
const ADD_COLUMN =
  /alter\s+table\s+(?:if\s+exists\s+)?([a-z_][a-z0-9_]*)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)\s+([^,;]+)/gi;

/**
 * ⭐⭐⭐ THE TYPE OF A COLUMN, AS THE SCHEMA DECLARES IT
 *   `timestamptz` · `timestamp with time zone` · `timestamp without
 *   time zone` · `text` · `integer` ⇒ ⇒ ⇒ the name of the type is
 *   read, never guessed.
 */
export function readType(raw: string): string {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (text.startsWith('timestamp with time zone')) return 'timestamptz';
  if (text.startsWith('timestamp without time zone')) return 'timestamp';
  if (text.startsWith('double precision')) return 'double precision';
  if (text.startsWith('character varying')) return 'character varying';
  const match = /^([a-z_][a-z0-9_]*)/.exec(text);
  return match?.[1] ?? text;
}

/** ⭐⭐⭐ THE SCHEMA OF THE MIGRATIONS
 *   Every `.sql` file of the tree is read ⇒ ⇒ ⇒ the declarations of
 *   the tables and of the columns are the ones of the real files.
 */
export function parseSchema(files: readonly { path: string; text: string }[]): Schema {
  const columns: SchemaColumn[] = [];
  const seen = new Set<string>();

  const add = (
    table: string,
    name: string,
    rawType: string,
    file: string,
    line: number,
  ): void => {
    const key = `${table}.${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    const type = readType(rawType);
    columns.push({
      table,
      name,
      type,
      file,
      line,
      isTime: TIME_TYPES.has(type),
      isTimestamptz: type === 'timestamptz',
    });
  };

  for (const file of files) {
    const text = blankComments(file.text);
    CREATE_TABLE.lastIndex = 0;
    let match = CREATE_TABLE.exec(text);
    while (match !== null) {
      const table = match[1]!.toLowerCase();
      const open = match.index + match[0].length - 1;
      const close = matchingParen(text, open);
      const body = close < 0 ? '' : text.slice(open + 1, close);
      let cursor = 0;
      while (cursor < body.length) {
        let depth = 0;
        let end = cursor;
        while (end < body.length) {
          const char = body[end]!;
          if (char === '(') depth += 1;
          else if (char === ')') depth -= 1;
          else if (char === ',' && depth === 0) break;
          end += 1;
        }
        const part = body.slice(cursor, end);
        cursor = end + 1;
        const trimmed = part.trim();
        if (trimmed.length === 0) continue;
        if (/^(?:primary\s+key|unique|foreign\s+key|check|constraint|exclude|like)\b/i.test(trimmed)) continue;
        const nameMatch = /^([a-z_][a-z0-9_]*)\s+([\s\S]+)$/i.exec(trimmed);
        if (nameMatch === null) continue;
        const typeMatch = TYPE_PATTERN.exec(nameMatch[2]!);
        if (typeMatch === null) continue;
        const offset = open + 1 + body.indexOf(trimmed);
        add(
          table,
          nameMatch[1]!.toLowerCase(),
          typeMatch[1] ?? '',
          file.path,
          lineOf(file.text, offset),
        );
      }
      match = CREATE_TABLE.exec(text);
    }
    ADD_COLUMN.lastIndex = 0;
    match = ADD_COLUMN.exec(text);
    while (match !== null) {
      const offset = match.index + match[0].indexOf(match[2]!);
      add(
        match[1]!.toLowerCase(),
        match[2]!.toLowerCase(),
        match[3] ?? '',
        file.path,
        lineOf(file.text, offset),
      );
      match = ADD_COLUMN.exec(text);
    }
  }

  const byName = new Map<string, SchemaColumn[]>();
  for (const column of columns) {
    // ⭐⭐⭐ ONLY THE COLUMNS THAT HOLD A MOMENT: a column of the type
    //   `text` that is named `state` is not a moment ⇒ ⇒ ⇒ and a column
    //   that is named `*_at` is a moment even when its type lies.
    if (!column.isTime && !column.name.endsWith('_at')) continue;
    const list = byName.get(column.name) ?? [];
    list.push(column);
    byName.set(column.name, list);
  }
  const tables = [...new Set(columns.map((column) => column.table))].sort();
  return { columns, timeColumnsByName: byName, tables };
}

// ------------------------------------------------------------ the SQL scan

/** ⭐⭐ The result of the scan of one text of SQL. */
interface SqlScan {
  readonly sites: TimeSite[];
  readonly references: number;
}

/** ⭐⭐⭐ THE SCAN OF ONE TEXT OF SQL
 *   The text is read as it is ⇒ ⇒ ⇒ the offsets of every place are
 *   the offsets of the real file.
 */
export function scanSql(
  sql: string,
  file: string,
  base: number,
  source: string,
  schema: Schema,
): SqlScan {
  const sites: TimeSite[] = [];
  const fragments = fragmentsOf(sql);

  const site = (
    offset: number,
    kind: TimeKind,
    defect: TimeDefect | null,
    detail: string,
    reason: string,
  ): void => {
    const absolute = base + offset;
    sites.push({
      file,
      line: lineOf(source, absolute),
      column: absolute - (source.lastIndexOf('\n', Math.max(0, absolute - 1)) + 1) + 1,
      kind,
      defect,
      snippet: oneLine(lineAt(source, absolute)),
      detail,
      reason,
    });
  };

  // ⭐⭐⭐ THE CLOCKS THAT RETURN A MOMENT
  const clockPattern = /\b(now|clock_timestamp|statement_timestamp|transaction_timestamp)\s*\(\s*\)|\bcurrent_timestamp\b/gi;
  let clock = clockPattern.exec(sql);
  while (clock !== null) {
    const fragment = fragmentOf(fragments, clock.index);
    const after = sql.slice(clock.index + clock[0].length, fragment.end);
    const explicit = /\bat\s+time\s+zone\b/i.test(after) || /\bat\s+time\s+zone\b/i.test(sql.slice(clock.index, fragment.end));
    let defect: TimeDefect | null = null;
    let reason = '';
    if (!explicit) {
      const render = /^\s*::\s*(text|varchar|char|date|timestamp)\b/i.exec(after);
      const toChar = /^\s*to_char\s*\(/i.exec(after);
      if (render !== null && !(render[1]!.toLowerCase() === 'timestamp' && /\btime\s+zone\b/i.test(after))) {
        defect = 'zone-implicit';
        reason = `the moment is rendered as a \`${render[1]}\` ⇒ the text depends on the zone of the session.`;
      } else if (toChar !== null) {
        defect = 'zone-implicit';
        reason = 'the moment is rendered by `to_char` ⇒ the text depends on the zone of the session.';
      }
    }
    site(
      clock.index,
      'clock-read',
      defect,
      `the clock \`${clock[0].replace(/\s+/g, ' ').trim()}\``,
      reason,
    );
    clock = clockPattern.exec(sql);
  }

  // ⭐⭐⭐ THE CLOCKS OF THE ZONE OF THE SESSION
  for (const name of LOCAL_CLOCKS) {
    const pattern = new RegExp(`\\b${name}\\b`, 'gi');
    let local = pattern.exec(sql);
    while (local !== null) {
      const fragment = fragmentOf(fragments, local.index);
      const after = sql.slice(local.index + name.length, fragment.end);
      const explicit = /\bat\s+time\s+zone\b/i.test(after);
      site(
        local.index,
        'local-clock',
        explicit ? null : 'local-clock',
        `the clock \`${name}\``,
        explicit
          ? ''
          : `\`${name}\` follows the zone of the session ⇒ the moment is not a UTC.`,
      );
      local = pattern.exec(sql);
    }
  }

  // ⭐⭐⭐ THE INTERVALS
  const intervalPattern = /\binterval\s+'([^']*)'/gi;
  let interval = intervalPattern.exec(sql);
  while (interval !== null) {
    const literal = interval[1] ?? '';
    const unit = unitOfInterval(literal);
    const format = literal.includes(':') || literal.includes('/');
    const ok = unit !== null || format;
    site(
      interval.index,
      'interval',
      ok ? null : 'unit-missing',
      `the interval \`${literal}\``,
      ok
        ? ''
        : `the interval \`${literal}\` carries no unit ⇒ the duration is not a length of time.`,
    );
    interval = intervalPattern.exec(sql);
  }

  // ⭐⭐⭐ THE `make_interval` (the unit lives in the name of an argument)
  const makePattern = /\bmake_interval\s*\(/gi;
  let make = makePattern.exec(sql);
  while (make !== null) {
    const open = make.index + make[0].length - 1;
    const close = matchingParen(sql, open);
    const args = close < 0 ? '' : sql.slice(open + 1, close);
    const named = [...MAKE_INTERVAL_ARGS].some((name) => new RegExp(`\\b${name}\\b`, 'i').test(args));
    site(
      make.index,
      'interval',
      named ? null : 'unit-missing',
      'the call `make_interval`',
      named
        ? ''
        : '`make_interval` names no unit ⇒ the duration is not a length of time.',
    );
    make = makePattern.exec(sql);
  }

  // ⭐⭐⭐ THE `date_trunc` (the unit is its first argument)
  const truncPattern = /\bdate_trunc\s*\(\s*([^,)]+)/gi;
  let trunc = truncPattern.exec(sql);
  while (trunc !== null) {
    const raw = (trunc[1] ?? '').trim();
    const word = raw.replace(/^['"]|['"]$/g, '').trim().toLowerCase();
    const ok = TRUNC_UNITS.has(word);
    site(
      trunc.index,
      'date-trunc',
      ok ? null : 'unit-missing',
      `the truncation \`date_trunc(${raw})\``,
      ok
        ? ''
        : `the unit of \`date_trunc\` is \`${raw}\` ⇒ the unit of the truncation is not named.`,
    );
    trunc = truncPattern.exec(sql);
  }

  // ⭐⭐⭐ THE `extract` (the field names the unit of the result)
  const extractPattern = /\bextract\s*\(\s*([a-z_]+)\s+from\b/gi;
  let extract = extractPattern.exec(sql);
  while (extract !== null) {
    const field = (extract[1] ?? '').toLowerCase();
    const open = sql.indexOf('(', extract.index);
    const close = open < 0 ? -1 : matchingParen(sql, open);
    const known = EXTRACT_FIELDS.has(field);
    let defect: TimeDefect | null = known ? null : 'unit-missing';
    let reason = known ? '' : `the field \`${field}\` is not a field of \`extract\` ⇒ the unit is not named.`;
    // ⭐⭐⭐ THE SCALED EXTRACT: the result is multiplied ⇒ the unit of
    //   the result must be named by the name that carries it.
    if (known && close >= 0) {
      const after = sql.slice(close + 1);
      const scaled = /^\s*([*/])\s*(\d+(?:\.\d+)?)/.exec(after);
      if (scaled !== null) {
        const receiver = receiverOfScaled(sql, fragments, extract.index, close);
        if (receiver === null || !namesAUnit(receiver)) {
          defect = 'unit-missing';
          reason =
            receiver === null
              ? 'the duration is scaled and no name carries the unit of the result.'
              : `the duration is scaled and the name that carries it (\`${receiver}\`) names no unit.`;
        }
      }
    }
    site(
      extract.index,
      'extract',
      defect,
      `the extraction \`extract(${field} from …)\``,
      reason,
    );
    extract = extractPattern.exec(sql);
  }

  // ⭐⭐⭐ THE REFERENCES TO A TIME COLUMN
  let references = 0;
  for (const [name, columns] of schema.timeColumnsByName) {
    const pattern = new RegExp(`\\b${name}\\b`, 'g');
    let hit = pattern.exec(sql);
    while (hit !== null) {
      references += 1;
      const bad = columns.find((column) => !column.isTimestamptz);
      site(
        hit.index,
        'time-column',
        bad === undefined ? null : 'column-not-timestamptz',
        `the time column \`${name}\``,
        bad === undefined
          ? ''
          : `the column \`${bad.table}.${name}\` is declared \`${bad.type}\` ⇒ it is not a \`timestamptz\`.`,
      );
      hit = pattern.exec(sql);
    }
  }

  return { sites, references };
}

/**
 * ⭐⭐⭐ THE NAME THAT CARRIES THE RESULT OF A SCALED DURATION
 *   The name is the alias of the piece of the statement, or the
 *   variable of an assignment, or the column of a comparison ⇒ ⇒ ⇒
 *   and the name of a unit in it is the proof that the unit is stated.
 */
export function receiverOfScaled(
  sql: string,
  fragments: readonly Fragment[],
  start: number,
  close: number,
): string | null {
  const fragment = fragmentOf(fragments, start);
  const forward = sql.slice(close + 1, fragment.end);
  const alias = /\bas\s+([a-z_][a-z0-9_]*)/gi;
  let last: string | null = null;
  let hit = alias.exec(forward);
  while (hit !== null) {
    last = hit[1] ?? null;
    hit = alias.exec(forward);
  }
  if (last !== null) return last;
  const before = sql.slice(fragment.start, start);
  const assignment = /([a-z_][a-z0-9_.]*)\s*:=\s*$/i.exec(before);
  if (assignment !== null) return assignment[1] ?? null;
  const comparison = /=\s*([a-z_][a-z0-9_.]*)\s*$/i.exec(forward);
  if (comparison !== null) return comparison[1] ?? null;
  const compared = /([a-z_][a-z0-9_.]*)\s*=\s*$/i.exec(before);
  if (compared !== null) return compared[1] ?? null;
  return null;
}

/** ⭐⭐ The line of a text that holds an offset. */
export function lineAt(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
  let end = text.indexOf('\n', offset);
  if (end < 0) end = text.length;
  return text.slice(start, end);
}

// ------------------------------------------------------------ the code scan

/** ⭐⭐⭐ THE SCAN OF ONE FILE OF THE CODE
 *   The clock of the zone of the machine and the duration whose unit
 *   is not named are read in the CODE (the strings of a file are the
 *   text of a statement ⇒ the scan of the SQL reads them).
 */
export function scanCode(text: string, file: string): TimeSite[] {
  const sites: TimeSite[] = [];
  const tokens = tokenize(text);

  const site = (
    offset: number,
    kind: TimeKind,
    defect: TimeDefect | null,
    detail: string,
    reason: string,
  ): void => {
    sites.push({
      file,
      line: lineOf(text, offset),
      column: offset - (text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1) + 1,
      kind,
      defect,
      snippet: oneLine(lineAt(text, offset)),
      detail,
      reason,
    });
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name') continue;

    // ⭐⭐⭐ THE ACCESSORS OF THE ZONE OF THE MACHINE
    if (LOCAL_ACCESSORS.has(token.value)) {
      const previous = tokens[index - 1];
      if (previous !== undefined && previous.type === 'punct' && previous.value === '.') {
        const window = tokens
          .slice(Math.max(0, index - 12), Math.min(tokens.length, index + 12))
          .map((entry) => entry.value)
          .join(' ');
        const explicit = namesAZone(window);
        site(
          token.start,
          'local-clock',
          explicit ? null : 'local-clock',
          `the accessor \`${token.value}\``,
          explicit
            ? ''
            : `\`${token.value}\` reads the zone of the machine ⇒ the moment is not a UTC.`,
        );
      }
      continue;
    }

    // ⭐⭐⭐ THE `new Date` OF A TEXT THAT CARRIES NO OFFSET
    if (token.value === 'Date') {
      const previous = tokens[index - 1];
      const next = tokens[index + 1];
      const isNew = previous !== undefined && previous.type === 'name' && previous.value === 'new';
      const isParse =
        next !== undefined &&
        next.type === 'punct' &&
        next.value === '.' &&
        tokens[index + 2]?.type === 'name';
      if (!isNew && !isParse) continue;
      // ⭐ the `(` of the call: `new Date(` or `Date.parse(`
      const openIndex = isNew ? index + 1 : index + 3;
      const open = tokens[openIndex];
      const argument = tokens[openIndex + 1];
      if (
        open !== undefined && open.type === 'punct' && open.value === '(' &&
        argument !== undefined && argument.type === 'str'
      ) {
        const literal = argument.value;
        const zone = hasZoneOffset(literal);
        site(
          argument.start,
          'local-clock',
          zone ? null : 'local-clock',
          `the text \`${literal}\` parsed as a moment`,
          zone
            ? ''
            : `the text \`${literal}\` carries no offset ⇒ the parser reads the zone of the machine.`,
        );
      }
      continue;
    }

    // ⭐⭐⭐ THE DURATION OF THE CODE
    if (token.value === 'now' && tokens[index - 1]?.value === '.') {
      const owner = tokens[index - 2];
      if (owner === undefined || owner.value !== 'Date') continue;
      const open = tokens[index + 1];
      const close = tokens[index + 2];
      const after = tokens[index + 3];
      if (open?.type !== 'punct' || open.value !== '(') continue;
      if (close?.type !== 'punct' || close.value !== ')') continue;
      if (after === undefined || after.type !== 'punct' || after.value !== '-') continue;
      const receiver = receiverOfDuration(tokens, index);
      const named = receiver !== null && namesAUnit(receiver);
      site(
        token.start,
        'duration',
        named ? null : 'unit-missing',
        'the duration of the code',
        named
          ? ''
          : receiver === null
            ? 'the duration of the code names no unit.'
            : `the duration of the code is carried by \`${receiver}\` ⇒ that name names no unit.`,
      );
    }
  }

  return sites;
}

/**
 * ⭐⭐ The name that carries a duration of the code.
 *   ⭐⭐ The name is the property or the variable that receives the
 *   duration ⇒ ⇒ ⇒ and a type annotation (`const x: number = …`) is
 *   NOT the name ⇒ ⇒ ⇒ and the scan walks past it.
 */
export function receiverOfDuration(tokens: readonly Token[], index: number): string | null {
  for (let back = index - 1; back >= 0 && back >= index - 14; back -= 1) {
    const token = tokens[back]!;
    if (token.type === 'punct' && (token.value === ':' || token.value === '=')) {
      // ⭐⭐⭐ THE ANNOTATION OF A TYPE IS NOT THE NAME
      if (token.value === '=' && tokens[back - 2]?.value === ':') continue;
      const name = tokens[back - 1];
      if (name !== undefined && name.type === 'name') return name.value;
      return null;
    }
    if (token.type === 'punct' && token.value === '(') return null;
  }
  return null;
}

// ------------------------------------------------------------ the tree

/** ⭐⭐ Every file of a folder, by its extension. */
export function filesOf(folder: string, extensions: readonly string[]): string[] {
  const found: string[] = [];
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.local', 'logs']);
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = nodePath.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (skip.has(entry.name)) continue;
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!extensions.some((extension) => entry.name.endsWith(extension))) continue;
      found.push(full);
    }
  };
  walk(folder);
  return found.sort();
}

/** ⭐⭐⭐ THE SCAN OF A TREE
 *   The schema is read FIRST ⇒ ⇒ ⇒ the code is judged against the
 *   columns that the migrations really declare.
 */
export function scanRoot(root: string, folders: readonly string[] = SCANNED_FOLDERS): GuardReport {
  const codeFiles: string[] = [];
  const schemaFiles: string[] = [];
  for (const folder of folders) {
    const full = nodePath.join(root, folder);
    if (!fs.existsSync(full)) continue;
    codeFiles.push(...filesOf(full, ['.ts']));
    schemaFiles.push(...filesOf(full, ['.sql']));
  }

  const readSchema = schemaFiles.map((file) => ({
    path: nodePath.relative(root, file).split(nodePath.sep).join('/'),
    text: fs.readFileSync(file, 'utf8'),
  }));
  const schema = parseSchema(readSchema);

  const sites: TimeSite[] = [];
  let references = 0;

  // ⭐⭐⭐ THE DECLARATIONS OF THE COLUMNS
  for (const column of schema.columns) {
    // ⭐⭐⭐ THE NAME SAYS A MOMENT (`*_at`) ⇒ ⇒ ⇒ and the type must
    //   say it too ⇒ ⇒ ⇒ and a type that is not a time type in a
    //   column that holds a moment is the defect.
    const namedAsMoment = column.name.endsWith('_at');
    const defect: TimeDefect | null =
      column.isTime && !column.isTimestamptz
        ? 'column-not-timestamptz'
        : namedAsMoment && !column.isTime
          ? 'column-not-timestamptz'
          : null;
    sites.push({
      file: column.file,
      line: column.line,
      column: 1,
      kind: 'time-column',
      defect,
      snippet: oneLine(
        `${column.table}.${column.name} ${column.type}`,
      ),
      detail: `the column \`${column.table}.${column.name}\` of the type \`${column.type}\``,
      reason:
        defect === null
          ? ''
          : column.isTime
            ? `the column holds a moment and its type is \`${column.type}\` ⇒ it is not a \`timestamptz\`.`
            : `the name of the column says a moment but its type is \`${column.type}\` ⇒ it is not a \`timestamptz\`.`,
    });
  }

  // ⭐⭐⭐ THE CODE
  for (const file of codeFiles) {
    const text = fs.readFileSync(file, 'utf8');
    const relative = nodePath.relative(root, file).split(nodePath.sep).join('/');
    for (const token of tokenize(text)) {
      if (token.type !== 'str' && token.type !== 'tmpl') continue;
      if (!looksLikeSql(token.value)) continue;
      const scan = scanSql(token.value, relative, token.start + 1, text, schema);
      sites.push(...scan.sites);
      references += scan.references;
    }
    sites.push(...scanCode(text, relative));
  }

  // ⭐⭐⭐ THE SCHEMA ITSELF (the migrations hold statements too)
  for (const file of readSchema) {
    const scan = scanSql(file.text, file.path, 0, file.text, schema);
    sites.push(...scan.sites);
    references += scan.references;
  }

  sites.sort((left, right) =>
    left.file === right.file
      ? left.line - right.line
      : left.file < right.file
        ? -1
        : 1,
  );

  const byKind: Record<TimeKind, number> = {
    'clock-read': 0,
    interval: 0,
    extract: 0,
    'date-trunc': 0,
    'time-column': 0,
    'local-clock': 0,
    duration: 0,
  };
  const byDefect: Record<TimeDefect, number> = {
    'unit-missing': 0,
    'zone-implicit': 0,
    'column-not-timestamptz': 0,
    'local-clock': 0,
  };
  for (const place of sites) {
    byKind[place.kind] += 1;
    if (place.defect !== null) byDefect[place.defect] += 1;
  }

  return {
    root,
    folders: [...folders],
    files: codeFiles.length,
    schemaFiles: schemaFiles.length,
    tables: schema.tables.length,
    columns: schema.columns.length,
    timeColumns: schema.columns.filter((column) => column.isTime).length,
    references,
    sites,
    defects: sites.filter((place) => place.defect !== null),
    byKind,
    byDefect,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐ The report as a text that a human reads. */
export function formatReport(report: GuardReport, withSites = false): string {
  const lines: string[] = [];
  lines.push(
    `time-contract-check · ${report.files} files · ${report.schemaFiles} schema files · ${report.tables} tables · ${report.columns} columns · ${report.timeColumns} time columns · ${report.references} references`,
  );
  lines.push(
    `defects ${report.defects.length} · unit-missing ${report.byDefect['unit-missing']} · zone-implicit ${report.byDefect['zone-implicit']} · column-not-timestamptz ${report.byDefect['column-not-timestamptz']} · local-clock ${report.byDefect['local-clock']}`,
  );
  lines.push(
    `sites ${report.sites.length} · clock-read ${report.byKind['clock-read']} · interval ${report.byKind.interval} · extract ${report.byKind.extract} · date-trunc ${report.byKind['date-trunc']} · time-column ${report.byKind['time-column']} · local-clock ${report.byKind['local-clock']} · duration ${report.byKind.duration}`,
  );
  const shown = withSites ? report.sites : report.defects;
  for (const place of shown) {
    lines.push('');
    lines.push(`${place.file}:${place.line}:${place.column}  ${place.kind}  ${place.defect ?? 'ok'}`);
    lines.push(`  ${place.snippet}`);
    lines.push(`  ${place.detail}`);
    if (place.reason.length > 0) lines.push(`  ${place.reason}`);
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Run the guard as a command and return the exit code. */
export function runGuard(argv: readonly string[]): number {
  let root = process.cwd();
  let folders = [...SCANNED_FOLDERS];
  let json = false;
  let withSites = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--sites') {
      withSites = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: time-contract-check [--json] [--sites] [--root <dir>] [--folders <a,b>]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('time-contract-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('time-contract-check: --folders needs a list\n');
        return 2;
      }
      const list = value.split(',').map((name) => name.trim()).filter((name) => name.length > 0);
      if (list.length === 0) {
        process.stderr.write('time-contract-check: --folders needs a list\n');
        return 2;
      }
      folders = list;
      index += 1;
      continue;
    }
    process.stderr.write(`time-contract-check: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`time-contract-check: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const report = scanRoot(root, folders);
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report, withSites)}\n`);
  }
  return report.defects.length > 0 ? 1 : 0;
}

/**
 * ⭐⭐⭐ IS THE TOOL THE ENTRY OF THE PROCESS?
 *   The two paths are compared after the symlinks are resolved ⇒ ⇒ ⇒
 *   and the tool runs the same whether it is called by its name, by
 *   a relative path or by an absolute path ⇒ ⇒ ⇒ and the guard of
 *   the clock never stays silent because of the way it was called.
 */
export function isEntry(): boolean {
  const invoked = process.argv[1];
  if (invoked === undefined) return false;
  if (import.meta.filename === invoked) return true;
  try {
    return fs.realpathSync(invoked) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

if (isEntry()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
