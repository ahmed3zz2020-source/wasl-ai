// ============================================================
// WASL AI — FOUNDATION BUILD 02 — structured logging
// ------------------------------------------------------------
// ⭐ One JSON object per line: the format a log collector can read
//   without a parser.
// ⭐ Every line carries: the timestamp, the level, the service, the
//   event name and the request id (when there is one).
// ⛔ NOTHING SENSITIVE IS EVER LOGGED. The field names are an explicit
//   allow list: a field that is not on the list is dropped, so a new
//   call site cannot leak a passcode, a token, a message body or a
//   personal datum by accident.
// ⛔ The values are scrubbed as well: a value that looks like a
//   session token, a provider key, a bearer header, an e-mail address
//   or a phone number is replaced by a placeholder, and a long free
//   text is replaced by its length and by a fingerprint of it.
// ⛔ The message body of a request is never logged: only the method,
//   the path (without the query string) and the status.
// ============================================================
// ⭐⭐⭐ WAVE 5 (w5-6) — THE CONTRACT MOVED INTO THIS FILE
//   Before this wave the safety of a log line depended on the good
//   will of every call site: a field that was not on the allow list
//   was dropped, and a value was redacted only when it started with
//   the prefix of a session token.
//   ⭐⭐⭐ Now the file itself refuses the dangerous shapes:
//   ⭐⭐⭐ ① a SENSITIVE field name is dropped even when the allow
//   ⭐⭐⭐    list grows later (token · password · secret · api_key ·
//   ⭐⭐⭐    authorization · body · message · phone · email · …),
//   ⭐⭐⭐ ② a value that carries a secret, an e-mail or a phone is
//   ⭐⭐⭐    replaced by a placeholder wherever it is found,
//   ⭐⭐⭐ ③ a long free text (a customer message) is replaced by its
//   ⭐⭐⭐    length and by a fingerprint ⇒ the text is never printed,
//   ⭐⭐⭐ ④ the names of the dropped fields are written in the line
//   ⭐⭐⭐    (never their values) ⇒ a call site that tries to log a
//   ⭐⭐⭐    passcode is visible in the log itself.
// ============================================================

import crypto from 'node:crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_WEIGHT: Readonly<Record<LogLevel, number>> = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
});

/** ⭐ The allow list of the fields that may be written. */
export const ALLOWED_FIELDS: ReadonlySet<string> = new Set([
  'request_id',
  'method',
  'path',
  'status',
  'duration_ms',
  'tenant_id',
  'user_id',
  'session_id',
  'code',
  'reason',
  'profile',
  'host',
  'port',
  'status_code',
  'db_ok',
  'schema_version',
  'uptime_ms',
  'event',
  'detail',
]);

/**
 * ⭐⭐⭐ The fields that are NEVER written, whatever the allow list
 *   says. The name decides ⇒ the value is dropped before it is read.
 */
export const SENSITIVE_FIELDS: ReadonlySet<string> = new Set([
  'token',
  'session_token',
  'refresh_token',
  'id_token',
  'access_token',
  'password',
  'passwd',
  'pwd',
  'passcode',
  'secret',
  'client_secret',
  'api_key',
  'apikey',
  'authorization',
  'auth',
  'bearer',
  'cookie',
  'set_cookie',
  'credential',
  'credentials',
  'private_key',
  'body',
  'message',
  'messages',
  'content',
  'text',
  'prompt',
  'reply',
  'draft',
  'note',
  'attachment',
  'attachments',
  'phone',
  'phone_number',
  'email',
  'e_mail',
  'address',
  'customer_name',
]);

/** ⭐⭐ The fields that hold free text ⇒ they are never printed as they are. */
export const TEXT_FIELDS: ReadonlySet<string> = new Set(['detail', 'reason']);

/** ⭐⭐ The longest value that may be written as it is. */
export const MAX_INLINE_LENGTH = 120;

/** ⭐⭐ The longest free text that may be written as it is. */
export const MAX_TEXT_LENGTH = 40;

/** ⭐⭐ The longest name of an event or of a service that may be written. */
export const MAX_NAME_LENGTH = 64;

/** ⭐⭐⭐ The shapes of a secret — a value that carries one is redacted. */
const SECRET_SHAPES: readonly { readonly id: string; readonly pattern: RegExp }[] = Object.freeze([
  { id: 'session-token', pattern: /\bwsl\.[A-Za-z0-9._-]{4,}/g },
  { id: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}/g },
  { id: 'github-token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})/g },
  { id: 'sk-key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/g },
  { id: 'google-api-key', pattern: /\bAIza[0-9A-Za-z_-]{35}/g },
  { id: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { id: 'aws-access-key-id', pattern: /\bAKIA[0-9A-Z]{16}/g },
  { id: 'private-key', pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/g },
  { id: 'bearer', pattern: /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi },
  { id: 'url-credentials', pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/gi },
  { id: 'assignment', pattern: /\b(?:password|passcode|secret|api[_-]?key)\s*[=:]\s*\S+/gi },
]);

/** ⭐⭐ An e-mail address (a full one is a personal datum). */
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** ⭐⭐ The shape of a phone number (a full one is a personal datum). */
const PHONE_CANDIDATE = /(?<![A-Za-z0-9+])\+?\d[\d\s().-]{6,}\d(?![A-Za-z0-9])/g;

/** ⭐⭐⭐ The marker of a value that was redacted (the wave-3 contract). */
export const REDACTED = '[redacted]';

/** ⭐⭐ The marker of an e-mail address. */
export const REDACTED_EMAIL = '[email]';

/** ⭐⭐ The marker of a phone number. */
export const REDACTED_PHONE = '[phone]';

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ A stable and non-reversible identifier of a value (12 hex chars). */
export function fingerprint(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12);
}

/** ⭐⭐⭐ The length of a value — a length never reveals the value. */
export function lengthOf(value: string): number {
  return value.length;
}

/** ⭐⭐⭐ The first characters of an identifier and its length. */
export function preview(value: string, chars = 4): string {
  const head = value.slice(0, Math.max(0, chars));
  const tail = value.length > head.length ? '...' : '';
  return `${head}${tail}(len ${value.length})`;
}

/** ⭐⭐⭐ The replacement of a free text: its length and its fingerprint. */
export function textFingerprint(value: string): string {
  return `[text len=${value.length} sha256=${fingerprint(value)}]`;
}

/** ⭐⭐⭐ Is the candidate a phone number and not a date and not a time? */
function isPhoneNumber(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '');
  if (digits.length < 9) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate.trim())) return false;
  if (candidate.includes(':')) return false;
  return true;
}

/**
 * ⭐⭐⭐ The scrubber of a value.
 *   A secret, an e-mail or a phone is replaced by its marker, and the
 *   rest of the value is kept ⇒ the line stays readable.
 */
export function scrubText(value: string): string {
  let out = value;
  for (const shape of SECRET_SHAPES) out = out.replace(shape.pattern, REDACTED);
  out = out.replace(EMAIL, REDACTED_EMAIL);
  out = out.replace(PHONE_CANDIDATE, (candidate) => (isPhoneNumber(candidate) ? REDACTED_PHONE : candidate));
  return out;
}

// ------------------------------------------------------------ the model

export interface LogFields {
  readonly [key: string]: string | number | boolean | null | undefined;
}

export interface Logger {
  readonly level: LogLevel;
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

export interface LoggerOptions {
  readonly level: LogLevel;
  readonly service: string;
  /** ⭐ Where the lines go. The default is the standard output. */
  readonly write?: (line: string) => void;
  /** ⭐ Fixed fields added to every line (the request id for example). */
  readonly base?: LogFields;
  /** ⭐⭐ The names of the fields that the base dropped (kept for the children). */
  readonly droppedBase?: readonly string[];
}

/** ⭐⭐⭐ The outcome of the reading of a set of fields. */
interface Picked {
  readonly values: Record<string, string | number | boolean | null>;
  readonly dropped: readonly string[];
}

/** ⭐⭐⭐ The value that is written for a field (never the raw value). */
function sanitizeValue(key: string, value: string | number | boolean | null | undefined): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return '[object]';
  const scrubbed = scrubText(value);
  if (TEXT_FIELDS.has(key)) {
    if (scrubbed.length > MAX_TEXT_LENGTH || /\s/.test(scrubbed)) return textFingerprint(value);
    return scrubbed;
  }
  if (scrubbed.length > MAX_INLINE_LENGTH) return textFingerprint(value);
  return scrubbed;
}

/**
 * ⭐⭐⭐ Read the fields of a call site.
 *   A field that is not on the allow list is dropped, and a field that
 *   is on the sensitive list is dropped even when the allow list grows.
 *   The names of the dropped fields are kept — their values are not.
 */
function pick(fields: LogFields): Picked {
  const values: Record<string, string | number | boolean | null> = {};
  const dropped: string[] = [];
  if (typeof fields !== 'object' || fields === null) return { values, dropped };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (SENSITIVE_FIELDS.has(key) || !ALLOWED_FIELDS.has(key)) {
      dropped.push(key);
      continue;
    }
    values[key] = sanitizeValue(key, value);
  }
  return { values, dropped };
}

/** ⭐⭐⭐ The name of an event or of a service (never a free text). */
function safeName(name: string): string {
  const scrubbed = scrubText(typeof name === 'string' ? name : '');
  if (scrubbed.length > MAX_NAME_LENGTH) return textFingerprint(scrubbed);
  return scrubbed;
}

export function createLogger(options: LoggerOptions): Logger {
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const basePicked = options.base ? pick(options.base) : { values: {}, dropped: [] as string[] };
  const base = basePicked.values;
  const baseDropped: string[] = [...(options.droppedBase ?? []), ...basePicked.dropped];
  const service = safeName(options.service);

  const emit = (level: LogLevel, event: string, fields: LogFields | undefined, extra: LogFields): void => {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[options.level]) return;
    const picked = pick(fields ?? {});
    const extraPicked = pick(extra);
    const dropped = [...baseDropped, ...picked.dropped, ...extraPicked.dropped];
    const record: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level,
      service,
      event: safeName(event),
      ...base,
      ...picked.values,
      ...extraPicked.values,
    };
    if (dropped.length > 0) record['dropped'] = dropped;
    try {
      write(JSON.stringify(record));
    } catch {
      // ⛔ A logging failure must never break a request.
    }
  };

  const logger: Logger = {
    level: options.level,
    debug: (event, fields) => emit('debug', event, fields, {}),
    info: (event, fields) => emit('info', event, fields, {}),
    warn: (event, fields) => emit('warn', event, fields, {}),
    error: (event, fields) => emit('error', event, fields, {}),
    child: (fields) => {
      const childPicked = pick(fields);
      return createLogger({
        level: options.level,
        service: options.service,
        write,
        base: { ...base, ...childPicked.values },
        droppedBase: [...baseDropped, ...childPicked.dropped],
      });
    },
  };
  return logger;
}

/** ⭐ A logger that writes nothing (used by the silent test profile). */
export function createSilentLogger(service = 'wasl-local-api'): Logger {
  return createLogger({ level: 'silent', service, write: () => undefined });
}
