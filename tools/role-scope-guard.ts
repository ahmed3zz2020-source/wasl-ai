// ============================================================
// WASL AI — wave 6 / w6-2 — the guard of the scope of the role
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads every `.ts` file of the tree of the production code
//   (`server/`, `tools/`, `src/`) and finds every CALL of a function
//   that builds a clause of the scope of the role.
//
// ⭐⭐⭐ THE TWO VERDICTS OF ONE SITE
//   ① the ARGUMENT: the name of the column that the caller passes
//      ⇒ a literal of the closed list is `locked-literal` ·
//      ⇒ a literal outside the list is `literal-outside-list` ·
//      ⇒ a variable is `variable` ·
//      ⇒ a template with a hole is `interpolated` ·
//      ⇒ anything else is `unknown`;
//   ② the TYPE: the type of the parameter that carries the column
//      ⇒ `locked-type` when the type is the closed list (or a union
//        of literals inside it) · ⇒ `open-type` otherwise.
//
// ⭐⭐⭐ THE RULE OF THE GUARD
//   A site is a DEFECT when the guard CANNOT PROVE that the name of
//   the column is locked ⇒ ⇒ a literal that is not in the closed list
//   is a defect ⇒ ⇒ a variable is a defect ⇒ ⇒ a type that is not
//   the locked type is a defect ⇒ ⇒ the guard never guesses that a
//   place is fine.
//
// ⭐⭐⭐ WHY THE TYPE IS PART OF THE VERDICT
//   The argument alone does not close the surface: a function whose
//   parameter is typed `string` accepts a variable today and a name
//   of the client tomorrow ⇒ ⇒ the type is the lock, and the lock
//   is what the guard proves.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no defect · 1 = at least one defect · 2 = a bad call (a path
//   that does not exist, or the closed list that is not there).
//
// ⭐⭐⭐ THE CLOSED LIST IS READ, NOT WRITTEN
//   The list lives in ONE file (`server/role-scope.ts`) ⇒ the guard
//   reads it from the tree ⇒ ⇒ a list that is written twice is a
//   list that drifts.
//
// ⛔ It never opens a network and it never touches a database.
// ⛔ It uses the built-ins of Node only (no dependency).
// ⭐⭐ Every value it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The verdict of the name of the column that the caller passes. */
export type ArgumentVerdict =
  | 'locked-literal'
  | 'literal-outside-list'
  | 'variable'
  | 'interpolated'
  | 'unknown';

/** ⭐⭐ The verdict of the type of the parameter that carries the column. */
export type TypeVerdict = 'locked-type' | 'open-type';

/** ⭐⭐ One function that builds a clause of the scope of the role. */
export interface RoleScopeFunction {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line (1-based). */
  readonly line: number;
  /** ⭐ The name of the function (the `#` of a private method stays). */
  readonly name: string;
  /** ⭐ The place of the column inside the list of the parameters. */
  readonly columnIndex: number | null;
  /** ⭐ The text of the type of the parameter of the column. */
  readonly parameterType: string | null;
  /** ⭐ The verdict of the type. */
  readonly typeVerdict: TypeVerdict;
  /** ⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
}

/** ⭐⭐ One call of a function of the scope of the role. */
export interface RoleScopeSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line (1-based). */
  readonly line: number;
  /** ⭐ The column (1-based). */
  readonly column: number;
  /** ⭐ The name of the function that is called. */
  readonly function: string;
  /** ⭐ The text of the argument that carries the column. */
  readonly argument: string;
  /** ⭐ The verdict of the argument. */
  readonly argumentVerdict: ArgumentVerdict;
  /** ⭐ The verdict of the type of the parameter of the column. */
  readonly typeVerdict: TypeVerdict;
  /** ⭐ The text of the type of the parameter of the column. */
  readonly parameterType: string;
  /** ⭐ One sentence that says why the site is what it is. */
  readonly reason: string;
  /** ⭐⭐ Is the site a defect (the guard cannot prove it is locked)? */
  readonly defect: boolean;
}

/** ⭐⭐ The result of one run of the guard. */
export interface GuardReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The folders that were read. */
  readonly folders: readonly string[];
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The closed list of the names of the column. */
  readonly closedList: readonly string[];
  /** ⭐ The file that holds the closed list. */
  readonly closedListFile: string | null;
  /** ⭐ The functions of the scope of the role that were found. */
  readonly functions: readonly RoleScopeFunction[];
  /** ⭐ The sites, sorted by file then line. */
  readonly sites: readonly RoleScopeSite[];
  /** ⭐⭐ The number of the sites that are a defect. */
  readonly defects: number;
  /** ⭐ The number of the sites per verdict of the argument. */
  readonly byArgumentVerdict: Readonly<Record<ArgumentVerdict, number>>;
}

// ------------------------------------------------------------ the constants

/** ⭐⭐⭐ The folders that the guard reads (the tree of the production code). */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server', 'tools', 'src']);

/** ⭐⭐ The name of the constant that holds the closed list. */
export const ROLE_SCOPE_LIST_NAME = 'ROLE_SCOPE_COLUMNS';

/** ⭐⭐ The name of the locked type. */
export const ROLE_SCOPE_TYPE_NAME = 'RoleScopeColumn';

/** ⭐⭐ The words that are never the name of a call. */
const CONTROL_WORDS: ReadonlySet<string> = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'new', 'await',
  'function', 'do', 'else', 'case', 'yield', 'throw', 'in', 'of', 'instanceof',
  'void', 'delete', 'import', 'export', 'as', 'from', 'class', 'extends',
  'implements', 'interface', 'type', 'enum', 'const', 'let', 'var', 'default',
  'try', 'finally', 'with', 'debugger', 'super', 'static', 'readonly', 'public',
  'private', 'protected', 'get', 'set', 'async', 'declare', 'namespace',
]);

/** ⭐⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/** ⭐⭐ The modifiers that may stand before the name of a parameter. */
const PARAM_MODIFIERS: ReadonlySet<string> = new Set(['readonly', 'public', 'private', 'protected']);

// ------------------------------------------------------------ the tokenizer

type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  /** ⭐⭐ For a template: does it carry a hole (`${…}`)? */
  readonly holes: boolean;
}

/** ⭐⭐ The index of the end of a quoted text that starts at `start`. */
function skipQuoted(text: string, start: number): number {
  const quote = text[start]!;
  let index = start + 1;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === quote) return index + 1;
    index += 1;
  }
  return index;
}

/** ⭐⭐ The index of the end of the hole of a template (`${…}`). */
function skipHole(text: string, start: number): number {
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '{') {
      depth += 1;
      index += 1;
      continue;
    }
    if (char === '}') {
      if (depth === 0) return index + 1;
      depth -= 1;
      index += 1;
      continue;
    }
    if (char === '`') {
      index = skipTemplate(text, index).end;
      continue;
    }
    if (char === "'" || char === '"') {
      index = skipQuoted(text, index);
      continue;
    }
    index += 1;
  }
  return index;
}

/** ⭐⭐ The end of a template that starts at `start`, and its holes. */
function skipTemplate(text: string, start: number): { end: number; holes: boolean } {
  let index = start + 1;
  let holes = false;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '`') return { end: index + 1, holes };
    if (char === '$' && text[index + 1] === '{') {
      holes = true;
      index = skipHole(text, index + 2);
      continue;
    }
    index += 1;
  }
  return { end: text.length, holes };
}

/** ⭐⭐ The text of a string without its quotes (the escapes of a quote). */
function unquote(raw: string): string {
  return raw.replace(/\\(['"`\\])/g, '$1');
}

/** ⭐⭐⭐ Split a file into its tokens (the strings and the templates stay whole). */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const starts = lineStartsOf(text);
  let index = 0;
  let previous: Token | null = null;

  const regexAllowed = (): boolean => {
    if (previous === null) return true;
    if (previous.type === 'num' || previous.type === 'str' || previous.type === 'tmpl') return false;
    if (previous.type === 'name') return KEYWORDS_BEFORE_REGEX.has(previous.value);
    return previous.value !== ')' && previous.value !== ']';
  };

  const push = (type: TokenType, value: string, start: number, end: number, holes = false): void => {
    const token: Token = { type, value, start, end, line: lineOf(starts, start), holes };
    tokens.push(token);
    previous = token;
  };

  while (index < text.length) {
    const char = text[index]!;

    // a line comment
    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      index = end < 0 ? text.length : end;
      continue;
    }
    // a block comment
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    // a white space
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
      index += 1;
      continue;
    }
    // a string
    if (char === "'" || char === '"') {
      const start = index;
      const end = skipQuoted(text, index);
      push('str', unquote(text.slice(start + 1, Math.max(start + 1, end - 1))), start, end);
      index = end;
      continue;
    }
    // a template
    if (char === '`') {
      const start = index;
      const { end, holes } = skipTemplate(text, index);
      push('tmpl', text.slice(start + 1, Math.max(start + 1, end - 1)), start, end, holes);
      index = end;
      continue;
    }
    // a regular expression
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
    // a number
    if (/[0-9]/.test(char)) {
      const start = index;
      while (index < text.length && /[0-9a-fA-FxXoObBeE._]/.test(text[index]!)) index += 1;
      push('num', text.slice(start, index), start, index);
      continue;
    }
    // a name (the `#` of a private member is part of it)
    if (/[A-Za-z_$#]/.test(char)) {
      const start = index;
      while (index < text.length && /[A-Za-z0-9_$#]/.test(text[index]!)) index += 1;
      push('name', text.slice(start, index), start, index);
      continue;
    }
    // a punctuation
    const three = text.slice(index, index + 3);
    const two = text.slice(index, index + 2);
    if (['===', '!==', '**=', '...', '>>>'].includes(three)) {
      push('punct', three, index, index + 3);
      index += 3;
      continue;
    }
    if (['==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=', '=>', '?.', '++', '--', '**', '<<', '>>'].includes(two)) {
      push('punct', two, index, index + 2);
      index += 2;
      continue;
    }
    push('punct', char, index, index + 1);
    index += 1;
  }
  return tokens;
}

/** ⭐⭐ The first offset of every line of the file. */
function lineStartsOf(text: string): number[] {
  const starts: number[] = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') starts.push(index + 1);
  }
  return starts;
}

/** ⭐⭐ The line (1-based) of an offset. */
function lineOf(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle]! <= offset) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

/** ⭐⭐ The index of the bracket that closes the one at `open` (or -1). */
function matchBracket(tokens: readonly Token[], open: number): number {
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const openChar = tokens[open]?.value;
  if (openChar === undefined) return -1;
  const closeChar = pairs[openChar];
  if (closeChar === undefined) return -1;
  let depth = 0;
  for (let index = open; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === openChar) depth += 1;
    else if (token.value === closeChar) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

// ------------------------------------------------------------ the types

/** ⭐⭐ The members of a union of string literals (or null). */
export function literalUnionOf(typeText: string | null): string[] | null {
  if (typeText === null) return null;
  const matches = typeText.match(/'([^']*)'|"([^"]*)"/g);
  if (matches === null || matches.length === 0) return null;
  const withoutLiterals = typeText.replace(/'[^']*'|"[^"]*"/g, '|');
  if (!/^[\s|]*$/.test(withoutLiterals)) return null;
  return matches.map((match) => match.slice(1, -1));
}

/** ⭐⭐⭐ The names of the types that the file declares, and their unions. */
export function typeAliasesOf(text: string): Map<string, string[]> {
  const aliases = new Map<string, string[]>();
  const pattern = /\btype\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const union = literalUnionOf(match[2]!.trim());
    if (union !== null) aliases.set(match[1]!, union);
  }
  return aliases;
}

// ------------------------------------------------------------ the functions

interface Parameter {
  readonly name: string;
  readonly typeText: string | null;
}

interface Declaration {
  readonly name: string;
  readonly nameIndex: number;
  readonly line: number;
  readonly parameters: readonly Parameter[];
}

/** ⭐⭐ The parameters of a function, from the `(` of its list. */
function parametersOf(tokens: readonly Token[], text: string, open: number): Parameter[] {
  const close = matchBracket(tokens, open);
  if (close < 0) return [];
  const parameters: Parameter[] = [];
  let depth = 0;
  let segmentStart = open + 1;
  const pushSegment = (from: number, to: number): void => {
    const segment = tokens.slice(from, to);
    if (segment.length === 0) return;
    let name = '';
    let nameIndex = 0;
    let cursor = 0;
    while (cursor < segment.length) {
      const token = segment[cursor]!;
      if (token.type === 'name' && !PARAM_MODIFIERS.has(token.value)) {
        name = token.value;
        nameIndex = from + cursor;
        break;
      }
      cursor += 1;
    }
    if (name === '') return;
    // ⭐⭐ The type: the text after the `:` of the parameter.
    let typeText: string | null = null;
    let typeDepth = 0;
    for (let index = nameIndex + 1; index < to; index += 1) {
      const token = segment[index - from]!;
      if (token.type === 'punct') {
        if ('([{'.includes(token.value)) typeDepth += 1;
        else if (')]}'.includes(token.value)) typeDepth -= 1;
        else if (token.value === ':' && typeDepth === 0) {
          const typeStart = segment[index - from + 1]?.start ?? token.end;
          const typeEnd = segment[to - from - 1]?.end ?? typeStart;
          typeText = text.slice(typeStart, typeEnd).trim();
          break;
        } else if (token.value === '=' && typeDepth === 0) {
          const typeStart = segment[index - from + 1]?.start ?? token.end;
          const typeEnd = segment[index - from - 1]?.end ?? typeStart;
          typeText = text.slice(typeStart, typeEnd).trim();
          break;
        }
      }
    }
    parameters.push({ name, typeText });
  };
  for (let index = open + 1; index < close; index += 1) {
    const token = tokens[index]!;
    if (token.type === 'punct') {
      if ('([{'.includes(token.value)) depth += 1;
      else if (')]}'.includes(token.value)) depth -= 1;
      else if (token.value === ',' && depth === 0) {
        pushSegment(segmentStart, index);
        segmentStart = index + 1;
      }
    }
  }
  pushSegment(segmentStart, close);
  return parameters;
}

/** ⭐⭐⭐ The declarations of the functions of one file. */
export function declarationsOf(text: string, tokens: readonly Token[]): Declaration[] {
  const declarations: Declaration[] = [];
  const taken = new Set<number>();
  const add = (name: string, nameIndex: number, open: number): void => {
    if (taken.has(nameIndex)) return;
    taken.add(nameIndex);
    declarations.push({
      name,
      nameIndex,
      line: tokens[nameIndex]!.line,
      parameters: parametersOf(tokens, text, open),
    });
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name') continue;

    // ⭐ `function name(…)`
    if (token.value === 'function') {
      const name = tokens[index + 1];
      const open = tokens[index + 2];
      if (name !== undefined && name.type === 'name' && open !== undefined && open.value === '(') {
        add(name.value, index + 1, index + 2);
      }
      continue;
    }

    // ⭐ `const name = (…) =>` · `const name = function (…)`
    if (token.value === 'const' || token.value === 'let' || token.value === 'var') {
      const name = tokens[index + 1];
      if (name === undefined || name.type !== 'name') continue;
      let cursor = index + 2;
      if (tokens[cursor]?.value === '=') cursor += 1;
      if (tokens[cursor]?.value === 'async') cursor += 1;
      const head = tokens[cursor];
      if (head !== undefined && head.value === '(') {
        add(name.value, index + 1, cursor);
        continue;
      }
      if (head !== undefined && head.type === 'name' && tokens[cursor + 1]?.value === '=>') {
        // ⭐ `const name = (a: X) => …` is covered above · `const name = a => …`
        declarations.push({
          name: name.value,
          nameIndex: index + 1,
          line: name.line,
          parameters: [{ name: head.value, typeText: null }],
        });
        continue;
      }
      if (head !== undefined && head.value === 'function') {
        const inner = tokens[cursor + 1];
        const open = tokens[cursor + 2];
        if (inner !== undefined && inner.type === 'name' && open !== undefined && open.value === '(') {
          add(inner.value, cursor + 1, cursor + 2);
        }
      }
      continue;
    }

    // ⭐⭐ A private method (`#name(…)`) ⇒ the `#` is part of the name.
    if (token.value.startsWith('#')) {
      const open = tokens[index + 1];
      const previous = tokens[index - 1];
      const isMember = previous !== undefined && previous.value === '.';
      if (open !== undefined && open.value === '(' && !isMember) {
        add(token.value, index, index + 1);
      }
      continue;
    }

    // ⭐⭐ A method of a class (`name(…) {`) ⇒ the `{` after the `)` says it.
    if (!CONTROL_WORDS.has(token.value)) {
      const open = tokens[index + 1];
      const previous = tokens[index - 1];
      const isMember = previous !== undefined && (previous.value === '.' || previous.value === 'new');
      if (open !== undefined && open.value === '(' && !isMember) {
        const close = matchBracket(tokens, index + 1);
        const after = close > 0 ? tokens[close + 1] : undefined;
        if (after !== undefined && after.value === '{') {
          add(token.value, index, index + 1);
        }
      }
    }
  }
  return declarations;
}

// ------------------------------------------------------------ the sites

/** ⭐⭐ Is the name the name of a function of the scope of the role? */
export function isRoleScopeName(name: string): boolean {
  const bare = name.replace(/^#+/, '').toLowerCase();
  return bare.includes('scope') && bare.includes('clause');
}

interface ArgumentReading {
  readonly verdict: ArgumentVerdict;
  readonly value: string | null;
}

/** ⭐⭐⭐ Read the argument that carries the column (a literal, or nothing). */
function readArgument(
  tokens: readonly Token[],
  text: string,
  from: number,
  to: number,
  closedList: readonly string[],
): ArgumentReading {
  if (to - from <= 0) return { verdict: 'unknown', value: null };
  if (to - from === 1) {
    const token = tokens[from]!;
    if (token.type === 'str') return verdictOfLiteral(token.value, closedList);
    if (token.type === 'tmpl') {
      if (token.holes) return { verdict: 'interpolated', value: null };
      return verdictOfLiteral(token.value, closedList);
    }
    if (token.type === 'name') return { verdict: 'variable', value: token.value };
    return { verdict: 'unknown', value: null };
  }
  // ⭐⭐ A cast (`as RoleScopeColumn`) changes NOTHING at the running ⇒
  //   ⇒ the verdict is the verdict of the text that is cast ⇒ ⇒ a
  //   ⇒ variable that is cast is still a variable.
  let depth = 0;
  for (let index = from; index < to; index += 1) {
    const token = tokens[index]!;
    if (token.type === 'punct') {
      if ('([{'.includes(token.value)) depth += 1;
      else if (')]}'.includes(token.value)) depth -= 1;
      continue;
    }
    if (token.type === 'name' && (token.value === 'as' || token.value === 'satisfies') && depth === 0) {
      return readArgument(tokens, text, from, index, closedList);
    }
  }
  // ⭐⭐ A `+` of two texts ⇒ the value is known when both sides are known.
  depth = 0;
  for (let index = from; index < to; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if ('([{'.includes(token.value)) depth += 1;
    else if (')]}'.includes(token.value)) depth -= 1;
    else if (token.value === '+' && depth === 0) {
      const left = readArgument(tokens, text, from, index, closedList);
      const right = readArgument(tokens, text, index + 1, to, closedList);
      if (left.verdict === 'interpolated' || right.verdict === 'interpolated') {
        return { verdict: 'interpolated', value: null };
      }
      if (left.verdict === 'variable' || right.verdict === 'variable') {
        return { verdict: 'variable', value: null };
      }
      if (left.value !== null && right.value !== null) {
        return verdictOfLiteral(left.value + right.value, closedList);
      }
      return { verdict: 'unknown', value: null };
    }
  }
  return { verdict: 'unknown', value: null };
}

/** ⭐⭐ The verdict of a text that is known at the reading of the file. */
function verdictOfLiteral(value: string, closedList: readonly string[]): ArgumentReading {
  if (closedList.includes(value)) return { verdict: 'locked-literal', value };
  return { verdict: 'literal-outside-list', value };
}

/** ⭐⭐⭐ The type of the parameter of the column, and its verdict. */
export function typeVerdictOf(
  parameterType: string | null,
  aliases: ReadonlyMap<string, string[]>,
  closedList: readonly string[],
): { verdict: TypeVerdict; reason: string } {
  if (parameterType === null || parameterType === '') {
    return { verdict: 'open-type', reason: 'the parameter of the column has no type' };
  }
  const name = parameterType.replace(/^\s*readonly\s+/, '').trim();
  const union = aliases.get(name);
  if (union !== undefined) {
    const outside = union.filter((member) => !closedList.includes(member));
    if (outside.length > 0) {
      return {
        verdict: 'open-type',
        reason: `the type '${name}' allows a name that is not in the closed list: ${outside.join(', ')}`,
      };
    }
    return { verdict: 'locked-type', reason: `the type '${name}' is a union of the closed list` };
  }
  if (/RoleScopeColumn/i.test(name)) {
    return { verdict: 'locked-type', reason: `the type '${name}' is the closed list of the tree` };
  }
  return { verdict: 'open-type', reason: `the type '${name}' is not the closed list` };
}

// ------------------------------------------------------------ the scan

export interface ScanOptions {
  /** ⭐⭐ The closed list of the names of the column. */
  readonly closedList: readonly string[];
  /** ⭐⭐ The functions of the scope of the role that the tree holds. */
  readonly functions: ReadonlyMap<string, RoleScopeFunction>;
}

/** ⭐⭐⭐ The sites of one file. */
export function scanText(text: string, file: string, options: ScanOptions): RoleScopeSite[] {
  const tokens = tokenize(text);
  const aliases = typeAliasesOf(text);
  const declarations = declarationsOf(text, tokens);
  const declaredNames = new Set(declarations.map((declaration) => declaration.nameIndex));
  const sites: RoleScopeSite[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name') continue;
    if (CONTROL_WORDS.has(token.value)) continue;
    if (tokens[index + 1]?.value !== '(') continue;
    if (declaredNames.has(index)) continue;

    const known = options.functions.get(token.value);
    if (known === undefined) {
      // ⭐⭐ A call of a name of the scope that the tree does not declare
      //   ⇒ the guard cannot prove it ⇒ it is a defect.
      if (!isRoleScopeName(token.value)) continue;
      sites.push({
        file,
        line: token.line,
        column: token.start - text.lastIndexOf('\n', token.start),
        function: token.value,
        argument: '',
        argumentVerdict: 'unknown',
        typeVerdict: 'open-type',
        parameterType: '',
        reason: `the function '${token.value}' is called but the tree does not declare it`,
        defect: true,
      });
      continue;
    }
    if (known.columnIndex === null) continue;

    const open = index + 1;
    const close = matchBracket(tokens, open);
    if (close < 0) continue;

    // ⭐⭐ The arguments of the call, split on the commas of the first level.
    const bounds: number[] = [];
    let depth = 0;
    for (let position = open + 1; position < close; position += 1) {
      const item = tokens[position]!;
      if (item.type !== 'punct') continue;
      if ('([{'.includes(item.value)) depth += 1;
      else if (')]}'.includes(item.value)) depth -= 1;
      else if (item.value === ',' && depth === 0) bounds.push(position);
    }
    const startsOfArguments: number[] = [open + 1, ...bounds.map((position) => position + 1)];
    const endsOfArguments: number[] = [...bounds, close];
    const argumentIndex = known.columnIndex;
    if (argumentIndex >= startsOfArguments.length) {
      sites.push({
        file,
        line: token.line,
        column: token.start - text.lastIndexOf('\n', token.start),
        function: token.value,
        argument: '',
        argumentVerdict: 'unknown',
        typeVerdict: known.typeVerdict,
        parameterType: known.parameterType ?? '',
        reason: `the call does not carry the column in the place ${argumentIndex + 1}`,
        defect: true,
      });
      continue;
    }
    const from = startsOfArguments[argumentIndex]!;
    const to = endsOfArguments[argumentIndex]!;
    const reading = readArgument(tokens, text, from, to, options.closedList);
    const argumentText = text.slice(tokens[from]?.start ?? 0, tokens[to - 1]?.end ?? 0).trim();
    const defect = reading.verdict !== 'locked-literal' || known.typeVerdict !== 'locked-type';
    const reasons: string[] = [];
    reasons.push(
      reading.verdict === 'locked-literal'
        ? `the column '${reading.value}' is a literal of the closed list`
        : `the column '${argumentText}' is ${reading.verdict}`,
    );
    reasons.push(known.reason);
    sites.push({
      file,
      line: token.line,
      column: token.start - text.lastIndexOf('\n', token.start),
      function: token.value,
      argument: argumentText,
      argumentVerdict: reading.verdict,
      typeVerdict: known.typeVerdict,
      parameterType: known.parameterType ?? '',
      reason: reasons.join(' · '),
      defect,
    });
  }
  return sites;
}

/** ⭐⭐⭐ The functions of the scope of the role that one file declares. */
export function roleScopeFunctionsOf(
  text: string,
  file: string,
  closedList: readonly string[],
): RoleScopeFunction[] {
  const tokens = tokenize(text);
  const aliases = typeAliasesOf(text);
  const declarations = declarationsOf(text, tokens);
  const functions: RoleScopeFunction[] = [];
  for (const declaration of declarations) {
    const typedColumn = declaration.parameters.findIndex((parameter) =>
      parameter.typeText !== null && /RoleScopeColumn/i.test(parameter.typeText),
    );
    const namedColumn = declaration.parameters.findIndex((parameter) => parameter.name === 'column');
    const isRoleScope = isRoleScopeName(declaration.name) || typedColumn >= 0;
    if (!isRoleScope) continue;
    const columnIndex = typedColumn >= 0 ? typedColumn : namedColumn >= 0 ? namedColumn : -1;
    if (columnIndex < 0) {
      functions.push({
        file,
        line: declaration.line,
        name: declaration.name,
        columnIndex: null,
        parameterType: null,
        typeVerdict: 'open-type',
        reason: 'the function builds a clause of the scope and takes no column',
      });
      continue;
    }
    const parameterType = declaration.parameters[columnIndex]!.typeText;
    const verdict = typeVerdictOf(parameterType, aliases, closedList);
    functions.push({
      file,
      line: declaration.line,
      name: declaration.name,
      columnIndex,
      parameterType,
      typeVerdict: verdict.verdict,
      reason: verdict.reason,
    });
  }
  return functions;
}

// ------------------------------------------------------------ the tree

/** ⭐⭐ The files of a folder (the `.ts` files only). */
export function filesOf(directory: string): string[] {
  const found: string[] = [];
  const walk = (current: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = nodePath.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.ts')) found.push(full);
    }
  };
  walk(directory);
  return found.sort();
}

/** ⭐⭐⭐ The closed list of the tree, and the file that holds it. */
export function closedListOf(
  files: readonly string[],
  root: string,
): { list: readonly string[]; file: string | null } {
  const pattern = new RegExp(`${ROLE_SCOPE_LIST_NAME}\\s*(?::[^=]+)?=\\s*\\[([^\\]]*)\\]`);
  for (const file of files) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const match = pattern.exec(text);
    if (match === null) continue;
    const members = (match[1]!.match(/'([^']*)'|"([^"]*)"/g) ?? []).map((member) => member.slice(1, -1));
    if (members.length === 0) continue;
    return { list: members, file: nodePath.relative(root, file).split(nodePath.sep).join('/') };
  }
  return { list: [], file: null };
}

/** ⭐⭐⭐ Scan a root and return the report. */
export function scanRoot(root: string, folders: readonly string[] = SCANNED_FOLDERS): GuardReport {
  const roots: string[] = [];
  for (const name of folders) {
    const full = nodePath.join(root, name);
    try {
      if (fs.statSync(full).isDirectory()) roots.push(full);
    } catch {
      // the folder is not there ⇒ it is not scanned
    }
  }
  if (roots.length === 0) roots.push(root);
  const files: string[] = [];
  for (const folder of roots) files.push(...filesOf(folder));

  const closed = closedListOf(files, root);
  const closedList = closed.list;

  // ⭐⭐⭐ The functions of the tree ⇒ the map that the sites are read with.
  const texts = new Map<string, string>();
  const allFunctions: RoleScopeFunction[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const name = nodePath.relative(root, file).split(nodePath.sep).join('/');
    texts.set(name, text);
    allFunctions.push(...roleScopeFunctionsOf(text, name, closedList));
  }

  // ⭐⭐⭐ One name ⇒ ONE shape. ⭐⭐⭐ When two files declare the same
  //   name with two different shapes ⇒ the guard CANNOT prove which
  //   one is called ⇒ ⇒ every site of that name is a defect.
  const functions = new Map<string, RoleScopeFunction>();
  for (const func of allFunctions) {
    const known = functions.get(func.name);
    if (known === undefined) {
      functions.set(func.name, func);
      continue;
    }
    if (known.columnIndex === func.columnIndex && known.typeVerdict === func.typeVerdict) continue;
    functions.set(func.name, {
      ...known,
      typeVerdict: 'open-type',
      reason: `the declarations of '${func.name}' disagree (${known.file} and ${func.file})`,
    });
  }

  const sites: RoleScopeSite[] = [];
  for (const [name, text] of texts) {
    sites.push(...scanText(text, name, { closedList, functions }));
  }
  sites.sort((left, right) => (left.file === right.file ? left.line - right.line : left.file < right.file ? -1 : 1));

  const byArgumentVerdict: Record<ArgumentVerdict, number> = {
    'locked-literal': 0,
    'literal-outside-list': 0,
    variable: 0,
    interpolated: 0,
    unknown: 0,
  };
  for (const site of sites) byArgumentVerdict[site.argumentVerdict] += 1;

  return {
    root,
    folders: [...folders],
    files: files.length,
    closedList,
    closedListFile: closed.file,
    functions: allFunctions.sort((left, right) =>
      left.file === right.file ? left.line - right.line : left.file < right.file ? -1 : 1,
    ),
    sites,
    defects: sites.filter((site) => site.defect).length,
    byArgumentVerdict,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐ The report as a text that a human reads. */
export function formatReport(report: GuardReport): string {
  const lines: string[] = [];
  lines.push(`role-scope-guard · ${report.files} files · ${report.sites.length} sites · ${report.defects} defects`);
  lines.push(`root: ${report.root}`);
  lines.push(
    report.closedListFile === null
      ? 'closed list: NOT FOUND'
      : `closed list (${report.closedListFile}): ${report.closedList.join(', ')}`,
  );
  lines.push(`sites checked: ${report.sites.length}`);
  lines.push(`defects: ${report.defects}`);
  lines.push(
    `by argument: locked-literal ${report.byArgumentVerdict['locked-literal']} · literal-outside-list ${report.byArgumentVerdict['literal-outside-list']} · variable ${report.byArgumentVerdict.variable} · interpolated ${report.byArgumentVerdict.interpolated} · unknown ${report.byArgumentVerdict.unknown}`,
  );
  for (const site of report.sites) {
    if (!site.defect) continue;
    lines.push('');
    lines.push(`${site.file}:${site.line}:${site.column}  DEFECT  ${site.function}`);
    lines.push(`  the argument: ${site.argument}  (${site.argumentVerdict})`);
    lines.push(`  the type: ${site.parameterType === '' ? '(none)' : site.parameterType}  (${site.typeVerdict})`);
    lines.push(`  ${site.reason}`);
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Run the guard as a command and return the exit code. */
export function runGuard(argv: readonly string[]): number {
  let root = process.cwd();
  let json = false;
  let folders: readonly string[] = SCANNED_FOLDERS;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: role-scope-guard [--json] [--root <dir>] [--folders a,b,c]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('role-scope-guard: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('role-scope-guard: --folders needs a list\n');
        return 2;
      }
      folders = value.split(',').map((name) => name.trim()).filter((name) => name !== '');
      index += 1;
      continue;
    }
    process.stderr.write(`role-scope-guard: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`role-scope-guard: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const report = scanRoot(root, folders);
  if (report.closedList.length === 0) {
    process.stderr.write(`role-scope-guard: the closed list \`${ROLE_SCOPE_LIST_NAME}\` is not in the tree\n`);
    return 2;
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.defects > 0 ? 1 : 0;
}

/** ⭐⭐ The real path of a file (the links are followed ⇒ the paths are equal). */
function realPathOf(file: string): string {
  try {
    return fs.realpathSync(file);
  } catch {
    return file;
  }
}

/** ⭐⭐ Is this file the one that the command runs? */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return realPathOf(import.meta.filename) === realPathOf(entry);
}

if (isEntryPoint()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
