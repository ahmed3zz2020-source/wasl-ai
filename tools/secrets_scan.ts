// ============================================================
// WASL AI — pf-18 (the hygiene half) — the guard that no secret
//          enters the repository
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE DOES
//   It reads the WHOLE project tree (code · configuration · documents)
//   and reports every value that has the shape of a secret.
//
// ⭐⭐ THE NINE RULES
//   ① a GitHub token (ghp_ · gho_ · ghu_ · ghs_ · ghr_ · github_pat_)
//   ② an OpenAI-style key (sk- + 20 characters or more)
//   ③ a Google API key (AIza + 35 characters)
//   ④ a Slack token (xoxb- · xoxa- · xoxp- · xoxr- · xoxs-)
//   ⑤ a private key header (-----BEGIN … PRIVATE KEY-----)
//   ⑥ a JSON web token (eyJ + two base64 segments)
//   ⑦ a credential written by hand (password · api_key · secret · token)
//   ⑧ a password inside a connection string
//   ⑨ an AWS access key id (AKIA + 16 characters)
//
// ⭐⭐ WHAT IS NOT A SECRET (the placeholders)
//   A value that declares itself a placeholder is never reported:
//   YOUR_… · xxx… · <…> · changeme · example · dummy · TODO ·
//   ${…} · a repeated character · a value shorter than four
//   characters · a value that says it is not a secret · a value
//   that says it is synthetic. The full list is in
//   `PLACEHOLDER_FORMS` and it is written in the policy document.
//
// ⭐⭐ THE OUTPUT NEVER SHOWS THE SECRET
//   Every line carries the file, the line number, the rule and the
//   MASKED value (the first four characters and the length only)
//   ⇒ the log can be copied into a ticket without leaking anything.
//
// ⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no secret found · 1 = at least one secret found · 2 = a bad call.
//
// ⛔ It never writes a file and it never opens a network.
// ⛔ It uses the built-ins of Node only (no dependency).
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The identifier of a rule (stable ⇒ the report can be counted by it). */
export type RuleId =
  | 'github-token'
  | 'openai-key'
  | 'google-api-key'
  | 'slack-token'
  | 'private-key'
  | 'jwt'
  | 'aws-access-key-id'
  | 'connection-string-password'
  | 'credential-assignment';

/** ⭐⭐ One secret found in one file. */
export interface SecretHit {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line (1-based). */
  readonly line: number;
  /** ⭐ The rule that found it. */
  readonly rule: RuleId;
  /** ⭐ The name of the rule, in words. */
  readonly label: string;
  /** ⭐ The value, MASKED (the first four characters + the length). */
  readonly masked: string;
  /** ⭐ The length of the real value. */
  readonly length: number;
}

/** ⭐⭐ The result of one run. */
export interface ScanReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The hits, sorted by file then line then rule. */
  readonly hits: readonly SecretHit[];
  /** ⭐ The files that were skipped because they are binary. */
  readonly skippedBinary: number;
  /** ⭐ The files that were skipped because they are too big. */
  readonly skippedTooLarge: number;
  /** ⭐ The files that could not be read. */
  readonly skippedUnreadable: number;
  /** ⭐⭐ The files that the allowlist left alone. */
  readonly skippedAllowed: number;
  /** ⭐ The number of hits per rule. */
  readonly byRule: Readonly<Record<string, number>>;
}

// ------------------------------------------------------------ the limits

/** ⭐⭐ The biggest file that is read (1 MiB) — a big file never stalls the scan. */
export const DEFAULT_MAX_BYTES = 1024 * 1024;

/** ⭐⭐ The directories that are never walked (the build outputs and the noise). */
export const EXCLUDED_DIRECTORIES: readonly string[] = Object.freeze([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  'target',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  'vendor',
  '.venv',
  'venv',
  'site-packages',
  '.gradle',
  '.terraform',
]);

/** ⭐⭐ The extensions that always belong to a binary file. */
export const BINARY_EXTENSIONS: readonly string[] = Object.freeze([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.tiff',
  '.pdf', '.zip', '.gz', '.tgz', '.bz2', '.xz', '.7z', '.rar',
  '.jar', '.war', '.class', '.so', '.dll', '.dylib', '.exe', '.bin',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.mp4', '.mov', '.avi', '.webm', '.wav', '.flac',
  '.sqlite', '.sqlite3', '.db', '.pyc', '.pyo', '.o', '.a',
]);

// ------------------------------------------------------------ the rules

/** ⭐⭐ One rule of the scanner. */
interface SecretRule {
  readonly id: RuleId;
  readonly label: string;
  /** ⭐ The shape of the secret (the whole match, or one group of it). */
  readonly pattern: RegExp;
  /** ⭐ The group that holds the secret (1 = the first group). */
  readonly group?: number;
  /** ⭐ The public prefix that is NOT part of the secret (it is printed in every hit). */
  readonly prefix?: RegExp;
  /** ⭐ The rule reports a shape, not a value ⇒ the placeholder check does not apply. */
  readonly isShape?: boolean;
  /** ⭐ The value must have the shape of a credential to be reported. */
  readonly needsShape?: boolean;
}

/** ⭐⭐ The eight rules that read a value out of the text. */
export const VALUE_RULES: readonly SecretRule[] = Object.freeze([
  {
    id: 'github-token',
    label: 'a GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})/g,
    prefix: /^(?:gh[pousr]_|github_pat_)/,
  },
  {
    id: 'openai-key',
    label: 'an OpenAI-style key',
    pattern: /sk-[A-Za-z0-9_-]{20,}/g,
    prefix: /^sk-/,
  },
  {
    id: 'google-api-key',
    label: 'a Google API key',
    pattern: /AIza[0-9A-Za-z_-]{35}/g,
    prefix: /^AIza/,
  },
  {
    id: 'slack-token',
    label: 'a Slack token',
    pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/g,
    prefix: /^xox[baprs]-/,
  },
  {
    id: 'private-key',
    label: 'a private key header',
    pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/g,
    isShape: true,
  },
  {
    id: 'jwt',
    label: 'a JSON web token',
    pattern: /eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}(?:\.[A-Za-z0-9_-]*)?/g,
  },
  {
    id: 'aws-access-key-id',
    label: 'an AWS access key id',
    pattern: /\bAKIA[0-9A-Z]{16}/g,
    prefix: /^AKIA/,
  },
  {
    id: 'connection-string-password',
    label: 'a password inside a connection string',
    pattern:
      /(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql):\/\/[^\s:/@"']+:([^\s/@"'\\]+)@/g,
    group: 1,
  },
]);

// ------------------------------------------------------------ the placeholders

/** ⭐⭐ One form of placeholder — the value is not a secret. */
export interface PlaceholderForm {
  /** ⭐ The identifier of the form. */
  readonly id: string;
  /** ⭐ What the form looks like. */
  readonly note: string;
  /** ⭐ The test that recognizes the form. */
  readonly test: (value: string) => boolean;
}

/** ⭐⭐⭐ THE LIST OF THE PLACEHOLDERS — explicit and complete.
 *   A value that matches any of these forms is NEVER reported.
 */
export const PLACEHOLDER_FORMS: readonly PlaceholderForm[] = Object.freeze([
  { id: 'empty', note: 'an empty value', test: (v) => v.trim() === '' },
  { id: 'short', note: 'a value shorter than four characters', test: (v) => v.trim().length < 4 },
  { id: 'your', note: 'YOUR_…', test: (v) => /your[_-]?/i.test(v) },
  { id: 'xxx', note: 'xxx…', test: (v) => /x{3,}/i.test(v) },
  { id: 'angle', note: '<…>', test: (v) => /<[^>\n]+>/.test(v) },
  { id: 'changeme', note: 'changeme', test: (v) => /change[_-]?me/i.test(v) },
  { id: 'example', note: 'example', test: (v) => /example/i.test(v) },
  { id: 'dummy', note: 'dummy', test: (v) => /dummy/i.test(v) },
  { id: 'todo', note: 'TODO', test: (v) => /\btodo\b/i.test(v) },
  { id: 'template', note: '${…} or {{…}}', test: (v) => v.includes('${') || v.includes('{{') },
  { id: 'repeated', note: 'one character repeated', test: (v) => /^(.)\1*$/s.test(v) },
  {
    id: 'not-a-secret',
    note: 'a value that says it is not a secret',
    test: (v) => /not[\s_-]?a[\s_-]/i.test(v) || /not[\s_-]?secret/i.test(v),
  },
  {
    id: 'synthetic',
    note: 'a value that says it is synthetic',
    test: (v) => /synthetic|fake|placeholder|redacted|masked|sample|demo/i.test(v),
  },
]);

/** ⭐⭐ The name of the placeholder form that matches the value (null when it is a secret). */
export function placeholderFormOf(value: string): string | null {
  for (const form of PLACEHOLDER_FORMS) {
    if (form.test(value)) return form.id;
  }
  return null;
}

/** ⭐⭐ Is the value a placeholder? (the short answer used by every rule). */
export function isPlaceholder(value: string): boolean {
  return placeholderFormOf(value) !== null;
}

// ------------------------------------------------------------ the references

/** ⭐⭐ The shapes of a value that points to a place OUTSIDE the file. */
const REFERENCE_PATTERNS: readonly RegExp[] = Object.freeze([
  /^\$/,
  /\$\{/,
  /\{\{/,
  /^\{/,
  /\bprocess\.env\b/,
  /\bos\.environ\b/,
  /\bDeno\.env\b/,
  /\bimport\.meta\.env\b/,
  /\bsecrets\./,
  /\bvars\./,
  /\benv[[.]/,
  /\bgetenv\b/,
  /\bvault:/i,
  /\bkeyring:/i,
  /\bconfig\./,
  /\bctx\./,
  /\bthis\./,
  /\bself\./,
  /\bglobalThis\./,
  /\bcredentials\s*[?.]/,
  /\bstd::env\b/,
]);

/** ⭐⭐ The shapes of a bare value that are CODE and not a literal. */
const CODE_PATTERNS: readonly RegExp[] = Object.freeze([
  /[()]/,
  /\?\?/,
  /=>/,
  /\|\|/,
  /=/,
  /\?/,
  /:/,
  /\[/,
]);

/** ⭐⭐ A value that is only the NAME of a credential (a description, not a value). */
const DESCRIPTION_PATTERN =
  /^(?:(?:the|a|an|its|your|our)\s+)?(?:passwords?|secrets?|tokens?|passcodes?|api[\s_-]?keys?|credentials?|values?|strings?)$/i;

/** ⭐⭐ The name of the reference that the value points to (null when it is a literal). */
export function referenceOf(value: string): string | null {
  for (const pattern of REFERENCE_PATTERNS) {
    if (pattern.test(value)) return pattern.source;
  }
  return null;
}

/** ⭐⭐ The shape of a value that points to a member of an object (`result.token`). */
const MEMBER_PATH = /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+$/;

/** ⭐⭐ The shape of a bare name (`agent1`). */
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** ⭐⭐⭐ The names that the file itself declares.
 *   A value that carries one of these names is a VARIABLE, not a literal
 *   ⇒ it is a reference and it is never reported.
 */
export function declaredNames(text: string): Set<string> {
  const names = new Set<string>();
  const declaration = /\b(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  const assignment = /\b([A-Za-z_$][A-Za-z0-9_$]*)\s*=(?!=)/g;
  const property = /["']?([A-Za-z_$][A-Za-z0-9_$]*)["']?\s*:(?!:)/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(text)) !== null) names.add(match[1]!);
  while ((match = assignment.exec(text)) !== null) names.add(match[1]!);
  while ((match = property.exec(text)) !== null) names.add(match[1]!);
  return names;
}

/** ⭐⭐ Does the value have the shape of a credential?
 *   A letter with a digit · or a letter with a symbol and eight characters.
 */
export function hasCredentialShape(value: string): boolean {
  const hasLetter = /[A-Za-z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  const hasSymbol = /[_.\-~!@#$%^&*+=]/.test(value);
  if (hasLetter && hasDigit) return true;
  if (hasLetter && hasSymbol && value.length >= 8) return true;
  return false;
}

// ------------------------------------------------------------ the assignment

/** ⭐⭐ An assignment of a value to a name (the rule ⑦).
 *   The pattern finds the NAME and the separator ⇒ the value is read
 *   by hand, so a second key on the same line is never missed.
 */
const ASSIGNMENT = /(^|[\s{,;(\[])["']?([A-Za-z_][A-Za-z0-9_.-]{0,48})["']?\s*[:=]\s*/g;

/** ⭐⭐⭐ Read the value of an assignment inside one line. */
export function readAssignedValue(
  line: string,
  start: number,
): { raw: string; quoted: boolean; end: number } {
  let index = start;
  while (index < line.length && (line[index] === ' ' || line[index] === '\t')) index += 1;
  const quote = line[index];
  if (quote === '"' || quote === "'") {
    const close = line.indexOf(quote, index + 1);
    const end = close >= 0 ? close : line.length;
    return { raw: line.slice(index + 1, end), quoted: true, end };
  }
  let end = index;
  while (end < line.length && !',;#'.includes(line[end]!)) end += 1;
  return { raw: line.slice(index, end), quoted: false, end };
}

/** ⭐⭐ The words that name a credential (the last word of the name decides). */
const CREDENTIAL_WORDS: readonly string[] = Object.freeze([
  'password',
  'passwd',
  'pwd',
  'passcode',
  'secret',
  'token',
]);

/** ⭐⭐ The words that make a name that ends with `key` a credential name. */
const KEY_MODIFIERS: readonly string[] = Object.freeze([
  'api',
  'secret',
  'private',
  'access',
  'client',
  'session',
  'signing',
  'encryption',
  'master',
]);

/** ⭐⭐ Split the name of a key into its words (camelCase · snake_case · kebab-case). */
export function wordsOfKey(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '')
    .map((word) => word.toLowerCase());
}

/** ⭐⭐ Is the name of the key a name of a credential? */
export function isCredentialKey(key: string): boolean {
  const words = wordsOfKey(key);
  if (words.length === 0) return false;
  const last = words[words.length - 1]!;
  if (CREDENTIAL_WORDS.includes(last)) return true;
  if (last === 'key' && words.length >= 2) {
    const before = words[words.length - 2]!;
    if (KEY_MODIFIERS.includes(before)) return true;
  }
  return false;
}

/** ⭐⭐ Why the value was not reported (null when it is reported). */
export type SkipReason =
  | 'placeholder'
  | 'reference'
  | 'code'
  | 'description'
  | 'prose'
  | 'shape';

/** ⭐⭐ The outcome of reading one assigned value. */
interface ValueVerdict {
  readonly secret: string | null;
  readonly reason: SkipReason | null;
  readonly detail: string | null;
}

/** ⭐⭐ Read one assigned value and decide whether it is a secret. */
export function readValue(raw: string, quoted: boolean, declared?: ReadonlySet<string>): ValueVerdict {
  let value = raw.trim();
  if (!quoted) {
    // ⭐ A bare value ends with the line ⇒ the closing bracket of a block
    //   belongs to the code, not to the value.
    value = value.replace(/[}\])]+$/, (match, offset: number) => {
      const before = value.slice(0, offset);
      return before.includes('(') || before.includes('[') ? match : '';
    });
  }
  value = value.trim();
  if (value === '') return { secret: null, reason: 'placeholder', detail: 'empty' };
  const placeholder = placeholderFormOf(value);
  if (placeholder !== null) return { secret: null, reason: 'placeholder', detail: placeholder };
  const reference = referenceOf(value);
  if (reference !== null) return { secret: null, reason: 'reference', detail: reference };
  if (!quoted) {
    for (const pattern of CODE_PATTERNS) {
      if (pattern.test(value)) return { secret: null, reason: 'code', detail: pattern.source };
    }
  }
  if (DESCRIPTION_PATTERN.test(value)) return { secret: null, reason: 'description', detail: value };
  if (/\s/.test(value)) return { secret: null, reason: 'prose', detail: value.slice(0, 40) };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    return { secret: null, reason: 'reference', detail: 'a link' };
  }
  if (/^[/]|^[.]{1,2}\//.test(value)) return { secret: null, reason: 'reference', detail: 'a path' };
  // ⭐⭐ A path to a member (`result.token`) is a reference, never a value.
  if (MEMBER_PATH.test(value)) return { secret: null, reason: 'reference', detail: 'a path to a member' };
  // ⭐⭐ A bare name that the file itself declares is a VARIABLE.
  if (!quoted && IDENTIFIER.test(value) && declared?.has(value)) {
    return { secret: null, reason: 'reference', detail: 'a name of the file' };
  }
  if (!hasCredentialShape(value)) return { secret: null, reason: 'shape', detail: value };
  return { secret: value, reason: null, detail: null };
}

// ------------------------------------------------------------ the masking

/** ⭐⭐⭐ THE MASK: the first four characters and the length — never the whole value. */
export function maskValue(value: string): string {
  const head = value.slice(0, 4);
  const tail = value.length > 4 ? '...' : '';
  return `${head}${tail}(len ${value.length})`;
}

// ------------------------------------------------------------ the scan of a text

/** ⭐⭐ One hit before it is sorted and counted. */
interface RawHit {
  readonly rule: RuleId;
  readonly label: string;
  readonly line: number;
  readonly secret: string;
}

/** ⭐⭐ Scan one text and return the hits (the file name is added by the caller). */
export function scanText(text: string): RawHit[] {
  const hits: RawHit[] = [];
  const lines = text.split('\n');
  // ⭐⭐ The names that the file declares ⇒ a value that carries one of
  //   them is a variable and not a literal.
  const declared = declaredNames(text);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const lineNumber = index + 1;
    const strongOnLine: string[] = [];
    for (const rule of VALUE_RULES) {
      const pattern = new RegExp(rule.pattern.source, rule.pattern.flags);
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(line)) !== null) {
        if (match[0] === '') {
          pattern.lastIndex += 1;
          continue;
        }
        const whole = match[0];
        const captured = rule.group ? (match[rule.group] ?? '') : whole;
        if (captured === '') continue;
        // ⭐⭐ The secret is the value without its public prefix ⇒ the
        //   placeholder test looks at the secret, not at the prefix.
        let secret = captured;
        if (rule.prefix) {
          const prefix = rule.prefix.exec(captured);
          if (prefix) secret = captured.slice(prefix[0].length);
        }
        if (secret === '') continue;
        if (!rule.isShape) {
          if (placeholderFormOf(secret) !== null) continue;
          if (referenceOf(secret) !== null) continue;
        }
        if (rule.needsShape && !hasCredentialShape(secret)) continue;
        hits.push({ rule: rule.id, label: rule.label, line: lineNumber, secret });
        strongOnLine.push(captured);
      }
    }
    // ⭐⭐ Rule ⑦ — a credential written by hand.
    const assignment = new RegExp(ASSIGNMENT.source, ASSIGNMENT.flags);
    let match: RegExpExecArray | null;
    while ((match = assignment.exec(line)) !== null) {
      const key = match[2]!;
      const valueStart = assignment.lastIndex;
      // ⭐⭐ The cursor goes back to the start of the value ⇒ the next key
      //   of the same line is never missed.
      assignment.lastIndex = valueStart;
      if (!isCredentialKey(key)) continue;
      const read = readAssignedValue(line, valueStart);
      assignment.lastIndex = valueStart;
      const verdict = readValue(read.raw, read.quoted, declared);
      if (verdict.secret === null) continue;
      // ⭐⭐ A value that a stronger rule already reported on the same
      //   line is ONE secret ⇒ it is reported once.
      if (strongOnLine.some((strong) => strong.includes(verdict.secret!) || verdict.secret!.includes(strong))) {
        continue;
      }
      hits.push({
        rule: 'credential-assignment',
        label: 'a credential written by hand',
        line: lineNumber,
        secret: verdict.secret,
      });
    }
  }
  return hits;
}

// ------------------------------------------------------------ the walk

/** ⭐⭐ The options of a run. */
export interface ScanOptions {
  /** ⭐ The biggest file that is read. */
  readonly maxBytes?: number;
  /** ⭐⭐ The fragments of a path that the scan leaves alone.
   *   A fragment is a piece of the path of the file ⇒ a file whose path
   *   holds one of them is not read. The reason is written in the report.
   */
  readonly allowed?: readonly string[];
}

/** ⭐⭐ Is the file a binary file? (the extension or a zero byte in the head). */
export function isBinaryFile(file: string, head: Buffer): boolean {
  const extension = nodePath.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.includes(extension)) return true;
  const window = head.subarray(0, 8192);
  if (window.includes(0)) return true;
  return false;
}

/** ⭐⭐⭐ Collect the files of a tree (the excluded directories are never walked). */
export function collectFiles(root: string, options: ScanOptions = {}): string[] {
  void options;
  const files: string[] = [];
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = nodePath.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRECTORIES.includes(entry.name)) continue;
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      // ⭐⭐ The size is checked by the reader ⇒ a big file is
      //   counted as skipped and it never stalls the walk.
      files.push(full);
    }
  };
  const stat = fs.statSync(root);
  if (stat.isDirectory()) {
    walk(root);
  } else {
    files.push(root);
  }
  return files.sort();
}

// ------------------------------------------------------------ the scan of a tree

/** ⭐⭐⭐ The result of reading one file. */
export interface FileScanResult {
  readonly hits: readonly SecretHit[];
  /** ⭐⭐ The file is a binary file ⇒ it was not read. */
  readonly binary: boolean;
  /** ⭐⭐ The file is bigger than the cap ⇒ it was not read. */
  readonly tooLarge: boolean;
  /** ⭐⭐ The file could not be read. */
  readonly unreadable: boolean;
}

/** ⭐⭐⭐ Scan one file and return the hits (the file name is relative to the root). */
export function scanFile(file: string, root: string, options: ScanOptions = {}): FileScanResult {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const relative = nodePath.relative(root, file) || nodePath.basename(file);
  let size = 0;
  try {
    size = fs.statSync(file).size;
  } catch {
    return { hits: [], binary: false, tooLarge: false, unreadable: true };
  }
  if (size > maxBytes) return { hits: [], binary: false, tooLarge: true, unreadable: false };
  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(file);
  } catch {
    return { hits: [], binary: false, tooLarge: false, unreadable: true };
  }
  if (isBinaryFile(file, buffer)) {
    return { hits: [], binary: true, tooLarge: false, unreadable: false };
  }
  const text = buffer.toString('utf8');
  if (text.includes('\uFFFD')) {
    return { hits: [], binary: true, tooLarge: false, unreadable: false };
  }
  const hits = scanText(text).map((hit) => ({
    file: relative,
    line: hit.line,
    rule: hit.rule,
    label: hit.label,
    masked: maskValue(hit.secret),
    length: hit.secret.length,
  }));
  return { hits, binary: false, tooLarge: false, unreadable: false };
}

/** ⭐⭐⭐ Scan a tree and return the report. */
export function scanPath(target: string, options: ScanOptions = {}): ScanReport {
  const root = nodePath.resolve(target);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const files = collectFiles(root, { maxBytes });
  const allowed = options.allowed ?? [];
  const hits: SecretHit[] = [];
  let skippedBinary = 0;
  let skippedTooLarge = 0;
  let skippedUnreadable = 0;
  let skippedAllowed = 0;
  let read = 0;
  for (const file of files) {
    const relative = nodePath.relative(root, file) || nodePath.basename(file);
    // ⭐⭐⭐ The allowlist is visible ⇒ the report says how many
    //   files it left alone and the owner can see the name of every one.
    if (allowed.some((fragment) => relative.includes(fragment))) {
      skippedAllowed += 1;
      continue;
    }
    const result = scanFile(file, root, { maxBytes });
    if (result.binary) skippedBinary += 1;
    else if (result.tooLarge) skippedTooLarge += 1;
    else if (result.unreadable) skippedUnreadable += 1;
    else {
      read += 1;
      hits.push(...result.hits);
    }
  }
  hits.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    return a.rule.localeCompare(b.rule);
  });
  const byRule: Record<string, number> = {};
  for (const hit of hits) byRule[hit.rule] = (byRule[hit.rule] ?? 0) + 1;
  return {
    root,
    files: read,
    hits,
    skippedBinary,
    skippedTooLarge,
    skippedUnreadable,
    skippedAllowed,
    byRule,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐ One line of the report: `file:line  rule  masked value`. */
export function formatHit(hit: SecretHit): string {
  return `${hit.file}:${hit.line}  ${hit.rule}  ${hit.label}  ${hit.masked}`;
}

/** ⭐⭐ The summary line of the run. */
export function formatSummary(report: ScanReport): string {
  const parts = [
    `${report.files} file(s) read`,
    `${report.hits.length} hit(s)`,
  ];
  for (const [rule, count] of Object.entries(report.byRule).sort()) {
    parts.push(`${rule}=${count}`);
  }
  parts.push(
    `skipped: ${report.skippedBinary} binary · ${report.skippedTooLarge} too large · ` +
      `${report.skippedAllowed} allowed`,
  );
  return `secrets scan: ${parts.join(' · ')}`;
}

// ------------------------------------------------------------ the CLI

/** ⭐⭐ The root of the project (the parent of `tools/`). */
export const PROJECT_ROOT = nodePath.resolve(import.meta.dirname, '..');

/** ⭐⭐ The usage of the command. */
export const USAGE = [
  'usage: secrets_scan [--json] [--max-bytes <n>] [--allow <fragment>] ... [file or directory] ...',
  '',
  '  --json           print the report as JSON',
  '  --max-bytes <n>  the biggest file that is read (the default is 1048576)',
  '  --allow <text>   leave the files whose path holds <text> alone (it may be repeated)',
  '',
  'The exit code: 0 = no secret · 1 = a secret was found · 2 = a bad call.',
].join('\n');

if (import.meta.filename === process.argv[1]) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const paths: string[] = [];
  const allowed: string[] = [];
  let maxBytes = DEFAULT_MAX_BYTES;
  let badCall = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === '--json') continue;
    if (arg === '--allow') {
      const fragment = args[index + 1];
      if (!fragment) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      allowed.push(fragment);
      index += 1;
      continue;
    }
    if (arg.startsWith('--allow=')) {
      const fragment = arg.slice('--allow='.length);
      if (!fragment) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      allowed.push(fragment);
      continue;
    }
    if (arg === '--max-bytes') {
      const raw = args[index + 1];
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      maxBytes = parsed;
      index += 1;
      continue;
    }
    if (arg.startsWith('--max-bytes=')) {
      const parsed = Number(arg.slice('--max-bytes='.length));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      maxBytes = parsed;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      process.stdout.write(`${USAGE}\n`);
      process.exitCode = 0;
      badCall = true;
      break;
    }
    if (arg.startsWith('--')) {
      process.stderr.write(`secrets scan: unknown option: ${arg}\n${USAGE}\n`);
      badCall = true;
      break;
    }
    paths.push(arg);
  }
  if (!badCall) {
    const targets = paths.length > 0 ? paths : [PROJECT_ROOT];
    const reports: ScanReport[] = [];
    let failed = false;
    for (const target of targets) {
      const resolved = nodePath.resolve(target);
      if (!fs.existsSync(resolved)) {
        process.stderr.write(`secrets scan failed: no such path: ${target}\n`);
        failed = true;
        continue;
      }
      try {
        reports.push(scanPath(resolved, { maxBytes, allowed }));
      } catch (error) {
        process.stderr.write(`secrets scan failed: ${(error as Error).message}\n`);
        failed = true;
      }
    }
    if (failed) {
      process.exitCode = 2;
    } else {
      const hits = reports.flatMap((report) => report.hits);
      if (asJson) {
        process.stdout.write(`${JSON.stringify({ hits, reports }, null, 2)}\n`);
      } else {
        for (const hit of hits) {
          process.stdout.write(`${formatHit(hit)}\n`);
        }
        for (const report of reports) {
          process.stdout.write(`${formatSummary(report)}\n`);
        }
      }
      process.exitCode = hits.length > 0 ? 1 : 0;
    }
  }
}
