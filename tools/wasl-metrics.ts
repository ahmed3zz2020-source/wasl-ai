// ============================================================
// WASL AI — the local metrics collector (pf-17 · the local half)
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS IS: the COLLECTOR — the LOCAL half of the
//   monitoring item `pf-17` (المراقبة والتنبيهات).
// ⭐⭐⭐ WHAT IT IS NOT — ⭐ and the difference matters:
//   ① it is NOT the production monitoring ⇒ ⭐⭐⭐ no provider ·
//      no hosted metrics store · no alert channel · no page to
//      anybody ⇒ ⭐⭐⭐ those are the OWNER's decision (the open
//      step 1 of `docs/ops-pilot-package/monitoring-design.md` §4);
//   ② it is NOT an API route ⇒ ⭐⭐⭐ it is a TOOL: it reads and it
//      writes one file;
//   ③ it is NOT an alerting system ⇒ ⭐⭐⭐ no threshold fires and
//      no message leaves the machine.
// ⭐⭐⭐ WHY IT EXISTS ANYWAY: the collector is the PRECONDITION of
//   the production half ⇒ ⭐⭐⭐ a hosted store needs numbers, and
//   the numbers have to exist on this machine first ⇒ ⇒ ⇒ so the
//   local half is measurable NOW, without a single decision.
// ⭐ WHAT ONE RUN DOES:
//   ① reads the LOCAL database — SELECT only, a timeout on every
//      query;
//   ② reads the LOCAL service — the uptime from its health endpoint;
//   ③ reads the LOCAL disk — the size of the logs, the free space;
//   ④ writes ONE snapshot file (JSON) and prints a table;
//   ⑤ can compute the DELTA against the previous snapshot — the new
//      conversations, the new messages, the new tickets.
// ⛔ READ-ONLY on the database: every statement is a SELECT and the
//   tool REFUSES to run anything else (`assertReadOnlySql`).
// ⛔ No credential is ever printed: the connection string never
//   reaches the table, the JSON, the file, or an error message
//   (`redactSecrets`).
// ⛔ No new dependency: `pg` (already in the repository) and the
//   Node built-ins.
// ⛔ The value of a section that could not be read is `null` with
//   the reason beside it — ⭐⭐⭐ never a zero that hides a failure.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/** ⭐ The version of the shape of the snapshot (the file says which). */
export const METRICS_SCHEMA = 'wasl-local-metrics/1';

/** ⭐ The default name of the local database (the same as the config). */
export const DEFAULT_DATABASE = 'wasl_local';

/** ⭐ The default timeout of a query (milliseconds). */
export const DEFAULT_QUERY_TIMEOUT_MS = 5_000;

/** ⭐ The default timeout of the health probe (milliseconds). */
export const DEFAULT_HEALTH_TIMEOUT_MS = 2_000;

/** ⭐ The default address of the health endpoint of the local service. */
export const DEFAULT_HEALTH_URL = 'http://127.0.0.1:8787/api/health';

/**
 * ⭐⭐⭐ The states that count as CLOSED — ⭐ the convention of the
 *   repository itself:
 *   - the conversations: `resolved` and `closed` (the same rule as
 *     `src/core/agent-queue.ts` and `src/core/service-metrics.ts`);
 *   - the tickets: `resolved` and `closed` (the same rule as
 *     `server/tickets/states.ts` ⇒ `isActiveTicket`).
 */
export const CLOSED_CONVERSATION_STATES: readonly string[] = Object.freeze(['resolved', 'closed']);
export const CLOSED_TICKET_STATES: readonly string[] = Object.freeze(['resolved', 'closed']);

/**
 * ⭐⭐⭐ THE STATEMENTS OF THE COLLECTOR — ⭐⭐⭐ every one of them is
 *   a SELECT, and `assertReadOnlySql` refuses anything else before
 *   it reaches the database.
 */
export const METRICS_QUERIES = Object.freeze({
  tenants: 'select id, status from tenants order by id',
  conversations:
    'select tenant_id, state, count(*)::int as conversation_count from conversations group by tenant_id, state order by tenant_id, state',
  messages:
    'select tenant_id, count(*)::int as message_count from messages group by tenant_id order by tenant_id',
  tickets:
    'select tenant_id, state, count(*)::int as ticket_count from support_tickets group by tenant_id, state order by tenant_id, state',
  databaseSize: 'select pg_database_size(current_database())::bigint as database_bytes',
});

// ------------------------------------------------------------ the types

export interface MetricsRow {
  readonly [column: string]: unknown;
}

export interface MetricsQueryResult {
  readonly rows: readonly MetricsRow[];
}

/** ⭐ The answer of the health endpoint — ⭐ no secret, no data. */
export interface HealthProbe {
  readonly reachable: boolean;
  readonly http_status: number | null;
  readonly uptime_ms: number | null;
  readonly db_ok: boolean | null;
  readonly schema_version: string | null;
  readonly error: string | null;
}

export interface DiskUsage {
  readonly free_bytes: number | null;
  readonly total_bytes: number | null;
}

export interface LogsStats {
  readonly bytes: number | null;
  readonly files: number | null;
}

/**
 * ⭐⭐⭐ THE SOURCE OF THE DATA — ⭐⭐⭐ an interface, so the test
 *   injects a fake and never touches a database or a network.
 */
export interface MetricsSource {
  /** ⭐ The name of the database (the NAME only — never a credential). */
  readonly database: string;
  /** ⭐ How the collector reached the database. */
  readonly transport: 'local-socket' | 'tcp' | 'injected';
  /** ⭐ One query — ⭐ the timeout is in milliseconds. */
  query(sql: string, timeoutMs: number): Promise<MetricsQueryResult>;
  /** ⭐ The health probe of the local service. */
  health(timeoutMs: number): Promise<HealthProbe>;
  /** ⭐ The free space of the disk that holds the path. */
  diskUsage(target: string): Promise<DiskUsage>;
  /** ⭐ The size and the file count of the logs directory. */
  logsStats(directory: string): Promise<LogsStats>;
  /** ⭐⭐⭐ Close the connection (the collector opens one and closes it). */
  close?(): Promise<void>;
}

/** ⭐ The error of the collector — ⭐ a code and a human message. */
export class MetricsError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'MetricsError';
    this.code = code;
  }
}

export interface TenantMetrics {
  readonly tenant_id: string;
  readonly tenants_status: string | null;
  /** ⭐⭐⭐ `null` ⇒ the section was not read (never a zero that hides it). */
  readonly conversations_total: number | null;
  readonly conversations_open: number | null;
  readonly conversations_closed: number | null;
  readonly conversations_by_state: Readonly<Record<string, number>> | null;
  readonly messages_total: number | null;
  readonly tickets_total: number | null;
  readonly tickets_active: number | null;
  readonly tickets_closed: number | null;
  readonly tickets_by_state: Readonly<Record<string, number>> | null;
}

export interface MetricsTotals {
  readonly conversations_total: number | null;
  readonly conversations_open: number | null;
  readonly conversations_closed: number | null;
  readonly conversations_by_state: Readonly<Record<string, number>> | null;
  readonly messages_total: number | null;
  readonly tickets_total: number | null;
  readonly tickets_active: number | null;
  readonly tickets_closed: number | null;
  readonly tickets_by_state: Readonly<Record<string, number>> | null;
}

export interface MetricsStorage {
  readonly database_bytes: number | null;
  readonly logs_bytes: number | null;
  readonly logs_files: number | null;
  readonly disk_free_bytes: number | null;
  readonly disk_total_bytes: number | null;
}

export interface MetricsService {
  readonly reachable: boolean;
  readonly http_status: number | null;
  readonly uptime_ms: number | null;
  readonly db_ok: boolean | null;
  readonly schema_version: string | null;
  readonly error: string | null;
}

export interface MetricsDeltaEntry {
  readonly tenant_id: string;
  readonly conversations_new: number | null;
  readonly messages_new: number | null;
  readonly tickets_new: number | null;
}

export interface MetricsDelta {
  readonly baseline_captured_at: string;
  readonly baseline_file: string;
  readonly conversations_new: number | null;
  readonly messages_new: number | null;
  readonly tickets_new: number | null;
  readonly by_tenant: readonly MetricsDeltaEntry[];
}

export interface MetricsFailure {
  readonly section: string;
  readonly code: string;
  readonly message: string;
}

export interface MetricsSnapshot {
  readonly schema: typeof METRICS_SCHEMA;
  readonly captured_at: string;
  readonly source: {
    readonly database: string;
    readonly transport: 'local-socket' | 'tcp' | 'injected';
  };
  readonly tenants_total: number | null;
  readonly tenants: readonly TenantMetrics[];
  readonly totals: MetricsTotals;
  readonly storage: MetricsStorage;
  readonly service: MetricsService;
  readonly delta: MetricsDelta | null;
  readonly errors: readonly MetricsFailure[];
}

// ------------------------------------------------------------ the guards

/**
 * ⭐⭐⭐ REFUSE ANYTHING THAT IS NOT A SINGLE SELECT — ⭐⭐⭐ the guard
 *   of the read-only promise: the tool is not allowed to write, not
 *   allowed to migrate, not allowed to run two statements at once.
 */
export function assertReadOnlySql(sql: string): void {
  const body = sql
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('--'))
    .join(' ')
    .trim();
  if (!/^select\b/i.test(body)) {
    throw new MetricsError(
      'metrics_sql_not_read_only',
      `metrics_sql_not_read_only: only a select is allowed, got: ${body.slice(0, 40)}`,
    );
  }
  const withoutTheLastSemicolon = body.replace(/;\s*$/, '');
  if (withoutTheLastSemicolon.includes(';')) {
    throw new MetricsError(
      'metrics_sql_not_read_only',
      'metrics_sql_not_read_only: one statement at a time',
    );
  }
}

/**
 * ⭐⭐⭐ NEVER PRINT A CREDENTIAL — ⭐⭐⭐ the password of a connection
 *   string and the value of a `password=` are masked in every line
 *   that leaves the tool.
 */
export function redactSecrets(text: string): string {
  return text
    .replace(/:\/\/([^/\s:@]+):[^@\s/]+@/g, '://$1:***@')
    .replace(/(password\s*[=:]\s*)\S+/gi, '$1***')
    .replace(/(PGPASSWORD\s*=\s*)\S+/gi, '$1***');
}

/** ⭐ The timeout of every promise — ⭐ the reason is a code, not a text. */
export async function withTimeout<T>(
  work: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  // ⭐⭐⭐ The timer is NOT unref'd: ⭐⭐⭐ when the work never answers,
  //   this timer is the only thing that can end the wait.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(
            new MetricsError(
              'metrics_timeout',
              `metrics_timeout: ${label} did not answer in ${timeoutMs} ms`,
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

// ------------------------------------------------------------ the name of the file

/**
 * ⭐⭐⭐ THE NAME OF THE SNAPSHOT — ⭐⭐⭐ the shape of the timestamp is
 *   kept, ⭐⭐⭐ the colons are NOT: `2026-11-27T00-35-12Z.json` ⇒
 *   the name is valid on every system (Windows included).
 */
export function snapshotFileName(date: Date): string {
  const iso = date.toISOString();
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(iso);
  if (match === null) {
    throw new MetricsError('metrics_timestamp_invalid', `metrics_timestamp_invalid: ${iso}`);
  }
  return `${match[1]}T${match[2]}-${match[3]}-${match[4]}Z.json`;
}

/** ⭐⭐⭐ The path of the snapshot — ⭐⭐⭐ and the collision is never silent. */
export function resolveSnapshotPath(directory: string, date: Date): string {
  const name = snapshotFileName(date);
  let candidate = path.join(directory, name);
  let counter = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(directory, name.replace(/\.json$/, `-${counter}.json`));
    counter += 1;
  }
  return candidate;
}

// ------------------------------------------------------------ the numbers

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toText(value: unknown): string | null {
  if (typeof value === 'string' && value.trim() !== '') return value;
  return null;
}

function isClosed(state: string, closedStates: readonly string[]): boolean {
  return closedStates.includes(state);
}

function emptyTotals(): MetricsTotals {
  return {
    conversations_total: 0,
    conversations_open: 0,
    conversations_closed: 0,
    conversations_by_state: {},
    messages_total: 0,
    tickets_total: 0,
    tickets_active: 0,
    tickets_closed: 0,
    tickets_by_state: {},
  };
}

/** ⭐⭐⭐ The difference of two numbers — ⭐⭐⭐ `null` when one of them is unknown. */
function difference(current: number | null, baseline: number | null): number | null {
  if (current === null || baseline === null) return null;
  return current - baseline;
}

interface TenantAccumulator {
  tenants_status: string | null;
  conversations_by_state: Record<string, number>;
  messages_total: number;
  tickets_by_state: Record<string, number>;
}

function newAccumulator(): TenantAccumulator {
  return {
    tenants_status: null,
    conversations_by_state: {},
    messages_total: 0,
    tickets_by_state: {},
  };
}

function addTo(target: Record<string, number>, key: string, value: number): void {
  target[key] = (target[key] ?? 0) + value;
}

// ------------------------------------------------------------ the collection

export interface CollectOptions {
  /** ⭐ The moment of the measurement (deterministic for the test). */
  readonly now?: Date;
  /** ⭐ The timeout of a query (milliseconds). */
  readonly queryTimeoutMs?: number;
  /** ⭐ The timeout of the health probe (milliseconds). */
  readonly healthTimeoutMs?: number;
  /** ⭐ The directory of the logs (the size of it is measured). */
  readonly logsDir?: string;
}

/**
 * ⭐⭐⭐ COLLECT THE SNAPSHOT — ⭐⭐⭐ one read of the database, one
 *   probe of the service, one look at the disk ⇒ and a snapshot
 *   whose every number was READ (never typed, never estimated).
 */
export async function collectSnapshot(
  source: MetricsSource,
  options: CollectOptions = {},
): Promise<MetricsSnapshot> {
  const now = options.now ?? new Date();
  const queryTimeoutMs = options.queryTimeoutMs ?? DEFAULT_QUERY_TIMEOUT_MS;
  const healthTimeoutMs = options.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  const logsDir = options.logsDir ?? path.join(ROOT, 'logs');
  const failures: MetricsFailure[] = [];
  // ⭐⭐⭐ The sections that were NOT read ⇒ ⭐⭐⭐ their numbers are
  //   `null` and never a zero that hides the failure.
  const failed = new Set<string>();

  const runQuery = async (
    section: string,
    sql: string,
  ): Promise<readonly MetricsRow[]> => {
    try {
      assertReadOnlySql(sql);
      const result = await withTimeout(source.query(sql, queryTimeoutMs), queryTimeoutMs, section);
      return result.rows;
    } catch (error) {
      const code = error instanceof MetricsError ? error.code : 'metrics_query_failed';
      failed.add(section);
      failures.push({
        section,
        code,
        message: redactSecrets(error instanceof Error ? error.message : String(error)),
      });
      return [];
    }
  };

  const tenantRows = await runQuery('tenants', METRICS_QUERIES.tenants);
  const conversationRows = await runQuery('conversations', METRICS_QUERIES.conversations);
  const messageRows = await runQuery('messages', METRICS_QUERIES.messages);
  const ticketRows = await runQuery('tickets', METRICS_QUERIES.tickets);
  const sizeRows = await runQuery('database_size', METRICS_QUERIES.databaseSize);

  // ------------------------------------------------------------ the tenants
  const accumulators = new Map<string, TenantAccumulator>();
  const tenantIds: string[] = [];
  const touch = (tenantId: string): TenantAccumulator => {
    let accumulator = accumulators.get(tenantId);
    if (accumulator === undefined) {
      accumulator = newAccumulator();
      accumulators.set(tenantId, accumulator);
      tenantIds.push(tenantId);
    }
    return accumulator;
  };

  for (const row of tenantRows) {
    const id = toText(row['id']);
    if (id === null) continue;
    const accumulator = touch(id);
    accumulator.tenants_status = toText(row['status']);
  }

  for (const row of conversationRows) {
    const tenantId = toText(row['tenant_id']);
    if (tenantId === null) continue;
    const state = toText(row['state']) ?? 'unknown';
    const count = toNumber(row['conversation_count']) ?? 0;
    addTo(touch(tenantId).conversations_by_state, state, count);
  }

  for (const row of messageRows) {
    const tenantId = toText(row['tenant_id']);
    if (tenantId === null) continue;
    const count = toNumber(row['message_count']) ?? 0;
    touch(tenantId).messages_total += count;
  }

  for (const row of ticketRows) {
    const tenantId = toText(row['tenant_id']);
    if (tenantId === null) continue;
    const state = toText(row['state']) ?? 'unknown';
    const count = toNumber(row['ticket_count']) ?? 0;
    addTo(touch(tenantId).tickets_by_state, state, count);
  }

  tenantIds.sort();

  // ⭐⭐⭐ The sections that were not read are `null` in every place.
  const conversationsRead = !failed.has('conversations');
  const messagesRead = !failed.has('messages');
  const ticketsRead = !failed.has('tickets');

  const tenants: TenantMetrics[] = tenantIds.map((tenantId) => {
    const accumulator = accumulators.get(tenantId) ?? newAccumulator();
    const conversationsTotal = Object.values(accumulator.conversations_by_state).reduce(
      (total, value) => total + value,
      0,
    );
    const conversationsClosed = Object.entries(accumulator.conversations_by_state).reduce(
      (total, [state, count]) => (isClosed(state, CLOSED_CONVERSATION_STATES) ? total + count : total),
      0,
    );
    const ticketsTotal = Object.values(accumulator.tickets_by_state).reduce(
      (total, value) => total + value,
      0,
    );
    const ticketsClosed = Object.entries(accumulator.tickets_by_state).reduce(
      (total, [state, count]) => (isClosed(state, CLOSED_TICKET_STATES) ? total + count : total),
      0,
    );
    return {
      tenant_id: tenantId,
      tenants_status: accumulator.tenants_status,
      conversations_total: conversationsRead ? conversationsTotal : null,
      conversations_open: conversationsRead ? conversationsTotal - conversationsClosed : null,
      conversations_closed: conversationsRead ? conversationsClosed : null,
      conversations_by_state: conversationsRead ? { ...accumulator.conversations_by_state } : null,
      messages_total: messagesRead ? accumulator.messages_total : null,
      tickets_total: ticketsRead ? ticketsTotal : null,
      tickets_active: ticketsRead ? ticketsTotal - ticketsClosed : null,
      tickets_closed: ticketsRead ? ticketsClosed : null,
      tickets_by_state: ticketsRead ? { ...accumulator.tickets_by_state } : null,
    };
  });

  const totals = emptyTotals();
  const conversationsByState: Record<string, number> = {};
  const ticketsByState: Record<string, number> = {};
  for (const tenant of tenants) {
    totals.conversations_total += tenant.conversations_total ?? 0;
    totals.conversations_open += tenant.conversations_open ?? 0;
    totals.conversations_closed += tenant.conversations_closed ?? 0;
    totals.messages_total += tenant.messages_total ?? 0;
    totals.tickets_total += tenant.tickets_total ?? 0;
    totals.tickets_active += tenant.tickets_active ?? 0;
    totals.tickets_closed += tenant.tickets_closed ?? 0;
    for (const [state, count] of Object.entries(tenant.conversations_by_state ?? {})) {
      addTo(conversationsByState, state, count);
    }
    for (const [state, count] of Object.entries(tenant.tickets_by_state ?? {})) {
      addTo(ticketsByState, state, count);
    }
  }
  const totalsWithStates: MetricsTotals = {
    ...totals,
    conversations_total: conversationsRead ? totals.conversations_total : null,
    conversations_open: conversationsRead ? totals.conversations_open : null,
    conversations_closed: conversationsRead ? totals.conversations_closed : null,
    conversations_by_state: conversationsRead ? conversationsByState : null,
    messages_total: messagesRead ? totals.messages_total : null,
    tickets_total: ticketsRead ? totals.tickets_total : null,
    tickets_active: ticketsRead ? totals.tickets_active : null,
    tickets_closed: ticketsRead ? totals.tickets_closed : null,
    tickets_by_state: ticketsRead ? ticketsByState : null,
  };

  // ------------------------------------------------------------ the storage
  const databaseBytes = sizeRows.length > 0 ? toNumber(sizeRows[0]?.['database_bytes']) : null;
  let logsBytes: number | null = null;
  let logsFiles: number | null = null;
  try {
    const stats = await source.logsStats(logsDir);
    logsBytes = stats.bytes;
    logsFiles = stats.files;
  } catch (error) {
    failures.push({
      section: 'logs',
      code: 'metrics_logs_failed',
      message: redactSecrets(error instanceof Error ? error.message : String(error)),
    });
  }
  let diskFree: number | null = null;
  let diskTotal: number | null = null;
  try {
    const usage = await source.diskUsage(logsDir);
    diskFree = usage.free_bytes;
    diskTotal = usage.total_bytes;
  } catch (error) {
    failures.push({
      section: 'disk',
      code: 'metrics_disk_failed',
      message: redactSecrets(error instanceof Error ? error.message : String(error)),
    });
  }

  // ------------------------------------------------------------ the service
  let service: MetricsService = {
    reachable: false,
    http_status: null,
    uptime_ms: null,
    db_ok: null,
    schema_version: null,
    error: null,
  };
  try {
    const probe = await withTimeout(source.health(healthTimeoutMs), healthTimeoutMs, 'health');
    service = {
      reachable: probe.reachable,
      http_status: probe.http_status,
      uptime_ms: probe.uptime_ms,
      db_ok: probe.db_ok,
      schema_version: probe.schema_version,
      error: probe.error === null ? null : redactSecrets(probe.error),
    };
  } catch (error) {
    const message = redactSecrets(error instanceof Error ? error.message : String(error));
    service = { ...service, error: message };
    failures.push({ section: 'service', code: 'metrics_health_failed', message });
  }

  return {
    schema: METRICS_SCHEMA,
    captured_at: now.toISOString(),
    source: { database: source.database, transport: source.transport },
    tenants_total: failures.some((failure) => failure.section === 'tenants')
      ? null
      : tenantRows.length,
    tenants,
    totals: totalsWithStates,
    storage: {
      database_bytes: databaseBytes,
      logs_bytes: logsBytes,
      logs_files: logsFiles,
      disk_free_bytes: diskFree,
      disk_total_bytes: diskTotal,
    },
    service,
    delta: null,
    errors: failures,
  };
}

// ------------------------------------------------------------ the delta

/** ⭐⭐⭐ THE DELTA — ⭐⭐⭐ the new conversations, the new messages, the new tickets. */
export function computeDelta(
  current: MetricsSnapshot,
  baseline: MetricsSnapshot,
  baselineFile: string,
): MetricsDelta {
  const baselineByTenant = new Map(baseline.tenants.map((tenant) => [tenant.tenant_id, tenant]));
  const currentByTenant = new Map(current.tenants.map((tenant) => [tenant.tenant_id, tenant]));
  const tenantIds = [...new Set([...currentByTenant.keys(), ...baselineByTenant.keys()])].sort();
  const byTenant: MetricsDeltaEntry[] = tenantIds.map((tenantId) => {
    const now = currentByTenant.get(tenantId);
    const before = baselineByTenant.get(tenantId);
    return {
      tenant_id: tenantId,
      conversations_new: difference(now?.conversations_total ?? null, before?.conversations_total ?? null),
      messages_new: difference(now?.messages_total ?? null, before?.messages_total ?? null),
      tickets_new: difference(now?.tickets_total ?? null, before?.tickets_total ?? null),
    };
  });
  return {
    baseline_captured_at: baseline.captured_at,
    baseline_file: baselineFile,
    conversations_new: difference(
      current.totals.conversations_total,
      baseline.totals.conversations_total,
    ),
    messages_new: difference(current.totals.messages_total, baseline.totals.messages_total),
    tickets_new: difference(current.totals.tickets_total, baseline.totals.tickets_total),
    by_tenant: byTenant,
  };
}

/** ⭐⭐⭐ READ THE SNAPSHOTS OF A FOLDER — ⭐⭐⭐ and the broken ones are skipped, not fatal. */
export function readSnapshots(directory: string): { file: string; snapshot: MetricsSnapshot }[] {
  if (!fs.existsSync(directory)) return [];
  const out: { file: string; snapshot: MetricsSnapshot }[] = [];
  for (const name of fs.readdirSync(directory).sort()) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(directory, name);
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as MetricsSnapshot;
      if (parsed === null || typeof parsed !== 'object') continue;
      if (parsed.schema !== METRICS_SCHEMA) continue;
      if (typeof parsed.captured_at !== 'string') continue;
      out.push({ file: name, snapshot: parsed });
    } catch {
      // ⭐⭐⭐ a broken file is skipped (the collector keeps going).
    }
  }
  return out;
}

/**
 * ⭐⭐⭐ THE BASELINE — ⭐⭐⭐ the snapshot of the folder that the delta
 *   is measured against: the newest one at (or before) `since`.
 */
export function findBaseline(
  directory: string,
  since: string | null,
  excludeFile: string | null,
): { file: string; snapshot: MetricsSnapshot } | null {
  const limit = since === null ? null : Date.parse(since);
  if (since !== null && !Number.isFinite(limit)) {
    throw new MetricsError('metrics_since_invalid', `metrics_since_invalid: ${since}`);
  }
  const candidates = readSnapshots(directory).filter((entry) => {
    if (excludeFile !== null && entry.file === excludeFile) return false;
    if (limit === null) return true;
    const captured = Date.parse(entry.snapshot.captured_at);
    return Number.isFinite(captured) && captured <= (limit as number);
  });
  if (candidates.length === 0) return null;
  candidates.sort((left, right) => {
    const a = Date.parse(left.snapshot.captured_at);
    const b = Date.parse(right.snapshot.captured_at);
    if (a !== b) return a - b;
    return left.file < right.file ? -1 : 1;
  });
  return candidates[candidates.length - 1] ?? null;
}

// ------------------------------------------------------------ the table

function formatBytes(value: number | null): string {
  if (value === null) return 'غير متاح';
  const units = ['بايت', 'كيلوبايت', 'ميغابايت', 'غيغابايت'];
  let scaled = value;
  let unit = 0;
  while (scaled >= 1024 && unit < units.length - 1) {
    scaled /= 1024;
    unit += 1;
  }
  const number = unit === 0 ? String(value) : scaled.toFixed(2);
  return `${value} ${units[0]} (${number} ${units[unit]})`;
}

function formatNumber(value: number | null): string {
  return value === null ? 'غير متاح' : String(value);
}

function formatUptime(ms: number | null): string {
  if (ms === null) return 'غير متاح';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours} س ${minutes} د ${seconds} ث`;
}

/**
 * ⭐⭐⭐ THE HUMAN TABLE — ⭐⭐⭐ every number of it was measured
 *   (the tool never prints a number it did not read).
 */
export function formatSnapshot(snapshot: MetricsSnapshot): string {
  const rule = '='.repeat(78);
  const thin = '-'.repeat(78);
  const lines: string[] = [];
  lines.push(rule);
  lines.push('⭐ جامع المؤشرات المحلي — pf-17 (نصف المراقبة المحلي)');
  lines.push(rule);
  lines.push(`   لحظة القياس: ${snapshot.captured_at}`);
  lines.push(`   المصدر: ${snapshot.source.database} · ${snapshot.source.transport}`);
  lines.push('');

  lines.push('① ⭐ قاعدة البيانات');
  lines.push(thin);
  lines.push(`   عدد الشركات: ${formatNumber(snapshot.tenants_total)}`);
  lines.push(
    `   المحادثات: ${formatNumber(snapshot.totals.conversations_total)} (مفتوحة ${formatNumber(snapshot.totals.conversations_open)} · مغلقة ${formatNumber(snapshot.totals.conversations_closed)})`,
  );
  lines.push(`   الرسائل: ${formatNumber(snapshot.totals.messages_total)}`);
  lines.push(
    `   التذاكر: ${formatNumber(snapshot.totals.tickets_total)} (نشطة ${formatNumber(snapshot.totals.tickets_active)} · مغلقة ${formatNumber(snapshot.totals.tickets_closed)})`,
  );
  lines.push('');

  lines.push('② ⭐ الشركات');
  lines.push(thin);
  lines.push(
    '   الشركة | المحادثات | مفتوحة | مغلقة | الرسائل | التذاكر | نشطة | مغلقة',
  );
  for (const tenant of snapshot.tenants) {
    lines.push(
      `   ${tenant.tenant_id} | ${formatNumber(tenant.conversations_total)} | ${formatNumber(tenant.conversations_open)} | ${formatNumber(tenant.conversations_closed)} | ${formatNumber(tenant.messages_total)} | ${formatNumber(tenant.tickets_total)} | ${formatNumber(tenant.tickets_active)} | ${formatNumber(tenant.tickets_closed)}`,
    );
  }
  if (snapshot.tenants.length === 0) lines.push('   (لا شركة)');
  lines.push('');

  lines.push('③ ⭐ التخزين');
  lines.push(thin);
  lines.push(`   حجم قاعدة البيانات: ${formatBytes(snapshot.storage.database_bytes)}`);
  lines.push(`   حجم مجلد السجلات: ${formatBytes(snapshot.storage.logs_bytes)}`);
  lines.push(`   عدد ملفات السجلات: ${formatNumber(snapshot.storage.logs_files)}`);
  lines.push(`   المساحة الحرة على القرص: ${formatBytes(snapshot.storage.disk_free_bytes)}`);
  lines.push('');

  lines.push('④ ⭐ الخدمة');
  lines.push(thin);
  lines.push(
    `   الحالة: ${snapshot.service.reachable ? 'موصولة' : 'غير موصولة'}${snapshot.service.http_status === null ? '' : ` (رمز ${snapshot.service.http_status})`}`,
  );
  lines.push(`   زمن التشغيل: ${formatUptime(snapshot.service.uptime_ms)}`);
  lines.push(
    `   حالة القاعدة: ${snapshot.service.db_ok === null ? 'غير متاح' : snapshot.service.db_ok ? 'سليمة' : 'معطّلة'}`,
  );
  lines.push(`   نسخة المخطط: ${snapshot.service.schema_version ?? 'غير متاح'}`);
  if (snapshot.service.error !== null) {
    lines.push(`   سبب التعذّر: ${redactSecrets(snapshot.service.error)}`);
  }
  lines.push('');

  lines.push('⑤ ⭐ التغيّر عن القياس السابق');
  lines.push(thin);
  if (snapshot.delta === null) {
    lines.push('   (لا قياس سابق ⇒ لا تغيّر محسوب)');
  } else {
    lines.push(`   القياس السابق: ${snapshot.delta.baseline_file} (${snapshot.delta.baseline_captured_at})`);
    lines.push(`   محادثات جديدة: ${formatNumber(snapshot.delta.conversations_new)}`);
    lines.push(`   رسائل جديدة: ${formatNumber(snapshot.delta.messages_new)}`);
    lines.push(`   تذاكر جديدة: ${formatNumber(snapshot.delta.tickets_new)}`);
    for (const entry of snapshot.delta.by_tenant) {
      lines.push(
        `   ${entry.tenant_id}: محادثات ${formatNumber(entry.conversations_new)} · رسائل ${formatNumber(entry.messages_new)} · تذاكر ${formatNumber(entry.tickets_new)}`,
      );
    }
  }
  lines.push('');

  if (snapshot.errors.length > 0) {
    lines.push('⑥ ⭐ ما لم يُقرأ');
    lines.push(thin);
    for (const failure of snapshot.errors) {
      lines.push(`   ${failure.section}: ${failure.code} — ${redactSecrets(failure.message)}`);
    }
    lines.push('');
  }

  lines.push(rule);
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the real source

interface PgModule {
  Client: new (config: Record<string, unknown>) => {
    connect(): Promise<void>;
    query(sql: string): Promise<{ rows: unknown[] }>;
    end(): Promise<void>;
  };
}

export interface PgSourceOptions {
  readonly database?: string;
  readonly host?: string;
  readonly port?: number;
  readonly user?: string;
  readonly password?: string;
  readonly healthUrl?: string;
  /** ⭐⭐⭐ The timeout of a statement inside the database itself. */
  readonly statementTimeoutMs?: number;
}

/**
 * ⭐⭐⭐ THE REAL SOURCE — ⭐⭐⭐ it opens one connection to the LOCAL
 *   database, reads with SELECT only, and closes it.
 *   ⛔ The connection string is never printed, never stored in the
 *   snapshot, and never written in an error message.
 */
export async function createPgSource(options: PgSourceOptions = {}): Promise<MetricsSource> {
  const database = options.database ?? process.env['WASL_METRICS_PG_DATABASE'] ?? DEFAULT_DATABASE;
  const host = options.host ?? process.env['WASL_METRICS_PG_HOST'] ?? '/tmp';
  const port = options.port ?? Number(process.env['WASL_METRICS_PG_PORT'] ?? '5432');
  const user = options.user ?? process.env['WASL_METRICS_PG_USER'] ?? 'postgres';
  const password = options.password ?? process.env['WASL_METRICS_PG_PASSWORD'] ?? '';
  const healthUrl = options.healthUrl ?? process.env['WASL_METRICS_HEALTH_URL'] ?? DEFAULT_HEALTH_URL;
  const statementTimeoutMs = options.statementTimeoutMs ?? DEFAULT_QUERY_TIMEOUT_MS;

  const loaded = (await import('pg')) as unknown as { default?: PgModule } & PgModule;
  const pg = loaded.default ?? loaded;
  const client = new pg.Client({
    host,
    port,
    user,
    database,
    ...(password === '' ? {} : { password }),
    // ⭐⭐⭐ The timeout of the database itself (not only of the tool).
    statement_timeout: statementTimeoutMs,
  });
  await client.connect();

  return {
    database,
    transport: host.startsWith('/') ? 'local-socket' : 'tcp',
    async query(sql: string, timeoutMs: number): Promise<MetricsQueryResult> {
      assertReadOnlySql(sql);
      const result = await client.query(sql);
      return { rows: result.rows as readonly MetricsRow[] };
    },
    async health(timeoutMs: number): Promise<HealthProbe> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(healthUrl, { signal: controller.signal });
        const body = (await response.json()) as Record<string, unknown>;
        const uptime = body['uptime_ms'];
        return {
          reachable: true,
          http_status: response.status,
          uptime_ms: typeof uptime === 'number' ? uptime : null,
          db_ok: typeof body['db_ok'] === 'boolean' ? (body['db_ok'] as boolean) : null,
          schema_version: typeof body['schema_version'] === 'string' ? (body['schema_version'] as string) : null,
          error: null,
        };
      } catch (error) {
        return {
          reachable: false,
          http_status: null,
          uptime_ms: null,
          db_ok: null,
          schema_version: null,
          error: redactSecrets(error instanceof Error ? error.message : String(error)),
        };
      } finally {
        clearTimeout(timer);
      }
    },
    async diskUsage(target: string): Promise<DiskUsage> {
      const stats = await fs.promises.statfs(target);
      const blockSize = Number(stats.bsize);
      return {
        free_bytes: Number(stats.bavail) * blockSize,
        total_bytes: Number(stats.blocks) * blockSize,
      };
    },
    async logsStats(directory: string): Promise<LogsStats> {
      let bytes = 0;
      let files = 0;
      const walk = async (current: string): Promise<void> => {
        let entries: fs.Dirent[];
        try {
          entries = await fs.promises.readdir(current, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          const full = path.join(current, entry.name);
          if (entry.isDirectory()) {
            await walk(full);
            continue;
          }
          if (!entry.isFile()) continue;
          try {
            const stats = await fs.promises.stat(full);
            bytes += stats.size;
            files += 1;
          } catch {
            // ⭐⭐⭐ a file that vanished mid-walk is skipped, not fatal.
          }
        }
      };
      await walk(directory);
      return { bytes, files };
    },
    // ⭐⭐⭐ the connection is closed ⇒ the process can end.
    async close(): Promise<void> {
      await client.end();
    },
  };
}

// ------------------------------------------------------------ the CLI

export interface CliOptions {
  readonly out: string | null;
  readonly json: boolean;
  readonly since: string | null;
  readonly database: string | null;
  readonly queryTimeoutMs: number;
  readonly healthTimeoutMs: number;
  readonly help: boolean;
  readonly unknown: readonly string[];
}

export function parseArgs(argv: readonly string[]): CliOptions {
  let out: string | null = null;
  let json = false;
  let since: string | null = null;
  let database: string | null = null;
  let queryTimeoutMs = DEFAULT_QUERY_TIMEOUT_MS;
  let healthTimeoutMs = DEFAULT_HEALTH_TIMEOUT_MS;
  let help = false;
  const unknown: string[] = [];
  const args = [...argv];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out') {
      out = args[index + 1] ?? null;
      index += 1;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--since') {
      since = args[index + 1] ?? null;
      index += 1;
    } else if (arg === '--database') {
      database = args[index + 1] ?? null;
      index += 1;
    } else if (arg === '--timeout') {
      const value = Number(args[index + 1]);
      if (Number.isFinite(value) && value > 0) queryTimeoutMs = Math.floor(value);
      index += 1;
    } else if (arg === '--health-timeout') {
      const value = Number(args[index + 1]);
      if (Number.isFinite(value) && value > 0) healthTimeoutMs = Math.floor(value);
      index += 1;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      unknown.push(arg);
    }
  }
  return {
    out,
    json,
    since,
    database,
    queryTimeoutMs,
    healthTimeoutMs,
    help,
    unknown,
  };
}

/** ⭐ The folder where the snapshots live — ⭐ the default is `logs/metrics`. */
export function metricsDirectory(root: string = ROOT): string {
  return path.join(root, 'logs', 'metrics');
}

/** ⭐⭐⭐ Where the snapshot goes — ⭐⭐⭐ and where the baseline is looked for. */
export interface OutputTarget {
  /** ⭐ The path of the file that will be written. */
  readonly target: string;
  /** ⭐ The folder that holds the snapshots (the baseline is read from it). */
  readonly directory: string;
}

/**
 * ⭐⭐⭐ THE TARGET OF `--out` — ⭐⭐⭐ a folder ⇒ the file goes inside
 *   it (and the baseline is read from it); a file path ⇒ the file goes
 *   there (and the baseline is read from the default folder).
 */
export function resolveOutputTarget(out: string | null, root: string, now: Date): OutputTarget {
  const defaultDirectory = metricsDirectory(root);
  if (out === null) {
    return {
      target: path.join(defaultDirectory, snapshotFileName(now)),
      directory: defaultDirectory,
    };
  }
  const isFolder = out.endsWith(path.sep) || out.endsWith('/') || safeIsDirectory(out);
  if (isFolder) {
    const directory = path.resolve(out);
    return { target: resolveSnapshotPath(directory, now), directory };
  }
  return { target: path.resolve(out), directory: defaultDirectory };
}

/**
 * ⭐⭐⭐ THE OUTPUT — ⭐⭐⭐ `--json` prints the snapshot itself and
 *   nothing else (the table is the other branch).
 */
export function renderSnapshot(snapshot: MetricsSnapshot, asJson: boolean): string {
  return asJson ? `${JSON.stringify(snapshot, null, 2)}\n` : formatSnapshot(snapshot);
}

/** ⭐⭐⭐ WRITE THE SNAPSHOT — ⭐⭐⭐ atomically (a temporary file then a rename). */
export function writeSnapshot(snapshot: MetricsSnapshot, target: string): string {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  fs.renameSync(temporary, target);
  return target;
}

/**
 * ⭐⭐⭐ THE COMMAND — ⭐⭐⭐ the exit code is the contract:
 *   0 ⇒ the snapshot was produced and every section was read;
 *   1 ⇒ no snapshot (a bad argument, or the file could not be written);
 *   2 ⇒ the snapshot was produced BUT a section could not be read
 *       (a timeout, most of the time) ⇒ ⭐⭐⭐ the operator looks.
 */
export async function main(argv: readonly string[]): Promise<number> {
  const options = parseArgs(argv);
  if (options.help) {
    process.stdout.write(
      'usage: node --experimental-strip-types tools/wasl-metrics.ts ' +
        '[--out <path>] [--json] [--since <iso>] [--database <name>] ' +
        '[--timeout <ms>] [--health-timeout <ms>]\n',
    );
    return 0;
  }
  if (options.unknown.length > 0) {
    process.stderr.write(`metrics: unknown argument: ${redactSecrets(options.unknown[0] ?? '')}\n`);
    return 1;
  }
  if (options.since !== null && !Number.isFinite(Date.parse(options.since))) {
    process.stderr.write(`metrics_since_invalid: ${redactSecrets(options.since)}\n`);
    return 1;
  }

  const now = new Date();
  const output = resolveOutputTarget(options.out, ROOT, now);
  const target = output.target;
  const targetDirectory = output.directory;

  let source: MetricsSource;
  try {
    source = await createPgSource({
      ...(options.database === null ? {} : { database: options.database }),
      statementTimeoutMs: options.queryTimeoutMs,
    });
  } catch (error) {
    process.stderr.write(
      `metrics: the local database did not answer: ${redactSecrets(error instanceof Error ? error.message : String(error))}\n`,
    );
    return 1;
  }

  let snapshot: MetricsSnapshot;
  try {
    snapshot = await collectSnapshot(source, {
      now,
      queryTimeoutMs: options.queryTimeoutMs,
      healthTimeoutMs: options.healthTimeoutMs,
    });
  } catch (error) {
    process.stderr.write(
      `metrics: the collection failed: ${redactSecrets(error instanceof Error ? error.message : String(error))}\n`,
    );
    return 1;
  } finally {
    // ⭐⭐⭐ the connection is closed ⇒ the process ends.
    try {
      await source.close?.();
    } catch {
      // ⭐⭐⭐ a connection that refuses to close does not fail the run.
    }
  }

  // ⭐⭐⭐ THE DELTA — ⭐⭐⭐ the baseline is the previous snapshot of the folder.
  try {
    const baseline = findBaseline(targetDirectory, options.since, path.basename(target));
    if (baseline !== null) {
      snapshot = { ...snapshot, delta: computeDelta(snapshot, baseline.snapshot, baseline.file) };
    }
  } catch (error) {
    process.stderr.write(
      `metrics: the baseline was refused: ${redactSecrets(error instanceof Error ? error.message : String(error))}\n`,
    );
    return 1;
  }

  try {
    writeSnapshot(snapshot, target);
  } catch (error) {
    process.stderr.write(
      `metrics: the snapshot was not written: ${redactSecrets(error instanceof Error ? error.message : String(error))}\n`,
    );
    return 1;
  }

  if (options.json) {
    process.stdout.write(renderSnapshot(snapshot, true));
  } else {
    process.stdout.write(renderSnapshot(snapshot, false));
  }
  process.stderr.write(`snapshot written: ${target}\n`);

  // ⭐⭐⭐ 2 ⇒ the snapshot exists but a section is missing.
  return snapshot.errors.length > 0 ? 2 : 0;
}

function safeIsDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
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
  process.exitCode = await main(process.argv.slice(2));
}
