// ============================================================
// WASL AI — w7-5 — the periodic monitoring check (pf-17 · the local half)
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS IS: one READ-ONLY command that reads the ALERT
//   LOG (the "sink" — a JSONL file, one event per line) and answers
//   the only question the owner has: "is there something that needs
//   my attention right now?"
//
// ⭐⭐⭐ THE COMMAND:
//     node --experimental-strip-types tools/wasl-monitor-check.ts --sink <file>
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT:
//   0 ⇒ nothing needs the attention of the owner,
//   1 ⇒ at least one warning,
//   2 ⇒ at least one critical event,
//   3 ⇒ THE CHECK ITSELF FAILED (the sink is missing · a line is
//       corrupt · an event cannot be classified · the configuration
//       file is refused) ⇒ ⇒ ⇒ THERE IS NO SILENT PASS.
// ⭐ The precedence of the codes is 3 ⇒ 2 ⇒ 1 ⇒ 0: a check that
//   could not read everything says 3 even when it also found a
//   critical event ⇒ ⇒ ⇒ because a half-read log is not a result.
//
// ⭐⭐⭐ THE CLASSIFICATION (the rule — adjustable in a file):
//   ① the NAME of the event, when the configuration file holds a
//      rule for it (the rule of the owner wins),
//   ② else the LEVEL of the event (debug · info · warn · error),
//   ③ else the DURATION of the event (a slow request escalates),
//   ④ else UNKNOWN ⇒ the check fails ⇒ the exit code is 3.
//
// ⛔ IT SENDS NOTHING: no e-mail · no WhatsApp · no HTTP · no
//   external service · no subscription · no Internet at all. The
//   output is the terminal and nothing else.
// ⛔ IT PRINTS NO SECRET: an event is printed by its IDENTIFIER and
//   by its FINGERPRINT (the same rule as `server/log.ts`) ⇒ ⇒ ⇒ the
//   value of a sensitive field never reaches the output. The fields
//   that are printed are the fields of the allow list of
//   `server/log.ts` and no other.
// ⛔ IT IS READ-ONLY: it reads one file (and one optional file of
//   rules) and it writes NOTHING.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package · no database ·
//   no network.
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐ The three severities an event can carry. */
export type Severity = 'normal' | 'warning' | 'critical';

/** ⭐⭐⭐ The fourth one: `unknown` ⇒ the check failed, not the event. */
export type Classification = Severity | 'unknown';

/** ⭐ The severities a rule may name (the order is the order of the escalation). */
export const SEVERITIES: readonly Severity[] = Object.freeze(['normal', 'warning', 'critical']);

// ⭐⭐⭐ THE EXIT CODES — the contract of the command.
export const EXIT_OK = 0;
export const EXIT_WARNING = 1;
export const EXIT_CRITICAL = 2;
export const EXIT_FAILED = 3;

// ------------------------------------------------------------ the rules

/**
 * ⭐⭐⭐ THE RULE IN FORCE — it is read from a file and it is the
 *   whole content of the decision of this tool.
 */
export interface MonitorConfig {
  readonly version: number;
  /** ⭐ The level of the event ⇒ its severity (`error` ⇒ `critical`). */
  readonly levels: ReadonlyMap<string, Severity>;
  /** ⭐ The name of the event ⇒ its severity (the rule of the owner wins). */
  readonly events: ReadonlyMap<string, Severity>;
  /** ⭐ The duration from which a request is slow (null ⇒ no rule). */
  readonly durationWarningMs: number | null;
  /** ⭐ The duration from which a request is critical (null ⇒ no rule). */
  readonly durationCriticalMs: number | null;
}

/**
 * ⭐⭐⭐ The warning threshold of the duration — it is NOT invented
 *   here: it is the threshold of `docs/ops-pilot-package/monitoring-design.md`
 *   §3 (row 3 — the response time) that the repository already uses.
 */
export const DEFAULT_DURATION_WARNING_MS = 500;

/**
 * ⭐⭐⭐ The critical threshold of the duration — the same source:
 *   `docs/ops-pilot-package/monitoring-design.md` §3 (row 3).
 */
export const DEFAULT_DURATION_CRITICAL_MS = 2000;

/** ⭐ The levels of the logger of the server (`server/log.ts`). */
const BUILTIN_LEVELS: readonly (readonly [string, Severity])[] = Object.freeze([
  ['debug', 'normal'],
  ['info', 'normal'],
  ['warn', 'warning'],
  ['error', 'critical'],
] as const);

/** ⭐⭐⭐ The built-in rule — the one that is in force without a file. */
export function defaultConfig(): MonitorConfig {
  return {
    version: 1,
    levels: new Map<string, Severity>(BUILTIN_LEVELS),
    events: new Map<string, Severity>(),
    durationWarningMs: DEFAULT_DURATION_WARNING_MS,
    durationCriticalMs: DEFAULT_DURATION_CRITICAL_MS,
  };
}

/** ⭐ The keys that a configuration file may hold (any other key is refused). */
export const CONFIG_KEYS: readonly string[] = Object.freeze([
  'version',
  'levels',
  'events',
  'duration_ms',
]);

/** ⭐ The result of the reading of a configuration file. */
export type ConfigResult =
  | { readonly ok: true; readonly config: MonitorConfig }
  | { readonly ok: false; readonly code: string; readonly detail: string };

// ------------------------------------------------------------ the secrets

/** ⭐⭐⭐ The marker of a value that was redacted (the rule of `server/log.ts`). */
export const REDACTED = '[redacted]';
/** ⭐⭐⭐ The marker of an e-mail address. */
export const REDACTED_EMAIL = '[email]';
/** ⭐⭐⭐ The marker of a phone number. */
export const REDACTED_PHONE = '[phone]';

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

/** ⭐ An e-mail address (a full one is a personal datum). */
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** ⭐ The shape of a phone number (a full one is a personal datum). */
const PHONE_CANDIDATE = /(?<![A-Za-z0-9+])\+?\d[\d\s().-]{6,}\d(?![A-Za-z0-9])/g;

/** ⭐⭐⭐ Is the candidate a phone number and not a date and not a time? */
function isPhoneNumber(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '');
  if (digits.length < 9) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate.trim())) return false;
  if (candidate.includes(':')) return false;
  return true;
}

/** ⭐⭐⭐ The scrubber of a value (the rule of `server/log.ts`). */
export function scrubText(value: string): string {
  let out = value;
  for (const shape of SECRET_SHAPES) out = out.replace(shape.pattern, REDACTED);
  out = out.replace(EMAIL, REDACTED_EMAIL);
  out = out.replace(PHONE_CANDIDATE, (candidate) =>
    isPhoneNumber(candidate) ? REDACTED_PHONE : candidate,
  );
  return out;
}

/** ⭐⭐⭐ A stable and non-reversible identifier of a value (12 hex chars). */
export function fingerprintOf(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12);
}

/** ⭐⭐⭐ The replacement of a free text: its length and its fingerprint. */
export function textFingerprint(value: string): string {
  return `[text len=${value.length} sha256=${fingerprintOf(value)}]`;
}

/** ⭐ The longest name that may be printed as it is. */
export const MAX_NAME_LENGTH = 64;

/**
 * ⭐⭐⭐ The name of an event or of a service — never a free text and
 *   never a secret: it is scrubbed and it is shortened to its
 *   fingerprint when it is too long (the rule of `server/log.ts`).
 */
export function safeName(name: string, max: number = MAX_NAME_LENGTH): string {
  const scrubbed = scrubText(typeof name === 'string' ? name : '');
  if (scrubbed.length > max) return textFingerprint(scrubbed);
  return scrubbed;
}

// ------------------------------------------------------------ the events

/** ⭐⭐⭐ One event of the log — it never holds a value of a sensitive field. */
export interface MonitorEvent {
  /** ⭐ The line of the file (the number the operator finds with an editor). */
  readonly line: number;
  /** ⭐ The classification of the event. */
  readonly severity: Classification;
  /** ⭐ The identifier of the event (its name). */
  readonly identifier: string;
  /** ⭐ The service that wrote it (null when the line holds none). */
  readonly service: string | null;
  /** ⭐⭐⭐ The fingerprint of the line (never the line itself). */
  readonly fingerprint: string;
  /** ⭐ The timestamp of the event (null when the line holds none). */
  readonly timestamp: string | null;
  /** ⭐ The HTTP status (null when the line holds none). */
  readonly status: number | null;
  /** ⭐ The duration of the event in milliseconds (null when the line holds none). */
  readonly durationMs: number | null;
  /** ⭐⭐⭐ The code of the reason when the event is `unknown` (never a value). */
  readonly reason: string | null;
}

/** ⭐ The reading of the sink. */
export interface SinkRead {
  readonly events: readonly MonitorEvent[];
  readonly failure: string | null;
  readonly failureDetail: string | null;
  readonly lines: number;
}

/** ⭐ The counts of the classifications. */
export interface MonitorCounts {
  readonly normal: number;
  readonly warning: number;
  readonly critical: number;
  readonly unknown: number;
}

/** ⭐⭐⭐ The report of the check. */
export interface MonitorReport {
  readonly tool: string;
  readonly sink: string;
  readonly configPath: string | null;
  readonly since: string | null;
  readonly config: MonitorConfig;
  readonly events: readonly MonitorEvent[];
  readonly counts: MonitorCounts;
  readonly failure: string | null;
  readonly failureDetail: string | null;
  readonly exitCode: number;
}

// ------------------------------------------------------------ the configuration

/** ⭐⭐⭐ Is this value a severity that a rule may name? */
export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

/** ⭐⭐⭐ The reading of a map of severities (`levels` or `events`). */
function parseSeverityMap(
  value: unknown,
  name: string,
): { readonly ok: true; readonly map: Map<string, Severity> } | { readonly ok: false; readonly code: string; readonly detail: string } {
  const map = new Map<string, Severity>();
  if (value === undefined) return { ok: true, map };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      ok: false,
      code: `monitor_config_${name}_not_an_object`,
      detail: `"${name}" must hold an object of severities`,
    };
  }
  for (const [key, severity] of Object.entries(value as Record<string, unknown>)) {
    if (key === '' || key.length > MAX_NAME_LENGTH) {
      return {
        ok: false,
        code: `monitor_config_${name}_invalid_key`,
        detail: `a key of "${name}" is empty or too long`,
      };
    }
    if (!isSeverity(severity)) {
      return {
        ok: false,
        code: `monitor_config_${name}_invalid_severity`,
        detail: `the key "${safeName(key, 40)}" of "${name}" must name one of ${SEVERITIES.join(' · ')}`,
      };
    }
    map.set(key, severity);
  }
  return { ok: true, map };
}

/** ⭐⭐⭐ The reading of the thresholds of the duration. */
function parseDuration(
  value: unknown,
): { readonly ok: true; readonly warning: number | null; readonly critical: number | null } | { readonly ok: false; readonly code: string; readonly detail: string } {
  if (value === undefined) return { ok: true, warning: null, critical: null };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      ok: false,
      code: 'monitor_config_duration_not_an_object',
      detail: '"duration_ms" must hold an object of thresholds',
    };
  }
  const record = value as Record<string, unknown>;
  let warning: number | null = null;
  let critical: number | null = null;
  for (const [key, threshold] of Object.entries(record)) {
    if (key !== 'warning' && key !== 'critical') {
      return {
        ok: false,
        code: 'monitor_config_duration_unknown_key',
        detail: `the key "${safeName(key, 40)}" is not a threshold of the duration`,
      };
    }
    if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold <= 0) {
      return {
        ok: false,
        code: 'monitor_config_duration_invalid',
        detail: `the threshold "${key}" must be a positive number`,
      };
    }
    if (key === 'warning') warning = threshold;
    else critical = threshold;
  }
  if (warning !== null && critical !== null && critical < warning) {
    return {
      ok: false,
      code: 'monitor_config_duration_not_ordered',
      detail: `the critical threshold (${critical}) is below the warning threshold (${warning})`,
    };
  }
  return { ok: true, warning, critical };
}

/**
 * ⭐⭐⭐ THE READING OF THE RULE — it is STRICT: a key that the tool
 *   does not know, a severity that does not exist or a threshold
 *   that is not a number ⇒ the file is REFUSED ⇒ ⇒ ⇒ because a rule
 *   that is half-read is a rule that is half-applied.
 */
export function parseConfig(raw: unknown): ConfigResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      code: 'monitor_config_not_an_object',
      detail: 'the configuration must hold a JSON object',
    };
  }
  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!CONFIG_KEYS.includes(key)) {
      return {
        ok: false,
        code: 'monitor_config_unknown_key',
        detail: `the key "${safeName(key, 40)}" is not a key of the configuration`,
      };
    }
  }
  const version = record['version'] === undefined ? 1 : record['version'];
  if (version !== 1) {
    return {
      ok: false,
      code: 'monitor_config_version_unsupported',
      detail: `the version must be 1 and it is "${safeName(String(version), 20)}"`,
    };
  }
  const levels = parseSeverityMap(record['levels'], 'levels');
  if (!levels.ok) return { ok: false, code: levels.code, detail: levels.detail };
  const events = parseSeverityMap(record['events'], 'events');
  if (!events.ok) return { ok: false, code: events.code, detail: events.detail };
  const duration = parseDuration(record['duration_ms']);
  if (!duration.ok) return { ok: false, code: duration.code, detail: duration.detail };

  const base = defaultConfig();
  const mergedLevels = new Map<string, Severity>(base.levels);
  for (const [key, severity] of levels.map) mergedLevels.set(key, severity);
  const mergedEvents = new Map<string, Severity>(base.events);
  for (const [key, severity] of events.map) mergedEvents.set(key, severity);
  return {
    ok: true,
    config: {
      version: 1,
      levels: mergedLevels,
      events: mergedEvents,
      durationWarningMs: duration.warning ?? base.durationWarningMs,
      durationCriticalMs: duration.critical ?? base.durationCriticalMs,
    },
  };
}

/** ⭐⭐⭐ The reading of the file of the rules. */
export function loadConfig(file: string): ConfigResult {
  if (!fs.existsSync(file)) {
    return {
      ok: false,
      code: 'monitor_config_missing',
      detail: `the configuration file "${file}" does not exist`,
    };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {
      ok: false,
      code: 'monitor_config_not_json',
      detail: `the configuration file "${file}" is not valid JSON`,
    };
  }
  const parsed = parseConfig(raw);
  if (!parsed.ok) return { ok: false, code: parsed.code, detail: parsed.detail };
  return parsed;
}

// ------------------------------------------------------------ the classification

/** ⭐⭐⭐ The verdict of the classification of one event. */
export interface Verdict {
  readonly severity: Classification;
  readonly reason: string | null;
}

/**
 * ⭐⭐⭐ THE CLASSIFICATION — it is a PURE function of the record and
 *   of the rule ⇒ ⇒ ⇒ the test proves it without a file and without
 *   a machine.
 *   ① the name of the event (the rule of the owner wins),
 *   ② else the level of the event,
 *   ③ the duration escalates (a slow request is a warning, then a
 *      critical event),
 *   ④ else UNKNOWN ⇒ the check fails (there is no silent pass).
 */
export function classify(record: Record<string, unknown>, config: MonitorConfig): Verdict {
  const name = typeof record['event'] === 'string' ? record['event'] : null;
  const level = typeof record['level'] === 'string' ? record['level'] : null;

  let severity: Classification;
  let reason: string | null = null;
  if (name !== null && config.events.has(name)) {
    severity = config.events.get(name)!;
  } else if (level !== null && config.levels.has(level)) {
    severity = config.levels.get(level)!;
  } else {
    severity = 'unknown';
    reason = level === null ? 'monitor_level_missing' : 'monitor_level_unknown';
  }

  const duration =
    typeof record['duration_ms'] === 'number' && Number.isFinite(record['duration_ms'])
      ? record['duration_ms']
      : null;
  if (severity !== 'unknown' && duration !== null) {
    if (config.durationCriticalMs !== null && duration >= config.durationCriticalMs) {
      severity = 'critical';
    } else if (
      config.durationWarningMs !== null &&
      duration >= config.durationWarningMs &&
      severity === 'normal'
    ) {
      severity = 'warning';
    }
  }
  return { severity, reason };
}

// ------------------------------------------------------------ the reading of the sink

/** ⭐⭐⭐ The timestamp of an event — a broken timestamp is a broken event. */
function readTimestamp(record: Record<string, unknown>): { value: number | null; invalid: boolean } {
  const raw = record['ts'];
  if (raw === undefined || raw === null) return { value: null, invalid: false };
  if (typeof raw !== 'string') return { value: null, invalid: true };
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return { value: null, invalid: true };
  return { value: parsed, invalid: false };
}

/**
 * ⭐⭐⭐ THE READING OF THE SINK — one JSON object per line.
 *   ⛔ A line that is not JSON, or that is not an object, or that
 *      carries a broken timestamp, is an `unknown` event ⇒ ⇒ ⇒ the
 *      check fails instead of skipping it in silence.
 */
export function readSink(file: string, config: MonitorConfig, since: number | null): SinkRead {
  if (!fs.existsSync(file)) {
    return {
      events: [],
      failure: 'monitor_sink_missing',
      failureDetail: `the file "${file}" does not exist`,
      lines: 0,
    };
  }
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return {
      events: [],
      failure: 'monitor_sink_unreadable',
      failureDetail: `the file "${file}" could not be read`,
      lines: 0,
    };
  }

  const events: MonitorEvent[] = [];
  const lines = text.split('\n');
  let number = 0;
  for (const raw of lines) {
    number += 1;
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.trim() === '') continue;
    const fingerprint = fingerprintOf(line);

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      events.push({
        line: number,
        severity: 'unknown',
        identifier: '(not-json)',
        service: null,
        fingerprint,
        timestamp: null,
        status: null,
        durationMs: null,
        reason: 'monitor_line_not_json',
      });
      continue;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      events.push({
        line: number,
        severity: 'unknown',
        identifier: '(not-an-object)',
        service: null,
        fingerprint,
        timestamp: null,
        status: null,
        durationMs: null,
        reason: 'monitor_line_not_an_object',
      });
      continue;
    }

    const record = parsed as Record<string, unknown>;
    const timestamp = readTimestamp(record);
    if (timestamp.invalid) {
      events.push({
        line: number,
        severity: 'unknown',
        identifier: safeName(typeof record['event'] === 'string' ? record['event'] : '(no-name)'),
        service: null,
        fingerprint,
        timestamp: null,
        status: null,
        durationMs: null,
        reason: 'monitor_timestamp_invalid',
      });
      continue;
    }
    // ⭐ The window: an event older than the window is not counted.
    if (since !== null && timestamp.value !== null && timestamp.value < since) continue;

    const verdict = classify(record, config);
    const name = typeof record['event'] === 'string' ? record['event'] : null;
    const service = typeof record['service'] === 'string' ? record['service'] : null;
    const status = typeof record['status'] === 'number' && Number.isFinite(record['status'])
      ? record['status']
      : null;
    const durationMs =
      typeof record['duration_ms'] === 'number' && Number.isFinite(record['duration_ms'])
        ? record['duration_ms']
        : null;
    events.push({
      line: number,
      severity: verdict.severity,
      identifier: name === null ? '(no-name)' : safeName(name),
      service: service === null ? null : safeName(service),
      fingerprint,
      timestamp: timestamp.value === null ? null : safeName(new Date(timestamp.value).toISOString(), 32),
      status,
      durationMs,
      reason: verdict.reason,
    });
  }
  return { events, failure: null, failureDetail: null, lines: lines.length };
}

// ------------------------------------------------------------ the exit code

/** ⭐⭐⭐ The count of every classification. */
export function countBy(events: readonly MonitorEvent[]): MonitorCounts {
  const counts = { normal: 0, warning: 0, critical: 0, unknown: 0 };
  for (const event of events) counts[event.severity] += 1;
  return counts;
}

/**
 * ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT:
 *   3 ⇒ the check itself failed (the sink is missing · a line is
 *       corrupt · an event is unknown),
 *   2 ⇒ at least one critical event,
 *   1 ⇒ at least one warning,
 *   0 ⇒ nothing needs the attention of the owner.
 */
export function exitCodeFor(events: readonly MonitorEvent[], failure: string | null): number {
  if (failure !== null) return EXIT_FAILED;
  if (events.some((event) => event.severity === 'unknown')) return EXIT_FAILED;
  if (events.some((event) => event.severity === 'critical')) return EXIT_CRITICAL;
  if (events.some((event) => event.severity === 'warning')) return EXIT_WARNING;
  return EXIT_OK;
}

// ------------------------------------------------------------ the report

/** ⭐ The symbol of every classification. */
export const SYMBOLS: Readonly<Record<Classification, string>> = Object.freeze({
  normal: '✅',
  warning: '⚠️',
  critical: '❌',
  unknown: '⛔',
});

/** ⭐⭐⭐ The rule in force — it is printed so the operator sees it. */
export function renderRule(config: MonitorConfig): string[] {
  const lines: string[] = [];
  for (const [level, severity] of config.levels) {
    lines.push(`the level "${safeName(level, 40)}" ⇒ ${severity}`);
  }
  for (const [name, severity] of config.events) {
    lines.push(`the event "${safeName(name, 40)}" ⇒ ${severity}`);
  }
  if (config.durationWarningMs !== null) {
    lines.push(`the duration ≥ ${config.durationWarningMs} ms ⇒ warning`);
  }
  if (config.durationCriticalMs !== null) {
    lines.push(`the duration ≥ ${config.durationCriticalMs} ms ⇒ critical`);
  }
  return lines;
}

/** ⭐⭐⭐ The report that the operator reads on the terminal. */
export function renderReport(report: MonitorReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the periodic monitoring check (local only · nothing leaves this machine)');
  lines.push('');
  lines.push(`  the sink:   ${report.sink}`);
  lines.push(`  the rule:   ${report.configPath === null ? 'the built-in defaults' : report.configPath}`);
  lines.push(`  the window: ${report.since === null ? 'the whole file' : `since ${report.since}`}`);
  lines.push('');
  lines.push('  the rule in force:');
  for (const line of renderRule(report.config)) lines.push(`     ${line}`);
  lines.push('');
  if (report.failure !== null) {
    lines.push(`  ⛔ the check failed: ${report.failure} — ${report.failureDetail ?? ''}`);
    lines.push('');
  }
  for (const event of report.events) {
    const parts: string[] = [`line ${event.line}`, `event=${event.identifier}`];
    if (event.service !== null) parts.push(`service=${event.service}`);
    parts.push(`fp=${event.fingerprint}`);
    if (event.timestamp !== null) parts.push(`ts=${event.timestamp}`);
    if (event.status !== null) parts.push(`status=${event.status}`);
    if (event.durationMs !== null) parts.push(`duration_ms=${event.durationMs}`);
    if (event.reason !== null) parts.push(`the reason: ${event.reason}`);
    lines.push(`  ${SYMBOLS[event.severity]} ${event.severity.padEnd(8)} ${parts.join(' · ')}`);
  }
  if (report.events.length > 0) {
    lines.push('');
    lines.push(
      `  the summary: ${report.counts.normal} normal · ${report.counts.warning} warning · ${report.counts.critical} critical · ${report.counts.unknown} unknown`,
    );
  }
  lines.push(`  the exit code: ${report.exitCode}`);
  lines.push('');
  return lines.join('\n');
}

// ------------------------------------------------------------ the committed examples

/**
 * ⭐⭐⭐ THE COMMITTED EXAMPLES of the monitoring — the folder that
 *   holds them inside the tree.
 * ⭐⭐ WHY: ⭐⭐ the examples are the proof that the contract of this
 *   tool is the one that the tree ships ⇒ ⭐⭐ and an example that
 *   drifts from the contract is a silent success ⇒ ⭐⭐ so the tool
 *   reads them itself and proves them.
 */
export const FIXTURE_DIR = path.join('tests', 'tools', 'fixtures', 'monitor-check');

/** ⭐⭐⭐ What every committed example must prove. */
export interface FixtureExpectation {
  /** ⭐ The name of the example inside the folder of the examples. */
  readonly file: string;
  /** ⭐ The exit code that the check must give for it. */
  readonly exit: number;
  /** ⭐ The number of the events of every classification. */
  readonly counts: MonitorCounts;
}

/**
 * ⭐⭐⭐ THE EXAMPLES OF THE TREE — and what each one of them proves.
 * ⭐⭐ The numbers were MEASURED from the files themselves (the file
 * ⭐⭐ is the source of its own number) ⇒ ⭐⭐ and an example that
 * ⭐⭐ drifts from them fails the self-check ⇒ ⭐⭐ and the examples
 * ⭐⭐ can never rot in silence.
 */
export const FIXTURE_EXPECTATIONS: readonly FixtureExpectation[] = Object.freeze([
  { file: 'normal.jsonl', exit: EXIT_OK, counts: { normal: 3, warning: 0, critical: 0, unknown: 0 } },
  { file: 'warning.jsonl', exit: EXIT_WARNING, counts: { normal: 1, warning: 2, critical: 0, unknown: 0 } },
  { file: 'critical.jsonl', exit: EXIT_CRITICAL, counts: { normal: 1, warning: 0, critical: 2, unknown: 0 } },
  { file: 'sensitive.jsonl', exit: EXIT_CRITICAL, counts: { normal: 1, warning: 0, critical: 1, unknown: 0 } },
  { file: 'unknown.jsonl', exit: EXIT_FAILED, counts: { normal: 1, warning: 0, critical: 0, unknown: 2 } },
  { file: 'corrupt.jsonl', exit: EXIT_FAILED, counts: { normal: 2, warning: 0, critical: 0, unknown: 1 } },
] as const);

/** ⭐⭐⭐ The rule of the owner that the examples carry: one is read, one is refused. */
export const FIXTURE_RULES: readonly { readonly file: string; readonly refused: boolean }[] =
  Object.freeze([
    { file: 'config.json', refused: false },
    { file: 'config-invalid-severity.json', refused: true },
  ] as const);

/** ⭐⭐⭐ The fields that carry a datum of the owner (their values never reach the output). */
export const SENSITIVE_FIELDS: readonly string[] = Object.freeze([
  'token',
  'api_key',
  'password',
  'email',
  'phone',
  'authorization',
  'body',
  'detail',
  'customer_name',
]);

/** ⭐⭐⭐ The result of one example. */
export interface FixtureResult {
  readonly file: string;
  readonly ok: boolean;
  readonly detail: string;
}

/** ⭐⭐⭐ The result of the whole self-check. */
export interface SelfCheckReport {
  readonly dir: string;
  readonly results: readonly FixtureResult[];
  readonly ok: boolean;
}

/** ⭐⭐⭐ The values of the sensitive fields of an example (read from the file itself). */
export function sensitiveValuesOf(file: string): string[] {
  const values: string[] = [];
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return values;
  }
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let record: unknown;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof record !== 'object' || record === null) continue;
    for (const field of SENSITIVE_FIELDS) {
      const value = (record as Record<string, unknown>)[field];
      if (typeof value === 'string' && value !== '') values.push(value);
    }
  }
  return values;
}

/**
* ⭐⭐⭐ THE SELF-CHECK OF THE COMMITTED EXAMPLES.
* ⭐⭐ It reads EVERY example of the folder ⇒ ⇒ ⇒ it proves that the
* ⭐⭐ committed files still behave as the contract says ⇒ ⇒ ⇒ and it
* ⭐⭐ proves that EVERY file of the folder is used ⇒ ⇒ ⇒ (an example
* ⭐⭐ that nothing checks is a silent success) ⇒ ⇒ ⇒ and that the rule
* ⭐⭐ of the owner is read from a file (a rule that is refused is a
* ⭐⭐ rule that is never half-applied) ⇒ ⇒ ⇒ and that the scrap of an
* ⭐⭐ example never reaches the output.
*/
export function selfCheckFixtures(dir: string = FIXTURE_DIR): SelfCheckReport {
  const results: FixtureResult[] = [];
  const config = defaultConfig();
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  const sinks = names.filter((name) => name.endsWith('.jsonl'));
  const rules = names.filter((name) => name.endsWith('.json'));

  for (const expectation of FIXTURE_EXPECTATIONS) {
    const file = path.join(dir, expectation.file);
    if (!fs.existsSync(file)) {
      results.push({ file: expectation.file, ok: false, detail: 'the example is not on the disk' });
      continue;
    }
    const read = readSink(file, config, null);
    const counts = countBy(read.events);
    const code = exitCodeFor(read.events, read.failure);
    const wanted = expectation.counts;
    if (
      counts.normal !== wanted.normal ||
      counts.warning !== wanted.warning ||
      counts.critical !== wanted.critical ||
      counts.unknown !== wanted.unknown
    ) {
      results.push({
        file: expectation.file,
        ok: false,
        detail:
          `the counts are ${counts.normal}/${counts.warning}/${counts.critical}/${counts.unknown}` +
          ` and the contract says ${wanted.normal}/${wanted.warning}/${wanted.critical}/${wanted.unknown}`,
      });
      continue;
    }
    if (code !== expectation.exit) {
      results.push({
        file: expectation.file,
        ok: false,
        detail: `the exit code is ${code} and the contract says ${expectation.exit}`,
      });
      continue;
    }
    // ⭐⭐⭐ THE SCRAP: the values of the sensitive fields must never
    //   reach the output ⇒ ⇒ ⇒ it is proved by a TEXTUAL comparison.
    const sensitive = sensitiveValuesOf(file);
    const report: MonitorReport = {
      tool: 'wasl-monitor-check',
      sink: file,
      configPath: null,
      since: null,
      config,
      events: read.events,
      counts,
      failure: read.failure,
      failureDetail: read.failureDetail,
      exitCode: code,
    };
    const printed = renderReport(report);
    const leaked = sensitive.find((value) => printed.includes(value));
    if (leaked !== undefined) {
      results.push({
        file: expectation.file,
        ok: false,
        detail: 'the output carries the value of a sensitive field',
      });
      continue;
    }
    results.push({ file: expectation.file, ok: true, detail: `the exit code is ${code}` });
  }

  for (const rule of FIXTURE_RULES) {
    const file = path.join(dir, rule.file);
    if (!fs.existsSync(file)) {
      results.push({ file: rule.file, ok: false, detail: 'the rule of the owner is not on the disk' });
      continue;
    }
    const loaded = loadConfig(file);
    if (rule.refused) {
      if (loaded.ok) {
        results.push({
          file: rule.file,
          ok: false,
          detail: 'the rule was accepted and it had to be refused',
        });
        continue;
      }
      results.push({ file: rule.file, ok: true, detail: `the rule was refused (${loaded.code})` });
      continue;
    }
    if (!loaded.ok) {
      results.push({
        file: rule.file,
        ok: false,
        detail: `the rule was refused (${loaded.code}) and it had to be read`,
      });
      continue;
    }
    results.push({ file: rule.file, ok: true, detail: 'the rule was read' });
  }

  // ⭐⭐⭐ EVERY FILE OF THE FOLDER IS USED ⇒ ⇒ ⇒ an example that
  //   nothing checks is a silent success ⇒ ⇒ ⇒ and it is refused.
  const used = new Set<string>([
    ...FIXTURE_EXPECTATIONS.map((expectation) => expectation.file),
    ...FIXTURE_RULES.map((rule) => rule.file),
  ]);
  for (const name of [...sinks, ...rules]) {
    if (used.has(name)) continue;
    results.push({ file: name, ok: false, detail: 'no check reads this file of the folder' });
  }
  for (const name of used) {
    if (sinks.includes(name) || rules.includes(name)) continue;
    results.push({ file: name, ok: false, detail: 'the file of the folder is not on the disk' });
  }

  return { dir, results, ok: results.every((result) => result.ok) };
}

/** ⭐⭐⭐ The self-check as the lines of the terminal. */
export function renderSelfCheck(report: SelfCheckReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the self-check of the committed examples of the monitoring');
  lines.push('');
  lines.push(`  the folder: ${report.dir}`);
  lines.push(`  the state: ${report.ok ? 'sound' : 'defective'}`);
  for (const result of report.results) {
    lines.push(`  ${result.ok ? '·' : '✗'} ${result.file}: ${result.detail}`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}
// ------------------------------------------------------------ the command line

const USAGE = [
  'usage: node --experimental-strip-types tools/wasl-monitor-check.ts --sink <file> [options]',
  '',
  '  --sink <file>    the JSONL file of the alert log (the sink) — or WASL_MONITOR_SINK',
  '  --config <file>  the file of the rules (JSON) — or WASL_MONITOR_CONFIG',
  '  --since <time>   only the events whose timestamp is at or after <time> (ISO 8601)',
  '  --json           print the report as JSON',
  '  --self-check     prove the committed examples of the monitoring (no sink needed)',
  '',
  '⛔ the command sends NOTHING: the output is the terminal and nothing else.',
  '⛔ the exit code: 0 = nothing · 1 = warning · 2 = critical · 3 = the check itself failed.',
].join('\n');

/** ⭐⭐⭐ The command — it reads two files at most and it writes nothing. */
export function main(argv: readonly string[]): number {
  let sink: string | null = process.env['WASL_MONITOR_SINK'] ?? null;
  let configPath: string | null = process.env['WASL_MONITOR_CONFIG'] ?? null;
  let since: number | null = null;
  let asJson = false;
  let selfCheck = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--sink') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('monitor_check_sink_argument_missing: --sink needs a path\n');
        return EXIT_FAILED;
      }
      sink = value;
      index += 1;
    } else if (argument === '--config') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('monitor_check_config_argument_missing: --config needs a path\n');
        return EXIT_FAILED;
      }
      configPath = value;
      index += 1;
    } else if (argument === '--since') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('monitor_check_since_argument_missing: --since needs a time\n');
        return EXIT_FAILED;
      }
      const parsed = Date.parse(value);
      if (!Number.isFinite(parsed)) {
        process.stderr.write('monitor_check_since_invalid: --since needs an ISO 8601 time\n');
        return EXIT_FAILED;
      }
      since = parsed;
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--self-check') {
      selfCheck = true;
    } else if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return EXIT_OK;
    } else {
      process.stderr.write(`monitor_check_unknown_argument: ${safeName(argument, 40)}\n${USAGE}\n`);
      return EXIT_FAILED;
    }
  }

  // ⭐⭐⭐ THE SELF-CHECK: the committed examples are proved and the
  //   sink of the operator is not needed ⇒ ⇒ ⇒ the mode is its own.
  if (selfCheck) {
    const report = selfCheckFixtures();
    if (asJson) {
      process.stdout.write(`${JSON.stringify({ tool: 'wasl-monitor-check', self_check: report }, null, 2)}\n`);
    } else {
      process.stdout.write(renderSelfCheck(report));
    }
    return report.ok ? EXIT_OK : EXIT_FAILED;
  }

  if (sink === null || sink === '') {
    process.stderr.write(
      'monitor_check_sink_missing: the path of the sink is needed (--sink or WASL_MONITOR_SINK)\n',
    );
    return EXIT_FAILED;
  }

  let config = defaultConfig();
  let usedConfig: string | null = null;
  if (configPath !== null && configPath !== '') {
    const loaded = loadConfig(configPath);
    if (!loaded.ok) {
      process.stderr.write(`monitor_check_config_refused: ${loaded.code} — ${loaded.detail}\n`);
      return EXIT_FAILED;
    }
    config = loaded.config;
    usedConfig = configPath;
  }

  const resolvedSink = path.resolve(sink);
  const read = readSink(resolvedSink, config, since);
  const events = read.events;
  const counts = countBy(events);
  const code = exitCodeFor(events, read.failure);
  const report: MonitorReport = {
    tool: 'wasl-monitor-check',
    sink: resolvedSink,
    configPath: usedConfig,
    since: since === null ? null : new Date(since).toISOString(),
    config,
    events,
    counts,
    failure: read.failure,
    failureDetail: read.failureDetail,
    exitCode: code,
  };

  if (asJson) {
    process.stdout.write(
      `${JSON.stringify(
        {
          tool: report.tool,
          sink: report.sink,
          config: report.configPath,
          since: report.since,
          rule: {
            levels: Object.fromEntries(report.config.levels),
            events: Object.fromEntries(report.config.events),
            duration_warning_ms: report.config.durationWarningMs,
            duration_critical_ms: report.config.durationCriticalMs,
          },
          counts: report.counts,
          events: report.events,
          failure: report.failure,
          failure_detail: report.failureDetail,
          exit_code: report.exitCode,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(renderReport(report));
  }
  return code;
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
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  process.exitCode = main(process.argv.slice(2));
}
