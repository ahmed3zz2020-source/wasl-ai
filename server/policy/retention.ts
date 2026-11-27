// ============================================================
// WASL AI — FOUNDATION BUILD 01 — privacy engine (experimental)
// ------------------------------------------------------------
// ⭐ This is a TESTABLE policy engine, not a legal policy.
// ⭐ The retention windows are synthetic configuration values used by
//   the tests. They are NOT approved retention periods.
// ⭐⭐⭐ WAVE 5 (w5-7): the engine CONFIGURES a window, it does not
//   ENFORCE one: ⭐ no code path of this repository deletes a row
//   because its window expired ⭐⭐ ⇒ ⇒ ⇒ the expiry needs a runner and
//   a row that carries its class ⭐⭐ ⇒ ⇒ ⇒ and neither is in this file
//   ⭐⭐ ⇒ ⇒ ⇒ so the tables grow until the owner decides a window.
// ⭐ Cancel / deactivate / delete are three different actions:
//   - cancel      : the subscription ends, data is retained or deleted
//                   according to the policy of the data class
//   - deactivate  : the tenant stops working, the data stays
//   - delete      : the data is removed after an explicit preview
// ⛔ Nothing here deletes real data: the engine only ever runs against
//   the synthetic local database.
// ============================================================

import crypto from 'node:crypto';

import type { UnitOfWork } from '../db/unit-of-work.ts';

export const DATA_CLASSES = ['standard', 'sensitive', 'regulated'] as const;
export type DataClass = (typeof DATA_CLASSES)[number];

export const CANCEL_ACTIONS = ['retain', 'delete'] as const;
export type CancelAction = (typeof CANCEL_ACTIONS)[number];

/**
 * ⭐⭐⭐ WAVE 5 (w5-7): the CLOSED SET of the deletion scopes.
 * ⭐ The default of the column `deletion_requests.scope` is `tenant`
 *   (001_foundation.sql:164) and it is NOT one of these two values
 *   ⭐⭐ ⇒ ⇒ ⇒ a scope outside the set is REFUSED (fail closed)
 *   ⭐⭐ ⇒ ⇒ ⇒ and it is never treated as the partial scope in silence.
 */
export const DELETION_SCOPES = ['tenant_data', 'tenant_full'] as const;
export type DeletionScope = (typeof DELETION_SCOPES)[number];

/**
 * ⭐⭐⭐ WAVE 5 (w5-7): the tables the deletion empties, in the order
 *   of the steps (the order is the one of the foreign keys).
 * ⭐ The list is the promise of the preview: the execution removes at
 *   least what the preview announced ⭐⭐ ⇒ ⇒ ⇒ the list is here and
 *   not only inside the loop, so the promise can be checked.
 */
export const CONTENT_TABLES = [
  'sessions',
  'memberships',
  'messages',
  'conversation_changes',
  'read_audit_events',
  'conversations',
  'customers',
] as const;

export class PolicyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PolicyError';
    this.code = code;
  }
}

export interface RetentionPolicy {
  readonly dataClass: DataClass;
  readonly retentionDays: number;
  readonly onCancel: CancelAction;
}

export interface DeletionPreview {
  readonly requestId: string;
  readonly scope: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly policies: readonly RetentionPolicy[];
  readonly notes: readonly string[];
}

export interface ExportBundle {
  readonly tenantId: string;
  readonly exportedAt: string;
  readonly customers: readonly Record<string, unknown>[];
  readonly conversations: readonly Record<string, unknown>[];
  readonly messages: readonly Record<string, unknown>[];
  readonly changes: readonly Record<string, unknown>[];
  readonly auditEvents: readonly Record<string, unknown>[];
  // ⭐⭐⭐ WAVE 5 (w5-7): the read log (who read what) and the history
  //   ⭐⭐ ⇒ ⇒ ⇒ of the deletion requests ⭐⭐ ⇒ ⇒ ⇒ were missing from
  //   ⭐⭐ ⇒ ⇒ ⇒ the export ⇒ ⇒ ⇒ the access right could not reach them.
  readonly readAuditEvents: readonly Record<string, unknown>[];
  readonly deletionRequests: readonly Record<string, unknown>[];
  readonly retentionPolicies: readonly RetentionPolicy[];
}

function assertDataClass(value: unknown): DataClass {
  if (typeof value !== 'string' || !(DATA_CLASSES as readonly string[]).includes(value)) {
    throw new PolicyError('data_class_invalid', 'data class is outside the closed set');
  }
  return value as DataClass;
}

/**
 * ⭐⭐⭐ WAVE 5 (w5-7): the scope of a deletion is a CLOSED SET.
 * ⭐ Before this fix the scope was a free text: a typo (`tenant_fulls`,
 *   `tenant_full `, the default `tenant` of the column) was accepted and
 *   the execution silently took the PARTIAL branch ⭐⭐ ⇒ ⇒ ⇒ a full
 *   deletion could be downgraded without a word ⭐⭐ ⇒ ⇒ ⇒ now the
 *   unknown scope is refused before anything is written or removed.
 */
function assertDeletionScope(value: unknown): DeletionScope {
  if (typeof value !== 'string' || !(DELETION_SCOPES as readonly string[]).includes(value)) {
    throw new PolicyError('deletion_scope_invalid', 'the deletion scope is outside the closed set');
  }
  return value as DeletionScope;
}

/**
 * ⭐⭐⭐ WAVE 5 (w5-7): the promise of the preview.
 * ⭐ The preview stored the counts of the tables in the column
 *   `deletion_requests.preview` ⭐⭐ ⇒ ⇒ ⇒ and NO code read them back
 *   ⭐⭐ ⇒ ⇒ ⇒ the promise was written and never kept ⭐⭐ ⇒ ⇒ ⇒ now
 *   the execution reads it and compares it with what it really does.
 */
function promisedCounts(preview: Record<string, unknown> | null): Record<string, number> {
  const counts: Record<string, number> = {};
  const raw = preview?.['counts'];
  if (raw === null || typeof raw !== 'object') return counts;
  for (const [table, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      counts[table] = Number(value);
    }
  }
  return counts;
}

/**
 * ⭐⭐⭐ WAVE 5 (w5-7): the tables the promise was NOT kept for.
 * ⭐ A table holds fewer rows than the preview announced ⭐⭐ ⇒ ⇒ ⇒
 *   the deletion would report a success it did not deliver
 *   ⭐⭐ ⇒ ⇒ ⇒ so the unit of work is rolled back (fail closed) and
 *   ⭐⭐ ⇒ ⇒ ⇒ the request stays `previewed` ⇒ ⇒ ⇒ it can be previewed
 *   ⭐⭐ ⇒ ⇒ ⇒ again with the true counts.
 * ⭐ A table that is not in the promise is not compared (a request
 *   without a stored promise is executed as it was before).
 */
function unkeptPromises(
  promised: Record<string, number>,
  actual: Record<string, number>,
  tables: readonly string[],
): string[] {
  return tables.filter((table) => {
    const before = promised[table];
    if (before === undefined) return false;
    const got = actual[table];
    if (got === undefined) return false;
    return got < before;
  });
}

export async function listRetentionPolicies(
  uow: UnitOfWork,
  tenantId?: string,
): Promise<RetentionPolicy[]> {
  // ⭐⭐⭐ WAVE 5 (w5-7): the tenant of the policies is EXPLICIT when
  //   the caller knows it ⭐⭐ ⇒ ⇒ ⇒ the row level security already
  //   hides the rows of the other tenants ⭐⭐ ⇒ ⇒ ⇒ and the filter
  //   makes the file safe to read outside a tenant context too.
  //   ⭐ The parameter is optional: the request path calls it without
  //   a tenant (server/api/server.ts) and its behaviour does not change.
  const result = await uow.query<{
    data_class: string;
    retention_days: number;
    on_cancel: string;
  }>(
    `select data_class, retention_days, on_cancel
       from retention_policies
      ${tenantId === undefined ? '' : 'where tenant_id = $1'}
      order by data_class asc`,
    tenantId === undefined ? [] : [tenantId],
  );
  return result.rows.map((row) => ({
    dataClass: row.data_class as DataClass,
    retentionDays: row.retention_days,
    onCancel: row.on_cancel === 'delete' ? 'delete' : 'retain',
  }));
}

export async function upsertRetentionPolicy(
  uow: UnitOfWork,
  tenantId: string,
  policy: RetentionPolicy,
): Promise<RetentionPolicy> {
  const dataClass = assertDataClass(policy.dataClass);
  if (!Number.isInteger(policy.retentionDays) || policy.retentionDays <= 0) {
    throw new PolicyError('retention_days_invalid', 'retention days must be a positive integer');
  }
  const onCancel: CancelAction = policy.onCancel === 'delete' ? 'delete' : 'retain';
  await uow.query(
    `insert into retention_policies (tenant_id, data_class, retention_days, on_cancel)
     values ($1,$2,$3,$4)
     on conflict (tenant_id, data_class) do update
        set retention_days = excluded.retention_days, on_cancel = excluded.on_cancel`,
    [tenantId, dataClass, policy.retentionDays, onCancel],
  );
  return { dataClass, retentionDays: policy.retentionDays, onCancel };
}

/** ⭐ Classify the tenant data and count the rows per table. */
export async function classifyTenantData(
  uow: UnitOfWork,
): Promise<Record<string, number>> {
  const tables = [
    'customers',
    'conversations',
    'messages',
    'conversation_changes',
    'read_audit_events',
    'audit_events',
    'sessions',
    'memberships',
    // ⭐⭐⭐ WAVE 5 (w5-7): the two tables the PARTIAL deletion leaves
    //   behind ⭐⭐ ⇒ ⇒ ⇒ they were counted nowhere, so the preview
    //   ⭐⭐ ⇒ ⇒ ⇒ could not tell the tenant what stays ⭐⭐ ⇒ ⇒ ⇒ now
    //   ⭐⭐ ⇒ ⇒ ⇒ they are counted too ⭐⭐ ⇒ ⇒ ⇒ and the notes say it.
    'retention_policies',
    'deletion_requests',
  ] as const;
  const counts: Record<string, number> = {};
  for (const table of tables) {
    const result = await uow.query<{ count: string }>(`select count(*)::text as count from ${table}`);
    counts[table] = Number(result.rows[0]?.count ?? '0');
  }
  return counts;
}

/** ⭐ Preview the effect of a deletion request. */
export async function previewDeletion(
  uow: UnitOfWork,
  tenantId: string,
  requestedBy: string,
  scope = 'tenant_data',
  // ⭐⭐ D-069 / M68: the request id is 128 random bits. It is the
  //   capability that lets the client ask for the receipt of a deletion
  //   whose answer was lost, so it must not be guessable.
  requestId = `del_${tenantId}_${crypto.randomBytes(16).toString('hex')}`,
): Promise<DeletionPreview> {
  // ⭐⭐⭐ WAVE 5 (w5-7): the scope is checked BEFORE anything is
  //   written ⭐⭐ ⇒ ⇒ ⇒ an unknown scope leaves no request row behind
  //   ⭐⭐ ⇒ ⇒ ⇒ and the tenant is told instead of being surprised.
  const deletionScope = assertDeletionScope(scope);
  const counts = await classifyTenantData(uow);
  const policies = await listRetentionPolicies(uow, tenantId);
  const notes: string[] = [
    'Backups are not touched by this operation: a restore can bring the rows back.',
    'Legal holds and statutory exceptions are NOT implemented and need a legal review before production.',
    'The audit trail survives a tenant_data deletion; a tenant_full deletion removes it with the tenant.',
    // ⭐⭐⭐ WAVE 5 (w5-7): the survivors of the deletion are named.
    'The user accounts survive the deletion: only the memberships are removed.',
    'The audit trail, the retention policies and the deletion requests have no expiry: they grow until a retention window is decided.',
    'The durable evidence is written once and is never deleted: its table refuses every update and every delete.',
  ];
  await uow.query(
    `insert into deletion_requests (id, tenant_id, requested_by, scope, status, preview)
     values ($1,$2,$3,$4,'previewed',$5::jsonb)`,
    // ⭐⭐⭐ WAVE 5 (w5-7): the notes are STORED with the promise
    //   ⭐⭐ ⇒ ⇒ ⇒ before this fix they were returned to the caller and
    //   ⭐⭐ ⇒ ⇒ ⇒ dropped ⭐⭐ ⇒ ⇒ ⇒ so the limits that were announced
    //   ⭐⭐ ⇒ ⇒ ⇒ could not be read back from the request row.
    [requestId, tenantId, requestedBy, deletionScope, JSON.stringify({ counts, policies, notes })],
  );
  return { requestId, scope: deletionScope, counts, policies, notes };
}

export interface DeletionOutcome {
  readonly removed: Record<string, number>;
  readonly scope: string;
  readonly evidenceId: string;
  /**
   * ⭐ D-069 / M68: the request was already executed, so nothing was
   *   deleted again: the CONFIRMED outcome of the first execution is
   *   returned (the answer of a re-sent request).
   */
  readonly alreadyExecuted: boolean;
  /**
   * ⭐⭐⭐ WAVE 5 (w5-7): the counts the preview PROMISED.
   * ⭐ The promise is read back from the request row and compared with
   *   what the execution really removed ⭐⭐ ⇒ ⇒ ⇒ the two numbers
   *   ⭐⭐ ⇒ ⇒ ⇒ travel together ⭐⭐ ⇒ ⇒ ⇒ so the audit trail shows
   *   ⭐⭐ ⇒ ⇒ ⇒ what was promised and what was delivered.
   */
  readonly preview: Record<string, number>;
}

/**
 * ⭐⭐ D-069 / M68: the receipt of a deletion.
 * ⭐ `status` is the CONFIRMED answer:
 *   - `executed`  : the deletion happened and the proof exists,
 *   - `previewed` : the request exists and was not executed,
 *   - `unknown`   : there is no trace of the request.
 * ⛔ `verified` is the result of the tamper detection: the content
 *   hash of the evidence is recomputed and compared.
 */
export interface DeletionReceipt {
  readonly requestId: string;
  readonly status: 'executed' | 'previewed' | 'unknown';
  readonly tenantId: string | null;
  readonly evidenceId: string | null;
  readonly scope: string | null;
  readonly occurredAt: string | null;
  readonly contentHash: string | null;
  readonly verified: boolean;
  readonly removed: Record<string, number>;
}

/**
 * ⭐ Read the receipt of a deletion request.
 * ⭐ The function is the only way in: the request role may not read
 *   the evidence table.
 */
export async function readDeletionReceipt(
  uow: UnitOfWork,
  requestId: string,
): Promise<DeletionReceipt> {
  const result = await uow.query<{
    request_id: string;
    request_status: string;
    tenant_id: string | null;
    evidence_id: string | null;
    scope: string | null;
    occurred_at: Date | string | null;
    content_hash: string | null;
    verified: boolean | null;
    removed: Record<string, number> | null;
  }>(
    `select request_id, request_status, tenant_id, evidence_id, scope, occurred_at,
            content_hash, verified, removed
       from wasl_deletion_receipt_v1($1)`,
    [requestId],
  );
  const row = result.rows[0];
  if (!row) {
    return {
      requestId,
      status: 'unknown',
      tenantId: null,
      evidenceId: null,
      scope: null,
      occurredAt: null,
      contentHash: null,
      verified: false,
      removed: {},
    };
  }
  const status = row.request_status === 'executed' ? 'executed' : row.request_status === 'previewed' ? 'previewed' : 'unknown';
  return {
    requestId: row.request_id,
    status,
    tenantId: row.tenant_id,
    evidenceId: row.evidence_id,
    scope: row.scope,
    occurredAt: row.occurred_at ? new Date(row.occurred_at).toISOString() : null,
    contentHash: row.content_hash,
    verified: row.verified === true,
    removed: row.removed ?? {},
  };
}

/** ⭐ Write the durable evidence of a deletion (it has no foreign key). */
async function writeEvidence(
  uow: UnitOfWork,
  tenantId: string,
  requestId: string,
  scope: string,
  requestedBy: string,
  executedBy: string,
  removed: Record<string, number>,
): Promise<string> {
  const evidenceId = `evd_${crypto.randomBytes(9).toString('hex')}`;
  const result = await uow.query(
    `insert into tenant_deletion_evidence
       (id, tenant_id, request_id, scope, requested_by, executed_by, removed)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      evidenceId,
      tenantId,
      requestId,
      scope,
      requestedBy,
      executedBy,
      JSON.stringify(removed),
    ],
  );
  if (result.rowCount !== 1) {
    throw new PolicyError('deletion_evidence_failed', 'the deletion evidence could not be written');
  }
  return evidenceId;
}

/**
 * ⭐ Execute a previously previewed deletion.
 * ⭐ The order is fixed and every step is verified against the database:
 *   1) the executor is checked against the membership of the tenant,
 *   2) the content rows are removed,
 *   3) the request is marked executed (its row still exists),
 *   4) in the full scope the audit trail and the retention policies go
 *      with the tenant,
 *   5) the durable evidence is written WHILE the request row still
 *      exists: the database guard trigger validates it against that row
 *      (same tenant, same scope, already executed) and stamps the
 *      requester from it, so no path can write a fake evidence,
 *   6) the tenant row is tombstoned (partial scope) or removed (full
 *      scope) - in the full scope the audit trail goes with it.
 * ⛔ `tenant_full` removes the tenant row and with it the audit trail.
 * ⛔ Nothing is reported as done unless the database says so: every
 *   step checks its row count and a mismatch aborts the unit of work.
 * ⛔ The evidence has no foreign key, so it survives the deletion.
 */
export async function executeDeletion(
  uow: UnitOfWork,
  tenantId: string,
  requestId: string,
  executedBy: string,
): Promise<DeletionOutcome> {
  const request = await uow.query<{
    scope: string;
    status: string;
    requested_by: string;
    tenant_id: string;
    preview: Record<string, unknown> | null;
  }>(
    // ⭐⭐⭐ WAVE 5 (w5-7): the promise is READ here ⭐⭐ ⇒ ⇒ ⇒ the
    //   column `preview` carried it and nothing read it back.
    `select scope, status, requested_by, tenant_id, preview
       from deletion_requests where id = $1`,
    [requestId],
  );
  const row = request.rows[0];
  if (!row) throw new PolicyError('deletion_request_unknown', 'deletion request is unknown');
  // ⭐⭐⭐ WAVE 5 (w5-7): the request belongs to the tenant of the
  //   execution ⭐⭐ ⇒ ⇒ ⇒ the row level security already hides the
  //   ⭐⭐ ⇒ ⇒ ⇒ rows of the other tenants ⭐⭐ ⇒ ⇒ ⇒ and this is the
  //   ⭐⭐ ⇒ ⇒ ⇒ second lock on the same door.
  if (row.tenant_id !== tenantId) {
    throw new PolicyError('deletion_request_unknown', 'deletion request is unknown');
  }
  if (row.status === 'executed') {
    // ⭐⭐ D-069 / M68: the request was already executed. NOTHING is
    //   deleted again: the confirmed outcome of the first execution is
    //   returned, so a re-sent request can never delete twice.
    const receipt = await readDeletionReceipt(uow, requestId);
    if (receipt.status === 'executed' && receipt.evidenceId) {
      return {
        removed: receipt.removed,
        scope: receipt.scope ?? row.scope,
        evidenceId: receipt.evidenceId,
        alreadyExecuted: true,
        preview: promisedCounts(row.preview),
      };
    }
    throw new PolicyError('deletion_already_executed', 'deletion request was already executed');
  }
  // ⭐⭐⭐ WAVE 5 (w5-7): the scope of the row is checked too ⭐⭐ ⇒ ⇒ ⇒
  //   a row that carries the default of the column (`tenant`) or a
  //   ⭐⭐ ⇒ ⇒ ⇒ typo is REFUSED instead of taking the partial branch.
  const scope = assertDeletionScope(row.scope);
  // ⭐⭐⭐ WAVE 5 (w5-7): the promise of the preview.
  const promised = promisedCounts(row.preview);

  // ⭐⭐⭐ WAVE 5 (w5-7): the promise is checked BEFORE anything is
  //   removed ⭐⭐ ⇒ ⇒ ⇒ a table that holds fewer rows than the preview
  //   ⭐⭐ ⇒ ⇒ ⇒ announced means the deletion cannot deliver what it
  //   ⭐⭐ ⇒ ⇒ ⇒ promised ⭐⭐ ⇒ ⇒ ⇒ so it stops here (fail closed) and
  //   ⭐⭐ ⇒ ⇒ ⇒ the request stays `previewed` ⇒ ⇒ ⇒ it can be previewed
  //   ⭐⭐ ⇒ ⇒ ⇒ again with the true counts.
  const current = await classifyTenantData(uow);
  const unkeptBefore = unkeptPromises(promised, current, CONTENT_TABLES);
  if (unkeptBefore.length > 0) {
    throw new PolicyError(
      'deletion_preview_mismatch',
      `the tenant holds fewer rows than the preview promised: ${unkeptBefore.join(', ')}`,
    );
  }

  // ⭐⭐ The executor must be an active member of the tenant. The check
  //   runs BEFORE anything is removed: the membership rows go with the
  //   content, so afterwards the proof would be gone.
  const membership = await uow.query<{ role: string }>(
    `select role from memberships where tenant_id = $1 and user_id = $2 and status = 'active'`,
    [tenantId, executedBy],
  );
  if (membership.rows.length !== 1) {
    throw new PolicyError(
      'deletion_actor_not_authorized',
      'the executor is not an active member of the tenant',
    );
  }

  const removed: Record<string, number> = {};
  const steps: readonly (readonly [string, string])[] = [
    ['sessions', 'delete from sessions where tenant_id = $1'],
    ['memberships', 'delete from memberships where tenant_id = $1'],
    ['messages', 'delete from messages where tenant_id = $1'],
    ['conversation_changes', 'delete from conversation_changes where tenant_id = $1'],
    ['read_audit_events', 'delete from read_audit_events where tenant_id = $1'],
    ['conversations', 'delete from conversations where tenant_id = $1'],
    ['customers', 'delete from customers where tenant_id = $1'],
  ];
  for (const [name, sql] of steps) {
    const result = await uow.query(sql, [tenantId]);
    removed[name] = result.rowCount;
  }

  // ⭐⭐⭐ WAVE 5 (w5-7): the promise is checked AGAIN after the removal
  //   ⭐⭐ ⇒ ⇒ ⇒ a row that disappeared between the count and the
  //   ⭐⭐ ⇒ ⇒ ⇒ removal is caught here ⇒ ⇒ ⇒ and the whole unit of
  //   ⭐⭐ ⇒ ⇒ ⇒ work is rolled back (nothing is reported as done).
  const unkeptAfter = unkeptPromises(promised, removed, CONTENT_TABLES);
  if (unkeptAfter.length > 0) {
    throw new PolicyError(
      'deletion_preview_mismatch',
      `the deletion removed fewer rows than the preview promised: ${unkeptAfter.join(', ')}`,
    );
  }

  // ⭐ The request is marked executed while its row still exists: the
  //   full scope removes the tenant row, and with it the request row.
  const marked = await uow.query(
    `update deletion_requests set status = 'executed', executed_at = now() where id = $1`,
    [requestId],
  );
  if (marked.rowCount !== 1) {
    throw new PolicyError(
      'deletion_request_unknown',
      'the deletion request disappeared before it could be marked as executed',
    );
  }

  if (scope === 'tenant_full') {
    // ⭐ The audit trail and the retention policies go with the tenant.
    const trail = await uow.query(`delete from audit_events where tenant_id = $1`, [tenantId]);
    removed['audit_events'] = trail.rowCount;
    const policies = await uow.query(`delete from retention_policies where tenant_id = $1`, [tenantId]);
    removed['retention_policies'] = policies.rowCount;

    // ⭐⭐⭐ WAVE 5 (w5-7): the promise is checked for the two tables
    //   ⭐⭐ ⇒ ⇒ ⇒ of the full scope as well ⭐⭐ ⇒ ⇒ ⇒ the audit trail
    //   ⭐⭐ ⇒ ⇒ ⇒ and the policies must be gone as they were announced.
    const unkeptFull = unkeptPromises(promised, removed, ['audit_events', 'retention_policies']);
    if (unkeptFull.length > 0) {
      throw new PolicyError(
        'deletion_preview_mismatch',
        `the deletion removed fewer rows than the preview promised: ${unkeptFull.join(', ')}`,
      );
    }

    // ⭐ The evidence is written while the request row still exists: the
    //   database guard trigger validates it against that row, so an
    //   unauthorized path cannot write a fake evidence.
    //   The tenant row is removed right after: a mismatch throws and the
    //   whole unit of work (the evidence included) rolls back.
    removed['tenants'] = 1;
    const evidenceId = await writeEvidence(
      uow,
      tenantId,
      requestId,
      scope,
      row.requested_by,
      executedBy,
      removed,
    );

    // ⭐ The tenant row is removed after the evidence is written, so the
    //   cascade does not race with the bookkeeping above.
    const tenant = await uow.query(`delete from tenants where id = $1`, [tenantId]);
    if (tenant.rowCount !== 1) {
      throw new PolicyError('deletion_tenant_missing', 'the tenant row could not be removed');
    }
    return { removed, scope, evidenceId, alreadyExecuted: false, preview: promised };
  }

  // ⭐ The partial scope keeps the tenant row (tombstoned) and the audit
  //   trail: the audit event is written inside the same transaction.
  const tenant = await uow.query(`update tenants set status = 'deleted' where id = $1`, [tenantId]);
  if (tenant.rowCount !== 1) {
    throw new PolicyError('deletion_tenant_missing', 'the tenant row could not be marked as deleted');
  }
  removed['tenants'] = tenant.rowCount;

  await uow.query(
    `insert into audit_events (tenant_id, actor_id, operation, result, detail)
     values ($1,$2,'privacy.delete.execute','allowed',$3::jsonb)`,
    // ⭐⭐⭐ WAVE 5 (w5-7): the audit trail carries the promise AND the
    //   ⭐⭐ ⇒ ⇒ ⇒ result ⇒ ⇒ ⇒ so the reader sees what was announced
    //   ⭐⭐ ⇒ ⇒ ⇒ and what was really removed ⭐⭐ ⇒ ⇒ ⇒ side by side.
    [tenantId, executedBy, JSON.stringify({ requestId, scope, removed, preview: promised })],
  );

  const evidenceId = await writeEvidence(
    uow,
    tenantId,
    requestId,
    scope,
    row.requested_by,
    executedBy,
    removed,
  );
  return { removed, scope, evidenceId, alreadyExecuted: false, preview: promised };
}

/** ⭐ Export everything the tenant owns (synthetic data). */
export async function exportTenantData(uow: UnitOfWork, tenantId: string): Promise<ExportBundle> {
  const customers = await uow.query(`select * from customers order by id asc`);
  const conversations = await uow.query(`select * from conversations order by ref asc`);
  const messages = await uow.query(`select * from messages order by occurred_at asc`);
  const changes = await uow.query(`select * from conversation_changes order by id asc`);
  const auditEvents = await uow.query(`select * from audit_events order by id asc`);
  // ⭐⭐⭐ WAVE 5 (w5-7): the READ LOG was never exported ⭐⭐ ⇒ ⇒ ⇒
  //   the log of "who read what" ⭐⭐ ⇒ ⇒ ⇒ stayed inside the system
  //   ⭐⭐ ⇒ ⇒ ⇒ while the documents call it one of the most sensitive
  //   ⭐⭐ ⇒ ⇒ ⇒ logs ⭐⭐ ⇒ ⇒ ⇒ so the access right could not reach it.
  const readAuditEvents = await uow.query(`select * from read_audit_events order by id asc`);
  // ⭐⭐⭐ WAVE 5 (w5-7): the history of the deletion requests of the
  //   ⭐⭐ ⇒ ⇒ ⇒ tenant belongs to it as well ⭐⭐ ⇒ ⇒ ⇒ and it was
  //   ⭐⭐ ⇒ ⇒ ⇒ missing from the export.
  const deletionRequests = await uow.query(
    `select id, requested_by, scope, status, created_at, executed_at
       from deletion_requests order by created_at asc`,
  );
  const policies = await listRetentionPolicies(uow, tenantId);
  return {
    tenantId,
    exportedAt: new Date().toISOString(),
    customers: customers.rows,
    conversations: conversations.rows,
    messages: messages.rows,
    changes: changes.rows,
    auditEvents: auditEvents.rows,
    readAuditEvents: readAuditEvents.rows,
    deletionRequests: deletionRequests.rows,
    retentionPolicies: policies,
  };
}
