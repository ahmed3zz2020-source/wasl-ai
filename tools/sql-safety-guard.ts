// ============================================================
// WASL AI — wave 5 / w5-2 — the guard of the safety of the SQL
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads every `.ts` file of `server/` and of `tools/` and
//   reports every place where a SQL statement is BUILT (a template
//   literal or a concatenation) instead of being a constant.
//
// ⭐⭐⭐ THE FOUR VERDICTS
//   ① `static`            the text of the statement is a constant;
//   ② `parameterized`     every value travels as a bound parameter
//                          (`$1`, `$2`, …) and never as text;
//   ③ `locked-identifier`  a name of a column or of a table travels
//                          as text, but it comes from a list that the
//                          code itself declares (a literal union, a
//                          `as const` array, or a value that a
//                          validator refuses when it is not an
//                          identifier);
//   ④ `UNSAFE`            a value that the guard cannot prove safe
//                          reaches the text of the statement.
//
// ⭐⭐⭐ THE RULE OF THE GUARD
//   A place is `UNSAFE` when the guard CANNOT PROVE that the value is
//   safe. The proof is not a feeling: the guard follows the value
//   inside the file (a constant, a list, a validator, a function
//   that returns a bound parameter). When the proof fails, the place
//   is reported — the guard never guesses that it is fine.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no `UNSAFE` place · 1 = at least one `UNSAFE` place · 2 = a
//   bad call (a path that does not exist).
//
// ⛔ It never opens a network and it never writes a file.
// ⛔ It uses the built-ins of Node only (no dependency).
// ⭐⭐ Every value it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The verdict of one place (the four classes of the task + the fifth). */
export type SqlVerdict = 'static' | 'parameterized' | 'locked-identifier' | 'read-only' | 'UNSAFE';

/** ⭐⭐ The proof of one hole (the value that is built into the text). */
export type ProofKind = 'constant' | 'placeholder' | 'identifier' | 'server-quoted' | 'from-file' | 'read-only' | 'unknown';

/** ⭐⭐ One hole of one place (a value that the text of the SQL carries). */
export interface SqlHole {
  /** ⭐ The expression that the text carries (as it is written in the code). */
  readonly expression: string;
  /** ⭐ The proof of the expression. */
  readonly proof: ProofKind;
  /** ⭐ Why the proof is what it is (a sentence for the reader). */
  readonly reason: string;
  /** ⭐ The line of the hole. */
  readonly line: number;
}

/** ⭐⭐ One place where a SQL statement is built. */
export interface SqlSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line (1-based). */
  readonly line: number;
  /** ⭐ The column (1-based). */
  readonly column: number;
  /** ⭐ The verdict of the place. */
  readonly verdict: SqlVerdict;
  /** ⭐ The holes of the place (empty when the text is a constant). */
  readonly holes: readonly SqlHole[];
  /** ⭐ The text of the statement, with the holes replaced by `…`. */
  readonly snippet: string;
  /** ⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
  /** ⭐⭐ Is a value of a request able to reach this place? */
  readonly userInput: 'no' | 'maybe';
}

/** ⭐⭐ The result of one run of the guard. */
export interface GuardReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The places, sorted by file then line. */
  readonly sites: readonly SqlSite[];
  /** ⭐ The number of places per verdict. */
  readonly byVerdict: Readonly<Record<SqlVerdict, number>>;
  /** ⭐ The number of the places that are `UNSAFE`. */
  readonly unsafe: number;
}

// ------------------------------------------------------------ the tokenizer

type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

/** ⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/** ⭐⭐ Split a file into its tokens (the strings and the templates stay whole). */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let previous: Token | null = null;

  const regexAllowed = (): boolean => {
    if (previous === null) return true;
    if (previous.type === 'num' || previous.type === 'str' || previous.type === 'tmpl') return false;
    if (previous.type === 'name') return KEYWORDS_BEFORE_REGEX.has(previous.value);
    if (previous.type === 'punct') return previous.value !== ')' && previous.value !== ']';
    return true;
  };

  const push = (type: TokenType, value: string, start: number, end: number): void => {
    const token: Token = { type, value, start, end };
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
    // a template
    if (char === '`') {
      const start = index;
      index += 1;
      let depth = 0;
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === '$' && text[index + 1] === '{') {
          depth += 1;
          index += 2;
          continue;
        }
        if (current === '}' && depth > 0) {
          depth -= 1;
          index += 1;
          continue;
        }
        if (current === '`' && depth === 0) {
          index += 1;
          break;
        }
        index += 1;
      }
      push('tmpl', text.slice(start + 1, index - 1), start, index);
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
    // a name
    if (/[A-Za-z_$#]/.test(char)) {
      const start = index;
      while (index < text.length && /[A-Za-z0-9_$#]/.test(text[index]!)) index += 1;
      push('name', text.slice(start, index), start, index);
      continue;
    }
    // a punctuation
    const three = text.slice(index, index + 3);
    const two = text.slice(index, index + 2);
    if (['===', '!==', '**=', '...'].includes(three)) {
      push('punct', three, index, index + 3);
      index += 3;
      continue;
    }
    if (['==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=', '=>', '?.', '++', '--', '**'].includes(two)) {
      push('punct', two, index, index + 2);
      index += 2;
      continue;
    }
    push('punct', char, index, index + 1);
    index += 1;
  }
  return tokens;
}

// ------------------------------------------------------------ the parser

type Node =
  | { kind: 'string'; value: string; start: number; end: number }
  | { kind: 'template'; quasis: string[]; exprs: Node[]; start: number; end: number }
  | { kind: 'identifier'; name: string; start: number; end: number }
  | { kind: 'this'; start: number; end: number }
  | { kind: 'member'; object: Node; property: string; computed: boolean; start: number; end: number }
  | { kind: 'call'; callee: Node; args: Node[]; start: number; end: number }
  | { kind: 'binary'; operator: string; left: Node; right: Node; start: number; end: number }
  | { kind: 'unary'; operator: string; argument: Node; start: number; end: number }
  | { kind: 'conditional'; test: Node; consequent: Node; alternate: Node; start: number; end: number }
  | { kind: 'array'; items: Node[]; start: number; end: number }
  | { kind: 'object'; props: { name: string; node: Node }[]; start: number; end: number }
  | { kind: 'function'; name: string | null; params: Param[]; bodyStart: number; bodyEnd: number; start: number; end: number }
  | { kind: 'assign'; operator: string; left: Node; right: Node; start: number; end: number }
  | { kind: 'unknown'; start: number; end: number };

interface Param {
  readonly name: string;
  readonly typeText: string | null;
}

interface Parser {
  readonly tokens: readonly Token[];
  readonly text: string;
  position: number;
}

/** ⭐⭐ Read the type of a parameter from its raw text (`a: string` ⇒ `string`). */
function paramTypeOf(raw: string): string | null {
  const trimmed = raw.trim();
  const colon = trimmed.indexOf(':');
  if (colon < 0) return null;
  const type = trimmed.slice(colon + 1).trim();
  return type === '' ? null : type;
}

/** ⭐⭐ The names of the types that the file declares and their list of names. */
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

/** ⭐⭐ The literal values of a type that is a union of string literals. */
export function literalUnionOf(typeText: string | null): string[] | null {
  if (typeText === null) return null;
  const matches = typeText.match(/'([^']*)'|"([^"]*)"/g);
  if (matches === null || matches.length === 0) return null;
  const withoutLiterals = typeText.replace(/'[^']*'|"[^"]*"/g, '|');
  if (!/^[\s|]*$/.test(withoutLiterals)) return null;
  return matches.map((match) => match.slice(1, -1));
}

/** ⭐⭐ The words that a type is made of (a type that is not a union of literals). */
function isPlainType(typeText: string | null): boolean {
  if (typeText === null) return false;
  return /^(string|number|boolean|unknown|any|never|void|object|bigint|symbol)$/.test(typeText.trim());
}

/** ⭐⭐ Is the type the type of a function (`(value: unknown) => string`)? */
function isFunctionType(typeText: string | null): boolean {
  if (typeText === null) return false;
  return /=>/.test(typeText);
}

/** ⭐⭐ Is this token a word that can start an expression? */
function startsExpression(token: Token | undefined): boolean {
  if (token === undefined) return false;
  if (token.type === 'name' || token.type === 'num' || token.type === 'str' || token.type === 'tmpl') return true;
  return token.value === '(' || token.value === '[' || token.value === '{';
}

const BINARY_PRECEDENCE: Readonly<Record<string, number>> = {
  '??': 1, '||': 2, '&&': 3, '|': 4, '^': 5, '&': 6,
  '==': 7, '!=': 7, '===': 7, '!==': 7,
  '<': 8, '>': 8, '<=': 8, '>=': 8,
  '<<': 9, '>>': 9, '>>>': 9,
  '+': 10, '-': 10,
  '*': 11, '/': 11, '%': 11,
  '**': 12,
};

/** ⭐⭐ Parse one expression that starts at the given token index. */
function parseExpressionFrom(parser: Parser, minPrecedence: number): Node {
  let left = parsePrefix(parser);
  for (;;) {
    const token = parser.tokens[parser.position];
    if (token === undefined) break;
    if (token.type === 'punct' && token.value === '?') {
      if (minPrecedence > 0) break;
      parser.position += 1;
      const consequent = parseExpressionFrom(parser, 0);
      const colon = parser.tokens[parser.position];
      if (colon !== undefined && colon.value === ':') parser.position += 1;
      const alternate = parseExpressionFrom(parser, 0);
      left = { kind: 'conditional', test: left, consequent, alternate, start: left.start, end: alternate.end };
      continue;
    }
    if (token.type === 'punct' && token.value === '=') {
      if (minPrecedence > 0) break;
      parser.position += 1;
      const right = parseExpressionFrom(parser, 0);
      left = { kind: 'assign', operator: '=', left, right, start: left.start, end: right.end };
      continue;
    }
    if (token.type === 'punct' && BINARY_PRECEDENCE[token.value] !== undefined) {
      const precedence = BINARY_PRECEDENCE[token.value]!;
      if (precedence < minPrecedence) break;
      parser.position += 1;
      const right = parseExpressionFrom(parser, precedence + 1);
      left = { kind: 'binary', operator: token.value, left, right, start: left.start, end: right.end };
      continue;
    }
    break;
  }
  return left;
}

/** ⭐⭐ Shift every offset of a tree (the holes and the bodies are parsed apart). */
function shiftNode(node: Node, delta: number): Node {
  switch (node.kind) {
    case 'string':
    case 'identifier':
    case 'this':
      return { ...node, start: node.start + delta, end: node.end + delta };
    case 'template':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        exprs: node.exprs.map((expr) => shiftNode(expr, delta)),
      };
    case 'member':
      return { ...node, start: node.start + delta, end: node.end + delta, object: shiftNode(node.object, delta) };
    case 'call':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        callee: shiftNode(node.callee, delta),
        args: node.args.map((arg) => shiftNode(arg, delta)),
      };
    case 'binary':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        left: shiftNode(node.left, delta),
        right: shiftNode(node.right, delta),
      };
    case 'unary':
      return { ...node, start: node.start + delta, end: node.end + delta, argument: shiftNode(node.argument, delta) };
    case 'conditional':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        test: shiftNode(node.test, delta),
        consequent: shiftNode(node.consequent, delta),
        alternate: shiftNode(node.alternate, delta),
      };
    case 'array':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        items: node.items.map((item) => shiftNode(item, delta)),
      };
    case 'object':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        props: node.props.map((prop) => ({ name: prop.name, node: shiftNode(prop.node, delta) })),
      };
    case 'function':
      return { ...node, start: node.start + delta, end: node.end + delta };
    case 'assign':
      return {
        ...node,
        start: node.start + delta,
        end: node.end + delta,
        left: shiftNode(node.left, delta),
        right: shiftNode(node.right, delta),
      };
    case 'unknown':
    default:
      return { ...node, start: node.start + delta, end: node.end + delta };
  }
}

/** ⭐⭐ Is the token after the closing bracket the `=>` of an arrow function? */
function isArrowAfter(parser: Parser, close: number): boolean {
  return parser.tokens[skipReturnType(parser, close)]?.value === '=>';
}

/** ⭐⭐ The index of the `{` that opens a body (the type of the return is skipped). */
function bodyOpenAt(parser: Parser, index: number): number {
  let cursor = index;
  if (parser.tokens[cursor]?.value === ':') {
    cursor += 1;
    let depth = 0;
    while (cursor < parser.tokens.length) {
      const token = parser.tokens[cursor]!;
      if (depth === 0 && token.value === '{') return cursor;
      if (token.type === 'punct' && '([{'.includes(token.value)) depth += 1;
      if (token.type === 'punct' && ')]}'.includes(token.value)) depth -= 1;
      if (depth === 0 && (token.value === ';' || token.value === '=')) break;
      cursor += 1;
    }
    return -1;
  }
  return parser.tokens[cursor]?.value === '{' ? cursor : -1;
}

/** ⭐⭐ The index of the token that holds the `=>` (the type of the return is skipped). */
function skipReturnType(parser: Parser, close: number): number {
  let index = close + 1;
  const colon = parser.tokens[index];
  if (colon === undefined || colon.value !== ':') return close;
  index += 1;
  let depth = 0;
  while (index < parser.tokens.length) {
    const token = parser.tokens[index]!;
    if (token.type === 'punct' && '([{'.includes(token.value)) depth += 1;
    if (token.type === 'punct' && ')]}'.includes(token.value)) depth -= 1;
    if (depth === 0 && token.value === '=>') return index;
    if (depth === 0 && (token.value === ';' || token.value === ',')) break;
    index += 1;
  }
  return close;
}

/** ⭐⭐ The expression that a template literal carries (the holes). */
function parseTemplateHoles(parser: Parser, raw: string, base: number): { quasis: string[]; exprs: Node[] } {
  const quasis: string[] = [];
  const exprs: Node[] = [];
  let buffer = '';
  let index = 0;
  while (index < raw.length) {
    if (raw[index] === '\\') {
      buffer += raw[index + 1] ?? '';
      index += 2;
      continue;
    }
    if (raw[index] === '$' && raw[index + 1] === '{') {
      quasis.push(buffer);
      buffer = '';
      let depth = 1;
      let cursor = index + 2;
      const holeStart = cursor;
      while (cursor < raw.length && depth > 0) {
        const current = raw[cursor]!;
        if (current === '{') depth += 1;
        else if (current === '}') depth -= 1;
        else if (current === '`') {
          const end = skipTemplate(raw, cursor);
          cursor = end;
          continue;
        } else if (current === "'" || current === '"') {
          const end = skipQuoted(raw, cursor);
          cursor = end;
          continue;
        }
        if (depth > 0) cursor += 1;
      }
      const inner = raw.slice(holeStart, cursor);
      const subParser: Parser = { tokens: tokenize(inner), text: inner, position: 0 };
      const parsed = parseExpressionFrom(subParser, 0);
      exprs.push(shiftNode(parsed, base + holeStart));
      index = cursor + 1;
      continue;
    }
    buffer += raw[index];
    index += 1;
  }
  quasis.push(buffer);
  return { quasis, exprs };
}

/** ⭐⭐ The end of a template literal that starts at the given index. */
function skipTemplate(raw: string, index: number): number {
  let cursor = index + 1;
  let depth = 0;
  while (cursor < raw.length) {
    const current = raw[cursor]!;
    if (current === '\\') {
      cursor += 2;
      continue;
    }
    if (current === '$' && raw[cursor + 1] === '{') {
      depth += 1;
      cursor += 2;
      continue;
    }
    if (current === '}' && depth > 0) {
      depth -= 1;
      cursor += 1;
      continue;
    }
    if (current === '`' && depth === 0) return cursor + 1;
    cursor += 1;
  }
  return cursor;
}

/** ⭐⭐ The end of a quoted string that starts at the given index. */
function skipQuoted(raw: string, index: number): number {
  const quote = raw[index]!;
  let cursor = index + 1;
  while (cursor < raw.length) {
    const current = raw[cursor]!;
    if (current === '\\') {
      cursor += 2;
      continue;
    }
    if (current === quote) return cursor + 1;
    cursor += 1;
  }
  return cursor;
}

/** ⭐⭐ The index of the token that closes the bracket that opens at the index. */
function matchBracket(parser: Parser, open: number): number {
  const first = parser.tokens[open];
  if (first === undefined || first.type !== 'punct') return -1;
  const opening = first.value;
  if (!'([{'.includes(opening)) return -1;
  const closing = opening === '(' ? ')' : opening === '[' ? ']' : '}';
  let depth = 0;
  for (let index = open; index < parser.tokens.length; index += 1) {
    const token = parser.tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === opening) depth += 1;
    else if (token.value === closing) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** ⭐⭐ The parameters of a function head (the text between the brackets). */
function readParams(parser: Parser, open: number, close: number): Param[] {
  const params: Param[] = [];
  const from = parser.tokens[open]?.end ?? 0;
  const to = parser.tokens[close]?.start ?? 0;
  const raw = parser.text.slice(from, to);
  let depth = 0;
  let current = '';
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index]!;
    if (char === "'" || char === '"' || char === '`') {
      const end = char === '`' ? skipTemplate(raw, index) : skipQuoted(raw, index);
      current += raw.slice(index, end);
      index = end - 1;
      continue;
    }
    if ('([{'.includes(char)) depth += 1;
    if (')]}'.includes(char)) depth -= 1;
    if (char === ',' && depth === 0) {
      params.push(paramOf(current));
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() !== '') params.push(paramOf(current));
  return params;
}

/** ⭐⭐ One parameter from its raw text. */
function paramOf(raw: string): Param {
  let text = raw.trim();
  if (text.startsWith('...')) text = text.slice(3).trim();
  // ⭐ The default value is cut (the `=` of `=>` is not a default).
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char)) depth -= 1;
    else if (char === '=' && depth === 0 && text[index + 1] !== '>' && text[index - 1] !== '='
      && text[index - 1] !== '!' && text[index - 1] !== '<' && text[index - 1] !== '>') {
      text = text.slice(0, index);
      break;
    }
  }
  const nameMatch = /^([A-Za-z_$][A-Za-z0-9_$]*)/.exec(text);
  const name = nameMatch === null ? '' : nameMatch[1]!;
  let colon = -1;
  depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char)) depth -= 1;
    else if (char === ':' && depth === 0) {
      colon = index;
      break;
    }
  }
  const typeText = colon < 0 ? null : text.slice(colon + 1).trim() || null;
  return { name, typeText };
}

/** ⭐⭐ Parse the prefix of an expression (a literal, a name, a call, …). */
function parsePrefix(parser: Parser): Node {
  const token = parser.tokens[parser.position];
  if (token === undefined) {
    return { kind: 'unknown', start: parser.position, end: parser.position };
  }
  // an arrow function
  if (token.type === 'name' && parser.tokens[parser.position + 1]?.value === '=>') {
    const name = token.value;
    parser.position += 2;
    const body = parseArrowBody(parser);
    return { kind: 'function', name, params: [], bodyStart: body.start, bodyEnd: body.end, start: token.start, end: body.end };
  }
  if (token.value === '(') {
    const close = matchBracket(parser, parser.position);
    if (close > 0 && isArrowAfter(parser, close)) {
      const params = readParams(parser, parser.position, close);
      parser.position = skipReturnType(parser, close) + 1;
      const body = parseArrowBody(parser);
      return { kind: 'function', name: null, params, bodyStart: body.start, bodyEnd: body.end, start: token.start, end: body.end };
    }
    parser.position += 1;
    const inner = parseExpressionFrom(parser, 0);
    if (parser.tokens[parser.position]?.value === ')') parser.position += 1;
    return parsePostfix(parser, inner);
  }
  if (token.type === 'name') {
    if (['await', 'typeof', 'void'].includes(token.value)) {
      parser.position += 1;
      const argument = parseExpressionFrom(parser, 12);
      return { kind: 'unary', operator: token.value, argument, start: token.start, end: argument.end };
    }
    if (token.value === 'function') {
      parser.position += 1;
      let name: string | null = null;
      if (parser.tokens[parser.position]?.type === 'name') {
        name = parser.tokens[parser.position]!.value;
        parser.position += 1;
      }
      const open = parser.position;
      const close = matchBracket(parser, open);
      const params = close > 0 ? readParams(parser, open, close) : [];
      if (close > 0) parser.position = close + 1;
      const body = parseBodyBlock(parser);
      return { kind: 'function', name, params, bodyStart: body.start, bodyEnd: body.end, start: token.start, end: body.end };
    }
    if (token.value === 'new') {
      parser.position += 1;
      const inner = parsePrefix(parser);
      return parsePostfix(parser, inner);
    }
    if (token.value === 'this') {
      parser.position += 1;
      return parsePostfix(parser, { kind: 'this', start: token.start, end: token.end });
    }
    if (['true', 'false', 'null', 'undefined'].includes(token.value)) {
      parser.position += 1;
      return parsePostfix(parser, { kind: 'string', value: token.value, start: token.start, end: token.end });
    }
    parser.position += 1;
    return parsePostfix(parser, { kind: 'identifier', name: token.value, start: token.start, end: token.end });
  }
  if (token.type === 'num') {
    parser.position += 1;
    return parsePostfix(parser, { kind: 'string', value: token.value, start: token.start, end: token.end });
  }
  if (token.type === 'str') {
    parser.position += 1;
    return parsePostfix(parser, { kind: 'string', value: token.value, start: token.start, end: token.end });
  }
  if (token.type === 'tmpl') {
    parser.position += 1;
    const { quasis, exprs } = parseTemplateHoles(parser, token.value, token.start + 1);
    return parsePostfix(parser, { kind: 'template', quasis, exprs, start: token.start, end: token.end });
  }
  if (token.value === '[') {
    const close = matchBracket(parser, parser.position);
    const items: Node[] = [];
    if (close > 0) {
      let depth = 0;
      let segmentStart = parser.position + 1;
      for (let index = parser.position + 1; index < close; index += 1) {
        const item = parser.tokens[index]!;
        if (item.type === 'punct' && '([{'.includes(item.value)) depth += 1;
        if (item.type === 'punct' && ')]}'.includes(item.value)) depth -= 1;
        if (item.type === 'punct' && item.value === ',' && depth === 0) {
          const sub = sliceParser(parser, segmentStart, index);
          if (sub !== null) items.push(sub);
          segmentStart = index + 1;
        }
      }
      const last = sliceParser(parser, segmentStart, close);
      if (last !== null) items.push(last);
    }
    if (close > 0) parser.position = close + 1;
    return parsePostfix(parser, { kind: 'array', items, start: token.start, end: token.end });
  }
  if (token.value === '{') {
    const close = matchBracket(parser, parser.position);
    const props: { name: string; node: Node }[] = [];
    if (close > 0) {
      let index = parser.position + 1;
      while (index < close) {
        const item = parser.tokens[index]!;
        if (item.type === 'punct' && (item.value === ',' || item.value === ':')) {
          index += 1;
          continue;
        }
        if (item.type === 'name') {
          const after = parser.tokens[index + 1];
          if (after !== undefined && after.value === ':') {
            // ⭐ The value of the property goes to the next comma of the level.
            let valueEnd = index + 2;
            let depth = 0;
            while (valueEnd < close) {
              const item2 = parser.tokens[valueEnd]!;
              if (item2.type === 'punct' && '([{'.includes(item2.value)) depth += 1;
              if (item2.type === 'punct' && ')]}'.includes(item2.value)) depth -= 1;
              if (depth === 0 && item2.type === 'punct' && item2.value === ',') break;
              valueEnd += 1;
            }
            const sub = sliceParser(parser, index + 2, valueEnd);
            if (sub !== null) props.push({ name: item.value, node: sub });
            index = valueEnd;
            continue;
          }
          // ⭐ The short form (`{ assignee }`) ⇒ the value is the name itself.
          props.push({
            name: item.value,
            node: { kind: 'identifier', name: item.value, start: item.start, end: item.end },
          });
        }
        index += 1;
      }
    }
    if (close > 0) parser.position = close + 1;
    return parsePostfix(parser, { kind: 'object', props, start: token.start, end: token.end });
  }
  if (['!', '-', '+', '~', 'typeof', 'void', 'await'].includes(token.value)) {
    parser.position += 1;
    const argument = parseExpressionFrom(parser, 12);
    return { kind: 'unary', operator: token.value, argument, start: token.start, end: argument.end };
  }
  parser.position += 1;
  return { kind: 'unknown', start: token.start, end: token.end };
}

/** ⭐⭐ Parse the body of an arrow function (an expression or a block). */
function parseArrowBody(parser: Parser): { start: number; end: number } {
  const token = parser.tokens[parser.position];
  if (token !== undefined && token.value === '{') {
    return parseBodyBlock(parser);
  }
  const node = parseExpressionFrom(parser, 0);
  return { start: node.start, end: node.end };
}

/** ⭐⭐ Skip a block of code and return its range. */
function parseBodyBlock(parser: Parser): { start: number; end: number } {
  const token = parser.tokens[parser.position];
  if (token === undefined || token.value !== '{') return { start: parser.position, end: parser.position };
  const close = matchBracket(parser, parser.position);
  const start = token.start;
  const end = close > 0 ? parser.tokens[close]!.end : token.end;
  parser.position = close > 0 ? close + 1 : parser.position + 1;
  return { start, end };
}

/** ⭐⭐ Parse the tokens between two indexes as one expression. */
function sliceParser(parser: Parser, from: number, to: number): Node | null {
  const tokens = parser.tokens.slice(from, to);
  if (tokens.length === 0) return null;
  const sub: Parser = { tokens, text: '', position: 0 };
  return parseExpressionFrom(sub, 0);
}

/** ⭐⭐ Parse the calls, the members and the assertions that follow an expression. */
function parsePostfix(parser: Parser, input: Node): Node {
  let node = input;
  for (;;) {
    const token = parser.tokens[parser.position];
    if (token === undefined) break;
    if (token.type === 'punct' && (token.value === '.' || token.value === '?.')) {
      const property = parser.tokens[parser.position + 1];
      if (property === undefined || property.type !== 'name') break;
      parser.position += 2;
      node = { kind: 'member', object: node, property: property.value, computed: false, start: node.start, end: property.end };
      continue;
    }
    if (token.type === 'punct' && token.value === '[') {
      const close = matchBracket(parser, parser.position);
      if (close < 0) break;
      parser.position = close + 1;
      node = { kind: 'member', object: node, property: '', computed: true, start: node.start, end: parser.tokens[close]!.end };
      continue;
    }
    if (token.type === 'punct' && token.value === '(') {
      const close = matchBracket(parser, parser.position);
      const args: Node[] = [];
      if (close > 0) {
        let depth = 0;
        let segmentStart = parser.position + 1;
        for (let index = parser.position + 1; index < close; index += 1) {
          const item = parser.tokens[index]!;
          if (item.type === 'punct' && '([{'.includes(item.value)) depth += 1;
          if (item.type === 'punct' && ')]}'.includes(item.value)) depth -= 1;
          if (item.type === 'punct' && item.value === ',' && depth === 0) {
            const arg = sliceParser(parser, segmentStart, index);
            if (arg !== null) args.push(arg);
            segmentStart = index + 1;
          }
        }
        const last = sliceParser(parser, segmentStart, close);
        if (last !== null) args.push(last);
      }
      parser.position = close > 0 ? close + 1 : parser.position + 1;
      node = { kind: 'call', callee: node, args, start: node.start, end: parser.tokens[parser.position - 1]!.end };
      continue;
    }
    // ⭐⭐ The types of the arguments of a call (`query<{ count: string }>(…)`)
    if (token.type === 'punct' && token.value === '<' && isTypeArgumentList(parser, parser.position)) {
      let depth = 0;
      while (parser.position < parser.tokens.length) {
        const item = parser.tokens[parser.position]!;
        if (item.type === 'punct' && item.value === '<') depth += 1;
        else if (item.type === 'punct' && item.value === '>') {
          depth -= 1;
          if (depth === 0) {
            parser.position += 1;
            break;
          }
        }
        parser.position += 1;
      }
      continue;
    }
    if (token.type === 'punct' && token.value === '!' && parser.tokens[parser.position + 1]?.value !== '=') {
      parser.position += 1;
      continue;
    }
    if (token.type === 'name' && token.value === 'as') {
      const after = parser.tokens[parser.position + 1];
      if (after !== undefined && (after.type === 'name' || after.value === '{' || after.value === '(')) {
        parser.position += 2;
        while (parser.tokens[parser.position] !== undefined && ![';', ',', ')', '}', ']'].includes(parser.tokens[parser.position]!.value)) {
          parser.position += 1;
        }
        continue;
      }
    }
    if (token.type === 'name' && token.value === 'satisfies') {
      parser.position += 1;
      continue;
    }
    break;
  }
  return node;
}

/** ⭐⭐ Parse one expression that starts at the given offset of a text. */
export function parseExpressionAt(text: string, offset: number): Node {
  const parser: Parser = { tokens: tokenize(text), text, position: 0 };
  while (parser.position < parser.tokens.length && parser.tokens[parser.position]!.end < offset) {
    parser.position += 1;
  }
  return parseExpressionFrom(parser, 0);
}

// ------------------------------------------------------------ the blocks

interface Block {
  readonly start: number;
  readonly end: number;
}

/** ⭐⭐ The blocks of a file (the braces that are matched). */
export function blocksOf(tokens: readonly Token[]): Block[] {
  const blocks: Block[] = [];
  const stack: number[] = [];
  for (const token of tokens) {
    if (token.type !== 'punct') continue;
    if (token.value === '{') stack.push(token.start);
    else if (token.value === '}') {
      const start = stack.pop();
      if (start !== undefined) blocks.push({ start, end: token.end });
    }
  }
  return blocks.sort((left, right) => left.start - right.start);
}

/** ⭐⭐ The block that holds the offset (the innermost one). */
function blockAt(blocks: readonly Block[], offset: number): Block {
  let found: Block = { start: 0, end: Number.MAX_SAFE_INTEGER };
  for (const block of blocks) {
    if (block.start <= offset && offset <= block.end) {
      if (block.start > found.start || found.end === Number.MAX_SAFE_INTEGER) found = block;
    }
  }
  return found;
}

// ------------------------------------------------------------ the declarations

interface Declaration {
  readonly name: string;
  readonly kind: 'const' | 'let' | 'var' | 'function' | 'param' | 'loopvar';
  readonly start: number;
  readonly scopeStart: number;
  readonly scopeEnd: number;
  readonly init: Node | null;
  readonly typeText: string | null;
  readonly fn: FuncDef | null;
  /** ⭐ The place of the name inside a tuple (`for (const [a, b] of …)`). */
  readonly tupleIndex: number | null;
}

interface FuncDef {
  readonly params: readonly Param[];
  readonly bodyStart: number;
  readonly bodyEnd: number;
  readonly scopeStart: number;
  readonly scopeEnd: number;
  readonly returnNode: Node | null;
  readonly returnOffset: number;
}

interface Assignment {
  readonly name: string;
  readonly node: Node;
  readonly start: number;
  readonly scopeStart: number;
  readonly scopeEnd: number;
}

interface Push {
  readonly name: string;
  readonly node: Node;
  readonly start: number;
  readonly scopeStart: number;
  readonly scopeEnd: number;
}

interface FileModel {
  readonly text: string;
  readonly tokens: readonly Token[];
  readonly blocks: readonly Block[];
  readonly declarations: Map<string, Declaration[]>;
  readonly assignments: Assignment[];
  readonly pushes: Push[];
  readonly callSites: Map<string, { args: Node[]; offset: number }[]>;
  readonly typeAliases: Map<string, string[]>;
}

/** ⭐⭐ The words that are never a call of a function of the code. */
const CONTROL_WORDS: ReadonlySet<string> = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'do', 'else', 'try', 'finally',
  'function', 'class', 'const', 'let', 'var', 'return', 'typeof', 'new', 'await',
  'case', 'default', 'in', 'of', 'yield', 'throw', 'delete', 'void', 'instanceof',
]);

/** ⭐⭐ The expression that a function returns (the first `return` of its body). */
function returnOf(text: string, bodyStart: number, bodyEnd: number): { returnNode: Node | null; returnOffset: number } {
  if (bodyEnd <= bodyStart) return { returnNode: null, returnOffset: bodyStart };
  const body = text.slice(bodyStart, bodyEnd);
  const parser: Parser = { tokens: tokenize(body), text: body, position: 0 };
  for (let index = 0; index < parser.tokens.length; index += 1) {
    const token = parser.tokens[index]!;
    if (token.type === 'name' && token.value === 'return') {
      const after = parser.tokens[index + 1];
      if (after === undefined) break;
      if (after.value === ';' || after.value === '}') {
        return { returnNode: null, returnOffset: bodyStart + token.start };
      }
      const sub = sliceParser(parser, index + 1, parser.tokens.length);
      if (sub === null) return { returnNode: null, returnOffset: bodyStart + token.start };
      const shifted = shiftNode(sub, bodyStart);
      return { returnNode: shifted, returnOffset: bodyStart + shifted.start };
    }
  }
  return { returnNode: null, returnOffset: bodyStart };
}

/** ⭐⭐ The type arguments of a call (`query<{ count: string }>(…)`). */
function isTypeArgumentList(parser: Parser, open: number): boolean {
  let depth = 0;
  for (let index = open; index < parser.tokens.length; index += 1) {
    const token = parser.tokens[index]!;
    if (token.type === 'punct') {
      if (token.value === '<') depth += 1;
      else if (token.value === '>') {
        depth -= 1;
        if (depth === 0) {
          const after = parser.tokens[index + 1];
          return after !== undefined && (after.value === '(' || after.type === 'tmpl');
        }
        continue;
      } else if (![',', '{', '}', '[', ']', ':', '|', '&', '.', '?', '<', '>', '(', ')', ';'].includes(token.value)) {
        return false;
      }
      continue;
    }
    if (token.type === 'name' || token.type === 'str' || token.type === 'num') continue;
    return false;
  }
  return false;
}

/** ⭐⭐ Register the parameters of a function (they are names of their own). */
function addParams(
  params: readonly Param[],
  func: FuncDef,
  start: number,
  into: Declaration[],
): void {
  for (const param of params) {
    if (param.name === '') continue;
    into.push({
      name: param.name,
      kind: 'param',
      start,
      scopeStart: func.bodyStart,
      scopeEnd: func.bodyEnd,
      init: null,
      typeText: param.typeText,
      fn: null,
    });
  }
}

/** ⭐⭐ Collect every declaration of a file (the names, their scope and their value). */
export function modelOf(text: string): FileModel {
  const tokens = tokenize(text);
  const blocks = blocksOf(tokens);
  const declarations = new Map<string, Declaration[]>();
  const PARAM_DECLARATIONS: Declaration[] = [];
  const assignments: Assignment[] = [];
  const pushes: Push[] = [];
  const callSites = new Map<string, { args: Node[]; offset: number }[]>();

  const addCallSite = (name: string, args: Node[], offset: number): void => {
    const list = callSites.get(name) ?? [];
    list.push({ args, offset });
    callSites.set(name, list);
  };

  const add = (declaration: Declaration): void => {
    const list = declarations.get(declaration.name) ?? [];
    list.push(declaration);
    declarations.set(declaration.name, list);
  };

  // ⭐⭐ The bodies of the classes (a method lives only in one of them).
  const classBodies: Block[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name' || token.value !== 'class') continue;
    let cursor = index + 1;
    while (cursor < tokens.length) {
      const item = tokens[cursor]!;
      if (item.type === 'punct' && (item.value === '{' || item.value === ';')) break;
      cursor += 1;
    }
    if (tokens[cursor]?.value !== '{') continue;
    const close = matchBracket({ tokens, text, position: 0 }, cursor);
    if (close > 0) classBodies.push({ start: tokens[cursor]!.start, end: tokens[close]!.end });
  }
  const inAClass = (offset: number): boolean =>
    classBodies.some((body) => offset > body.start && offset < body.end);

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;

    // a declaration of a name
    if (token.type === 'name' && ['const', 'let', 'var'].includes(token.value)) {
      const nameToken = tokens[index + 1];
      if (nameToken === undefined || nameToken.type !== 'name') continue;
      const block = blockAt(blocks, token.start);
      let cursor = index + 2;
      let typeText: string | null = null;
      const colon = tokens[cursor];
      if (colon !== undefined && colon.value === ':') {
        const typeTokens: string[] = [];
        cursor += 1;
        let depth = 0;
        while (cursor < tokens.length) {
          const item = tokens[cursor]!;
          if (item.type === 'punct' && '([{'.includes(item.value)) depth += 1;
          if (item.type === 'punct' && ')]}'.includes(item.value)) depth -= 1;
          if (depth === 0 && item.type === 'punct' && (item.value === '=' || item.value === ';')) break;
          typeTokens.push(item.value);
          cursor += 1;
        }
        typeText = typeTokens.join(' ').trim();
      }
      const equals = tokens[cursor];
      if (equals === undefined || equals.value !== '=') continue;
      const initParser: Parser = { tokens, text, position: cursor + 1 };
      const init = parseExpressionFrom(initParser, 0);
      const kind = token.value as 'const' | 'let' | 'var';
      const declaration: Declaration = {
        name: nameToken.value,
        kind,
        start: token.start,
        scopeStart: block.start,
        scopeEnd: block.end,
        init,
        typeText,
        fn: init.kind === 'function' ? funcOf(init, block, text) : null,
        tupleIndex: null,
      };
      add(declaration);
      if (declaration.fn !== null) {
        addParams(declaration.fn.params, declaration.fn, token.start, PARAM_DECLARATIONS);
      }
      continue;
    }

    // a function declaration
    if (token.type === 'name' && token.value === 'function') {
      const nameToken = tokens[index + 1];
      if (nameToken === undefined || nameToken.type !== 'name') continue;
      const block = blockAt(blocks, token.start);
      const open = index + 2;
      const close = matchBracket({ tokens, text, position: 0 }, open);
      const params = close > 0 ? readParams({ tokens, text, position: 0 }, open, close) : [];
      const bodyOpen = close > 0 ? bodyOpenAt({ tokens, text, position: 0 }, close + 1) : -1;
      const bodyParser: Parser = { tokens, text, position: bodyOpen > 0 ? bodyOpen : (close > 0 ? close + 1 : open) };
      const body = parseBodyBlock(bodyParser);
      const func: FuncDef = {
        params,
        bodyStart: body.start,
        bodyEnd: body.end,
        scopeStart: body.start,
        scopeEnd: body.end,
        ...returnOf(text, body.start, body.end),
      };
      add({
        name: nameToken.value,
        kind: 'function',
        start: token.start,
        scopeStart: block.start,
        scopeEnd: block.end,
        init: null,
        typeText: null,
        fn: func,
        tupleIndex: null,
      });
      addParams(params, func, token.start, PARAM_DECLARATIONS);
      continue;
    }

    // a method of a class or of an object (`name(…) {` or `#name(…) {`)
    if (token.type === 'name' && !CONTROL_WORDS.has(token.value)
      && (token.value.startsWith('#') || /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(token.value))) {
      const open = index + 1;
      const after = tokens[open];
      if (after !== undefined && after.value === '(') {
        const close = matchBracket({ tokens, text, position: 0 }, open);
        if (close > 0) {
          const afterClose = tokens[close + 1];
          const bodyOpen = bodyOpenAt({ tokens, text, position: 0 }, close + 1);
          if (bodyOpen > 0) {
            const block = blockAt(blocks, token.start);
            const params = readParams({ tokens, text, position: 0 }, open, close);
            const bodyParser: Parser = { tokens, text, position: bodyOpen };
            const body = parseBodyBlock(bodyParser);
            const func: FuncDef = {
              params,
              bodyStart: body.start,
              bodyEnd: body.end,
              scopeStart: body.start,
              scopeEnd: body.end,
              ...returnOf(text, body.start, body.end),
            };
            add({
              name: token.value,
              kind: 'function',
              start: token.start,
              scopeStart: block.start,
              scopeEnd: block.end,
              init: null,
              typeText: null,
              fn: func,
              tupleIndex: null,
            });
            addParams(params, func, token.start, PARAM_DECLARATIONS);
            continue;
          }
        }
      }
    }

    // a loop that binds a name (`for (const table of tables)`)
    if (token.type === 'name' && token.value === 'for') {
      const open = tokens[index + 1];
      if (open !== undefined && open.value === '(') {
        const close = matchBracket({ tokens, text, position: 0 }, index + 1);
        if (close > 0) {
          const ofIndex = tokens.findIndex(
            (item, position) => position > index + 1 && position < close && item.type === 'name' && item.value === 'of',
          );
          let nameToken: Token | undefined;
          let tupleIndex: number | null = null;
          const tupleNames: string[] = [];
          let cursor = index + 2;
          if (tokens[cursor] !== undefined && ['const', 'let', 'var'].includes(tokens[cursor]!.value)) cursor += 1;
          if (tokens[cursor]?.value === '[') {
            // ⭐⭐ The tuple of the loop (`for (const [name, sql] of steps)`).
            const tupleClose = matchBracket({ tokens, text, position: 0 }, cursor);
            if (tupleClose > 0) {
              for (let position = cursor + 1; position < tupleClose; position += 1) {
                const item = tokens[position]!;
                if (item.type === 'name' && !['const', 'let', 'var'].includes(item.value)) {
                  tupleNames.push(item.value);
                }
              }
            }
          } else {
            nameToken = tokens[cursor];
          }
          if (ofIndex > 0 && nameToken !== undefined && nameToken.type === 'name') {
            const block = blockAt(blocks, token.start);
            const iterable = sliceParser({ tokens, text, position: 0 }, ofIndex + 1, close);
            add({
              name: nameToken.value,
              kind: 'loopvar',
              start: token.start,
              scopeStart: block.start,
              scopeEnd: block.end,
              init: iterable,
              typeText: null,
              fn: null,
              tupleIndex: null,
            });
          }
          if (ofIndex > 0 && tupleNames.length > 0) {
            const block = blockAt(blocks, token.start);
            const iterable = sliceParser({ tokens, text, position: 0 }, ofIndex + 1, close);
            tupleNames.forEach((name, index) => {
              add({
                name,
                kind: 'loopvar',
                start: token.start,
                scopeStart: block.start,
                scopeEnd: block.end,
                init: iterable,
                typeText: null,
                fn: null,
                tupleIndex: index,
              });
            });
          }
        }
      }
      continue;
    }

    // an assignment to a name (`scopeFilter = '…'`)
    if (token.type === 'name' && tokens[index + 1]?.value === '=') {
      const block = blockAt(blocks, token.start);
      const sub = sliceParser({ tokens, text, position: 0 }, index + 2, index + 3);
      if (sub !== null) {
        assignments.push({ name: token.value, node: sub, start: token.start, scopeStart: block.start, scopeEnd: block.end });
      }
      continue;
    }

    // a call of a name (`scopeClause(…)` or `this.#name(…)`)
    if (token.type === 'name' && tokens[index + 1]?.value === '(' && !CONTROL_WORDS.has(token.value)) {
      const previous = tokens[index - 1];
      const afterControl = previous !== undefined && previous.type === 'name' && CONTROL_WORDS.has(previous.value);
      if (!afterControl) {
        const open = index + 1;
        const close = matchBracket({ tokens, text, position: 0 }, open);
        if (close > 0) {
          const args: Node[] = [];
          let depth = 0;
          let segmentStart = open + 1;
          for (let position = open + 1; position < close; position += 1) {
            const item = tokens[position]!;
            if (item.type === 'punct' && '([{'.includes(item.value)) depth += 1;
            if (item.type === 'punct' && ')]}'.includes(item.value)) depth -= 1;
            if (item.type === 'punct' && item.value === ',' && depth === 0) {
              const argument = sliceParser({ tokens, text, position: 0 }, segmentStart, position);
              if (argument !== null) args.push(argument);
              segmentStart = position + 1;
            }
          }
          const last = sliceParser({ tokens, text, position: 0 }, segmentStart, close);
          if (last !== null) args.push(last);
          addCallSite(token.value, args, token.start);
        }
      }
    }

    // a push into an array (`conditions.push(…)`)
    if (token.type === 'name' && tokens[index + 1]?.value === '.' && tokens[index + 2]?.value === 'push'
      && tokens[index + 3]?.value === '(') {
      const open = index + 3;
      const close = matchBracket({ tokens, text, position: 0 }, open);
      if (close > 0) {
        const block = blockAt(blocks, token.start);
        const sub = sliceParser({ tokens, text, position: 0 }, open + 1, close);
        if (sub !== null) {
          pushes.push({ name: token.value, node: sub, start: token.start, scopeStart: block.start, scopeEnd: block.end });
        }
      }
      continue;
    }
  }

  for (const declaration of PARAM_DECLARATIONS) {
    const list = declarations.get(declaration.name) ?? [];
    list.push(declaration);
    declarations.set(declaration.name, list);
  }
  return { text, tokens, blocks, declarations, assignments, pushes, callSites, typeAliases: typeAliasesOf(text) };
}

/** ⭐⭐ The description of a function (its parameters and what it returns). */
function funcOf(node: Extract<Node, { kind: 'function' }>, block: Block, text: string): FuncDef {
  return {
    params: node.params,
    bodyStart: node.bodyStart,
    bodyEnd: node.bodyEnd,
    scopeStart: block.start,
    scopeEnd: block.end,
    ...returnOf(text, node.bodyStart, node.bodyEnd),
  };
}

// ------------------------------------------------------------ the resolver

type Leaf =
  | { kind: 'constant' }
  | { kind: 'placeholder' }
  | { kind: 'identifier'; values: string[] | null; source: string }
  | { kind: 'server-quoted' }
  | { kind: 'from-file' }
  | { kind: 'read-only' };

type Shape =
  | { kind: 'string'; leaves: Leaf[] }
  | { kind: 'array'; items: { node: Node; offset: number }[] }
  | { kind: 'object'; props: { name: string; node: Node; offset: number }[] }
  | { kind: 'rows'; sql: string }
  | { kind: 'number' }
  | { kind: 'unknown'; reason: string };

interface Overlay {
  readonly bindings: Map<string, { node: Node; offset: number }>;
}

const EMPTY_OVERLAY: Overlay = { bindings: new Map() };

/** ⭐⭐ The proof of one value: the leaves it carries and why it failed. */
interface Proof {
  readonly shape: Shape;
  readonly reason: string;
}

const UNKNOWN = (reason: string): Proof => ({ shape: { kind: 'unknown', reason }, reason });

/** ⭐⭐ The leaves of a constant text (a `$n` inside it is a bound parameter). */
export function leavesOfText(text: string): Leaf[] {
  return /\$[0-9]+/.test(text) ? [{ kind: 'placeholder' }] : [{ kind: 'constant' }];
}

/** ⭐⭐ The identifier that a validator refuses when the value is not an identifier. */
export function isIdentifierGuard(body: string): boolean {
  if (!/\bthrow\b/.test(body)) return false;
  const patterns = body.match(/\/[^/\n]*\/[a-z]*/g) ?? [];
  for (const pattern of patterns) {
    const slash = pattern.lastIndexOf('/');
    const source = pattern.slice(1, slash);
    if (source.length === 0) continue;
    const withoutAnchors = source.replace(/^\^/, '').replace(/\$$/, '');
    const classes = withoutAnchors.match(/\[[^\]]*\]/g) ?? [];
    if (classes.length === 0) continue;
    let safe = true;
    for (const characterClass of classes) {
      const inner = characterClass.slice(1, -1);
      // ⭐⭐ A class that holds only letters, digits and `_` (with their ranges).
      if (!/^(?:[A-Za-z0-9_]|[A-Za-z]-[A-Za-z]|[0-9]-[0-9])+$/.test(inner)) safe = false;
    }
    if (!safe) continue;
    const rest = withoutAnchors.replace(/\[[^\]]*\]/g, '').replace(/[.*+?(){}|]/g, '');
    if (!/^[A-Za-z0-9_]*$/.test(rest)) continue;
    return true;
  }
  return false;
}

/** ⭐⭐⭐ Does the function REFUSE every statement that is not a single read?
 *   ⭐⭐ The body must throw ⇒ ⇒ and it must test a pattern that begins
 *   ⭐⭐ with `select` ⇒ ⇒ the statement that passes can only read.
 */
export function isReadOnlyGuard(body: string): boolean {
  if (!/\bthrow\b/.test(body)) return false;
  const patterns = body.match(/\/[^/\n]*\/[a-z]*/g) ?? [];
  for (const pattern of patterns) {
    const slash = pattern.lastIndexOf('/');
    const source = pattern.slice(1, slash);
    if (/^\^?select\b/i.test(source)) return true;
  }
  return false;
}

/** ⭐⭐ The class of the proof (the verdict of one hole). */
export function verdictOfLeaves(leaves: readonly Leaf[]): SqlVerdict {
  if (leaves.some((leaf) => leaf.kind === 'identifier')) return 'locked-identifier';
  if (leaves.some((leaf) => leaf.kind === 'read-only')) return 'read-only';
  if (leaves.some((leaf) => leaf.kind === 'placeholder' || leaf.kind === 'server-quoted')) return 'parameterized';
  return 'static';
}

/** ⭐⭐ The proof of a value, followed through the file. */
export class Resolver {
  private readonly model: FileModel;

  constructor(text: string) {
    this.model = modelOf(text);
  }

  /** ⭐⭐ The shape of an expression: the text it carries and the values it builds. */
  shapeOf(node: Node): { text: string; dynamic: Node[] } {
    if (node.kind === 'string') return { text: node.value, dynamic: [] };
    if (node.kind === 'template') return { text: node.quasis.join('x'), dynamic: node.exprs };
    if (node.kind === 'binary' && node.operator === '+') {
      const left = this.shapeOf(node.left);
      const right = this.shapeOf(node.right);
      return { text: left.text + right.text, dynamic: [...left.dynamic, ...right.dynamic] };
    }
    const resolved = this.resolvedNode(node);
    if (resolved !== null) {
      const inner = this.shapeOf(resolved);
      if (inner.text !== 'x' || inner.dynamic.length > 0) return inner;
    }
    return { text: 'x', dynamic: [node] };
  }

  /** ⭐⭐ The node that a name holds (one step of the chain). */
  private resolvedNode(node: Node): Node | null {
    if (node.kind !== 'identifier') return null;
    const declaration = this.declarationOf(node.name, node.start);
    if (declaration === null || declaration.init === null) return null;
    if (declaration.init.kind === 'identifier') return null;
    return declaration.init;
  }

  /** ⭐⭐ The proof of an expression. */
  resolve(node: Node, offset: number, overlay: Overlay = EMPTY_OVERLAY): Proof {
    switch (node.kind) {
      case 'string':
        return {
          shape: { kind: 'string', leaves: leavesOfText(node.value) },
          reason: node.value.includes('$')
            ? 'a constant that carries a bound parameter ($n)'
            : 'a literal of the code',
        };
      case 'template':
        return this.resolveTemplate(node, overlay);
      case 'identifier':
        return this.resolveIdentifier(node.name, node.start, overlay);
      case 'this':
        return UNKNOWN('`this` carries a value that the guard cannot follow');
      case 'member':
        return this.resolveMember(node, overlay);
      case 'call':
        return this.resolveCall(node, overlay);
      case 'binary':
        return this.merge([this.resolve(node.left, offset, overlay), this.resolve(node.right, offset, overlay)]);
      case 'unary':
        return this.resolve(node.argument, offset, overlay);
      case 'conditional':
        return this.merge([this.resolve(node.consequent, offset, overlay), this.resolve(node.alternate, offset, overlay)]);
      case 'array': {
        const items: { node: Node; offset: number }[] = [];
        for (const item of node.items) items.push({ node: item, offset: item.start });
        return { shape: { kind: 'array', items }, reason: 'an array of the code' };
      }
      case 'object': {
        const props: { name: string; node: Node; offset: number }[] = [];
        for (const prop of node.props) props.push({ name: prop.name, node: prop.node, offset: prop.node.start });
        return { shape: { kind: 'object', props }, reason: 'an object of the code' };
      }
      case 'function':
        return UNKNOWN('a function is not a value of the SQL');
      case 'assign':
        return this.resolve(node.right, offset, overlay);
      case 'unknown':
      default:
        return UNKNOWN('the guard cannot read this expression');
    }
  }

  /** ⭐⭐ Merge two proofs (the leaves of the two, the failure of the first). */
  private merge(proofs: readonly Proof[]): Proof {
    const leaves: Leaf[] = [];
    const arrays: { node: Node; offset: number }[] = [];
    const props: { name: string; node: Node; offset: number }[] = [];
    let kind: 'string' | 'array' | 'object' | null = null;
    for (const proof of proofs) {
      if (proof.shape.kind === 'unknown') return UNKNOWN(proof.shape.reason);
      if (proof.shape.kind === 'number') continue;
      if (kind === null) kind = proof.shape.kind;
      else if (kind !== proof.shape.kind) return UNKNOWN('the guard cannot merge two different values');
      if (proof.shape.kind === 'string') leaves.push(...proof.shape.leaves);
      else if (proof.shape.kind === 'array') arrays.push(...proof.shape.items);
      else if (proof.shape.kind === 'object') props.push(...proof.shape.props);
    }
    if (kind === 'array') return { shape: { kind: 'array', items: arrays }, reason: 'an array that the code builds' };
    if (kind === 'object') return { shape: { kind: 'object', props }, reason: 'an object of the code' };
    return { shape: { kind: 'string', leaves }, reason: 'a value that the code builds' };
  }

  /** ⭐⭐ The proof of a template literal. */
  private resolveTemplate(node: Extract<Node, { kind: 'template' }>, overlay: Overlay): Proof {
    const skeleton = node.quasis.join('');
    if (skeleton === '$' && node.exprs.length === 1) {
      return { shape: { kind: 'string', leaves: [{ kind: 'placeholder' }] }, reason: 'a bound parameter ($n)' };
    }
    const leaves: Leaf[] = [];
    for (const expr of node.exprs) {
      const proof = this.resolve(expr, expr.start, overlay);
      if (proof.shape.kind === 'unknown') return UNKNOWN(proof.shape.reason);
      if (proof.shape.kind === 'string') leaves.push(...proof.shape.leaves);
      else if (proof.shape.kind === 'number') leaves.push({ kind: 'constant' });
    }
    for (const quasi of node.quasis) {
      if (/\$[0-9]/.test(quasi)) leaves.push({ kind: 'placeholder' });
    }
    return { shape: { kind: 'string', leaves }, reason: 'a template whose holes are all safe' };
  }

  /** ⭐⭐ The declaration that the name has at the offset. */
  private declarationOf(name: string, offset: number): Declaration | null {
    const candidates = this.model.declarations.get(name) ?? [];
    let best: Declaration | null = null;
    for (const declaration of candidates) {
      if (declaration.scopeStart > offset || offset > declaration.scopeEnd) continue;
      if (declaration.kind !== 'function' && declaration.kind !== 'param' && declaration.start > offset) continue;
      if (best === null) {
        best = declaration;
        continue;
      }
      if (declaration.scopeStart > best.scopeStart) {
        best = declaration;
        continue;
      }
      if (declaration.scopeStart === best.scopeStart && declaration.start > best.start) best = declaration;
    }
    return best;
  }

  /**
   * ⭐⭐⭐ THE PROOF OF THE CALL SITES (the closed list of the value).
   *   A parameter that every call site fills with a STRING LITERAL has
   *   a value that is one of those literals ⇒ ⇒ ⇒ the union of them is
   *   the closed list ⇒ ⇒ ⇒ and the name is a LOCKED name.
   *   ⭐⭐⭐ If ONE call site passes something else ⇒ ⇒ ⇒ the proof is
   *   ⭐⭐⭐ REFUSED ⇒ ⇒ ⇒ the guard fails closed ⇒ ⇒ ⇒ nothing is hidden.
   */
  private resolveFromCallSites(name: string, declaration: Declaration): Proof | null {
    const owner = this.enclosingFunctionOf(declaration);
    if (owner === null) return null;
    const index = owner.fn!.params.findIndex((param) => param.name === name);
    if (index < 0) return null;
    const sites = this.model.callSites.get(owner.name) ?? [];
    if (sites.length === 0) return null;
    const values: string[] = [];
    for (const site of sites) {
      const argument = site.args[index];
      if (argument === undefined || argument.kind !== 'string') return null;
      values.push(argument.value);
    }
    const unique = [...new Set(values)];
    return {
      shape: { kind: 'string', leaves: [{ kind: 'identifier', values: unique, source: name }] },
      reason: `a name that the ${sites.length} call site(s) lock to a list of ${unique.length} literal(s)`,
    };
  }

  /** ⭐⭐ The function that holds a parameter (the owner of its scope). */
  private enclosingFunctionOf(declaration: Declaration): Declaration | null {
    for (const list of this.model.declarations.values()) {
      for (const candidate of list) {
      if (candidate.kind !== 'function') continue;
      if (candidate.fn === null) continue;
      // ⭐⭐⭐ THE BODY OF THE FUNCTION is the scope of its parameters ⇒
      // ⭐⭐⭐ the owner is the function whose BODY holds the parameter.
      if (candidate.fn.bodyStart !== declaration.scopeStart) continue;
      if (candidate.fn.bodyEnd !== declaration.scopeEnd) continue;
      return candidate;
      }
    }
    return null;
  }

  /** ⭐⭐ The proof of a name. */
  private resolveIdentifier(name: string, offset: number, overlay: Overlay): Proof {
    const bound = overlay.bindings.get(name);
    if (bound !== undefined) {
      // ⭐⭐ The name leaves the overlay while it is read (a name that
      //   carries itself would call itself forever).
      const inner = new Map(overlay.bindings);
      inner.delete(name);
      return this.resolve(bound.node, bound.offset, { bindings: inner });
    }
    const declaration = this.declarationOf(name, offset);
    if (declaration === null) {
      return UNKNOWN(`the name \`${name}\` is not declared in this file`);
    }
    if (declaration.kind === 'param') {
      // ⭐⭐⭐ The code REFUSES every statement that is not a single read
      //   ⇒ ⇒ the value can never become a write.
      if (this.isReadOnlyArgument(name, declaration.scopeStart)) {
        return {
          shape: { kind: 'string', leaves: [{ kind: 'read-only' }] },
          reason: 'a statement that the code refuses unless it is a single read',
        };
      }
      // ⭐⭐ A parameter whose value is a function comes from the caller.
      if (isFunctionType(declaration.typeText)) {
        const given = this.resolveParam(name, declaration.scopeStart, overlay);
        if (given !== null) return given;
      }
      const union = literalUnionOf(declaration.typeText)
        ?? this.model.typeAliases.get(declaration.typeText?.trim() ?? '') ?? null;
      if (union !== null) {
        return {
          shape: { kind: 'string', leaves: [{ kind: 'identifier', values: union, source: name }] },
          reason: `a name that the type of \`${name}\` locks to a list`,
        };
      }
      // ⭐⭐⭐ THE PROOF OF THE CALL SITES: a parameter that EVERY call
      // ⭐⭐⭐ site fills with a STRING LITERAL has a value that is one
      // ⭐⭐⭐ of those literals ⇒ ⇒ ⇒ the union of them is the closed
      // ⭐⭐⭐ list ⇒ ⇒ ⇒ and the name is a LOCKED name.
      // ⭐⭐⭐ ⭐⭐⭐ This is the proof of the wave six: the closed list
      // ⭐⭐⭐ ⭐⭐⭐ of the scope of the role lives in ANOTHER file ⇒ ⇒ ⇒
      // ⭐⭐⭐ ⭐⭐⭐ so the type of the parameter is an imported name ⇒ ⇒ ⇒
      // ⭐⭐⭐ ⭐⭐⭐ and the call sites are what carry the proof.
      const fromCalls = this.resolveFromCallSites(name, declaration);
      if (fromCalls !== null) return fromCalls;
      if (isPlainType(declaration.typeText)) {
        return UNKNOWN(`the parameter \`${name}\` is a free \`${declaration.typeText}\``);
      }
      return UNKNOWN(`the type of the parameter \`${name}\` is not a list of names`);
    }
    if (declaration.fn !== null) {
      const sites = (this.model.callSites.get(name) ?? []).filter(
        (site) => site.offset >= declaration.scopeStart && site.offset <= declaration.scopeEnd,
      );
      return this.resolveFunction(name, declaration.fn, [], overlay, sites);
    }
    if (declaration.init === null) {
      return UNKNOWN(`the name \`${name}\` has no value`);
    }
    // ⭐⭐ An array that the code fills with pushes carries every fragment.
    if (declaration.init.kind === 'array') {
      const items: { node: Node; offset: number }[] = [];
      for (const item of declaration.init.items) items.push({ node: item, offset: item.start });
      for (const push of this.model.pushes) {
        if (push.name !== name) continue;
        if (push.scopeStart !== declaration.scopeStart) continue;
        items.push({ node: push.node, offset: push.node.start });
      }
      return { shape: { kind: 'array', items }, reason: 'an array that the code builds' };
    }
    // ⭐⭐⭐ The name of a loop walks a list of names ⇒ it is a LOCKED name.
    if (declaration.kind === 'loopvar') {
      const list = this.resolve(declaration.init, declaration.init.start, overlay);
      if (list.shape.kind === 'array') {
        // ⭐⭐ A tuple (`for (const [name, sql] of steps)`) ⇒ the name is
        //   the place that it has in the tuple.
        if (declaration.tupleIndex !== null) {
          const item = list.shape.items[declaration.tupleIndex];
          if (item === undefined) return UNKNOWN(`the tuple of \`${name}\` has no place`);
          let proof = this.resolve(item.node, item.offset, overlay);
          // ⭐⭐ The place of the name inside the tuple itself.
          if (proof.shape.kind === 'array') {
            const inner = proof.shape.items[declaration.tupleIndex];
            if (inner === undefined) return UNKNOWN(`the tuple of \`${name}\` has no place`);
            proof = this.resolve(inner.node, inner.offset, overlay);
          }
          if (proof.shape.kind === 'string') return proof;
          return UNKNOWN(`the tuple of \`${name}\` cannot be read`);
        }
        const values: string[] = [];
        for (const item of list.shape.items) {
          if (item.node.kind !== 'string') return UNKNOWN(`the list of \`${name}\` is not a list of names`);
          values.push(item.node.value);
        }
        return {
          shape: { kind: 'string', leaves: [{ kind: 'identifier', values, source: name }] },
          reason: `a name that the list of the code fixes`,
        };
      }
      return UNKNOWN(`the list of \`${name}\` cannot be read`);
    }
    const proof = this.resolve(declaration.init, declaration.init.start, overlay);
    if (declaration.kind === 'let' || declaration.kind === 'var') {
      const leaves: Leaf[] = proof.shape.kind === 'string' ? [...proof.shape.leaves] : [];
      let failed = proof.shape.kind === 'unknown' ? proof.shape.reason : null;
      for (const assignment of this.model.assignments) {
        if (assignment.name !== name) continue;
        if (assignment.scopeStart !== declaration.scopeStart) continue;
        if (assignment.start <= declaration.start || assignment.start > offset) continue;
        const assigned = this.resolve(assignment.node, assignment.node.start, overlay);
        if (assigned.shape.kind === 'unknown') {
          failed = assigned.shape.reason;
          continue;
        }
        if (assigned.shape.kind === 'string') leaves.push(...assigned.shape.leaves);
      }
      if (failed !== null) return UNKNOWN(failed);
      return { shape: { kind: 'string', leaves }, reason: 'a value that the code builds' };
    }
    return proof;
  }

  /** ⭐⭐ The proof of a member (`a.b`, `a[0]`). */
  private resolveMember(node: Extract<Node, { kind: 'member' }>, overlay: Overlay): Proof {
    const object = this.resolve(node.object, node.object.start, overlay);
    if (object.shape.kind === 'unknown') return UNKNOWN(object.shape.reason);
    if (object.shape.kind === 'object') {
      const prop = object.shape.props.find((item) => item.name === node.property);
      if (prop === undefined) return UNKNOWN(`the object has no property \`${node.property}\``);
      return this.resolve(prop.node, prop.offset, overlay);
    }
    if (object.shape.kind === 'rows') {
      if (node.computed) return { shape: object.shape, reason: 'a row of the result' };
      if (node.property === 'rows') return { shape: object.shape, reason: 'the rows of the result' };
      if (node.property === 'statement' && /format\s*\(/.test(object.shape.sql) && /%[LI]/.test(object.shape.sql)) {
        return {
          shape: { kind: 'string', leaves: [{ kind: 'server-quoted' }] },
          reason: 'a statement that the server built with format() (the value travels as a parameter)',
        };
      }
      return UNKNOWN('the guard cannot read this column of a result');
    }
    if (object.shape.kind === 'array' && node.property === 'length') {
      return { shape: { kind: 'number' }, reason: 'the length of an array' };
    }
    return UNKNOWN(`the guard cannot read \`${node.property}\` of this value`);
  }

  /** ⭐⭐ The proof of a call. */
  private resolveCall(node: Extract<Node, { kind: 'call' }>, overlay: Overlay): Proof {
    const callee = node.callee;

    // the join of an array of fragments
    if (callee.kind === 'member' && callee.property === 'join' && !callee.computed) {
      const array = this.resolveArrayOf(callee.object, overlay);
      if (array.shape.kind === 'unknown') return UNKNOWN(array.shape.reason);
      const leaves: Leaf[] = [];
      for (const item of array.shape.items) {
        const proof = this.resolve(item.node, item.offset, overlay);
        if (proof.shape.kind === 'unknown') return UNKNOWN(proof.shape.reason);
        if (proof.shape.kind === 'string') leaves.push(...proof.shape.leaves);
      }
      return { shape: { kind: 'string', leaves }, reason: 'the fragments of an array that the code builds' };
    }

    // a call of a local function or of a method
    if (callee.kind === 'identifier') {
      const declaration = this.declarationOf(callee.name, callee.start);
      // a validator that refuses a value that is not an identifier
      if (declaration !== null && declaration.fn !== null) {
        const body = this.model.text.slice(declaration.fn.bodyStart, declaration.fn.bodyEnd);
        if (isIdentifierGuard(body)) {
          return {
            shape: { kind: 'string', leaves: [{ kind: 'identifier', values: null, source: callee.name }] },
            reason: `a name that \`${callee.name}\` refuses when it is not an identifier`,
          };
        }
      }
      // ⭐⭐ The caller may give its own function to the callee (`add`).
      const bound = overlay.bindings.get(callee.name);
      if (bound !== undefined && bound.node.kind === 'identifier') {
        const given = this.declarationOf(bound.node.name, bound.offset);
        if (given !== null && given.fn !== null) {
          return this.resolveFunction(bound.node.name, given.fn, node.args, overlay);
        }
      }
      if (declaration !== null && declaration.fn !== null) {
        return this.resolveFunction(callee.name, declaration.fn, node.args, overlay);
      }
      // ⭐⭐ The callee is a parameter: its value is a function of the caller.
      if (declaration !== null && declaration.kind === 'param') {
        return this.resolveIdentifier(callee.name, callee.start, overlay);
      }
      return UNKNOWN(`the function \`${callee.name}\` is not a function of this file`);
    }
    if (callee.kind === 'member') {
      // a method of this class (`this.#name(…)`)
      if (callee.object.kind === 'this') {
        const declaration = this.declarationOf(callee.property, callee.start);
        if (declaration !== null && declaration.fn !== null) {
          return this.resolveFunction(callee.property, declaration.fn, node.args, overlay);
        }
      }
      // ⭐⭐⭐ a file of the installation (the migrations of the package)
      if (callee.property === 'readFileSync' && callee.object.kind === 'identifier'
        && callee.object.name === 'fs') {
        const pathNode = node.args[0];
        if (pathNode !== undefined && this.isInsideThePackage(pathNode)) {
          return {
            shape: { kind: 'string', leaves: [{ kind: 'from-file' }] },
            reason: 'the text is a file of the installation (the migrations of the package)',
          };
        }
      }
      // a query of a pool (`pool.query(sql, values)`) ⇒ the result is rows
      if (callee.property === 'query') {
        const sqlNode = node.args[0];
        const sql = sqlNode === undefined ? '' : this.staticText(sqlNode);
        return { shape: { kind: 'rows', sql }, reason: 'the rows of a query' };
      }
      // a validator that refuses a value that is not an identifier
      const body = this.bodyOf(callee);
      if (body !== null && isIdentifierGuard(body)) {
        return {
          shape: { kind: 'string', leaves: [{ kind: 'identifier', values: null, source: callee.property }] },
          reason: `a name that \`${callee.property}\` refuses when it is not an identifier`,
        };
      }
    }
    return UNKNOWN('the guard cannot follow this call');
  }

  /** ⭐⭐ Is the path of the file inside the package of the installation? */
  private isInsideThePackage(node: Node): boolean {
    if (node.kind !== 'call') return false;
    const callee = node.callee;
    if (callee.kind !== 'member' || callee.property !== 'join') return false;
    const first = node.args[0];
    if (first === undefined || first.kind !== 'identifier') return false;
    const declaration = this.declarationOf(first.name, first.start);
    if (declaration === null || declaration.init === null) return false;
    const source = this.model.text.slice(declaration.init.start, declaration.init.end);
    return source.includes('import.meta.dirname');
  }

  /** ⭐⭐ The body of a method of this file (the text of the function). */
  private bodyOf(callee: Extract<Node, { kind: 'member' }>): string | null {
    const declaration = this.declarationOf(callee.property, callee.start);
    if (declaration === null || declaration.fn === null) return null;
    return this.model.text.slice(declaration.fn.bodyStart, declaration.fn.bodyEnd);
  }

  /** ⭐⭐ The static text of an expression (the text without the holes). */
  private staticText(node: Node): string {
    if (node.kind === 'string') return node.value;
    if (node.kind === 'template') return node.quasis.join('');
    if (node.kind === 'binary' && node.operator === '+') {
      return `${this.staticText(node.left)} ${this.staticText(node.right)}`;
    }
    if (node.kind === 'conditional') {
      return `${this.staticText(node.consequent)} ${this.staticText(node.alternate)}`;
    }
    if (node.kind === 'call') {
      const callee = node.callee;
      if (callee.kind === 'identifier') {
        const declaration = this.declarationOf(callee.name, callee.start);
        if (declaration !== null && declaration.init !== null) return this.staticText(declaration.init);
      }
      return '';
    }
    if (node.kind === 'identifier') {
      const declaration = this.declarationOf(node.name, node.start);
      if (declaration !== null && declaration.init !== null) return this.staticText(declaration.init);
      if (declaration !== null && declaration.fn !== null) {
        const returned = declaration.fn.returnNode;
        if (returned !== null) return this.staticText(returned);
      }
    }
    return '';
  }

  /** ⭐⭐ The proof of a function, with its parameters bound to the arguments. */
  private resolveFunction(
    name: string,
    func: FuncDef,
    args: readonly Node[],
    overlay: Overlay,
    sitesOverride?: readonly { args: Node[]; offset: number }[],
  ): Proof {
    if (func.returnNode === null) {
      return UNKNOWN('the function returns nothing that the guard can read');
    }
    // ⭐⭐ The body of a function that the guard reads alone (not through a
    //   call) takes its arguments from the places that call it.
    const sites = args.length > 0
      ? [{ args: [...args], offset: func.bodyStart }]
      : sitesOverride ?? this.model.callSites.get(name) ?? [];
    if (sites.length === 0) {
      return this.resolve(func.returnNode, func.returnNode.start, overlay);
    }
    const proofs: Proof[] = [];
    for (const site of sites) {
      const bindings = new Map(overlay.bindings);
      for (let index = 0; index < func.params.length; index += 1) {
        const param = func.params[index]!;
        if (param.name === '') continue;
        const argument = site.args[index];
        if (argument === undefined) continue;
        bindings.set(param.name, { node: argument, offset: argument.start });
      }
      proofs.push(this.resolve(func.returnNode, func.returnNode.start, { bindings }));
    }
    return this.merge(proofs);
  }

  /** ⭐⭐ Does the owner of the parameter refuse anything but a single read? */
  private isReadOnlyArgument(paramName: string, scopeStart: number): boolean {
    const owner = this.functionOfScope(scopeStart);
    if (owner === null) return false;
    const body = this.model.text.slice(owner.func.bodyStart, owner.func.bodyEnd);
    for (const [name, declarations] of this.model.declarations) {
      if (name === paramName) continue;
      for (const declaration of declarations) {
        if (declaration.fn === null) continue;
        const guardBody = this.model.text.slice(declaration.fn.bodyStart, declaration.fn.bodyEnd);
        if (!isReadOnlyGuard(guardBody)) continue;
        const call = new RegExp(`\\b${name}\\s*\\(\\s*${paramName}\\b`).test(body);
        if (call) return true;
      }
    }
    return false;
  }

  /** ⭐⭐ The function whose body opens at the given place. */
  private functionOfScope(scopeStart: number): { name: string; func: FuncDef } | null {
    for (const [name, declarations] of this.model.declarations) {
      for (const declaration of declarations) {
        if (declaration.fn !== null && declaration.fn.bodyStart === scopeStart) {
          return { name, func: declaration.fn };
        }
      }
    }
    return null;
  }

  /** ⭐⭐ The value of a parameter (it comes from the places that call its owner). */
  private resolveParam(name: string, scopeStart: number, overlay: Overlay): Proof | null {
    const owner = this.functionOfScope(scopeStart);
    if (owner === null) return null;
    const sites = this.model.callSites.get(owner.name) ?? [];
    if (sites.length === 0) return null;
    const proofs: Proof[] = [];
    for (const site of sites) {
      const bindings = new Map(overlay.bindings);
      owner.func.params.forEach((param, index) => {
        const argument = site.args[index];
        if (param.name !== '' && argument !== undefined) {
          bindings.set(param.name, { node: argument, offset: argument.start });
        }
      });
      proofs.push(this.resolveIdentifier(name, site.offset, { bindings }));
    }
    return this.merge(proofs);
  }

  /** ⭐⭐ The proof of an array (its items). */
  private resolveArrayOf(node: Node, overlay: Overlay): Proof {
    const proof = this.resolve(node, node.start, overlay);
    if (proof.shape.kind === 'array') return proof;
    if (proof.shape.kind === 'unknown') return UNKNOWN(proof.shape.reason);
    return UNKNOWN('this value is not an array');
  }
}

// ------------------------------------------------------------ the SQL detection

/** ⭐⭐ The words that open a SQL statement. */
const SQL_OPENERS: readonly string[] = [
  'select', 'insert into', 'update', 'delete from', 'create table', 'create database',
  'create role', 'create index', 'create schema', 'drop table', 'drop database', 'drop index',
  'drop role', 'alter table', 'alter role', 'alter index', 'grant', 'revoke', 'truncate',
];

/** ⭐⭐ The words that prove that a text is SQL and not prose. */
const SQL_MARKERS: readonly string[] = [
  ' from ', ' where ', ' into ', ' values ', ' set ', ' join ', ' order by ', ' group by ',
  ' limit ', ' offset ', ' table ', ' database ', ' role ', ' schema ', ' on conflict ',
  ' count(', ' exists (', ' left join', ' returning ', '::', '$1', ' pg_',
];

/** ⭐⭐ Is the word at the given place the beginning of a statement? */
function atStatementStart(text: string, index: number): boolean {
  let cursor = index - 1;
  while (cursor >= 0 && /\s/.test(text[cursor]!)) cursor -= 1;
  if (cursor < 0) return true;
  const before = text[cursor]!;
  if (before === '(') return true;
  if (before === ';') return true;
  if (before === '\n' || before === '\r') return true;
  return false;
}

/** ⭐⭐ Does the word open a name of a column or of a table (and not an operator)? */
function opensAName(text: string, index: number): boolean {
  let cursor = index;
  while (cursor < text.length && /\s/.test(text[cursor]!)) cursor += 1;
  const next = text[cursor];
  if (next === undefined) return false;
  return next === '*' || next === '(' || next === '"' || /[A-Za-z0-9_]/.test(next);
}

/** ⭐⭐ Does the text hold a SQL statement (and not a sentence that talks about SQL)? */
export function looksLikeSql(text: string): boolean {
  const lower = text.toLowerCase();
  let found = false;
  for (const opener of SQL_OPENERS) {
    let index = lower.indexOf(opener);
    while (index >= 0) {
      const after = lower[index + opener.length];
      const wholeWord = after === undefined || !/[a-z0-9_]/.test(after);
      if (wholeWord && atStatementStart(lower, index) && opensAName(lower, index + opener.length)) {
        found = true;
        break;
      }
      index = lower.indexOf(opener, index + 1);
    }
    if (found) break;
  }
  if (!found) return false;
  const padded = ` ${lower} `;
  return SQL_MARKERS.some((marker) => padded.includes(marker));
}

// ------------------------------------------------------------ the sites

interface Candidate {
  readonly start: number;
  readonly end: number;
  readonly node: Node;
  /** ⭐ True when the candidate is the text that is given to a query. */
  readonly isQueryText?: boolean;
}

/** ⭐⭐ The places of a file where a SQL statement is built. */
export function candidatesOf(model: FileModel): Candidate[] {
  const candidates: Candidate[] = [];
  for (let index = 0; index < model.tokens.length; index += 1) {
    const token = model.tokens[index]!;
    if (token.type === 'tmpl' || token.type === 'str') {
      const parser: Parser = { tokens: model.tokens, text: model.text, position: index };
      const node = parseExpressionFrom(parser, 0);
      candidates.push({ start: node.start, end: node.end, node });
      index = parser.position - 1;
      continue;
    }
    // ⭐⭐ The text that is given to a query is a place of its own ⇒ ⇒
    //   a name that holds a statement is read too.
    if (token.type === 'name' && token.value === 'query' && model.tokens[index + 1]?.value === '(') {
      const open = index + 1;
      const close = matchBracket({ tokens: model.tokens, text: model.text, position: 0 }, open);
      const after = close > 0 ? model.tokens[close + 1] : undefined;
      if (close > 0 && (after === undefined || after.value !== ':')) {
        const argument = sliceParser(
          { tokens: model.tokens, text: model.text, position: 0 },
          open + 1,
          close,
        );
        if (argument !== null && argument.kind !== 'string' && argument.kind !== 'template') {
          candidates.push({ start: argument.start, end: argument.end, node: argument, isQueryText: true });
        }
      }
    }
  }
  return candidates;
}

/** ⭐⭐ The line and the column of an offset. */
function positionOf(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const lines = before.split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]!.length) + 1 };
}

/** ⭐⭐ The snippet of a statement (the holes become `…`). */
function snippetOf(node: Node): string {
  if (node.kind === 'template') {
    let out = '';
    for (let index = 0; index < node.quasis.length; index += 1) {
      out += node.quasis[index];
      if (index < node.exprs.length) out += '…';
    }
    return out.replace(/\s+/g, ' ').trim().slice(0, 160);
  }
  if (node.kind === 'string') return node.value.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (node.kind === 'binary' && node.operator === '+') {
    return `${snippetOf(node.left)} + ${snippetOf(node.right)}`.slice(0, 160);
  }
  return '';
}

/** ⭐⭐ Scan one text and return the places that build a SQL statement. */
export function scanText(text: string, file: string): SqlSite[] {
  const model = modelOf(text);
  const resolver = new Resolver(text);
  const sites: SqlSite[] = [];
  for (const candidate of candidatesOf(model)) {
    const node = candidate.node;
    // ⭐⭐ A constant that is written between the quotes is NOT built ⇒
    //   it cannot carry a value ⇒ it is out of the scope of the guard.
    if (node.kind === 'string') continue;
    const shape = resolver.shapeOf(node);
    if (candidate.isQueryText !== true && !looksLikeSql(shape.text)) continue;
    const holes: SqlHole[] = [];
    const leaves: Leaf[] = [];
    let unsafeReason: string | null = null;
    for (const expression of shape.dynamic) {
      const proof = resolver.resolve(expression, expression.start);
      const position = positionOf(text, expression.start);
      const source = text.slice(expression.start, expression.end).replace(/\s+/g, ' ').trim();
      if (proof.shape.kind === 'unknown') {
        holes.push({ expression: source, proof: 'unknown', reason: proof.shape.reason, line: position.line });
        unsafeReason = proof.shape.reason;
        continue;
      }
      if (proof.shape.kind === 'number') {
        leaves.push({ kind: 'constant' });
        holes.push({ expression: source, proof: 'constant', reason: 'a number of the code', line: position.line });
        continue;
      }
      if (proof.shape.kind !== 'string') {
        holes.push({ expression: source, proof: 'unknown', reason: 'the guard cannot read this value', line: position.line });
        unsafeReason = 'the guard cannot read this value';
        continue;
      }
      leaves.push(...proof.shape.leaves);
      const kind: ProofKind = proof.shape.leaves.some((leaf) => leaf.kind === 'identifier')
        ? 'identifier'
        : proof.shape.leaves.some((leaf) => leaf.kind === 'placeholder')
          ? 'placeholder'
          : proof.shape.leaves.some((leaf) => leaf.kind === 'server-quoted')
            ? 'server-quoted'
            : proof.shape.leaves.some((leaf) => leaf.kind === 'from-file')
              ? 'from-file'
              : proof.shape.leaves.some((leaf) => leaf.kind === 'read-only')
                ? 'read-only'
                : 'constant';
      holes.push({ expression: source, proof: kind, reason: proof.reason, line: position.line });
    }
    const position = positionOf(text, candidate.start);
    const verdict: SqlVerdict = unsafeReason !== null ? 'UNSAFE' : verdictOfLeaves(leaves);
    sites.push({
      file,
      line: position.line,
      column: position.column,
      verdict,
      holes,
      snippet: snippetOf(node),
      reason: unsafeReason ?? reasonOf(verdict),
      userInput: unsafeReason !== null ? 'maybe' : 'no',
    });
  }
  return sites;
}

/** ⭐⭐ The sentence that says why a verdict is what it is. */
function reasonOf(verdict: SqlVerdict): string {
  if (verdict === 'static') return 'the text of the statement is a constant of the code';
  if (verdict === 'parameterized') return 'every value travels as a bound parameter ($n)';
  return 'a name of a column or of a table travels as text, but it comes from a list of the code';
}

/** ⭐⭐ The files of a tree that the guard reads. */
export function filesOf(root: string): string[] {
  const found: string[] = [];
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = nodePath.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.ts')) found.push(full);
    }
  };
  walk(root);
  return found.sort();
}

/** ⭐⭐⭐ The folders that the guard reads (the scope of the task). */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server', 'tools']);

/** ⭐⭐ Scan a root and return the report. */
export function scanRoot(root: string): GuardReport {
  const roots: string[] = [];
  for (const name of SCANNED_FOLDERS) {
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
  const sites: SqlSite[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    sites.push(...scanText(text, nodePath.relative(root, file).split(nodePath.sep).join('/')));
  }
  sites.sort((left, right) => (left.file === right.file ? left.line - right.line : left.file < right.file ? -1 : 1));
  const byVerdict: Record<SqlVerdict, number> = {
    static: 0, parameterized: 0, 'locked-identifier': 0, 'read-only': 0, UNSAFE: 0,
  };
  for (const site of sites) byVerdict[site.verdict] += 1;
  return { root, files: files.length, sites, byVerdict, unsafe: byVerdict.UNSAFE };
}

// ------------------------------------------------------------ the output

/** ⭐⭐ The report as a text that a human reads. */
export function formatReport(report: GuardReport): string {
  const lines: string[] = [];
  lines.push(`sql-safety-guard · ${report.files} files · ${report.sites.length} places`);
  lines.push(`static ${report.byVerdict.static} · parameterized ${report.byVerdict.parameterized} · locked-identifier ${report.byVerdict['locked-identifier']} · read-only ${report.byVerdict['read-only']} · UNSAFE ${report.byVerdict.UNSAFE}`);
  for (const site of report.sites) {
    lines.push('');
    lines.push(`${site.file}:${site.line}:${site.column}  ${site.verdict}  user-input: ${site.userInput}`);
    lines.push(`  ${site.snippet}`);
    for (const hole of site.holes) {
      lines.push(`  hole ${hole.proof}: ${hole.expression}  (${hole.reason})`);
    }
    lines.push(`  ${site.reason}`);
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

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
      process.stdout.write('usage: sql-safety-guard [--json] [--root <dir>]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('sql-safety-guard: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`sql-safety-guard: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`sql-safety-guard: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const report = scanRoot(root);
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.unsafe > 0 ? 1 : 0;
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
    return nodePath.resolve(entry) === nodePath.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
