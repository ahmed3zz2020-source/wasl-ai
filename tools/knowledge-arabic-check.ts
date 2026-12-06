// ============================================================
// WASL AI — wave 10 / w10-6 — the guard of the contract of the Arabic
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It reads the module that normalises the Arabic text
//   (`server/knowledge/arabic.ts`) and it EXTRACTS the table of the
//   rules that the module really applies.
//   Then it compares that table with the table that the contract
//   declares (`docs/wave10/knowledge/ARABIC-CONTRACT.md`).
//   It fails when the two disagree.
//   ⇒ so every unification of the search has ONE definition that can
//   be audited, and a change that nobody declared stops the push.
//
// ⭐⭐⭐ THE FIVE DRIFTS IT REPORTS
//   ① `rule-not-declared` the code applies a rule that the contract
//      does not declare.
//   ② `rule-not-applied` the contract declares a rule that the code
//      does not apply any more.
//   ③ `rule-not-in-class` the map of the code carries a letter that
//      the character class of the code does not cover.
//   ④ `witness-failed` the behaviour that the contract declares does
//      not happen.
//   ⑤ `rule-unreachable` an entry that the tokenizer can never
//      produce, and that no other entry covers.
//
// ⭐⭐⭐ THE SIXTH CHECK AND ITS PRECISION
//   A table that the code carries alone is a drift — but only when it
//   can change the FORM of a word:
//   ① it is a table of CHARACTERS (every value is one letter), or
//   ② it takes part in a COMPARISON (`.has` · `.endsWith` · `.replace`).
//   ⭐ A table of MESSAGES is not a rule: the module carries two of
//   ⭐ them (the codes of the errors and the phrase of the refusal)
//   ⭐ ⇒ they are messages, so they are not a drift.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the code and the contract agree.
//   1 = at least one drift.
//   2 = a bad call (a path that does not exist, a contract that
//       cannot be read).
//
// ⭐⭐⭐ IT NEVER ASSUMES
//   ⭐ Every rule of the report comes from the SOURCE of the module.
//   ⭐ The tables are read from the code, and this tool carries no
//   ⭐ list of rules of its own.
//   ⭐⭐⭐ The behaviour is proved by the module itself: the tool runs
//   ⭐ the real functions on the witness words of the contract.
//
// ⛔ It never opens a network, it never opens a database and it never
//   writes a file.
// ⛔ It uses the built-ins of Node only.
//
//   usage: knowledge-arabic-check [--json] [--root <dir>] [--contract <file>]
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// ============================================================
// PART 1 — THE MODEL
// ------------------------------------------------------------
// ⭐ The five kinds of the drift, and the two kinds of the notice.
// ============================================================

export type DriftKind =
  | 'rule-not-declared'
  | 'rule-not-applied'
  | 'rule-not-in-class'
  | 'witness-failed'
  | 'rule-unreachable';

export type NoticeKind = 'rule-redundant';

export interface Finding {
  readonly kind: DriftKind;
  readonly family: string;
  readonly subject: string;
  readonly detail: string;
}

export interface Notice {
  readonly kind: NoticeKind;
  readonly family: string;
  readonly subject: string;
  readonly detail: string;
}

/** ⭐ A span of code points, from the first to the last (both included). */
export interface Span {
  readonly from: number;
  readonly to: number;
}

/** ⭐ One unification: the letter that goes, and the letter that stays. */
export interface PairRule {
  readonly from: string;
  readonly to: string;
}

/** ⭐ One folded ending: the suffix, and what it leaves behind. */
export interface EndingRule {
  readonly suffix: string;
  readonly replacement: string | null;
}

/** ⭐ One witness: the word that goes in, and the word that comes out. */
export interface Witness {
  readonly text: string;
  readonly expect: string;
  readonly note: string;
  /** ⭐ `token` runs the witness on one word, `text` on a text, `tokens` on the tokens. */
  readonly mode: 'token' | 'text' | 'tokens';
}

/** ⭐ One glued prefix, with the word that proves it. */
export interface PrefixRule {
  readonly prefix: string;
  readonly witness: string;
  readonly expect: string;
}

/** ⭐⭐⭐ THE TABLE THAT THE CODE REALLY APPLIES. */
export interface ExtractedRules {
  readonly file: string;
  readonly diacritics: readonly number[];
  readonly letterRules: readonly PairRule[];
  readonly letterClass: readonly string[];
  readonly digitRules: readonly PairRule[];
  readonly digitClass: readonly string[];
  readonly article: string;
  readonly endingRules: readonly EndingRule[];
  readonly gluedPrefixes: readonly string[];
  readonly minStemLength: number;
  readonly stopwords: readonly string[];
  readonly stopwordDuplicates: readonly string[];
  readonly undeclaredTables: readonly { readonly name: string; readonly file: string }[];
  readonly errors: readonly string[];
}

/** ⭐⭐⭐ THE TABLE THAT THE CONTRACT DECLARES. */
export interface Contract {
  readonly version: number;
  readonly module: string;
  readonly universe: readonly Span[];
  readonly removed: readonly Span[];
  readonly diacriticsWitnesses: readonly Witness[];
  readonly letterRules: readonly PairRule[];
  readonly digitRules: readonly PairRule[];
  readonly endingRules: readonly (EndingRule & { readonly witness: string; readonly expect: string })[];
  readonly gluedPrefixes: readonly PrefixRule[];
  readonly article: { readonly article: string; readonly witness: string; readonly expect: string };
  readonly minStem: { readonly length: number; readonly witness: string; readonly expect: string };
  readonly stopwords: readonly string[];
  readonly order: readonly Witness[];
}

export interface CheckResult {
  readonly ok: boolean;
  readonly findings: readonly Finding[];
  readonly notices: readonly Notice[];
  readonly rules: ExtractedRules;
  readonly contract: Contract | null;
  readonly counts: {
    readonly letterRules: number;
    readonly digitRules: number;
    readonly endingRules: number;
    readonly gluedPrefixes: number;
    readonly stopwords: number;
    readonly diacritics: number;
    readonly witnesses: number;
  };
}

// ============================================================
// PART 2 — THE SMALL HELPERS
// ------------------------------------------------------------
// ⭐ They read the source of the module. They never guess.
// ============================================================

/** ⭐⭐⭐ THE SCOPE OF THE SCAN — the blocks that carry the Arabic letters. */
export const ARABIC_SPANS: readonly Span[] = [
  { from: 0x0600, to: 0x06ff },
  { from: 0x0750, to: 0x077f },
  { from: 0x08a0, to: 0x08ff },
  { from: 0xfb50, to: 0xfdff },
  { from: 0xfe70, to: 0xfeff },
];

/** ⭐ Is the code point inside the Arabic script? */
export function isArabicCodePoint(codePoint: number): boolean {
  return ARABIC_SPANS.some((span) => codePoint >= span.from && codePoint <= span.to);
}

/** ⭐ Does the text carry a letter of the Arabic script? */
export function isArabicText(text: string): boolean {
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (isArabicCodePoint(codePoint)) return true;
  }
  return false;
}

/** ⭐ Every code point of a span, from the first to the last. */
export function spanCodePoints(span: Span): number[] {
  const out: number[] = [];
  for (let code = span.from; code <= span.to; code += 1) out.push(code);
  return out;
}

/** ⭐⭐⭐ Remove the comments — a word inside a comment is not a rule. */
export function stripComments(source: string): string {
  let out = '';
  let quote: string | null = null;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]!;
    if (quote !== null) {
      out += character;
      if (character === '\\') {
        const next = source[index + 1];
        if (next !== undefined) {
          out += next;
          index += 1;
        }
        continue;
      }
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      out += character;
      continue;
    }
    if (character === '/' && source[index + 1] === '/') {
      const end = source.indexOf('\n', index);
      index = end < 0 ? source.length : end;
      out += '\n';
      continue;
    }
    if (character === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      index = end < 0 ? source.length : end + 1;
      out += ' ';
      continue;
    }
    out += character;
  }
  return out;
}

/** ⭐ The statement that follows a name — from the sign of the assignment. */
export function statementOf(source: string, name: string): string | null {
  const pattern = new RegExp(`(?:^|[\\n;])\\s*(?:export\\s+)?const\\s+${name}\\b`, 'm');
  const found = pattern.exec(source);
  if (!found) return null;
  const start = found.index + found[0].length;
  let depth = 0;
  let angle = 0;
  let quote: string | null = null;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index]!;
    if (quote !== null) {
      if (character === '\\') {
        index += 1;
        continue;
      }
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      continue;
    }
    if (character === '(' || character === '[' || character === '{') depth += 1;
    else if (character === ')' || character === ']' || character === '}') depth -= 1;
    else if (character === '<') angle += 1;
    else if (character === '>' && source[index - 1] !== '=') angle -= 1;
    else if (character === '=' && depth === 0 && angle === 0) {
      return statementBody(source, index + 1);
    }
  }
  return null;
}

/** ⭐ The body of a statement — from the assignment to its semicolon. */
function statementBody(source: string, from: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let index = from; index < source.length; index += 1) {
    const character = source[index]!;
    if (quote !== null) {
      if (character === '\\') {
        index += 1;
        continue;
      }
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      continue;
    }
    if (character === '(' || character === '[' || character === '{') depth += 1;
    else if (character === ')' || character === ']' || character === '}') depth -= 1;
    else if (character === ';' && depth === 0) return source.slice(from, index);
  }
  return source.slice(from);
}

/** ⭐ The strings of a literal — every piece between two quotes. */
export function stringLiterals(text: string): string[] {
  const out: string[] = [];
  const pattern = /'([^'\\]*)'|"([^"\\]*)"/g;
  let match = pattern.exec(text);
  while (match) {
    out.push(match[1] ?? match[2] ?? '');
    match = pattern.exec(text);
  }
  return out;
}

/** ⭐⭐⭐ The pairs of a map of letters — «from» becomes «to». */
export function mapPairs(text: string): PairRule[] {
  const out: PairRule[] = [];
  const pattern = /'([^'\\]*)'\s*:\s*'([^'\\]*)'/g;
  let match = pattern.exec(text);
  while (match) {
    out.push({ from: match[1]!, to: match[2]! });
    match = pattern.exec(text);
  }
  return out;
}

/** ⭐⭐⭐ The class of characters that the code applies to a map. */
export function classUsedWith(source: string, mapName: string): string[] | null {
  const pattern = new RegExp(
    `replace\\(\\s*\\/\\[([^\\]]*)\\]\\/g\\s*,\\s*\\(char\\)\\s*=>\\s*${mapName}\\[char\\]`,
    'g',
  );
  const found = pattern.exec(source);
  if (!found) return null;
  return expandClass(found[1] ?? '');
}

/** ⭐⭐⭐ Expand a character class into the characters that it covers. */
export function expandClass(body: string): string[] {
  const out: string[] = [];
  let index = 0;
  while (index < body.length) {
    const character = body[index]!;
    const next = body[index + 1];
    const after = body[index + 2];
    if (next === '-' && after !== undefined && after !== ']') {
      const from = character.codePointAt(0) ?? 0;
      const to = after.codePointAt(0) ?? 0;
      if (to >= from) {
        for (let code = from; code <= to; code += 1) out.push(String.fromCodePoint(code));
      }
      index += 3;
      continue;
    }
    if (character === '\\') {
      const after2 = body[index + 2];
      if (after2 !== undefined && body[index + 1] === 'u') {
        const code = Number.parseInt(body.slice(index + 2, index + 6), 16);
        if (Number.isFinite(code)) {
          out.push(String.fromCodePoint(code));
          index += 6;
          continue;
        }
      }
      out.push(body[index + 1] ?? character);
      index += 2;
      continue;
    }
    out.push(character);
    index += 1;
  }
  return out;
}

/** ⭐⭐⭐ The code points that a character class removes. */
export function matchedCodePoints(body: string, scope: readonly Span[]): number[] {
  let pattern: RegExp;
  try {
    pattern = new RegExp(`[${body}]`);
  } catch {
    return [];
  }
  const out: number[] = [];
  for (const span of scope) {
    for (const code of spanCodePoints(span)) {
      if (pattern.test(String.fromCodePoint(code))) out.push(code);
    }
  }
  return out;
}

/** ⭐⭐⭐ The constants that the code declares — the name and its body. */
export function declaredConstants(source: string): { readonly name: string; readonly text: string }[] {
  const out: { readonly name: string; readonly text: string }[] = [];
  // ⭐⭐⭐ TOP LEVEL ONLY — a table of the rules is a constant of the
  // ⭐ module, and a word inside a function is a message and not a rule.
  const pattern = /(?:^|\n)(?:export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)\b[^=]*=/g;
  let match = pattern.exec(source);
  while (match) {
    const name = match[1]!;
    const body = statementBody(source, match.index + match[0].length);
    out.push({ name, text: body });
    match = pattern.exec(source);
  }
  return out;
}

/** ⭐⭐⭐ The spans of a list of code points — the shortest form of a set. */
export function toSpans(codePoints: readonly number[]): Span[] {
  const sorted = [...new Set(codePoints)].sort((left, right) => left - right);
  const out: Span[] = [];
  for (const code of sorted) {
    const last = out[out.length - 1];
    if (last && code === last.to + 1) {
      out[out.length - 1] = { from: last.from, to: code };
      continue;
    }
    out.push({ from: code, to: code });
  }
  return out;
}

/** ⭐ The code points of a list of spans. */
export function fromSpans(spans: readonly Span[]): number[] {
  const out: number[] = [];
  for (const span of spans) out.push(...spanCodePoints(span));
  return out;
}

/** ⭐ The text of a span of code points — for the report. */
export function spanText(span: Span): string {
  return `${span.from}-${span.to}`;
}

// ============================================================
// PART 3 — THE EXTRACTION OF THE TABLE OF THE CODE
// ------------------------------------------------------------
// ⭐ The tables are read from the source of the module ⇒ so this
// ⭐ tool carries no list of rules, and it cannot drift with the
// ⭐ module without the report showing the drift.
// ============================================================

/** ⭐⭐⭐ The tables that this tool reads — the others are not rules. */
const KNOWN_TABLES = [
  'DIACRITICS',
  'LETTER_UNIFICATION',
  'DIGIT_UNIFICATION',
  'ARABIC_DIGITS',
  'DEFINITE_ARTICLE',
  'ENDING_RULES',
  'GLUED_PREFIXES',
  'MIN_STEM_LENGTH',
  'ARABIC_STOPWORDS',
];

/** ⭐ The body of a regular expression that is a class of characters. */
export function regexBody(text: string | null): string | null {
  if (text === null) return null;
  const found = /\/\[(.*)\]\/[a-z]*\s*;?\s*$/.exec(text.trim());
  return found ? (found[1] ?? null) : null;
}

/** ⭐⭐⭐ The table that the code really applies. */
export function extractRules(
  file: string,
  source: string,
  scope: readonly Span[],
  extraFiles: readonly { readonly file: string; readonly source: string }[] = [],
): ExtractedRules {
  const code = stripComments(source);
  const errors: string[] = [];

  const diacriticsBody = regexBody(statementOf(code, 'DIACRITICS'));
  if (diacriticsBody === null) errors.push('the module declares no DIACRITICS class');
  const diacritics = diacriticsBody === null ? [] : matchedCodePoints(diacriticsBody, scope);

  const letterStatement = statementOf(code, 'LETTER_UNIFICATION');
  if (letterStatement === null) errors.push('the module declares no LETTER_UNIFICATION map');
  const letterRules = letterStatement === null ? [] : mapPairs(letterStatement);

  const letterClass = classUsedWith(code, 'LETTER_UNIFICATION');
  if (letterClass === null) errors.push('the module never applies LETTER_UNIFICATION to a class');

  const digitStatement = statementOf(code, 'DIGIT_UNIFICATION');
  if (digitStatement === null) errors.push('the module declares no DIGIT_UNIFICATION map');
  const digitRules = digitStatement === null ? [] : mapPairs(digitStatement);

  const digitBody = regexBody(statementOf(code, 'ARABIC_DIGITS'));
  if (digitBody === null) errors.push('the module declares no ARABIC_DIGITS class');
  const digitClass = digitBody === null ? [] : expandClass(digitBody);

  const articleStatement = statementOf(code, 'DEFINITE_ARTICLE');
  if (articleStatement === null) errors.push('the module declares no DEFINITE_ARTICLE');
  const article = articleStatement === null ? '' : (stringLiterals(articleStatement)[0] ?? '');

  const endingStatement = statementOf(code, 'ENDING_RULES');
  if (endingStatement === null) errors.push('the module declares no ENDING_RULES');
  const endingRules = endingStatement === null ? [] : endingRulesOf(endingStatement);

  const prefixStatement = statementOf(code, 'GLUED_PREFIXES');
  if (prefixStatement === null) errors.push('the module declares no GLUED_PREFIXES');
  const gluedPrefixes = prefixStatement === null ? [] : stringLiterals(prefixStatement);

  const stemStatement = statementOf(code, 'MIN_STEM_LENGTH');
  if (stemStatement === null) errors.push('the module declares no MIN_STEM_LENGTH');
  const minStemLength = stemStatement === null ? 0 : Number(stemStatement.trim());

  const stopwordStatement = statementOf(code, 'ARABIC_STOPWORDS');
  if (stopwordStatement === null) errors.push('the module declares no ARABIC_STOPWORDS');
  const stopwordList = stopwordStatement === null ? [] : stringLiterals(stopwordStatement);
  const seen = new Set<string>();
  const stopwordDuplicates: string[] = [];
  for (const word of stopwordList) {
    if (seen.has(word)) {
      stopwordDuplicates.push(word);
      continue;
    }
    seen.add(word);
  }

  // ⭐⭐⭐ The tables that the code carries alone — the ones that the
  // ⭐ contract does not declare ⇒ and that nobody can audit.
  // ⭐⭐⭐ The rule is PRECISE: the table must be able to change the
  // ⭐ form of a word — it is a table of characters, or it takes part
  // ⭐ in a comparison. A table of messages is not a rule.
  const undeclaredTables: { readonly name: string; readonly file: string }[] = [];
  const files = [{ file, source }, ...extraFiles];
  for (const entry of files) {
    const stripped = stripComments(entry.source);
    for (const constant of declaredConstants(stripped)) {
      if (KNOWN_TABLES.includes(constant.name)) continue;
      if (!isArabicText(constant.text)) continue;
      if (!isCharacterTable(constant.text) && !isComparisonTable(stripped, constant.name)) continue;
      undeclaredTables.push({ name: constant.name, file: entry.file });
    }
  }

  return {
    file,
    diacritics,
    letterRules,
    letterClass: letterClass ?? [],
    digitRules,
    digitClass,
    article,
    endingRules,
    gluedPrefixes,
    minStemLength,
    stopwords: [...seen],
    stopwordDuplicates,
    undeclaredTables,
    errors,
  };
}

/** ⭐⭐⭐ Is the constant a table of CHARACTERS? (every value is one letter) */
export function isCharacterTable(text: string): boolean {
  const literals = stringLiterals(text);
  if (literals.length === 0) return false;
  return literals.every((literal) => {
    const characters = [...literal];
    if (characters.length !== 1) return false;
    return isArabicCodePoint(characters[0]!.codePointAt(0) ?? 0);
  });
}

/** ⭐⭐⭐ Does the constant take part in a comparison that shapes a word? */
export function isComparisonTable(source: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const methods = 'has|endsWith|startsWith|includes|replace|test|split|slice|trim';
  const patterns = [
    `\\.(?:${methods})\\(\\s*${escaped}\\b`,
    `${escaped}\\.(?:${methods})\\s*\\(`,
  ];
  return patterns.some((pattern) => new RegExp(pattern).test(source));
}

/** ⭐⭐⭐ The folded endings of a statement — the name avoids the clash. */
function endingRulesOf(text: string): EndingRule[] {
  const out: EndingRule[] = [];
  const pattern = /suffix\s*:\s*'([^'\\]*)'\s*,\s*replacement\s*:\s*(?:'([^'\\]*)'|null)/g;
  let match = pattern.exec(text);
  while (match) {
    out.push({ suffix: match[1]!, replacement: match[2] === undefined ? null : match[2] });
    match = pattern.exec(text);
  }
  return out;
}

// ============================================================
// PART 4 — THE CONTRACT OF THE DOCUMENT
// ------------------------------------------------------------
// ⭐ The contract is ONE fenced block of JSON between two markers
// ⭐ ⇒ so the reader finds it without guessing, and a document
// ⭐ that loses the block is an error and never a silent pass.
// ============================================================

const CONTRACT_BEGIN = '<!-- contract:begin -->';
const CONTRACT_END = '<!-- contract:end -->';

export interface ContractRead {
  readonly contract: Contract | null;
  readonly errors: readonly string[];
}

/** ⭐⭐⭐ Read the contract out of the document. */
export function parseContract(text: string): ContractRead {
  const errors: string[] = [];
  const begin = text.indexOf(CONTRACT_BEGIN);
  const end = text.indexOf(CONTRACT_END);
  if (begin < 0 || end < 0 || end < begin) {
    return {
      contract: null,
      errors: ['the document carries no block of the contract between the two markers'],
    };
  }
  const block = text.slice(begin + CONTRACT_BEGIN.length, end);
  const fenced = /```json\s*([\s\S]*?)```/.exec(block);
  if (!fenced) {
    return { contract: null, errors: ['the block of the contract carries no fence of JSON'] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fenced[1] ?? '');
  } catch (error) {
    return {
      contract: null,
      errors: [`the JSON of the contract cannot be read: ${(error as Error).message}`],
    };
  }
  return buildContract(parsed, errors);
}

/** ⭐⭐⭐ Build the contract — and say what is missing when it is. */
function buildContract(parsed: unknown, errors: string[]): ContractRead {
  if (typeof parsed !== 'object' || parsed === null) {
    return { contract: null, errors: ['the contract is not an object'] };
  }
  const raw = parsed as Record<string, unknown>;

  const version = numberOf(raw['contractVersion'], errors, 'contractVersion');
  const module = textOf(raw['module'], errors, 'module');

  const diacritics = objectOf(raw['diacritics'], errors, 'diacritics');
  const universe = spansOf(diacritics['universe'], errors, 'diacritics.universe');
  const removed = spansOf(diacritics['removed'], errors, 'diacritics.removed');
  const diacriticsWitnesses = witnessesOf(diacritics['witnesses'], errors, 'diacritics.witnesses');

  const letterRules = pairsOf(raw['letterUnification'], errors, 'letterUnification');
  const digitRules = pairsOf(raw['digitUnification'], errors, 'digitUnification');

  const endingRules: (EndingRule & { readonly witness: string; readonly expect: string })[] = [];
  const endings = listOf(raw['endingRules'], errors, 'endingRules');
  endings.forEach((entry, index) => {
    const item = objectOf(entry, errors, `endingRules[${index}]`);
    const replacement = item['replacement'];
    endingRules.push({
      suffix: textOf(item['suffix'], errors, `endingRules[${index}].suffix`),
      replacement: replacement === null ? null : textOf(replacement, errors, `endingRules[${index}].replacement`),
      witness: textOf(item['witness'], errors, `endingRules[${index}].witness`),
      expect: textOf(item['expect'], errors, `endingRules[${index}].expect`),
    });
  });

  const gluedPrefixes: PrefixRule[] = [];
  const prefixes = listOf(raw['gluedPrefixes'], errors, 'gluedPrefixes');
  prefixes.forEach((entry, index) => {
    const item = objectOf(entry, errors, `gluedPrefixes[${index}]`);
    gluedPrefixes.push({
      prefix: textOf(item['prefix'], errors, `gluedPrefixes[${index}].prefix`),
      witness: textOf(item['witness'], errors, `gluedPrefixes[${index}].witness`),
      expect: textOf(item['expect'], errors, `gluedPrefixes[${index}].expect`),
    });
  });

  const articleRaw = objectOf(raw['definiteArticle'], errors, 'definiteArticle');
  const article = {
    article: textOf(articleRaw['article'], errors, 'definiteArticle.article'),
    witness: textOf(articleRaw['witness'], errors, 'definiteArticle.witness'),
    expect: textOf(articleRaw['expect'], errors, 'definiteArticle.expect'),
  };

  const stemRaw = objectOf(raw['minStemLength'], errors, 'minStemLength');
  const minStem = {
    length: numberOf(stemRaw['length'], errors, 'minStemLength.length'),
    witness: textOf(stemRaw['witness'], errors, 'minStemLength.witness'),
    expect: textOf(stemRaw['expect'], errors, 'minStemLength.expect'),
  };

  const stopwords: string[] = [];
  const words = listOf(raw['stopwords'], errors, 'stopwords');
  words.forEach((entry, index) => {
    stopwords.push(textOf(entry, errors, `stopwords[${index}]`));
  });

  const order = witnessesOf(raw['order'], errors, 'order');

  if (errors.length > 0) return { contract: null, errors };

  return {
    contract: {
      version,
      module,
      universe,
      removed,
      diacriticsWitnesses,
      letterRules,
      digitRules,
      endingRules,
      gluedPrefixes,
      article,
      minStem,
      stopwords,
      order,
    },
    errors: [],
  };
}

/** ⭐ A field that must be a text. */
function textOf(value: unknown, errors: string[], name: string): string {
  if (typeof value !== 'string') {
    errors.push(`the contract has no text at ${name}`);
    return '';
  }
  return value;
}

/** ⭐ A field that must be a number. */
function numberOf(value: unknown, errors: string[], name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push(`the contract has no number at ${name}`);
    return 0;
  }
  return value;
}

/** ⭐ A field that must be an object. */
function objectOf(value: unknown, errors: string[], name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    errors.push(`the contract has no object at ${name}`);
    return {};
  }
  return value as Record<string, unknown>;
}

/** ⭐ A field that must be a list. */
function listOf(value: unknown, errors: string[], name: string): unknown[] {
  if (!Array.isArray(value)) {
    errors.push(`the contract has no list at ${name}`);
    return [];
  }
  return value;
}

/** ⭐⭐⭐ The list of the pairs of a map of the contract. */
function pairsOf(value: unknown, errors: string[], name: string): PairRule[] {
  const out: PairRule[] = [];
  listOf(value, errors, name).forEach((entry, index) => {
    const item = objectOf(entry, errors, `${name}[${index}]`);
    out.push({
      from: textOf(item['from'], errors, `${name}[${index}].from`),
      to: textOf(item['to'], errors, `${name}[${index}].to`),
    });
  });
  return out;
}

/** ⭐⭐⭐ The list of the spans of the contract — pairs of code points. */
function spansOf(value: unknown, errors: string[], name: string): Span[] {
  const out: Span[] = [];
  listOf(value, errors, name).forEach((entry, index) => {
    if (!Array.isArray(entry) || entry.length !== 2) {
      errors.push(`the contract has no span at ${name}[${index}]`);
      return;
    }
    const from = entry[0];
    const to = entry[1];
    if (typeof from !== 'number' || typeof to !== 'number') {
      errors.push(`the contract has no span at ${name}[${index}]`);
      return;
    }
    out.push({ from, to });
  });
  return out;
}

/** ⭐⭐⭐ The list of the witnesses of the contract. */
function witnessesOf(value: unknown, errors: string[], name: string): Witness[] {
  const out: Witness[] = [];
  listOf(value, errors, name).forEach((entry, index) => {
    const item = objectOf(entry, errors, `${name}[${index}]`);
    const mode = item['mode'];
    out.push({
      text: textOf(item['text'], errors, `${name}[${index}].text`),
      expect: textOf(item['expect'], errors, `${name}[${index}].expect`),
      note: typeof item['note'] === 'string' ? item['note'] : '',
      mode: mode === 'text' ? 'text' : mode === 'tokens' ? 'tokens' : 'token',
    });
  });
  return out;
}

// ============================================================
// PART 5 — THE COMPARISON
// ------------------------------------------------------------
// ⭐ The two directions are always both reported:
// ⭐ what the code applies and the contract does not declare,
// ⭐ and what the contract declares and the code does not apply.
// ============================================================

export interface Behaviour {
  readonly normalizeArabic: (text: string) => string;
  readonly normalizeArabicToken: (token: string) => string;
  readonly tokenizeArabic: (text: string) => string[];
}

/** ⭐⭐⭐ Compare the two maps of letters — both directions. */
function comparePairs(
  family: string,
  code: readonly PairRule[],
  declared: readonly PairRule[],
  findings: Finding[],
): void {
  const declaredMap = new Map(declared.map((rule) => [rule.from, rule.to]));
  const codeMap = new Map(code.map((rule) => [rule.from, rule.to]));
  for (const rule of code) {
    const wanted = declaredMap.get(rule.from);
    if (wanted === undefined) {
      findings.push({
        kind: 'rule-not-declared',
        family,
        subject: rule.from,
        detail: `the code unifies «${rule.from}» onto «${rule.to}» and the contract does not declare it`,
      });
      continue;
    }
    if (wanted !== rule.to) {
      findings.push({
        kind: 'rule-not-declared',
        family,
        subject: rule.from,
        detail: `the code unifies «${rule.from}» onto «${rule.to}» and the contract declares «${wanted}»`,
      });
      findings.push({
        kind: 'rule-not-applied',
        family,
        subject: rule.from,
        detail: `the contract declares «${rule.from}» onto «${wanted}» and the code unifies it onto «${rule.to}»`,
      });
    }
  }
  for (const rule of declared) {
    if (codeMap.has(rule.from)) continue;
    findings.push({
      kind: 'rule-not-applied',
      family,
      subject: rule.from,
      detail: `the contract declares «${rule.from}» onto «${rule.to}» and the code does not carry it`,
    });
  }
}

/** ⭐⭐⭐ Compare the class that the code applies with the map that it uses. */
function compareClass(
  family: string,
  applied: readonly string[],
  keys: readonly string[],
  findings: Finding[],
): void {
  const inClass = new Set(applied);
  const inKeys = new Set(keys);
  for (const key of keys) {
    if (inClass.has(key)) continue;
    findings.push({
      kind: 'rule-not-in-class',
      family,
      subject: key,
      detail: `the map of the code carries «${key}» and the class that the code applies does not cover it`,
    });
  }
  for (const character of applied) {
    if (inKeys.has(character)) continue;
    findings.push({
      kind: 'rule-not-in-class',
      family,
      subject: character,
      detail: `the class that the code applies covers «${character}» and the map of the code does not carry it`,
    });
  }
}

/** ⭐⭐⭐ Run one witness of the contract on the real module. */
function checkWitness(
  family: string,
  witness: Witness,
  behaviour: Behaviour,
  findings: Finding[],
): void {
  const got =
    witness.mode === 'text'
      ? behaviour.normalizeArabic(witness.text)
      : witness.mode === 'tokens'
        ? behaviour.tokenizeArabic(witness.text).join(' ')
        : behaviour.normalizeArabicToken(witness.text);
  if (got === witness.expect) return;
  findings.push({
    kind: 'witness-failed',
    family,
    subject: witness.text,
    detail: `the contract expects «${witness.expect}» and the code gives «${got}»`,
  });
}

/** ⭐⭐⭐ Compare the folded endings — their content and their order. */
function compareEndings(
  rules: ExtractedRules,
  contract: Contract,
  behaviour: Behaviour,
  findings: Finding[],
): void {
  const keyOf = (rule: EndingRule): string => `${rule.suffix}|${rule.replacement ?? ''}`;
  const codeKeys = rules.endingRules.map(keyOf);
  const declaredKeys = contract.endingRules.map(keyOf);
  for (const rule of rules.endingRules) {
    if (declaredKeys.includes(keyOf(rule))) continue;
    findings.push({
      kind: 'rule-not-declared',
      family: 'ending-rules',
      subject: rule.suffix,
      detail: `the code folds «${rule.suffix}» onto «${rule.replacement ?? 'nothing'}» and the contract does not declare it`,
    });
  }
  for (const rule of contract.endingRules) {
    if (codeKeys.includes(keyOf(rule))) continue;
    findings.push({
      kind: 'rule-not-applied',
      family: 'ending-rules',
      subject: rule.suffix,
      detail: `the contract folds «${rule.suffix}» onto «${rule.replacement ?? 'nothing'}» and the code does not carry it`,
    });
  }
  const sharedCode = rules.endingRules.filter((rule) => declaredKeys.includes(keyOf(rule))).map(keyOf);
  const sharedDeclared = contract.endingRules.filter((rule) => codeKeys.includes(keyOf(rule))).map(keyOf);
  if (sharedCode.join('|') !== sharedDeclared.join('|')) {
    findings.push({
      kind: 'rule-not-applied',
      family: 'ending-rules',
      subject: 'the order of the endings',
      detail: `the code applies «${sharedCode.join(' · ')}» and the contract declares «${sharedDeclared.join(' · ')}»`,
    });
  }
  for (const rule of contract.endingRules) {
    if (!codeKeys.includes(keyOf(rule))) continue;
    const got = behaviour.normalizeArabicToken(rule.witness);
    if (got === rule.expect) continue;
    findings.push({
      kind: 'witness-failed',
      family: 'ending-rules',
      subject: rule.witness,
      detail: `the contract expects «${rule.expect}» for «${rule.witness}» and the code gives «${got}»`,
    });
  }
}

/** ⭐⭐⭐ Compare the function words — and prove that each one is reachable. */
function compareStopwords(
  rules: ExtractedRules,
  contract: Contract,
  behaviour: Behaviour,
  findings: Finding[],
  notices: Notice[],
): void {
  const codeWords = new Set(rules.stopwords);
  const declaredWords = new Set(contract.stopwords);
  for (const word of codeWords) {
    if (declaredWords.has(word)) continue;
    findings.push({
      kind: 'rule-not-declared',
      family: 'stopwords',
      subject: word,
      detail: 'the code drops this function word and the contract does not declare it',
    });
  }
  for (const word of declaredWords) {
    if (codeWords.has(word)) continue;
    findings.push({
      kind: 'rule-not-applied',
      family: 'stopwords',
      subject: word,
      detail: 'the contract declares this function word and the code does not drop it',
    });
  }
  for (const word of rules.stopwordDuplicates) {
    notices.push({
      kind: 'rule-redundant',
      family: 'stopwords',
      subject: word,
      detail: 'the list of the code carries this function word twice',
    });
  }
  for (const word of declaredWords) {
    const normalized = behaviour.normalizeArabic(word);
    if (normalized === word) continue;
    if (declaredWords.has(normalized)) {
      notices.push({
        kind: 'rule-redundant',
        family: 'stopwords',
        subject: word,
        detail: `the entry is written in a form that the tokenizer never produces, and «${normalized}» covers it`,
      });
      continue;
    }
    findings.push({
      kind: 'rule-unreachable',
      family: 'stopwords',
      subject: word,
      detail: 'the entry is written in a form that the tokenizer never produces, and no other entry covers it',
    });
  }
}

/** ⭐⭐⭐ Compare the scope of the scan and the marks that it removes. */
function compareDiacritics(
  rules: ExtractedRules,
  contract: Contract,
  behaviour: Behaviour,
  findings: Finding[],
): void {
  const scope = fromSpans(ARABIC_SPANS);
  const declaredScope = new Set(fromSpans(contract.universe));
  const narrow = scope.filter((code) => !declaredScope.has(code));
  if (narrow.length > 0) {
    findings.push({
      kind: 'rule-not-applied',
      family: 'diacritics-scope',
      subject: 'the scope of the scan',
      detail: `the contract does not cover the code points ${toSpans(narrow).map(spanText).join(' · ')} of the Arabic script`,
    });
  }
  const removed = new Set(fromSpans(contract.removed));
  const applied = new Set(rules.diacritics);
  const notDeclared = [...applied].filter((code) => !removed.has(code));
  if (notDeclared.length > 0) {
    findings.push({
      kind: 'rule-not-declared',
      family: 'diacritics',
      subject: toSpans(notDeclared).map(spanText).join(' · '),
      detail: 'the code removes these code points and the contract does not declare them',
    });
  }
  const notApplied = [...removed].filter((code) => !applied.has(code));
  if (notApplied.length > 0) {
    findings.push({
      kind: 'rule-not-applied',
      family: 'diacritics',
      subject: toSpans(notApplied).map(spanText).join(' · '),
      detail: 'the contract declares these code points and the code does not remove them',
    });
  }
  for (const witness of contract.diacriticsWitnesses) {
    checkWitness('diacritics', witness, behaviour, findings);
  }
}

/** ⭐⭐⭐ THE COMPARISON — the whole drift of the contract. */
export function compareRules(
  rules: ExtractedRules,
  contract: Contract,
  behaviour: Behaviour,
): { readonly findings: Finding[]; readonly notices: Notice[] } {
  const findings: Finding[] = [];
  const notices: Notice[] = [];

  compareDiacritics(rules, contract, behaviour, findings);

  comparePairs('letter-unification', rules.letterRules, contract.letterRules, findings);
  compareClass('letter-unification', rules.letterClass, rules.letterRules.map((rule) => rule.from), findings);
  for (const rule of contract.letterRules) {
    checkWitness(
      'letter-unification',
      { text: rule.from, expect: rule.to, note: '', mode: 'token' },
      behaviour,
      findings,
    );
  }

  comparePairs('digit-unification', rules.digitRules, contract.digitRules, findings);
  compareClass('digit-unification', rules.digitClass, rules.digitRules.map((rule) => rule.from), findings);
  for (const rule of contract.digitRules) {
    checkWitness(
      'digit-unification',
      { text: rule.from, expect: rule.to, note: '', mode: 'token' },
      behaviour,
      findings,
    );
  }

  compareEndings(rules, contract, behaviour, findings);

  const codePrefixes = new Set(rules.gluedPrefixes);
  const declaredPrefixes = new Set(contract.gluedPrefixes.map((rule) => rule.prefix));
  for (const prefix of codePrefixes) {
    if (declaredPrefixes.has(prefix)) continue;
    findings.push({
      kind: 'rule-not-declared',
      family: 'glued-prefixes',
      subject: prefix,
      detail: 'the code strips this glued prefix and the contract does not declare it',
    });
  }
  for (const rule of contract.gluedPrefixes) {
    if (!codePrefixes.has(rule.prefix)) {
      findings.push({
        kind: 'rule-not-applied',
        family: 'glued-prefixes',
        subject: rule.prefix,
        detail: 'the contract declares this glued prefix and the code does not strip it',
      });
      continue;
    }
    const got = behaviour.normalizeArabicToken(rule.witness);
    if (got === rule.expect) continue;
    findings.push({
      kind: 'witness-failed',
      family: 'glued-prefixes',
      subject: rule.witness,
      detail: `the contract expects «${rule.expect}» and the code gives «${got}»`,
    });
  }

  if (rules.article !== contract.article.article) {
    findings.push({
      kind: 'rule-not-declared',
      family: 'definite-article',
      subject: rules.article,
      detail: `the code removes the article «${rules.article}» and the contract declares «${contract.article.article}»`,
    });
    findings.push({
      kind: 'rule-not-applied',
      family: 'definite-article',
      subject: contract.article.article,
      detail: `the contract declares the article «${contract.article.article}» and the code removes «${rules.article}»`,
    });
  }
  const articleGot = behaviour.normalizeArabicToken(contract.article.witness);
  if (articleGot !== contract.article.expect) {
    findings.push({
      kind: 'witness-failed',
      family: 'definite-article',
      subject: contract.article.witness,
      detail: `the contract expects «${contract.article.expect}» and the code gives «${articleGot}»`,
    });
  }

  if (rules.minStemLength !== contract.minStem.length) {
    findings.push({
      kind: 'rule-not-declared',
      family: 'min-stem-length',
      subject: String(rules.minStemLength),
      detail: `the code keeps ${rules.minStemLength} letters and the contract declares ${contract.minStem.length}`,
    });
    findings.push({
      kind: 'rule-not-applied',
      family: 'min-stem-length',
      subject: String(contract.minStem.length),
      detail: `the contract declares ${contract.minStem.length} letters and the code keeps ${rules.minStemLength}`,
    });
  }
  const stemGot = behaviour.normalizeArabicToken(contract.minStem.witness);
  if (stemGot !== contract.minStem.expect) {
    findings.push({
      kind: 'witness-failed',
      family: 'min-stem-length',
      subject: contract.minStem.witness,
      detail: `the contract expects «${contract.minStem.expect}» and the code gives «${stemGot}»`,
    });
  }

  compareStopwords(rules, contract, behaviour, findings, notices);

  for (const witness of contract.order) {
    checkWitness('the order of the steps', witness, behaviour, findings);
  }

  for (const constant of rules.undeclaredTables) {
    findings.push({
      kind: 'rule-not-declared',
      family: 'undeclared-table',
      subject: `${constant.file} · ${constant.name}`,
      detail: 'the code carries a table of the Arabic that the contract does not declare',
    });
  }

  return { findings, notices };
}

// ============================================================
// PART 6 — THE CHECK
// ------------------------------------------------------------
// ⭐ The guard reads the tree and it writes nothing.
// ============================================================

/** ⭐ A call that cannot be answered — the exit code is 2. */
export class BadCall extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BadCall';
  }
}

export interface CheckOptions {
  readonly root: string;
  readonly contractPath: string;
}

/** ⭐⭐⭐ Read a file of the tree — and say what is missing. */
function readFileOf(file: string, label: string): string {
  if (!fs.existsSync(file)) throw new BadCall(`the ${label} ${file} is not on the disk`);
  return fs.readFileSync(file, 'utf8');
}

/** ⭐⭐⭐ The other files of the module — the tables that live beside it. */
function siblingFiles(modulePath: string): { readonly file: string; readonly source: string }[] {
  const folder = nodePath.dirname(modulePath);
  const out: { readonly file: string; readonly source: string }[] = [];
  if (!fs.existsSync(folder)) return out;
  for (const name of fs.readdirSync(folder).sort()) {
    if (!name.endsWith('.ts')) continue;
    const full = nodePath.join(folder, name);
    if (full === modulePath) continue;
    out.push({ file: name, source: fs.readFileSync(full, 'utf8') });
  }
  return out;
}

/** ⭐⭐⭐ The real behaviour of the module — it runs on the witnesses. */
async function loadBehaviour(modulePath: string): Promise<Behaviour> {
  let loaded: Record<string, unknown>;
  try {
    loaded = (await import(pathToFileURL(modulePath).href)) as Record<string, unknown>;
  } catch (error) {
    throw new BadCall(`the module cannot be loaded: ${(error as Error).message}`);
  }
  const normalizeArabic = loaded['normalizeArabic'];
  const normalizeArabicToken = loaded['normalizeArabicToken'];
  const tokenizeArabic = loaded['tokenizeArabic'];
  if (typeof normalizeArabic !== 'function') {
    throw new BadCall('the module exports no normalizeArabic');
  }
  if (typeof normalizeArabicToken !== 'function') {
    throw new BadCall('the module exports no normalizeArabicToken');
  }
  if (typeof tokenizeArabic !== 'function') {
    throw new BadCall('the module exports no tokenizeArabic');
  }
  return {
    normalizeArabic: normalizeArabic as (text: string) => string,
    normalizeArabicToken: normalizeArabicToken as (token: string) => string,
    tokenizeArabic: tokenizeArabic as (text: string) => string[],
  };
}

/** ⭐⭐⭐ THE CHECK — the whole contract in one call. */
export async function checkArabicContract(options: CheckOptions): Promise<CheckResult> {
  const contractText = readFileOf(options.contractPath, 'contract');
  const read = parseContract(contractText);
  if (!read.contract) throw new BadCall(read.errors.join(' · '));
  const contract = read.contract;

  const moduleRelative = contract.module === '' ? 'server/knowledge/arabic.ts' : contract.module;
  const modulePath = nodePath.join(options.root, moduleRelative);
  const source = readFileOf(modulePath, 'module');

  const rules = extractRules(
    moduleRelative,
    source,
    ARABIC_SPANS,
    siblingFiles(modulePath),
  );
  if (rules.errors.length > 0) throw new BadCall(rules.errors.join(' · '));

  const behaviour = await loadBehaviour(modulePath);
  const { findings, notices } = compareRules(rules, contract, behaviour);

  const witnesses =
    contract.diacriticsWitnesses.length +
    contract.letterRules.length +
    contract.digitRules.length +
    contract.endingRules.length +
    contract.gluedPrefixes.length +
    2 +
    contract.order.length;

  return {
    ok: findings.length === 0,
    findings,
    notices,
    rules,
    contract,
    counts: {
      letterRules: rules.letterRules.length,
      digitRules: rules.digitRules.length,
      endingRules: rules.endingRules.length,
      gluedPrefixes: rules.gluedPrefixes.length,
      stopwords: rules.stopwords.length,
      diacritics: rules.diacritics.length,
      witnesses,
    },
  };
}

// ============================================================
// PART 7 — THE REPORT
// ------------------------------------------------------------
// ⭐ The report IS the evidence: it prints the table that the tool
// ⭐ read from the code, so the reader sees the rules and not only
// ⭐ the verdict.
// ============================================================

function cell(text: string): string {
  return text.replace(/\|/g, '/').replace(/\n/g, ' ').trim();
}

/** ⭐⭐⭐ The table of the rules that the code really applies. */
export function renderReport(result: CheckResult, contractPath: string): string {
  const rules = result.rules;
  const contract = result.contract;
  const lines: string[] = [];
  lines.push('# جدول القواعد المستخرَج من الكود — وحدة المعرفة');
  lines.push('');
  lines.push(`المصدر: \`${rules.file}\``);
  lines.push(`العقد: \`${contractPath}\``);
  lines.push(
    `الحكم: **${result.ok ? 'متّفق — لا انحراف' : `انحراف — ${result.findings.length} انحراف`}** · ملاحظات: ${result.notices.length}`,
  );
  lines.push('');

  lines.push('## ① التشكيل والتطويل');
  lines.push('');
  lines.push(`عدد المحارف التي يحذفها الكود: **${rules.diacritics.length}**`);
  lines.push('');
  lines.push('| المدى | العدد |');
  lines.push('|---|---|');
  for (const span of toSpans(rules.diacritics)) {
    lines.push(`| ${span.from}-${span.to} | ${span.to - span.from + 1} |`);
  }
  lines.push('');

  lines.push('## ② توحيد الحروف');
  lines.push('');
  lines.push(`عدد القواعد: **${rules.letterRules.length}**`);
  lines.push('');
  lines.push('| من | إلى |');
  lines.push('|---|---|');
  for (const rule of rules.letterRules) {
    lines.push(`| ${cell(rule.from)} | ${cell(rule.to)} |`);
  }
  lines.push('');

  lines.push('## ③ توحيد الأرقام');
  lines.push('');
  lines.push(`عدد القواعد: **${rules.digitRules.length}**`);
  lines.push('');
  lines.push('| من | إلى |');
  lines.push('|---|---|');
  for (const rule of rules.digitRules) {
    lines.push(`| ${cell(rule.from)} | ${cell(rule.to)} |`);
  }
  lines.push('');

  lines.push('## ④ لاصقة التعريف');
  lines.push('');
  lines.push(`اللاصقة التي يحذفها الكود: **«${rules.article}»**`);
  lines.push('');

  lines.push('## ⑤ النهايات المطوية');
  lines.push('');
  lines.push(`عدد القواعد: **${rules.endingRules.length}**`);
  lines.push('');
  lines.push('| اللاحقة | البديل | الشاهد | الناتج |');
  lines.push('|---|---|---|---|');
  for (const rule of rules.endingRules) {
    const declared = contract?.endingRules.find((entry) => entry.suffix === rule.suffix);
    lines.push(
      `| ${cell(rule.suffix)} | ${cell(rule.replacement ?? 'لا شيء')} | ${cell(declared?.witness ?? '—')} | ${cell(declared?.expect ?? '—')} |`,
    );
  }
  lines.push('');

  lines.push('## ⑥ السوابق اللاصقة');
  lines.push('');
  lines.push(`عدد السوابق: **${rules.gluedPrefixes.length}** — ${rules.gluedPrefixes.join(' · ')}`);
  lines.push('');

  lines.push('## ⑦ أدنى طول للساق');
  lines.push('');
  lines.push(`الطول الذي يحترمه الكود: **${rules.minStemLength}**`);
  lines.push('');

  lines.push('## ⑧ كلمات الدالة');
  lines.push('');
  lines.push(`عدد الكلمات: **${rules.stopwords.length}**`);
  lines.push('');
  lines.push(rules.stopwords.join(' · '));
  lines.push('');

  lines.push('## ⑨ ترتيب الخطوات');
  lines.push('');
  for (const witness of contract?.order ?? []) {
    lines.push(`- «${witness.text}» ⇒ «${witness.expect}» — ${witness.note}`);
  }
  lines.push('');

  if (result.findings.length > 0) {
    lines.push('## الانحرافات');
    lines.push('');
    lines.push('| النوع | العائلة | الموضوع | التفصيل |');
    lines.push('|---|---|---|---|');
    for (const finding of result.findings) {
      lines.push(
        `| \`${finding.kind}\` | ${cell(finding.family)} | ${cell(finding.subject)} | ${cell(finding.detail)} |`,
      );
    }
    lines.push('');
  }

  if (result.notices.length > 0) {
    lines.push('## الملاحظات');
    lines.push('');
    lines.push('| النوع | العائلة | الموضوع | التفصيل |');
    lines.push('|---|---|---|---|');
    for (const notice of result.notices) {
      lines.push(
        `| \`${notice.kind}\` | ${cell(notice.family)} | ${cell(notice.subject)} | ${cell(notice.detail)} |`,
      );
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

// ============================================================
// PART 8 — THE COMMAND
// ------------------------------------------------------------
// ⭐ usage: knowledge-arabic-check [--json] [--root <dir>] [--contract <file>]
// ============================================================

const CONTRACT_RELATIVE = ['docs', 'wave10', 'knowledge', 'ARABIC-CONTRACT.md'];

/** ⭐⭐⭐ The root of the tree — the parent of the folder of the tools. */
function defaultRoot(): string {
  const here = nodePath.dirname(fileURLToPath(import.meta.url));
  return nodePath.resolve(here, '..');
}

/** ⭐⭐⭐ THE CONTRACT OF THE TREE — the one of the tree under test.
 *  ⭐⭐⭐ When that tree has no contract the one that sits beside the
 *  ⭐⭐⭐ tool is read ⇒ so the guard runs against a real tree before
 *  ⭐⭐⭐ the contract is copied into it.
 *  ⭐⭐⭐ The comparison does not change ⇒ so the fallback cannot make
 *  ⭐⭐⭐ a drift disappear.
 *  ⭐⭐⭐ An explicit `--contract` is never replaced ⇒ so a contract
 *  ⭐⭐⭐ that cannot be read still ends with the code 2. */
function defaultContractPath(root: string): string {
  const inRoot = nodePath.join(root, ...CONTRACT_RELATIVE);
  if (fs.existsSync(inRoot)) return inRoot;
  const beside = nodePath.join(defaultRoot(), ...CONTRACT_RELATIVE);
  if (fs.existsSync(beside)) return beside;
  return inRoot;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let root = defaultRoot();
  let contract = '';
  let json = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--root') {
      root = args[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (argument === '--contract') {
      contract = args[index + 1] ?? '';
      index += 1;
      continue;
    }
    throw new BadCall(`the argument «${argument}» is not known`);
  }
  if (root === '') throw new BadCall('the argument --root needs a folder');
  const contractPath =
    contract === '' ? defaultContractPath(nodePath.resolve(root)) : contract;

  const result = await checkArabicContract({ root: nodePath.resolve(root), contractPath });
  if (json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: result.ok,
          counts: result.counts,
          findings: result.findings,
          notices: result.notices,
          rules: result.rules,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(renderReport(result, contractPath));
  }
  process.exit(result.ok ? 0 : 1);
}

// ⭐⭐⭐ The command runs only when this file is the entry point ⇒ so
// ⭐⭐⭐ a test may import the tool without running the command.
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
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`⛔ knowledge-arabic-check — ${message}\n`);
    process.exit(2);
  });
}
