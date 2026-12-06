// ============================================================
// WASL AI — الموجة السادسة (w6-3) — تدقيق لغة رسالة الخطأ
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   ① it reads `server/api/server.ts` and extracts EVERY error site:
//      every answer that carries `ok: false` (the answer that goes
//      to the browser) and every text that stays inside the process
//      (the logs of a failure and the raw code of the engine),
//   ② it classifies every site — `user_facing` (the message reaches
//      the browser) · `internal_only` (the message is written in the
//      log only) · `technical` (the text is not a sentence but an
//      identifier: a code, a field, a state, a value of the request)
//      — and it says whether the text is Arabic today,
//   ③ it prints the table and, with `--json`, it prints (or writes)
//      the machine table `docs/wave6/error-language/error-language.json`.
// ⭐ THE OUTPUT IS REPRODUCIBLE: the same file gives the same sites,
//   in the same order, with the same texts.
// ⛔ It NEVER writes the repository (except the file of `--out`, which
//    is the table of this task) and it NEVER opens a network, a
//    server or a database.
// ⛔ It is a STATIC read of the source: a finding is a PROOF that the
//    text is written in the code, not a judgement of the running server.
// ⭐ EXIT CODES (a correct exit code is part of the contract):
//   0 ⇒ the audit ran and EVERY site is classified,
//   1 ⇒ a site has NO classification, or a user-facing message has
//        NO Arabic proposal ⇒ the table is not ready to be signed,
//   2 ⇒ the arguments or the files are wrong (nothing was read).
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐ The three classes of the audit (the fourth one is the failure). */
export const CLASSIFICATIONS = ['user_facing', 'internal_only', 'technical', 'unclassified'] as const;

/** ⭐ The class of one error site. */
export type Classification = (typeof CLASSIFICATIONS)[number];

/** ⭐ Where the text of the site goes. */
export type Reach = 'browser' | 'log';

/** ⭐ The form of the text of the site. */
export type Form = 'prose' | 'token' | 'echoed_value' | 'engine_text' | 'unclassified';

/** ⭐ What the proposal does with the site. */
export type Action = 'translate' | 'keep' | 'exclude';

/** ⭐ One error site of the source. */
export interface ErrorSite {
  /** ⭐ The file of the site (relative to the root of the repository). */
  readonly file: string;
  /** ⭐ The line of the site (1-based). */
  readonly line: number;
  /** ⭐ The route that the site answers (null ⇒ the site is outside a route). */
  readonly route: string | null;
  /** ⭐ Where the site sits. */
  readonly scope: 'handler' | 'router_fallback' | 'dispatch' | 'log';
  /** ⭐ Where the text goes. */
  readonly reach: Reach;
  /** ⭐ The form of the text. */
  readonly form: Form;
  /** ⭐ The class of the site. */
  readonly classification: Classification;
  /** ⭐ The text as it is written today (the literal, or the expression). */
  readonly current: string;
  /** ⭐ The expression of the message in the source. */
  readonly expression: string;
  /** ⭐ The code of the error, as it is written today. */
  readonly code: string;
  /** ⭐ The status of the answer (null ⇒ the status is not a number). */
  readonly status: number | null;
  /** ⭐ Is the text Arabic today? (null ⇒ it cannot be resolved). */
  readonly isArabic: boolean | null;
  /** ⭐ Why the site has this class (one line, in Arabic). */
  readonly reason: string;
  /** ⭐ What the proposal does with the site. */
  readonly action: Action;
  /** ⭐ The Arabic text that the proposal suggests. */
  readonly proposedAr: string;
  /** ⭐ The Arabic of every variant (the dynamic sites have many). */
  readonly proposedArVariants: readonly string[];
  /** ⭐ The file where the text of the site really lives. */
  readonly sourceFile: string;
  /** ⭐ Can this tool apply the proposal? (only a literal of the audited file can) */
  readonly applicable: boolean;
  /** ⭐ The line of the answer that holds the site (the `return` of the answer). */
  readonly answerLine: number;
  /** ⭐ Every text the site can carry (the dynamic sites have many). */
  readonly variants: readonly string[];
  /** ⭐ The start of the message literal (a byte offset in the file). */
  readonly spanStart: number;
  /** ⭐ The end of the message literal (a byte offset in the file). */
  readonly spanEnd: number;
}

/** ⭐ The result of the whole audit. */
export interface AuditResult {
  /** ⭐ The file that was read. */
  readonly file: string;
  /** ⭐ The sha256 of the file at the moment of the audit. */
  readonly sha256: string;
  /** ⭐ Every site, in the order of the file. */
  readonly sites: readonly ErrorSite[];
  /** ⭐ The number of sites of every class. */
  readonly counts: Record<Classification, number>;
  /** ⭐ The sites that have NO class. */
  readonly unclassified: readonly ErrorSite[];
  /** ⭐ The user-facing sites that have NO Arabic proposal. */
  readonly withoutProposal: readonly ErrorSite[];
}

// ------------------------------------------------------------ the helpers

/** ⭐ Any Arabic letter (the range of the Arabic block). */
export const ARABIC_LETTER = /[\u0600-\u06FF]/;

/** ⭐ True when the text holds at least one Arabic letter. */
export function hasArabic(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

/** ⭐ The declared token of a code (the rule of `isDeclaredToken` of the server). */
export const DECLARED_TOKEN = /^[a-z][a-z0-9_]{2,63}$/;

/** ⭐ The messages that the server declares for a status (`CLIENT_MESSAGE_BY_STATUS`). */
export const DECLARED_STATUS_MESSAGES: Readonly<Record<number, string>> = {
  400: 'invalid_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'body_too_large',
  429: 'too_many_requests',
};

/**
 * ⭐⭐⭐ THE TABLE OF THE PROPOSAL — the Arabic of every English text
 *   that reaches the browser today.
 *   ⭐ The key is the CURRENT text, byte for byte (the tool reports a
 *   text that is not in this table ⇒ the proposal can never drift
 *   away from the source).
 *   ⭐ The value is the Arabic that the owner can sign.
 *   ⭐⭐⭐ THE DEFAULT: the proposal does NOT change the product — the
 *   applied text stays English until the owner signs.
 */
export const PROPOSED_AR: Readonly<Record<string, string>> = {
  'actor_id is required': 'معرّف الموظف مطلوب',
  'body is required': 'نصّ الرسالة مطلوب',
  'to is required': 'الحالة الهدف مطلوبة',
  'the version is required': 'رقم النسخة مطلوب',
  'the name is not valid': 'الاسم غير صالح',
  'the email is not valid': 'البريد الإلكتروني غير صالح',
  'the phone is not valid': 'رقم الهاتف غير صالح',
  'no field to change': 'لا يوجد حقل واحد لتغييره',
  'the customer was changed by another employee': 'العميل عُدّل من موظف آخر',
  'display_name is required': 'اسم العميل مطلوب',
  'the state is not known': 'الحالة غير معروفة',
  'request_id is required': 'معرّف الطلب مطلوب',
  'tenant_id, user_id and passcode are required': 'معرّف الشركة ومعرّف الموظف وكلمة السر مطلوبة',
  'the login service is saturated, retry in a moment': 'خدمة الدخول مشغولة — أعد المحاولة بعد لحظات',
  'too many failed login attempts': 'محاولات الدخول الفاشلة كثيرة — انتظر قليلاً',
  'the subject is required': 'عنوان التذكرة مطلوب',
  'customer_id is required': 'معرّف العميل مطلوب',
  'the state is not declared': 'الحالة غير معلنة',
  'the priority is not declared': 'الأولوية غير معلنة',
  'the conversation belongs to another customer': 'المحادثة تخصّ عميلاً آخر',
  'the assignee is not an active member of this company': 'المُكلَّف ليس موظفاً نشطاً في هذه الشركة',
  'the ticket changed in the meantime': 'التذكرة تغيّرت في هذه الأثناء',
  'the assignee is not in this company': 'المُكلَّف ليس في هذه الشركة',
  'the subject is not valid': 'عنوان التذكرة غير صالح',
  'the state is not declared: ${to}': 'الحالة غير معلنة: ${to}',
  'the current state is not declared: ${from}': 'الحالة الحالية غير معلنة: ${from}',
  'the transition is not allowed: ${from} -> ${to}': 'الانتقال غير مسموح: ${from} -> ${to}',
  'the operation of the ticket is not declared: ${ticketOperation}': 'عملية التذكرة غير معلنة: ${ticketOperation}',
};

/** ⭐ The expressions whose value is an identifier of the request. */
const ECHOED_VALUES = new Set(['ref', 'path', 'customerId', 'conversationRef']);

/** ⭐ The expressions whose value is the reason that the core wrote. */
const CORE_REASONS = new Set(['decision.reason', 'assign.reason', 'base.reason']);

/** ⭐ The expression whose value is the message of the ticket state. */
const TICKET_ERROR_MESSAGE = 'error.message';

// ------------------------------------------------------------ the scanner

/** ⭐ The text with the comments blanked (the length and the lines do not move). */
export function maskComments(text: string): string {
  const out = text.split('');
  let index = 0;
  const size = text.length;
  while (index < size) {
    const char = text[index];
    if (char === '"' || char === "'" || char === '`') {
      const quote = char;
      index += 1;
      while (index < size) {
        if (text[index] === '\\') {
          index += 2;
          continue;
        }
        if (text[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (char === '/' && index + 1 < size && text[index + 1] === '/') {
      let end = text.indexOf('\n', index);
      end = end < 0 ? size : end;
      for (let position = index; position < end; position += 1) out[position] = ' ';
      index = end;
      continue;
    }
    if (char === '/' && index + 1 < size && text[index + 1] === '*') {
      let end = text.indexOf('*/', index + 2);
      end = end < 0 ? size : end + 2;
      for (let position = index; position < end; position += 1) {
        if (out[position] !== '\n') out[position] = ' ';
      }
      index = end;
      continue;
    }
    index += 1;
  }
  return out.join('');
}

/** ⭐ The map of the braces of the text (the open index ⇒ the close index). */
export interface BraceMap {
  readonly closeOf: Map<number, number>;
  readonly parentOf: Map<number, number>;
  readonly opens: readonly number[];
}

/** ⭐ The map of the braces (the strings are skipped, the comments are masked). */
export function buildBraceMap(code: string): BraceMap {
  const closeOf = new Map<number, number>();
  const parentOf = new Map<number, number>();
  const stack: number[] = [];
  const opens: number[] = [];
  let index = 0;
  while (index < code.length) {
    const char = code[index];
    if (char === '"' || char === "'" || char === '`') {
      const quote = char;
      index += 1;
      while (index < code.length) {
        if (code[index] === '\\') {
          index += 2;
          continue;
        }
        if (code[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (char === '{') {
      parentOf.set(index, stack.length > 0 ? stack[stack.length - 1] : -1);
      stack.push(index);
      opens.push(index);
    } else if (char === '}') {
      const open = stack.pop();
      if (open !== undefined) closeOf.set(open, index);
    }
    index += 1;
  }
  return { closeOf, parentOf, opens };
}

/** ⭐ One entry of an object literal. */
export interface Entry {
  readonly key: string;
  readonly value: string;
  /** ⭐ The start of the value (an offset in the text that was given). */
  readonly valueStart: number;
  /** ⭐ The end of the value (exclusive). */
  readonly valueEnd: number;
}

/** ⭐ Split the body of an object literal into its `key: value` entries. */
export function splitEntries(body: string, base = 0): Entry[] {
  const entries: Entry[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  let currentStart = base;
  let started = false;
  let index = 0;

  const flush = (end: number): void => {
    const trimmed = current.trim();
    if (!trimmed) {
      current = '';
      return;
    }
    const lead = current.length - current.trimStart().length;
    const absStart = currentStart + lead;
    const match = /^([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*)$/.exec(trimmed);
    if (match) {
      const valueStart = absStart + (match[0].length - match[2].length);
      entries.push({ key: match[1], value: match[2], valueStart, valueEnd: valueStart + match[2].length });
      current = '';
      return;
    }
    const shorthand = /^([A-Za-z_$][\w$]*)$/.exec(trimmed);
    if (shorthand) {
      entries.push({ key: shorthand[1], value: shorthand[1], valueStart: absStart, valueEnd: absStart + trimmed.length });
      current = '';
      return;
    }
    entries.push({ key: '__spread__', value: trimmed, valueStart: absStart, valueEnd: absStart + trimmed.length });
    current = '';
  };

  while (index < body.length) {
    const char = body[index];
    if (quote !== null) {
      current += char;
      if (char === '\\') {
        current += body[index + 1] ?? '';
        index += 2;
        continue;
      }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      current += char;
      index += 1;
      continue;
    }
    if (char === '{' || char === '[' || char === '(') depth += 1;
    else if (char === '}' || char === ']' || char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      flush(base + index);
      currentStart = base + index + 1;
      index += 1;
      continue;
    }
    if (!started) {
      currentStart = base + index;
      started = true;
    }
    current += char;
    index += 1;
  }
  if (current.trim()) flush(base + body.length);
  return entries;
}

/** ⭐ The line of the source that holds the index (1-based). */
export function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** ⭐ The index of the `}` that closes the `{` at `start` (the strings are aware). */
export function matchingBrace(text: string, start: number): number {
  let depth = 0;
  let index = start;
  let quote: string | null = null;
  while (index < text.length) {
    const char = text[index];
    if (quote !== null) {
      if (char === '\\') {
        index += 2;
        continue;
      }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      index += 1;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
    index += 1;
  }
  return -1;
}

// ------------------------------------------------------------ the router

/** ⭐ One frame of the router (an `if` that holds a route). */
interface Frame {
  readonly line: number;
  readonly condition: string;
  readonly start: number;
  readonly end: number;
  readonly parent: Frame | null;
  depthBefore: number;
}

/** ⭐ The body of the method whose signature matches the pattern. */
export function methodBody(text: string, pattern: RegExp): { body: string; start: number; offset: number } {
  const match = pattern.exec(text);
  if (!match) throw new Error(`the method ${pattern.source} was not found`);
  const brace = text.indexOf('{', match.index + match[0].length);
  if (brace < 0) throw new Error(`the method ${pattern.source} has no body`);
  const close = matchingBrace(text, brace);
  const start = text.slice(0, match.index).split('\n').length;
  return { body: text.slice(brace + 1, close), start, offset: brace + 1 };
}

/** ⭐ The frames of the router of the server. */
function parseFrames(code: string): { frames: Frame[]; start: number; offset: number; end: number } {
  const { body, start, offset } = methodBody(code, /async\s+#route\s*\(/);
  const close = matchingBrace(code, offset - 1);
  const lines = body.split('\n');
  const frames: Frame[] = [];
  const stack: Frame[] = [];
  let depth = 0;
  let lineOffset = offset;
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const stripped = raw.trim();
    const condition = /^if\s*\((.*)\)\s*\{$/.exec(stripped);
    if (condition) {
      const frame: Frame = {
        line: start + index,
        condition: condition[1],
        start: lineOffset + raw.length + 1,
        end: lineOffset + raw.length + 1,
        parent: stack.length > 0 ? stack[stack.length - 1] : null,
        depthBefore: depth,
      };
      stack.push(frame);
      frames.push(frame);
    }
    depth += (raw.match(/\{/g) ?? []).length - (raw.match(/\}/g) ?? []).length;
    while (stack.length > 0 && stack[stack.length - 1].depthBefore >= depth) {
      const frame = stack.pop() as Frame;
      frame.end = lineOffset;
      frame.depthBefore = depth - 1;
    }
    lineOffset += raw.length + 1;
  }
  return { frames, start, offset, end: close };
}

/** ⭐ The frames of the router — an empty set when the file has no router. */
function safeFrames(code: string): { frames: Frame[]; start: number; offset: number; end: number } {
  try {
    return parseFrames(code);
  } catch {
    return { frames: [], start: 0, offset: 0, end: 0 };
  }
}

/** ⭐ The ranges of the private methods of the class (the name ⇒ the body). */
export function handlerRanges(code: string): Map<string, { start: number; end: number; line: number }> {
  const ranges = new Map<string, { start: number; end: number; line: number }>();
  const pattern = /\n  (?:async\s+)?#([A-Za-z0-9_]+)\s*\(/g;
  let match = pattern.exec(code);
  while (match) {
    const name = match[1];
    const brace = code.indexOf('{', match.index + match[0].length);
    if (brace >= 0) {
      const close = matchingBrace(code, brace);
      if (close > 0) {
        ranges.set(name, {
          start: brace + 1,
          end: close,
          line: code.slice(0, match.index).split('\n').length,
        });
      }
    }
    match = pattern.exec(code);
  }
  return ranges;
}

/** ⭐ The paths of the allow list of the console (the `UI_FILES` map). */
function uiFilePaths(code: string): string[] {
  const block = /const UI_FILES[^=]*=\s*Object\.freeze\(\{([\s\S]*?)\n\}\);/.exec(code);
  if (!block) return [];
  return [...block[1].matchAll(/'([^']+)'\s*:\s*\{\s*file:/g)].map((item) => item[1]);
}

/** ⭐ The paths a frame of the router registers (the chain of the parents). */
function buildPaths(frame: Frame): string[] {
  const chain: Frame[] = [];
  let cursor: Frame | null = frame;
  while (cursor) {
    chain.unshift(cursor);
    cursor = cursor.parent;
  }
  const segments = new Map<number, string>();
  const params = new Set<number>();
  let length: number | null = null;
  for (const item of chain) {
    const condition = item.condition;
    for (const hit of condition.matchAll(/segments\[(\d+)\]\s*===\s*'([^']+)'/g)) {
      segments.set(Number(hit[1]), hit[2]);
    }
    for (const hit of condition.matchAll(/segments\[(\d+)\](?!\s*===)/g)) {
      params.add(Number(hit[1]));
    }
    const found = /segments\.length\s*===\s*(\d+)/.exec(condition);
    if (found) length = Math.max(length ?? 0, Number(found[1]));
  }
  const literalPaths = [...frame.condition.matchAll(/path\s*===\s*'([^']+)'/g)].map((item) => item[1]);
  if (literalPaths.length > 0 && segments.size === 0) {
    return literalPaths.map((item) => normalizePath(item));
  }
  const maxIndex = Math.max(...[...segments.keys(), ...params, -1]);
  const total = length ?? maxIndex + 1;
  const parts = ['/api'];
  for (let index = 1; index < total; index += 1) {
    if (segments.has(index)) {
      parts.push(`/${segments.get(index)}`);
      continue;
    }
    if (!params.has(index)) return [];
    parts.push(`/{${parameterName(chain, index)}}`);
  }
  return [normalizePath(parts.join(''))];
}

/** ⭐ The name of a parameter of the path (the name of the variable that holds it). */
function parameterName(chain: readonly Frame[], index: number): string {
  for (const item of [...chain].reverse()) {
    const chunk = item.start < item.end ? item.end - item.start : 0;
    const text = chunk > 0 ? '' : '';
    void text;
    const pattern = new RegExp(`const\\s+([A-Za-z0-9_]+)\\s*=\\s*decodeURIComponent\\(segments\\[${index}\\]\\)`);
    const found = pattern.exec(frameText.get(item) ?? '');
    if (found) return found[1];
  }
  return 'param';
}

/** ⭐ The text of a frame (the code between its start and its end). */
const frameText = new WeakMap<Frame, string>();

/** ⭐ The path without its last slash (the path of the server). */
function normalizePath(value: string): string {
  if (value.length > 1) return value.replace(/\/+$/, '');
  return value || '/';
}

/** ⭐ One route of the router. */
interface Route {
  readonly method: string;
  readonly path: string;
  readonly handler: string | null;
}

/** ⭐ Every route the router registers. */
function parseRoutes(code: string, frames: readonly Frame[]): Route[] {
  const uiPaths = uiFilePaths(code);
  const routes: Route[] = [];
  const seen = new Set<string>();
  for (const frame of frames) {
    const method = /method\s*===\s*'([A-Z]+)'/.exec(frame.condition);
    if (!method) continue;
    const chunk = code.slice(frame.start, frame.end);
    const calls = [...chunk.matchAll(/this\.#([A-Za-z0-9_]+)\s*\(/g)];
    const returned: string[] = [];
    for (const call of calls) {
      const boundary = Math.max(
        chunk.lastIndexOf(';', call.index),
        chunk.lastIndexOf('{', call.index),
        chunk.lastIndexOf('}', call.index),
      );
      if (chunk.slice(boundary, call.index).includes('return')) returned.push(call[1]);
    }
    const handler = returned.length > 0 ? returned[returned.length - 1] : calls.length > 0 ? calls[calls.length - 1][1] : null;
    const paths = frame.condition.includes('UI_FILES[path]') ? uiPaths : buildPaths(frame);
    for (const path of paths) {
      const key = `${method[1]} ${path}`;
      if (seen.has(key)) continue;
      seen.add(key);
      routes.push({ method: method[1], path, handler });
    }
  }
  routes.sort((left, right) =>
    left.path === right.path ? left.method.localeCompare(right.method) : left.path.localeCompare(right.path),
  );
  return routes;
}

// ------------------------------------------------------------ the sources

/** ⭐ The reasons of the refusals of the core (read from `src/core/authorization.ts`). */
export function coreReasons(repoRoot: string): string[] {
  const file = path.join(repoRoot, 'src', 'core', 'authorization.ts');
  if (!fs.existsSync(file)) return [];
  const text = maskComments(fs.readFileSync(file, 'utf8'));
  const reasons: string[] = [];
  for (const match of text.matchAll(/deny\(\s*'[a-z0-9_]+'\s*,\s*'([^']*)'\s*\)/g)) reasons.push(match[1]);
  for (const match of text.matchAll(/deny\(\s*'[a-z0-9_]+'\s*,\s*`([^`]*)`\s*\)/g)) reasons.push(match[1]);
  return reasons;
}

/** ⭐ The messages of the ticket state (read from `server/tickets/states.ts`). */
export function ticketStateMessages(repoRoot: string): string[] {
  const file = path.join(repoRoot, 'server', 'tickets', 'states.ts');
  if (!fs.existsSync(file)) return [];
  const text = maskComments(fs.readFileSync(file, 'utf8'));
  const messages: string[] = [];
  for (const match of text.matchAll(/new TicketStateError\(\s*'[a-z0-9_]+'\s*,\s*`([^`]*)`\s*\)/g)) messages.push(match[1]);
  return messages;
}

/** ⭐ The message of the policy of the ticket (read from `server/tickets/policy.ts`). */
export function ticketPolicyMessages(repoRoot: string): string[] {
  const file = path.join(repoRoot, 'server', 'tickets', 'policy.ts');
  if (!fs.existsSync(file)) return [];
  const text = maskComments(fs.readFileSync(file, 'utf8'));
  const messages: string[] = [];
  for (const match of text.matchAll(/new TicketPolicyError\(\s*'[a-z0-9_]+'\s*,\s*`([^`]*)`\s*\)/g)) messages.push(match[1]);
  return messages;
}

// ------------------------------------------------------------ the classes

/** ⭐ The class of one site (the rule of the three classes). */
export function classify(site: { reach: Reach; form: Form }): Classification {
  if (site.reach === 'log') return 'internal_only';
  if (site.form === 'unclassified') return 'unclassified';
  if (site.form === 'prose') return 'user_facing';
  return 'technical';
}

// ------------------------------------------------------------ the audit

interface RawSite {
  readonly index: number;
  readonly line: number;
  readonly answerLine: number;
  readonly route: string | null;
  readonly scope: 'handler' | 'router_fallback' | 'dispatch' | 'log';
  readonly reach: Reach;
  readonly code: string;
  readonly expression: string;
  readonly current: string;
  readonly status: number | null;
  readonly spanStart: number;
  readonly spanEnd: number;
  readonly variants: readonly string[];
  readonly sourceFile: string;
  readonly literal: boolean;
}

/** ⭐ The value of a literal (the quotes are removed). */
export function literalValue(expression: string): { text: string; quoted: boolean } {
  const trimmed = expression.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === "'" || first === '"' || first === '`') && first === last) {
      return { text: trimmed.slice(1, -1), quoted: true };
    }
  }
  return { text: trimmed, quoted: false };
}

/** ⭐ The audit of one source file. */
export function auditSource(
  rawText: string,
  options: { file: string; repoRoot: string },
): AuditResult {
  const code = maskComments(rawText);
  const braces = buildBraceMap(code);
  const router = safeFrames(code);
  for (const frame of router.frames) frameText.set(frame, code.slice(frame.start, frame.end));
  const routes = parseRoutes(code, router.frames);
  const ranges = handlerRanges(code);
  const dispatchRange = ranges.get('dispatch');

  const core = coreReasons(options.repoRoot);
  const ticketStates = ticketStateMessages(options.repoRoot);
  const ticketPolicy = ticketPolicyMessages(options.repoRoot);

  const raw: RawSite[] = [];

  // ⭐⭐ The answers that carry `ok: false` (the answer that goes out).
  const envelopePattern = /\bok\s*:\s*false/g;
  let envelope = envelopePattern.exec(code);
  while (envelope) {
    const site = readEnvelope(code, braces, envelope.index, rawText, options, core, ticketStates, ticketPolicy);
    if (site) raw.push(site);
    envelope = envelopePattern.exec(code);
  }

  // ⭐⭐ The logs that carry the text of a failure (the text that stays inside).
  const logPattern = /this\.#logger\.(error|warn)\s*\(\s*'([^']+)'/g;
  let log = logPattern.exec(code);
  while (log) {
    const line = lineOf(code, log.index);
    raw.push({
      index: log.index,
      line,
      answerLine: line,
      route: null,
      scope: 'log',
      reach: 'log',
      code: log[2],
      expression: log[2],
      current: log[2],
      status: null,
      spanStart: byteOffset(rawText, log.index),
      spanEnd: byteOffset(rawText, log.index + log[0].length),
      variants: [log[2]],
      sourceFile: options.file,
      literal: true,
    });
    log = logPattern.exec(code);
  }

  // ⭐⭐ The raw code of the engine (the SQLSTATE) — it never goes to the client.
  const clientCodeRange = ranges.get('clientCodeOf');
  const enginePattern = /=\s*errorCodeOf\(/g;
  let engine = enginePattern.exec(code);
  while (engine) {
    if (!clientCodeRange || (engine.index < clientCodeRange.start || engine.index > clientCodeRange.end)) {
      const line = lineOf(code, engine.index);
      raw.push({
        index: engine.index,
        line,
        answerLine: line,
        route: null,
        scope: 'handler',
        reach: 'log',
        code: 'errorCodeOf',
        expression: 'errorCodeOf(error)',
        current: 'errorCodeOf(error)',
        status: null,
        spanStart: byteOffset(rawText, engine.index),
        spanEnd: byteOffset(rawText, engine.index + engine[0].length),
        variants: ['errorCodeOf(error)'],
        sourceFile: options.file,
        literal: false,
      });
    }
    engine = enginePattern.exec(code);
  }

  // ⭐⭐ The route of every site (the handler that holds it).
  for (const site of raw) {
    const inDispatch = dispatchRange !== undefined && site.index > dispatchRange.start && site.index < dispatchRange.end;
    if (inDispatch) {
      (site as { scope: string }).scope = 'dispatch';
      continue;
    }
    const hits: string[] = [];
    for (const route of routes) {
      if (!route.handler) continue;
      const range = ranges.get(route.handler);
      if (!range) continue;
      if (site.index > range.start && site.index < range.end) hits.push(`${route.method} ${route.path}`);
    }
    if (hits.length > 0) {
      (site as { route: string | null }).route = hits.join(' · ');
      continue;
    }
    if (site.index > router.offset && site.index < router.end) {
      (site as { scope: string }).scope = 'router_fallback';
    }
  }

  raw.sort((left, right) => left.index - right.index);

  const sites: ErrorSite[] = raw.map((item) => {
    const form = formOf(item, core, ticketStates, ticketPolicy);
    const classification = classify({ reach: item.reach, form });
    const isArabic = isArabicOf(item, core, ticketStates, ticketPolicy);
    const { action, proposedAr, proposedArVariants, reason } = proposalOf(
      item,
      form,
      classification,
      isArabic,
      core,
      ticketStates,
      ticketPolicy,
    );
    return {
      file: options.file,
      line: item.line,
      answerLine: item.answerLine,
      route: item.route,
      scope: item.scope,
      reach: item.reach,
      form,
      classification,
      current: item.current,
      expression: item.expression,
      code: item.code,
      status: item.status,
      isArabic,
      reason,
      action,
      proposedAr,
      proposedArVariants,
      sourceFile: item.sourceFile,
      applicable: item.literal && action === 'translate',
      variants: item.variants,
      spanStart: item.spanStart,
      spanEnd: item.spanEnd,
    };
  });

  const counts: Record<Classification, number> = {
    user_facing: 0,
    internal_only: 0,
    technical: 0,
    unclassified: 0,
  };
  for (const site of sites) counts[site.classification] += 1;

  const unclassified = sites.filter((site) => site.classification === 'unclassified');
  const withoutProposal = sites.filter((site) => site.classification === 'user_facing' && !site.proposedAr);

  return {
    file: options.file,
    sha256: crypto.createHash('sha256').update(Buffer.from(rawText, 'utf8')).digest('hex'),
    sites,
    counts,
    unclassified,
    withoutProposal,
  };
}

/** ⭐ The byte offset of a character index (the file is written in UTF-8). */
function byteOffset(text: string, index: number): number {
  return Buffer.byteLength(text.slice(0, index), 'utf8');
}

/** ⭐ The form of the text of a site. */
function formOf(
  item: RawSite,
  core: readonly string[],
  ticketStates: readonly string[],
  ticketPolicy: readonly string[],
): Form {
  if (item.reach === 'log') return 'token';
  const expression = item.expression.trim();
  if (expression.startsWith('clientMessageOf(')) return 'token';
  if (ECHOED_VALUES.has(expression)) return 'echoed_value';
  if (CORE_REASONS.has(expression)) {
    if (core.length === 0) return 'unclassified';
    return core.every((text) => DECLARED_TOKEN.test(text)) ? 'token' : 'prose';
  }
  if (expression === TICKET_ERROR_MESSAGE) {
    const family = [...ticketStates, ...ticketPolicy];
    if (family.length === 0) return 'unclassified';
    return family.every((text) => DECLARED_TOKEN.test(text)) ? 'token' : 'prose';
  }
  const literal = literalValue(expression);
  if (!literal.quoted) return 'unclassified';
  if (DECLARED_TOKEN.test(literal.text)) return 'token';
  return 'prose';
}

/** ⭐ Is the text of the site Arabic today? */
function isArabicOf(
  item: RawSite,
  core: readonly string[],
  ticketStates: readonly string[],
  ticketPolicy: readonly string[],
): boolean | null {
  if (item.reach === 'log') return null;
  const expression = item.expression.trim();
  if (expression.startsWith('clientMessageOf(')) {
    return Object.values(DECLARED_STATUS_MESSAGES).every((text) => hasArabic(text));
  }
  if (ECHOED_VALUES.has(expression)) return null;
  const family = CORE_REASONS.has(expression)
    ? core
    : expression === TICKET_ERROR_MESSAGE
      ? [...ticketStates, ...ticketPolicy]
      : [];
  if (family.length > 0) {
    const arabic = family.filter((text) => hasArabic(text)).length;
    if (arabic === family.length) return true;
    if (arabic === 0) return false;
    return null;
  }
  const literal = literalValue(expression);
  if (!literal.quoted) return null;
  return hasArabic(literal.text);
}

/** ⭐ The proposal of the site (the action, the Arabic, and the reason). */
function proposalOf(
  item: RawSite,
  form: Form,
  classification: Classification,
  isArabic: boolean | null,
  core: readonly string[],
  ticketStates: readonly string[],
  ticketPolicy: readonly string[],
): { action: Action; proposedAr: string; proposedArVariants: string[]; reason: string } {
  if (item.reach === 'log') {
    return {
      action: 'exclude',
      proposedAr: '',
      proposedArVariants: [],
      reason: 'النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم',
    };
  }
  if (form === 'unclassified' || classification === 'unclassified') {
    return {
      action: 'exclude',
      proposedAr: '',
      proposedArVariants: [],
      reason: 'الموقع بلا تصنيف — الأداة ترفض أن تخمّن',
    };
  }
  if (form === 'token') {
    return {
      action: 'exclude',
      proposedAr: '',
      proposedArVariants: [],
      reason: 'النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2)',
    };
  }
  if (form === 'echoed_value') {
    return {
      action: 'exclude',
      proposedAr: '',
      proposedArVariants: [],
      reason: 'النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم',
    };
  }
  if (isArabic === true) {
    return {
      action: 'keep',
      proposedAr: item.current,
      proposedArVariants: item.variants,
      reason: 'النصّ عربي بالفعل — لا تغيير',
    };
  }

  // ⭐⭐ The dynamic sites: the proposal is the proposal of every variant.
  const family = CORE_REASONS.has(item.expression.trim())
    ? core
    : item.expression.trim() === TICKET_ERROR_MESSAGE
      ? [...ticketStates, ...ticketPolicy]
      : [item.current];
  const variants = family.map((text) => PROPOSED_AR[text] ?? '');
  const known = variants.filter((text) => text.length > 0);
  const dynamic = family.length > 1;
  if (known.length === family.length) {
    const source = dynamic ? item.sourceFile : item.file;
    return {
      action: 'translate',
      proposedAr: variants[0],
      proposedArVariants: variants,
      reason: dynamic
        ? `نصّ إنجليزي يصل إلى المستخدم — النصّ يعيش في ${source} (يحتاج موافقة على ملف آخر)`
        : 'نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي',
    };
  }
  return {
    action: 'translate',
    proposedAr: '',
    proposedArVariants: variants,
    reason: 'نصّ إنجليزي يصل إلى المستخدم — لا يوجد مقترح عربي بعد',
  };
}

/** ⭐ Read one answer that carries `ok: false`. */
function readEnvelope(
  code: string,
  braces: BraceMap,
  index: number,
  rawText: string,
  options: { file: string },
  core: readonly string[],
  ticketStates: readonly string[],
  ticketPolicy: readonly string[],
): RawSite | null {
  const open = enclosingOpen(braces, index);
  if (open < 0) return null;
  const close = braces.closeOf.get(open);
  if (close === undefined) return null;
  const entries = splitEntries(code.slice(open + 1, close), open + 1);
  const errorEntry = entries.find((entry) => entry.key === 'error');
  if (!errorEntry) return null;
  const inner = errorEntry.value.trim();
  if (!inner.startsWith('{')) return null;
  const innerStart = errorEntry.valueStart + errorEntry.value.indexOf('{');
  const innerEnd = errorEntry.valueStart + errorEntry.value.lastIndexOf('}') + 1;
  const innerEntries = splitEntries(code.slice(innerStart + 1, innerEnd - 1), innerStart + 1);
  const codeEntry = innerEntries.find((entry) => entry.key === 'code');
  const messageEntry = innerEntries.find((entry) => entry.key === 'message');
  if (!messageEntry) return null;

  const status = statusOf(code, braces, open);
  const literalMessage = literalValue(messageEntry.value);
  const expression = messageEntry.value.trim();
  const isDynamic = CORE_REASONS.has(expression) || expression === TICKET_ERROR_MESSAGE;
  const variants = isDynamic
    ? CORE_REASONS.has(expression)
      ? [...core]
      : [...ticketStates, ...ticketPolicy]
    : [literalMessage.text];
  const sourceFile = isDynamic
    ? expression === TICKET_ERROR_MESSAGE
      ? 'server/tickets/states.ts'
      : 'src/core/authorization.ts'
    : options.file;

  return {
    index,
    line: lineOf(code, index),
    answerLine: answerLineOf(code, open),
    route: null,
    scope: 'handler',
    reach: 'browser',
    code: codeEntry ? codeEntry.value.trim() : '',
    expression,
    current: isDynamic ? expression : literalMessage.text,
    status,
    spanStart: byteOffset(rawText, messageEntry.valueStart),
    spanEnd: byteOffset(rawText, messageEntry.valueEnd),
    variants,
    sourceFile,
    literal: literalMessage.quoted,
  };
}

/** ⭐ The line of the answer that holds the site (the `return` of the answer). */
function answerLineOf(code: string, open: number): number {
  const before = code.slice(0, open);
  const found = /\breturn\b[^{;]*$/.exec(before);
  if (!found) return lineOf(code, open);
  return lineOf(code, found.index);
}

/** ⭐ The innermost brace that holds the index. */
function enclosingOpen(braces: BraceMap, index: number): number {
  const opens = braces.opens;
  let low = 0;
  let high = opens.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (opens[middle] < index) {
      found = opens[middle];
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  while (found >= 0) {
    const close = braces.closeOf.get(found);
    if (close !== undefined && close > index) return found;
    found = braces.parentOf.get(found) ?? -1;
  }
  return -1;
}

/** ⭐ The status of the answer (the nearest ancestor that holds a `status`). */
function statusOf(code: string, braces: BraceMap, open: number): number | null {
  let cursor: number | undefined = open;
  while (cursor !== undefined && cursor >= 0) {
    const close = braces.closeOf.get(open === cursor ? cursor : cursor);
    if (close === undefined) break;
    const literal = code.slice(cursor + 1, close);
    const entries = splitEntries(literal, cursor + 1);
    const statusEntry = entries.find((entry) => entry.key === 'status');
    if (statusEntry) {
      const value = statusEntry.value.trim();
      return /^\d{3}$/.test(value) ? Number(value) : null;
    }
    cursor = braces.parentOf.get(cursor);
  }
  return null;
}

// ------------------------------------------------------------ the output

/** ⭐ The summary of the audit (the numbers that the screen shows). */
export function summarise(result: AuditResult): string {
  const lines: string[] = [];
  lines.push(`الملف: ${result.file}`);
  lines.push(`البصمة: ${result.sha256}`);
  lines.push(`مواقع الخطأ: ${result.sites.length}`);
  lines.push(`  user_facing: ${result.counts.user_facing}`);
  lines.push(`  internal_only: ${result.counts.internal_only}`);
  lines.push(`  technical: ${result.counts.technical}`);
  lines.push(`  unclassified: ${result.counts.unclassified}`);
  const arabic = result.sites.filter((site) => site.isArabic === true).length;
  const english = result.sites.filter((site) => site.isArabic === false).length;
  const unknown = result.sites.filter((site) => site.isArabic === null).length;
  lines.push(`نصّ عربي اليوم: ${arabic}`);
  lines.push(`نصّ إنجليزي اليوم: ${english}`);
  lines.push(`لغة غير قابلة للتحديد: ${unknown}`);
  const translate = result.sites.filter((site) => site.action === 'translate').length;
  const keep = result.sites.filter((site) => site.action === 'keep').length;
  const exclude = result.sites.filter((site) => site.action === 'exclude').length;
  lines.push(`مقترح عربي (translate): ${translate}`);
  lines.push(`يبقى كما هو (keep): ${keep}`);
  lines.push(`بلا مقترح (exclude): ${exclude}`);
  return lines.join('\n');
}

/** ⭐ The table of the audit (the screen). */
export function renderReport(result: AuditResult): string {
  const lines: string[] = [];
  lines.push(`${result.file} · ${result.sites.length} موقع خطأ`);
  lines.push('');
  for (const site of result.sites) {
    const arabic = site.isArabic === true ? 'نعم' : site.isArabic === false ? 'لا' : 'غير محدد';
    lines.push(
      `${site.file}:${site.line} · ${site.classification} · ${JSON.stringify(site.current)} · عربي: ${arabic}`,
    );
  }
  lines.push('');
  lines.push(summarise(result));
  return lines.join('\n');
}

/** ⭐ The table of the proposal (the markdown of the document of the task). */
export function renderProposalTable(result: AuditResult): string {
  const lines: string[] = [];
  lines.push('| # | الموقع | المسار | التصنيف | الرسالة الحالية | عربي الآن | النصّ العربي المقترح | سبب التصنيف | الإجراء |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  result.sites.forEach((site, index) => {
    const arabic = site.isArabic === true ? 'نعم' : site.isArabic === false ? 'لا' : 'غير محدد';
    const current = site.current.replace(/\|/g, '\\|');
    const proposal = site.proposedAr.replace(/\|/g, '\\|');
    lines.push(
      `| ${index + 1} | ${site.file}:${site.line} | ${site.route ?? '—'} | ${site.classification} | ${current} | ${arabic} | ${proposal || '—'} | ${site.reason} | ${site.action} |`,
    );
  });
  return lines.join('\n');
}

/** ⭐ The machine table (the JSON of the task). */
export function renderJson(result: AuditResult): string {
  const payload = {
    schema: 'wasl.error-language/1',
    file: result.file,
    sha256: result.sha256,
    counts: result.counts,
    totals: {
      sites: result.sites.length,
      translate: result.sites.filter((site) => site.action === 'translate').length,
      keep: result.sites.filter((site) => site.action === 'keep').length,
      exclude: result.sites.filter((site) => site.action === 'exclude').length,
      unclassified: result.unclassified.length,
      withoutProposal: result.withoutProposal.length,
    },
    sites: result.sites.map((site) => ({
      line: site.line,
      classification: site.classification,
      current: site.current,
      proposed_ar: site.proposedAr,
      sha256: result.sha256,
      file: site.file,
      answer_line: site.answerLine,
      route: site.route,
      scope: site.scope,
      reach: site.reach,
      form: site.form,
      code: site.code,
      status: site.status,
      is_arabic: site.isArabic,
      action: site.action,
      applicable: site.applicable,
      source_file: site.sourceFile,
      reason: site.reason,
      expression: site.expression,
      variants: site.variants,
      proposed_ar_variants: site.proposedArVariants,
      span_start: site.spanStart,
      span_end: site.spanEnd,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

// ------------------------------------------------------------ the command

/** ⭐ The command of the tool. */
export function main(argv: readonly string[]): number {
  const args = [...argv];
  let repo = path.resolve(import.meta.dirname, '..');
  let file = '';
  let json = false;
  let out = '';
  let markdown = '';
  while (args.length > 0) {
    const arg = args.shift() as string;
    if (arg === '--repo') repo = path.resolve(args.shift() ?? '.');
    else if (arg === '--file') file = path.resolve(args.shift() ?? '.');
    else if (arg === '--json') json = true;
    else if (arg === '--out') out = path.resolve(args.shift() ?? '.');
    else if (arg === '--markdown') markdown = path.resolve(args.shift() ?? '.');
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: error-language-audit.ts [--repo <dir>] [--file <path>] [--json] [--out <path>] [--markdown <path>]\n',
      );
      return 0;
    } else {
      process.stderr.write(`الوسيط غير معروف: ${arg}\n`);
      return 2;
    }
  }
  const target = file || path.join(repo, 'server', 'api', 'server.ts');
  if (!fs.existsSync(target)) {
    process.stderr.write(`الملف غير موجود: ${target}\n`);
    return 2;
  }
  const raw = fs.readFileSync(target, 'utf8');
  const relative = path.relative(repo, target) || target;
  const result = auditSource(raw, { file: relative.split(path.sep).join('/'), repoRoot: repo });

  if (out) {
    fs.writeFileSync(out, renderJson(result));
    process.stdout.write(`written: ${out}\n`);
  }
  if (markdown) {
    fs.writeFileSync(markdown, `${renderProposalTable(result)}\n`);
    process.stdout.write(`written: ${markdown}\n`);
  }
  if (json) process.stdout.write(renderJson(result));
  else process.stdout.write(`${renderReport(result)}\n`);

  if (result.unclassified.length > 0) {
    process.stderr.write(`مواقع بلا تصنيف: ${result.unclassified.length}\n`);
    return 1;
  }
  if (result.withoutProposal.length > 0) {
    process.stderr.write(`رسائل تصل إلى المستخدم بلا مقترح عربي: ${result.withoutProposal.length}\n`);
    return 1;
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
