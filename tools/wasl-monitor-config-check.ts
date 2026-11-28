// ============================================================
// WASL AI — wave 10 / w10-5 — the guard of the monitor plan
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the SCHEMA of the monitoring of the server (the
//   levels that the logger can write and the events that the
//   server writes) and it checks the PLAN against it.
//   ⭐⭐⭐ The plan is read in two places: the plan of the owner
//   (a file of rules, `--plan`) and the plan that the repository
//   DECLARES (the table of the documentation).
//   ⭐⭐⭐ The guard never opens a sink (the log of the events)
//   ⇒ so it is green on a machine that has no monitor at all.
//
// ⭐⭐⭐ THE THREE FAILURES OF THE PLAN
//   ① a severity that is not defined (the vocabulary is three
//      words: normal · warning · critical);
//   ② a rule that classifies wrongly — a rule that lowers the
//      severity under the floor of the level, or a rule that
//      names a level or an event that the server does not have;
//   ③ a mandatory field that is missing from the plan.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the plan agrees with the schema · 1 = the plan is broken
//   (at least one finding) · 2 = the check itself failed (the
//   tree or the plan could not be read).
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ The guard reads the SOURCE of the tree: it never opens a
//      database, it never runs a request and it never reads a
//      sink (the log of the events).
//   ⛔ The guard NEVER WRITES: it writes nothing in the tree.
//   ⛔ The guard decides NOTHING that is the owner's: the channel
//      of the alert, the roster of the duty and the threshold of
//      each event stay the decision of the owner.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the contract

/** ⭐⭐⭐ The three severities — the whole vocabulary of the plan. */
export type Severity = 'normal' | 'warning' | 'critical';

/** ⭐⭐⭐ The severities a rule may name. */
export const SEVERITIES: readonly Severity[] = Object.freeze(['normal', 'warning', 'critical']);

/** ⭐⭐⭐ The order of the escalation — a rule may raise a severity, never lower it. */
export const SEVERITY_RANK: Readonly<Record<Severity, number>> = Object.freeze({
  normal: 0,
  warning: 1,
  critical: 2,
});

/** ⭐⭐⭐ The exit codes of the guard — the contract of the command. */
export const EXIT_OK = 0;
export const EXIT_PLAN_BROKEN = 1;
export const EXIT_FAILED = 2;

/** ⭐⭐⭐ The four fields of a plan — every one of them is mandatory. */
export const PLAN_FIELDS: readonly string[] = Object.freeze([
  'version',
  'levels',
  'events',
  'duration_ms',
]);

/** ⭐⭐⭐ The version of the plan that the repository speaks. */
export const PLAN_VERSION = 1;

/** ⭐⭐⭐ The level of the logger that writes nothing (the profile of the tests). */
export const SILENT_LEVEL = 'silent';

/** ⭐⭐⭐ The files of the tree that the guard reads. */
export const SCHEMA_LOGGER = path.join('server', 'log.ts');
export const SCHEMA_SERVER = path.join('server', 'api', 'server.ts');
export const PLAN_TOOL = path.join('tools', 'wasl-monitor-check.ts');
export const PLAN_DOCUMENT = path.join('docs', 'wave7', 'monitoring', 'MONITORING-CHECK.md');

/** ⭐⭐⭐ The marker of the table of the plan inside the document. */
export const PLAN_TABLE_MARKER = 'server/api/server.ts';

// ------------------------------------------------------------ the model

/** ⭐⭐⭐ One place where the server writes an event. */
export interface CallSite {
  /** ⭐ The line of the file (the number the operator finds with an editor). */
  readonly line: number;
  /** ⭐ The level of the write (debug · info · warn · error). */
  readonly level: string;
  /** ⭐ The name of the event. */
  readonly event: string;
}

/** ⭐⭐⭐ The schema of ONE event — every level at which the server writes it. */
export interface EventSchema {
  readonly event: string;
  readonly levels: readonly string[];
  readonly sites: readonly number[];
  /** ⭐ The lowest severity at which the server writes the event (null when no level has a rule). */
  readonly floor: Severity | null;
}

/** ⭐⭐⭐ The schema of the monitoring of the server. */
export interface Schema {
  /** ⭐ The levels that the logger can write (the silent one is not one of them). */
  readonly levels: readonly string[];
  /** ⭐ Every level of the type of the logger (the silent one included). */
  readonly declared: readonly string[];
  readonly sites: readonly CallSite[];
  readonly events: readonly EventSchema[];
}

/** ⭐⭐⭐ The built-in rule of the repository — it is read from the tool that owns it. */
export interface BuiltInPlan {
  readonly levels: ReadonlyMap<string, Severity>;
  readonly durationWarningMs: number;
  readonly durationCriticalMs: number;
}

/** ⭐⭐⭐ One row of the table of the plan (the plan that the repository declares). */
export interface DeclaredRow {
  readonly event: string | null;
  readonly level: string | null;
  readonly severity: string | null;
  readonly location: string | null;
}

/** ⭐⭐⭐ The rules of a plan file. */
export interface PlanRules {
  readonly version: number | null;
  readonly levels: ReadonlyMap<string, string>;
  readonly events: ReadonlyMap<string, string>;
  readonly durationWarningMs: number | null;
  readonly durationCriticalMs: number | null;
  /** ⭐ The fields that the file declares. */
  readonly present: readonly string[];
}

/** ⭐⭐⭐ ONE DEFECT OF THE PLAN — the guard names it and never hides it. */
export interface Finding {
  /** ⭐ The code of the defect (it is stable and it is printed). */
  readonly code: string;
  /** ⭐ Where the defect is (the plan file · the document · the tree). */
  readonly where: string;
  /** ⭐ What the defect is (in words). */
  readonly detail: string;
}

/** ⭐⭐⭐ The report of the guard. */
export interface PlanReport {
  readonly tool: string;
  readonly root: string;
  readonly planPath: string | null;
  readonly schema: Schema;
  readonly builtIn: BuiltInPlan;
  readonly declared: readonly DeclaredRow[];
  readonly findings: readonly Finding[];
  readonly exitCode: number;
}

/** ⭐⭐⭐ The failure of the CHECK ITSELF — it is not a broken plan. */
export class GuardError extends Error {}

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ Is this value a severity that a rule may name? */
export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

/** ⭐⭐⭐ Is this value an object that holds rules (and not an array)? */
function isRuleObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** ⭐⭐⭐ The reading of a file of the tree — it fails loudly when the file is not there. */
export function readTextOf(root: string, relative: string): string {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) {
    throw new GuardError(`the file "${relative}" is not in the tree`);
  }
  return fs.readFileSync(file, 'utf8');
}

/** ⭐⭐⭐ The line of a place in a text (it starts at 1). */
export function lineOf(text: string, index: number): number {
  let line = 1;
  for (let position = 0; position < index && position < text.length; position += 1) {
    if (text[position] === '\n') line += 1;
  }
  return line;
}

// ------------------------------------------------------------ the schema

/** ⭐⭐⭐ The type of the levels of the logger. */
const LOG_LEVEL_TYPE = /export\s+type\s+LogLevel\s*=\s*([^;]+);/;

/** ⭐⭐⭐ A quoted name inside the type of the logger. */
const QUOTED_NAME = /'([a-z_]+)'/g;

/**
* ⭐⭐⭐ THE LEVELS OF THE LOGGER — the type of `server/log.ts` is
*   the source of truth ⇒ and the level that writes nothing
*   (`silent`) is not a level that a plan has to watch.
*/
export function readLevels(source: string): { readonly declared: string[]; readonly writable: string[] } {
  const match = LOG_LEVEL_TYPE.exec(source);
  if (!match) {
    throw new GuardError('the type `LogLevel` is not in `server/log.ts`');
  }
  const declared = [...(match[1] ?? '').matchAll(QUOTED_NAME)].map((entry) => entry[1] ?? '');
  if (declared.length === 0) {
    throw new GuardError('the type `LogLevel` holds no name');
  }
  const writable = declared.filter((name) => name !== SILENT_LEVEL);
  if (writable.length === 0) {
    throw new GuardError('the type `LogLevel` holds no level that writes');
  }
  return { declared, writable };
}

/** ⭐⭐⭐ A place where the server writes an event. */
const CALL_SITE = /this\.#logger\.(debug|info|warn|error)\(\s*(['"`])([A-Za-z0-9_]+)\2/g;

/**
* ⭐⭐⭐ THE PLACES WHERE THE SERVER WRITES — the grep of the
*   documentation is the same one ⇒ and every place is counted
*   (a place that is not seen is an event that nobody watches).
*/
export function readCallSites(source: string): CallSite[] {
  const sites: CallSite[] = [];
  for (const match of source.matchAll(CALL_SITE)) {
    sites.push({
      line: lineOf(source, match.index ?? 0),
      level: match[1] ?? '',
      event: match[3] ?? '',
    });
  }
  return sites;
}

/**
* ⭐⭐⭐ THE SCHEMA — the levels of the logger and the events of the
*   server ⇒ and the floor of every event (the lowest severity
*   at which the server writes it).
*/
export function readSchema(root: string, builtIn: BuiltInPlan): Schema {
  const levels = readLevels(readTextOf(root, SCHEMA_LOGGER));
  const sites = readCallSites(readTextOf(root, SCHEMA_SERVER));
  const byEvent = new Map<string, { levels: string[]; sites: number[] }>();
  for (const site of sites) {
    const entry = byEvent.get(site.event) ?? { levels: [], sites: [] };
    if (!entry.levels.includes(site.level)) entry.levels.push(site.level);
    entry.sites.push(site.line);
    byEvent.set(site.event, entry);
  }
  const events: EventSchema[] = [];
  for (const [event, entry] of byEvent) {
    let floor: Severity | null = null;
    for (const level of entry.levels) {
      const severity = builtIn.levels.get(level);
      if (severity === undefined) continue;
      if (floor === null || SEVERITY_RANK[severity] < SEVERITY_RANK[floor]) floor = severity;
    }
    events.push({ event, levels: entry.levels, sites: entry.sites, floor });
  }
  return { levels: levels.writable, declared: levels.declared, sites, events };
}

// ------------------------------------------------------------ the built-in plan

/** ⭐⭐⭐ The built-in rule of the tool of the monitor. */
const BUILTIN_BLOCK = /BUILTIN_LEVELS[\s\S]{0,200}?Object\.freeze\(\s*\[([\s\S]*?)\]\s*as\s+const/;

/** ⭐⭐⭐ One pair of the built-in rule (the level and its severity). */
const LEVEL_PAIR = /\[\s*'([a-z_]+)'\s*,\s*'([a-z_]+)'\s*\]/g;

/** ⭐⭐⭐ The threshold of the warning of the duration. */
const WARNING_MS = /DEFAULT_DURATION_WARNING_MS\s*=\s*(\d+)/;

/** ⭐⭐⭐ The threshold of the critical of the duration. */
const CRITICAL_MS = /DEFAULT_DURATION_CRITICAL_MS\s*=\s*(\d+)/;

/**
* ⭐⭐⭐ THE BUILT-IN RULE — it is READ from the tool that owns it
*   (`tools/wasl-monitor-check.ts`) ⇒ so the guard never keeps
*   a second copy of the plan ⇒ and the two can never drift.
*/
export function readBuiltInPlan(source: string): BuiltInPlan {
  const block = BUILTIN_BLOCK.exec(source);
  if (!block) {
    throw new GuardError('the built-in rule is not in `tools/wasl-monitor-check.ts`');
  }
  const levels = new Map<string, Severity>();
  for (const match of (block[1] ?? '').matchAll(LEVEL_PAIR)) {
    const name = match[1] ?? '';
    const severity = match[2] ?? '';
    if (!isSeverity(severity)) {
      throw new GuardError(`the built-in rule names the severity "${severity}"`);
    }
    levels.set(name, severity);
  }
  if (levels.size === 0) {
    throw new GuardError('the built-in rule holds no level');
  }
  const warning = WARNING_MS.exec(source);
  const critical = CRITICAL_MS.exec(source);
  if (!warning || !critical) {
    throw new GuardError('the thresholds of the duration are not in the tool of the monitor');
  }
  return {
    levels,
    durationWarningMs: Number(warning[1]),
    durationCriticalMs: Number(critical[1]),
  };
}

// ------------------------------------------------------------ the declared plan

/** ⭐⭐⭐ A line of a table of the document. */
const TABLE_LINE = /^\s*\|(.+)\|\s*$/;

/** ⭐⭐⭐ A separator of the columns of a table. */
const SEPARATOR_CELL = /^:?-{2,}:?$/;

/** ⭐⭐⭐ The token that a cell carries between the backticks. */
const BACKTICKED = /`([^`]+)`/;

/** ⭐⭐⭐ The cells of a line of a table. */
function cellsOf(line: string): string[] {
  return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((cell) => cell.trim());
}

/** ⭐⭐⭐ The token of a cell (null when the cell carries none). */
function tokenOf(cell: string): string | null {
  const match = BACKTICKED.exec(cell);
  return match ? (match[1] ?? null) : null;
}

/**
* ⭐⭐⭐ THE TABLE OF THE PLAN — the table of the document that
*   names the places of the server ⇒ and every row of it is a
*   row of the plan that the repository DECLARES.
*/
export function readDeclaredRows(source: string): DeclaredRow[] {
  const tables: string[][] = [];
  let current: string[] | null = null;
  for (const line of source.split('\n')) {
    if (TABLE_LINE.test(line)) {
      if (current === null) {
        current = [];
        tables.push(current);
      }
      current.push(line);
      continue;
    }
    current = null;
  }
  const chosen = tables.find((table) =>
    table.some((line) => cellsOf(line)[4]?.includes(PLAN_TABLE_MARKER) ?? false),
  );
  if (chosen === undefined) {
    throw new GuardError(`the table of the plan is not in the document`);
  }
  const rows: DeclaredRow[] = [];
  for (const line of chosen) {
    const cells = cellsOf(line);
    if (cells.every((cell) => SEPARATOR_CELL.test(cell) || cell === '')) continue;
    if (cells[4]?.includes(PLAN_TABLE_MARKER) !== true && rows.length === 0) continue;
    rows.push({
      event: tokenOf(cells[1] ?? ''),
      level: tokenOf(cells[2] ?? ''),
      severity: tokenOf(cells[3] ?? ''),
      location: cells[4] ?? null,
    });
  }
  return rows;
}

// ------------------------------------------------------------ the plan file

/** ⭐⭐⭐ The reading of a plan file — it names the defect when it refuses it. */
export type PlanFileResult =
  | { readonly ok: true; readonly rules: PlanRules }
  | { readonly ok: false; readonly code: string; readonly detail: string };

/** ⭐⭐⭐ THE PLAN FILE — the same four fields as the file of the rules of the tool of the monitor. */
export function readPlanFile(file: string): PlanFileResult {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {
      ok: false,
      code: 'monitor_plan_not_json',
      detail: `the plan file "${file}" is not valid JSON`,
    };
  }
  if (!isRuleObject(raw)) {
    return {
      ok: false,
      code: 'monitor_plan_not_an_object',
      detail: 'the plan must hold a JSON object',
    };
  }
  const levels = new Map<string, string>();
  const events = new Map<string, string>();
  let durationWarningMs: number | null = null;
  let durationCriticalMs: number | null = null;
  if (isRuleObject(raw['levels'])) {
    for (const [name, severity] of Object.entries(raw['levels'])) {
      levels.set(name, typeof severity === 'string' ? severity : JSON.stringify(severity) ?? '');
    }
  }
  if (isRuleObject(raw['events'])) {
    for (const [name, severity] of Object.entries(raw['events'])) {
      events.set(name, typeof severity === 'string' ? severity : JSON.stringify(severity) ?? '');
    }
  }
  const duration = raw['duration_ms'];
  if (isRuleObject(duration)) {
    if (typeof duration['warning'] === 'number') durationWarningMs = duration['warning'];
    if (typeof duration['critical'] === 'number') durationCriticalMs = duration['critical'];
  }
  const version = typeof raw['version'] === 'number' ? raw['version'] : null;
  return {
    ok: true,
    rules: {
      version,
      levels,
      events,
      durationWarningMs,
      durationCriticalMs,
      present: Object.keys(raw),
    },
  };
}

// ------------------------------------------------------------ the checks

/** ⭐⭐⭐ The finding of a defect. */
function finding(code: string, where: string, detail: string): Finding {
  return { code, where, detail };
}

/**
* ⭐⭐⭐ THE BUILT-IN PLAN — it must watch every level that the
*   logger can write ⇒ and its thresholds must make sense.
*/
export function checkBuiltIn(builtIn: BuiltInPlan, schema: Schema): Finding[] {
  const findings: Finding[] = [];
  for (const level of schema.levels) {
    if (!builtIn.levels.has(level)) {
      findings.push(
        finding(
          'monitor_plan_level_unwatched',
          `the built-in rule · the level "${level}"`,
          'the logger can write this level and the built-in rule says nothing about it',
        ),
      );
    }
  }
  if (builtIn.durationWarningMs <= 0) {
    findings.push(
      finding(
        'monitor_plan_duration_invalid',
        'the built-in rule · duration_ms.warning',
        'the threshold of the warning must be a positive number',
      ),
    );
  }
  if (builtIn.durationCriticalMs <= 0) {
    findings.push(
      finding(
        'monitor_plan_duration_invalid',
        'the built-in rule · duration_ms.critical',
        'the threshold of the critical must be a positive number',
      ),
    );
  }
  if (
    builtIn.durationWarningMs > 0 &&
    builtIn.durationCriticalMs > 0 &&
    builtIn.durationCriticalMs < builtIn.durationWarningMs
  ) {
    findings.push(
      finding(
        'monitor_plan_duration_not_ordered',
        'the built-in rule · duration_ms',
        `the critical threshold (${builtIn.durationCriticalMs}) is below the warning threshold (${builtIn.durationWarningMs})`,
      ),
    );
  }
  return findings;
}

/**
* ⭐⭐⭐ THE DECLARED PLAN — the table of the document must agree
*   with the code ⇒ and the code must not write an event that
*   the table does not watch.
*/
export function checkDeclared(rows: readonly DeclaredRow[], schema: Schema, builtIn: BuiltInPlan): Finding[] {
  const findings: Finding[] = [];
  const declaredEvents = new Set<string>();
  for (const row of rows) {
    if (row.event === null || row.level === null || row.severity === null) {
      findings.push(
        finding(
          'monitor_plan_row_unreadable',
          'the table of the plan',
          'a row of the table does not name the event, the level and the classification',
        ),
      );
      continue;
    }
    declaredEvents.add(row.event);
    const event = schema.events.find((entry) => entry.event === row.event);
    if (event === undefined) {
      findings.push(
        finding(
          'monitor_plan_event_undeclared',
          `the table of the plan · the event "${row.event}"`,
          'the table watches an event that the server never writes',
        ),
      );
      continue;
    }
    if (!event.levels.includes(row.level)) {
      findings.push(
        finding(
          'monitor_plan_level_undeclared',
          `the table of the plan · the event "${row.event}" at the level "${row.level}"`,
          `the server writes this event at ${event.levels.join(' · ')} and not at this level`,
        ),
      );
    }
    if (!isSeverity(row.severity)) {
      findings.push(
        finding(
          'monitor_plan_severity_unknown',
          `the table of the plan · the event "${row.event}"`,
          `the classification "${row.severity}" is not one of ${SEVERITIES.join(' · ')}`,
        ),
      );
      continue;
    }
    const expected = builtIn.levels.get(row.level);
    if (expected !== undefined && expected !== row.severity) {
      findings.push(
        finding(
          'monitor_plan_classification_wrong',
          `the table of the plan · the event "${row.event}" at the level "${row.level}"`,
          `the table says "${row.severity}" and the built-in rule says "${expected}"`,
        ),
      );
    }
  }
  for (const event of schema.events) {
    if (!declaredEvents.has(event.event)) {
      findings.push(
        finding(
          'monitor_plan_event_unwatched',
          `the table of the plan · the event "${event.event}"`,
          'the server writes this event and the plan does not watch it',
        ),
      );
    }
  }
  return findings;
}

/**
* ⭐⭐⭐ THE PLAN OF THE OWNER — the file of the rules is checked
*   against the schema ⇒ and the three defects of the plan
*   are named one by one.
*/
export function checkPlanRules(
  rules: PlanRules,
  schema: Schema,
  builtIn: BuiltInPlan,
  where: string,
): Finding[] {
  const findings: Finding[] = [];
  for (const field of PLAN_FIELDS) {
    if (!rules.present.includes(field)) {
      findings.push(
        finding(
          'monitor_plan_field_missing',
          `${where} · the field "${field}"`,
          'the plan does not declare this field',
        ),
      );
    }
  }
  if (rules.version !== null && rules.version !== PLAN_VERSION) {
    findings.push(
      finding(
        'monitor_plan_version_unsupported',
        `${where} · the field "version"`,
        `the version must be ${PLAN_VERSION} and it is ${rules.version}`,
      ),
    );
  }
  for (const [level, severity] of rules.levels) {
    if (!schema.levels.includes(level)) {
      findings.push(
        finding(
          'monitor_plan_level_unknown',
          `${where} · the level "${level}"`,
          `the logger of the server writes ${schema.levels.join(' · ')} and not this level`,
        ),
      );
    }
    if (!isSeverity(severity)) {
      findings.push(
        finding(
          'monitor_plan_severity_unknown',
          `${where} · the level "${level}"`,
          `the classification "${severity}" is not one of ${SEVERITIES.join(' · ')}`,
        ),
      );
      continue;
    }
    const floor = builtIn.levels.get(level);
    if (floor !== undefined && SEVERITY_RANK[severity] < SEVERITY_RANK[floor]) {
      findings.push(
        finding(
          'monitor_plan_level_downgrade',
          `${where} · the level "${level}"`,
          `the rule says "${severity}" and the floor of the level is "${floor}"`,
        ),
      );
    }
  }
  for (const [event, severity] of rules.events) {
    const entry = schema.events.find((candidate) => candidate.event === event);
    if (entry === undefined) {
      findings.push(
        finding(
          'monitor_plan_event_unknown',
          `${where} · the event "${event}"`,
          'the server never writes this event',
        ),
      );
    }
    if (!isSeverity(severity)) {
      findings.push(
        finding(
          'monitor_plan_severity_unknown',
          `${where} · the event "${event}"`,
          `the classification "${severity}" is not one of ${SEVERITIES.join(' · ')}`,
        ),
      );
      continue;
    }
    if (entry !== undefined && entry.floor !== null && SEVERITY_RANK[severity] < SEVERITY_RANK[entry.floor]) {
      findings.push(
        finding(
          'monitor_plan_event_downgrade',
          `${where} · the event "${event}"`,
          `the rule says "${severity}" and the server writes this event from "${entry.floor}"`,
        ),
      );
    }
  }
  if (rules.durationWarningMs !== null && rules.durationWarningMs <= 0) {
    findings.push(
      finding(
        'monitor_plan_duration_invalid',
        `${where} · duration_ms.warning`,
        'the threshold of the warning must be a positive number',
      ),
    );
  }
  if (rules.durationCriticalMs !== null && rules.durationCriticalMs <= 0) {
    findings.push(
      finding(
        'monitor_plan_duration_invalid',
        `${where} · duration_ms.critical`,
        'the threshold of the critical must be a positive number',
      ),
    );
  }
  if (
    rules.durationWarningMs !== null &&
    rules.durationCriticalMs !== null &&
    rules.durationWarningMs > 0 &&
    rules.durationCriticalMs > 0 &&
    rules.durationCriticalMs < rules.durationWarningMs
  ) {
    findings.push(
      finding(
        'monitor_plan_duration_not_ordered',
        `${where} · duration_ms`,
        `the critical threshold (${rules.durationCriticalMs}) is below the warning threshold (${rules.durationWarningMs})`,
      ),
    );
  }
  return findings;
}

// ------------------------------------------------------------ the scan

/** ⭐⭐⭐ The scan of a tree — it never writes and it never opens a sink. */
export function scanRoot(root: string, planPath: string | null): PlanReport {
  const builtIn = readBuiltInPlan(readTextOf(root, PLAN_TOOL));
  const schema = readSchema(root, builtIn);
  const declared = readDeclaredRows(readTextOf(root, PLAN_DOCUMENT));
  const findings: Finding[] = [];
  findings.push(...checkBuiltIn(builtIn, schema));
  findings.push(...checkDeclared(declared, schema, builtIn));

  if (planPath !== null) {
    const loaded = readPlanFile(planPath);
    if (!loaded.ok) {
      findings.push(finding(loaded.code, 'the plan file', loaded.detail));
    } else {
      findings.push(...checkPlanRules(loaded.rules, schema, builtIn, 'the plan file'));
    }
  }
  return {
    tool: 'wasl-monitor-config-check',
    root,
    planPath,
    schema,
    builtIn,
    declared,
    findings,
    exitCode: findings.length > 0 ? EXIT_PLAN_BROKEN : EXIT_OK,
  };
}

// ------------------------------------------------------------ the report

/** ⭐⭐⭐ The text of the report (the same numbers that `--json` gives). */
export function renderReport(report: PlanReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the guard of the monitor plan (the schema · the rules · the declared plan)');
  lines.push('');
  lines.push(`  the tree:   ${report.root}`);
  lines.push(
    `  the plan:   ${report.planPath === null ? 'the built-in rule of the tool of the monitor' : report.planPath}`,
  );
  lines.push(`  the levels: ${report.schema.levels.join(' · ')}`);
  lines.push(
    `  the events: ${report.schema.events
      .map((event) => `${event.event} (${event.levels.join(' · ')})`)
      .join(' · ')}`,
  );
  lines.push(
    `  the thresholds: warning ${report.builtIn.durationWarningMs} ms · critical ${report.builtIn.durationCriticalMs} ms`,
  );
  lines.push('');
  lines.push('  the built-in rule:');
  for (const [level, severity] of report.builtIn.levels) {
    lines.push(`     the level "${level}" ⇒ ${severity}`);
  }
  lines.push('');
  lines.push('  the declared plan (the table of the document):');
  for (const row of report.declared) {
    lines.push(
      `     the event "${row.event ?? '?'}" at the level "${row.level ?? '?'}" ⇒ ${row.severity ?? '?'}`,
    );
  }
  lines.push('');
  if (report.findings.length === 0) {
    lines.push('  ✅ the plan agrees with the schema — no finding');
  } else {
    lines.push(`  ⛔ the findings: ${report.findings.length}`);
    for (const item of report.findings) {
      lines.push(`     ${item.code} — ${item.where} — ${item.detail}`);
    }
  }
  lines.push(`  the exit code: ${report.exitCode}`);
  lines.push('');
  return lines.join('\n');
}

// ------------------------------------------------------------ the command line

const USAGE = `usage: wasl-monitor-config-check [--json] [--root <dir>] [--plan <file>]

  --root <dir>    the tree of the repository — the default is the current directory
  --plan <file>   the plan of the owner (a JSON file of the four fields of the plan)
  --json          print the report as JSON

⛔ the guard reads the source of the tree: it never opens a sink, never writes and never sends.
⛔ the exit code: 0 = the plan agrees with the schema · 1 = the plan is broken · 2 = the check failed.`;

/** ⭐⭐⭐ Is this file the one that was asked for on the command line? */
export function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

/** ⭐⭐⭐ Run the guard as a command and return the exit code. */
export function runGuard(argv: readonly string[]): number {
  let root = process.cwd();
  let planPath: string | null = null;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return EXIT_OK;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('wasl-monitor-config-check: --root needs a directory\n');
        return EXIT_FAILED;
      }
      root = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--plan') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('wasl-monitor-config-check: --plan needs a file\n');
        return EXIT_FAILED;
      }
      planPath = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`wasl-monitor-config-check: unknown argument \`${argument}\`\n`);
    return EXIT_FAILED;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`wasl-monitor-config-check: the path \`${root}\` does not exist\n`);
    return EXIT_FAILED;
  }
  if (planPath !== null && !fs.existsSync(planPath)) {
    process.stderr.write(`wasl-monitor-config-check: the plan \`${planPath}\` does not exist\n`);
    return EXIT_FAILED;
  }
  let report: PlanReport;
  try {
    report = scanRoot(root, planPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`wasl-monitor-config-check: ${message}\n`);
    return EXIT_FAILED;
  }
  if (json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          tool: report.tool,
          root: report.root,
          plan: report.planPath,
          levels: report.schema.levels,
          events: report.schema.events.map((event) => ({
            event: event.event,
            levels: event.levels,
            floor: event.floor,
            sites: event.sites,
          })),
          sites: report.schema.sites,
          built_in: {
            levels: Object.fromEntries(report.builtIn.levels),
            duration_warning_ms: report.builtIn.durationWarningMs,
            duration_critical_ms: report.builtIn.durationCriticalMs,
          },
          declared: report.declared,
          findings: report.findings,
          exit_code: report.exitCode,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(renderReport(report));
  }
  return report.exitCode;
}

if (isMainModule()) {
  process.exitCode = runGuard(process.argv.slice(2));
}
