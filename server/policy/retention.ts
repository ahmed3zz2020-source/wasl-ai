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
// ⭐⭐⭐⭐ WAVE 6 (w6-7) — THE RUNNER IS HERE (the section at the end
//   ⭐⭐⭐⭐ of this file) AND IT WAITS FOR THE DECISION OF THE OWNER:
//   ⭐⭐⭐⭐   ⭐ the runner exists (the executor and its planner) ⇒ ⇒ ⇒
//   ⭐⭐⭐⭐   ⭐ but the map of the approved windows is EMPTY by
//   ⭐⭐⭐⭐     default ⇒ ⇒ ⇒ every call of the executor refuses and
//   ⭐⭐⭐⭐     not one row is removed ⇒ ⇒ ⇒ so the tables STILL grow
//   ⭐⭐⭐⭐     until the owner signs a map of windows,
//   ⭐⭐⭐⭐   ⭐ the runner reads the map of a FILE that the owner
//   ⭐⭐⭐⭐     signs ⇒ ⇒ ⇒ and it does NOT read the numbers of the
//   ⭐⭐⭐⭐     table `retention_policies` (they are the synthetic ones
//   ⭐⭐⭐⭐     of the seed) ⇒ ⇒ ⇒ a number of that table is never a
//   ⭐⭐⭐⭐     decision,
//   ⭐⭐⭐⭐   ⭐ the window of a CLASS is still not enforced ⇒ ⇒ ⇒ the
//   ⭐⭐⭐⭐     rows of most tables carry no class ⇒ ⇒ ⇒ and that one
//   ⭐⭐⭐⭐     is a decision of the owner (it needs a schema change).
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

/**
 * ⭐⭐⭐ R2-07 (ب): THE CEILING OF EVERY READ OF THE EXPORT.
 * ⭐ The other lists of the product cap their page at 200 (the inbox ·
 * ⭐ the CRM · the tickets · the customers) ⇒ ⇒ ⇒ and the export was the
 * ⭐ ONE read path of the tree that had NO ceiling ⇒ ⇒ ⇒ so a company
 * ⭐ with many rows built the whole bundle in the memory before the
 * ⭐ answer ⇒ ⇒ ⇒ now every read of the bundle carries this ceiling.
 * ⛔ The ceiling is a CONSTANT of the code ⇒ ⇒ ⇒ and it never comes from
 * ⛔ the client ⇒ ⇒ ⇒ (the rule of every other list of the product).
 * ⭐ The order of each read keeps the tiebreaker that the schema proves
 * ⭐ unique ⇒ ⇒ ⇒ so a page of the bundle never moves between two reads.
 */
export const EXPORT_READ_LIMIT = 200;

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
  // WAVE 14 (w14-a): the number of rows the log of the reads holds.
  //   WHY: the log of the reads grows with every read of the product
  //   => and the page of the export stops at the ceiling (200)
  //   => and the old code cut the log in silence
  //   => and the tenant received a page and believed it was the log
  //   => and the promise of wave five (the export carries the log of
  //   the reads) was broken for every company that read more than
  //   200 times.
  //   THE FIX: the bundle declares the number of the rows of the log
  //   => and the caller sees that the page is a page.
  readonly readAuditEventsTotal: number;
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
  // ⭐⭐⭐ R2-07 (ب): the list of the policies is a read too ⇒ ⇒ ⇒ and it
  // ⭐⭐ ⇒ ⇒ ⇒ carries the ceiling of the other lists (200) ⇒ ⇒ ⇒ (the
  // ⭐⭐ ⇒ ⇒ ⇒ table holds one row per class and per company ⇒ ⇒ ⇒ so the
  // ⭐⭐ ⇒ ⇒ ⇒ ceiling never cuts a real answer).
  // ⭐⭐⭐ The order names the key of the table ⇒ ⇒ ⇒ so two reads of the
  // ⭐⭐ ⇒ ⇒ ⇒ same list give the same order ⇒ ⇒ ⇒ (the rule of every list).
  const result = await uow.query<{
    data_class: string;
    retention_days: number;
    on_cancel: string;
  }>(
    `select data_class, retention_days, on_cancel
       from retention_policies
      ${tenantId === undefined ? '' : 'where tenant_id = $1'}
      order by tenant_id asc, data_class asc limit ${EXPORT_READ_LIMIT}`,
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

/**
 * WAVE 14 (w14-a): the page of the log of the reads and the number of
 * the rows the log holds.
 */
export interface TenantReadAudit {
  readonly rows: readonly Record<string, unknown>[];
  readonly total: number;
}

/**
 * WAVE 14 (w14-a): THE READ OF THE LOG OF THE READS IS SEPARATE FROM
 * THE PAYLOAD OF THE EXPORT.
 * WHY: the log of the reads grows with every read of the product
 *   => and the ceiling of the export stops the page at 200
 *   => and the old code cut the log in silence
 *   => and the tenant received a page and believed it was the whole
 *   log => and the promise of wave five (the export carries the log of
 *   the reads) was broken for every company that read more than 200
 *   times.
 * THE FIX: the read of the audit table is its own read => and it
 *   brings the number of the rows the log holds => and the bundle
 *   declares that number => and the caller sees that the page is a
 *   page and not the log.
 * THE CEILING OF THE PAGE DOES NOT CHANGE: it is EXPORT_READ_LIMIT
 *   (200) => and the page of the log stops there like every other
 *   collection of the bundle.
 * THE COUNT IS NOT A LIST: it reads one row => and it is not a page
 *   of the data of the company => and it carries no ceiling.
 */
export async function readTenantReadAudit(uow: UnitOfWork): Promise<TenantReadAudit> {
  const page = await uow.query(
    `select id, tenant_id, actor_id, operation, capability, result, target, row_count, occurred_at
       from read_audit_events order by id asc limit ${EXPORT_READ_LIMIT}`,
  );
  const counted = await uow.query<{ count: string }>(
    `select count(*)::text as count from read_audit_events`,
  );
  return { rows: page.rows, total: Number(counted.rows[0]?.count ?? '0') };
}

/** ⭐ Export everything the tenant owns (synthetic data). */
export async function exportTenantData(uow: UnitOfWork, tenantId: string): Promise<ExportBundle> {
  // ⭐⭐⭐ R2-07 (ب): EVERY READ OF THE BUNDLE CARRIES THE CEILING.
  // ⭐ The six reads below are the ones that had NO limit ⇒ ⇒ ⇒ and a
  // ⭐ company with many rows built the whole bundle in the memory before
  // ⭐ the answer ⇒ ⇒ ⇒ now each one stops at the ceiling of the other
  // ⭐ lists of the product (200) ⇒ ⇒ ⇒ and the seventh read (the log of
  // ⭐ the reads) carries the same ceiling inside its own read (wave 14).
  // ⭐⭐⭐ THE COLUMNS ARE NAMED ⇒ ⇒ ⇒ the shape of the export is the
  // ⭐ shape the code declares ⇒ ⇒ ⇒ and NOT the shape of the table ⇒ ⇒
  // ⭐ ⇒ ⇒ a column that is added to the table later does NOT enter the
  // ⭐ export without a review (the defect of the `select *`).
  const customers = await uow.query(
    `select id, tenant_id, display_name, data_class, created_at
       from customers order by id asc limit ${EXPORT_READ_LIMIT}`,
  );
  const conversations = await uow.query(
    `select ref, tenant_id, customer_id, state, assignee_actor_id, version, updated_at
       from conversations order by ref asc limit ${EXPORT_READ_LIMIT}`,
  );
  const messages = await uow.query(
    `select message_ref, tenant_id, conversation_ref, channel, direction, sender, recipient,
            body, occurred_at, locale, attributes, stored_at
       from messages order by occurred_at asc, message_ref asc limit ${EXPORT_READ_LIMIT}`,
  );
  const changes = await uow.query(
    `select id, tenant_id, conversation_ref, operation, from_state, to_state, actor_id,
            reason, assignee_from, assignee_to, occurred_at
       from conversation_changes order by id asc limit ${EXPORT_READ_LIMIT}`,
  );
  const auditEvents = await uow.query(
    `select id, tenant_id, actor_id, session_id, operation, result, code, detail, occurred_at
       from audit_events order by id asc limit ${EXPORT_READ_LIMIT}`,
  );
  // ⭐⭐⭐ WAVE 5 (w5-7): the READ LOG was never exported ⭐⭐ ⇒ ⇒ ⇒
  //   the log of "who read what" ⭐⭐ ⇒ ⇒ ⇒ stayed inside the system
  //   ⭐⭐ ⇒ ⇒ ⇒ while the documents call it one of the most sensitive
  //   ⭐⭐ ⇒ ⇒ ⇒ logs ⭐⭐ ⇒ ⇒ ⇒ so the access right could not reach it.
  // WAVE 14 (w14-a): the read of the log of the reads is SEPARATE
  //   from the payload of the bundle => and it brings the number of
  //   the rows the log holds => and the bundle declares that number
  //   => and the caller sees that the page is a page and not the log.
  const readAudit = await readTenantReadAudit(uow);
  // ⭐⭐⭐ WAVE 5 (w5-7): the history of the deletion requests of the
  //   ⭐⭐ ⇒ ⇒ ⇒ tenant belongs to it as well ⭐⭐ ⇒ ⇒ ⇒ and it was
  //   ⭐⭐ ⇒ ⇒ ⇒ missing from the export.
  // ⭐⭐⭐ `tenant_id` travels with the row ⇒ ⇒ ⇒ so the reader of the
  //   ⭐⭐ ⇒ ⇒ ⇒ bundle can check the company of every row (the test of
  //   ⭐⭐ ⇒ ⇒ ⇒ the wave five reads it).
  const deletionRequests = await uow.query(
    `select id, tenant_id, requested_by, scope, status, created_at, executed_at
       from deletion_requests order by created_at asc, id asc limit ${EXPORT_READ_LIMIT}`,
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
    readAuditEvents: readAudit.rows,
    readAuditEventsTotal: readAudit.total,
    deletionRequests: deletionRequests.rows,
    retentionPolicies: policies,
  };
}

// ============================================================
// WASL AI — WAVE 6 (w6-7) — the executor and the planner of the
// retention
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS SECTION IS
//   The wave five engine CONFIGURED a window and never ENFORCED it:
//   `retention_days` was written into `retention_policies` and read
//   back, and NO code path of the repository removed a row because
//   its window had expired.
//   ⭐⭐⭐ This section adds the MISSING HALF — and it adds it in the
//   ⭐⭐⭐ only shape that cannot remove a row by accident:
//   ⭐⭐⭐   ① the map of the APPROVED windows is EMPTY by default ⇒ ⇒ ⇒
//   ⭐⭐⭐      every call of the executor REFUSES and gives a clear
//   ⭐⭐⭐      reason ⇒ ⇒ ⇒ not one row is removed,
//   ⭐⭐⭐   ② the PLAN is the default mode of every interface ⇒ ⇒ ⇒ it
//   ⭐⭐⭐      prints what WOULD be removed (the table · the id · the
//   ⭐⭐⭐      end of the window · the size) and it removes NOTHING,
//   ⭐⭐⭐   ③ the removal needs BOTH an explicit `--apply` AND a file
//   ⭐⭐⭐      of windows that carries the signature of the owner ⇒ ⇒ ⇒
//   ⭐⭐⭐      a missing decision can never be a removal,
//   ⭐⭐⭐   ④ the removal of a company happens inside ONE unit of work
//   ⭐⭐⭐      ⇒ ⇒ ⇒ a partial removal is impossible.
// ⛔ NO MIGRATION · NO NEW COLUMN: the approved windows live in a file
//   that the owner signs, never in the schema.
// ⛔ THE WINDOWS ARE THE DECISION OF THE OWNER: this file decides
//   NOTHING (the default map is empty) and the numbers of the table
//   `retention_policies` are the SYNTHETIC ones of the seed ⇒ ⇒ ⇒ the
//   executor does NOT read them.
// ============================================================

/**
 * ⭐⭐⭐ THE SCHEMA OF THE FILE OF THE APPROVED WINDOWS.
 * ⛔ The file is NOT a file of the repository: the owner signs it and
 *   the installation keeps it outside the tree (or inside the ignored
 *   `.local/` directory).
 */
export const RETENTION_WINDOWS_SCHEMA = 'wasl.retention.windows.v1';

/**
 * ⭐⭐⭐ THE CLOSED SET OF THE TABLES THAT A WINDOW MAY EXPIRE.
 * ⭐⭐⭐ WHY A CLOSED SET: the name of the table and the name of its
 *   ⭐⭐⭐ column reach the text of a statement ⇒ ⇒ ⇒ they must come
 *   ⭐⭐⭐ from the code and never from the file of the owner ⇒ ⇒ ⇒ a
 *   ⭐⭐⭐ file can never make the executor touch another table.
 * ⛔ The tables that are NOT here are out of reach on purpose:
 *   `tenants` · `users` · `memberships` (the deletion request owns
 *   them) · `sessions` (the session owns its own expiry) ·
 *   `retention_policies` (it IS the configuration) ·
 *   `tenant_deletion_evidence` (the durable proof is never removed).
 */
export const RETENTION_EXPIRABLE_TABLES = [
  'messages',
  'conversations',
  'customers',
  'conversation_changes',
  'read_audit_events',
  'audit_events',
  'deletion_requests',
] as const;
export type RetentionTableName = (typeof RETENTION_EXPIRABLE_TABLES)[number];

/**
 * ⭐⭐⭐ THE SPEC OF EVERY TABLE THAT A WINDOW MAY EXPIRE.
 * ⭐⭐⭐ The tuple is a CONSTANT of the code ⇒ ⇒ ⇒ the name of a table
 *   ⭐⭐⭐ and the name of a column never travel from the file of the
 *   ⭐⭐⭐ owner ⇒ ⇒ ⇒ the guard of the safety of the SQL reads the
 *   ⭐⭐⭐ statements of this file as constants and as parameters.
 * ⭐ The order of the list is the order of the removal: the rows that
 *   point at a conversation go before the conversation.
 * ⭐⭐⭐ R2-07 (ب): THESE READS KEEP THEIR FORM ON PURPOSE ⇒ ⇒ ⇒ the plan
 *   ⭐⭐⭐ is the PROMISE of the removal ⇒ ⇒ ⇒ and the executor compares
 *   ⭐⭐⭐ the ids of the plan with the ids of the removal ⇒ ⇒ ⇒ so a
 *   ⭐⭐⭐ ceiling here would cut the promise ⇒ ⇒ ⇒ and the removal would
 *   ⭐⭐⭐ refuse to keep it ⇒ ⇒ ⇒ (the guard of the atomicity of the
 *   ⭐⭐⭐ wave six is stronger than the ceiling of a page) ⇒ ⇒ ⇒ the
 *   ⭐⭐⭐ ceiling belongs to the READS THAT ANSWER THE CLIENT ⇒ ⇒ ⇒ and
 *   ⭐⭐⭐ these two do not answer the client.
 */
const RETENTION_SPECS: readonly (readonly [
  table: RetentionTableName,
  windowColumn: string,
  planSql: string,
  deleteSql: string,
])[] = [
  [
    'messages',
    'stored_at',
    `select message_ref as id,
            stored_at as window_from,
            stored_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - stored_at)) / 86400)::int as age_days,
            pg_column_size(m) as size_bytes
       from messages m
      where tenant_id = $1
        and stored_at <= now() - ($2::int * interval '1 day')
      order by message_ref asc`,
    `delete from messages m
      where tenant_id = $1
        and stored_at <= now() - ($2::int * interval '1 day')
      returning message_ref as id`,
  ],
  [
    'conversations',
    'updated_at',
    `select ref as id,
            updated_at as window_from,
            updated_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - updated_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from conversations c
      where tenant_id = $1
        and updated_at <= now() - ($2::int * interval '1 day')
      order by ref asc`,
    `delete from conversations c
      where tenant_id = $1
        and updated_at <= now() - ($2::int * interval '1 day')
      returning ref as id`,
  ],
  [
    'customers',
    'created_at',
    `select id as id,
            created_at as window_from,
            created_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - created_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from customers c
      where tenant_id = $1
        and created_at <= now() - ($2::int * interval '1 day')
      order by id asc`,
    `delete from customers c
      where tenant_id = $1
        and created_at <= now() - ($2::int * interval '1 day')
      returning id`,
  ],
  [
    'conversation_changes',
    'occurred_at',
    `select id::text as id,
            occurred_at as window_from,
            occurred_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - occurred_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from conversation_changes c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      order by id asc`,
    `delete from conversation_changes c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      returning id`,
  ],
  [
    'read_audit_events',
    'occurred_at',
    `select id::text as id,
            occurred_at as window_from,
            occurred_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - occurred_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from read_audit_events c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      order by id asc`,
    `delete from read_audit_events c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      returning id`,
  ],
  [
    'audit_events',
    'occurred_at',
    `select id::text as id,
            occurred_at as window_from,
            occurred_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - occurred_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from audit_events c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      order by id asc`,
    `delete from audit_events c
      where tenant_id = $1
        and occurred_at <= now() - ($2::int * interval '1 day')
      returning id`,
  ],
  [
    // ⭐⭐⭐ ONLY THE PENDING REQUESTS: an executed request carries the
    //   ⭐⭐⭐ link to the durable proof of a deletion ⇒ ⇒ ⇒ it never
    //   ⭐⭐⭐ expires here.
    'deletion_requests',
    'created_at',
    `select id as id,
            created_at as window_from,
            created_at + ($2::int * interval '1 day') as expires_at,
            floor(extract(epoch from (now() - created_at)) / 86400)::int as age_days,
            pg_column_size(c) as size_bytes
       from deletion_requests c
      where tenant_id = $1
        and status = 'previewed'
        and created_at <= now() - ($2::int * interval '1 day')
      order by id asc`,
    `delete from deletion_requests c
      where tenant_id = $1
        and status = 'previewed'
        and created_at <= now() - ($2::int * interval '1 day')
      returning id`,
  ],
];

/** ⭐⭐ One window of the approved file: a table and a number of days. */
export interface ApprovedWindow {
  readonly table: RetentionTableName;
  readonly days: number;
}

/**
 * ⭐⭐⭐ THE MAP OF THE APPROVED WINDOWS.
 * ⭐⭐⭐ `approved` is FALSE by default ⇒ ⇒ ⇒ the executor refuses.
 * ⭐ `code` is the declared reason of the refusal (the code of the
 *   error when the executor throws).
 */
export interface ApprovedWindows {
  readonly approved: boolean;
  readonly code: string;
  readonly reason: string;
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly signature: string;
  readonly windows: readonly ApprovedWindow[];
}

/**
 * ⭐⭐⭐ THE EMPTY MAP: the default of the product.
 * ⭐⭐⭐ Nothing is approved ⇒ ⇒ ⇒ nothing can be removed.
 * ⭐⭐⭐ The reason says it in the words of the owner.
 */
export const NO_APPROVED_WINDOWS: ApprovedWindows = Object.freeze({
  approved: false,
  code: 'retention_windows_empty',
  reason:
    'no approved retention windows are signed (لا توجد مدد معتمدة) — nothing was deleted',
  schema: '',
  signedBy: '',
  signedAt: '',
  signature: '',
  windows: Object.freeze([]),
});

/** ⭐⭐ A refusal of the map (the reason and nothing else). */
function refuseWindows(code: string, reason: string): ApprovedWindows {
  return {
    approved: false,
    code,
    reason,
    schema: '',
    signedBy: '',
    signedAt: '',
    signature: '',
    windows: [],
  };
}

/** ⭐⭐⭐ THE PAYLOAD THAT THE SIGNATURE COVERS. */
export interface WindowsDigestInput {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly windows: readonly { readonly table: string; readonly days: number }[];
}

/**
 * ⭐⭐⭐ THE CANONICAL FORM of the payload of the signature.
 * ⭐⭐⭐ The order of the windows does NOT matter (they are sorted) ⇒ ⇒ ⇒
 * ⭐⭐⭐ the digest is the same for two files that say the same thing.
 */
export function canonicalWindowsPayload(input: WindowsDigestInput): string {
  const rows = input.windows.map((window) => `${window.table}:${window.days}`).sort();
  return [
    `schema=${input.schema}`,
    `signed_by=${input.signedBy}`,
    `signed_at=${input.signedAt}`,
    `windows=${rows.join('|')}`,
  ].join('\n');
}

/**
 * ⭐⭐⭐ THE DIGEST OF THE APPROVED WINDOWS.
 * ⭐⭐⭐ It is a SHA-256 over the canonical payload ⇒ ⇒ ⇒ it proves
 * ⭐⭐⭐ that the file was NOT edited after the signature was written.
 * ⛔ It does NOT prove the identity of the signer: a digest is a
 *   symmetric value ⇒ ⇒ ⇒ anybody who has the file can write it again.
 *   ⭐ A real signature (a key pair) is a decision of the owner.
 */
export function windowsDigest(input: WindowsDigestInput): string {
  return crypto
    .createHash('sha256')
    .update(canonicalWindowsPayload(input), 'utf8')
    .digest('hex');
}

/** ⭐⭐ The shape of the file of the approved windows. */
interface WindowsFileShape {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly signature: string;
  readonly windows: readonly { readonly table: string; readonly days: number }[];
}

/**
 * ⭐⭐⭐ READ THE SHAPE of the file (the strict part).
 * ⭐⭐⭐ It never throws: a broken file is a refusal with a reason.
 */
function readWindowsShape(raw: unknown): WindowsFileShape | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const schema = typeof record['schema'] === 'string' ? record['schema'].trim() : '';
  const signedBy = typeof record['signed_by'] === 'string' ? record['signed_by'].trim() : '';
  const signedAt = typeof record['signed_at'] === 'string' ? record['signed_at'].trim() : '';
  const signature = typeof record['signature'] === 'string' ? record['signature'].trim() : '';
  const rawWindows = record['windows'];
  if (!Array.isArray(rawWindows)) return null;
  const windows: { table: string; days: number }[] = [];
  for (const entry of rawWindows) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null;
    const item = entry as Record<string, unknown>;
    const table = typeof item['table'] === 'string' ? item['table'] : '';
    const days = item['days'];
    if (table === '' || typeof days !== 'number') return null;
    windows.push({ table, days });
  }
  return { schema, signedBy, signedAt, signature, windows };
}

/**
 * ⭐⭐⭐ THE DIGEST OF A FILE (the draft of the owner).
 * ⭐⭐⭐ It is what the owner copies into the field `signature` ⇒ ⇒ ⇒
 * ⭐⭐⭐ and it reads NOTHING from the database.
 */
export function digestOfWindowsFile(raw: unknown): string | null {
  const shape = readWindowsShape(raw);
  if (shape === null) return null;
  return windowsDigest({
    schema: shape.schema,
    signedBy: shape.signedBy,
    signedAt: shape.signedAt,
    windows: shape.windows,
  });
}

/**
 * ⭐⭐⭐ READ THE APPROVED WINDOWS OF A FILE.
 * ⭐⭐⭐ THE RULES (each of them refuses ⇒ ⇒ ⇒ nothing is removed):
 *   ① the schema is the declared one,
 *   ② the list of the windows is not empty,
 *   ③ every table is inside the closed set,
 *   ④ every window is a positive whole number of days,
 *   ⑤ no table carries two windows,
 *   ⑥ the file carries the name of the signer, the moment and the
 *      signature,
 *   ⑦ the signature is the digest of the content of the file.
 */
export function readApprovedWindows(raw: unknown): ApprovedWindows {
  const shape = readWindowsShape(raw);
  if (shape === null) {
    return refuseWindows(
      'retention_windows_unreadable',
      'the file of the approved windows is not a valid document of windows',
    );
  }
  if (shape.schema !== RETENTION_WINDOWS_SCHEMA) {
    return refuseWindows(
      'retention_windows_schema_invalid',
      `the schema of the approved windows file is not ${RETENTION_WINDOWS_SCHEMA}`,
    );
  }
  if (shape.windows.length === 0) {
    return refuseWindows(
      'retention_windows_empty',
      'no approved retention windows are signed (لا توجد مدد معتمدة) — nothing was deleted',
    );
  }
  const windows: ApprovedWindow[] = [];
  const seen = new Set<string>();
  for (const window of shape.windows) {
    if (!(RETENTION_EXPIRABLE_TABLES as readonly string[]).includes(window.table)) {
      return refuseWindows(
        'retention_table_unknown',
        `the table \`${window.table}\` is outside the closed set of the expirable tables`,
      );
    }
    if (!Number.isInteger(window.days) || window.days <= 0) {
      return refuseWindows(
        'retention_days_invalid',
        `the window of the table \`${window.table}\` is not a positive whole number of days`,
      );
    }
    if (seen.has(window.table)) {
      return refuseWindows(
        'retention_windows_duplicate',
        `the table \`${window.table}\` carries two windows`,
      );
    }
    seen.add(window.table);
    windows.push({ table: window.table as RetentionTableName, days: window.days });
  }
  if (shape.signedBy === '' || shape.signedAt === '' || shape.signature === '') {
    return refuseWindows(
      'retention_signature_missing',
      'the file of the approved windows carries no signature of the owner',
    );
  }
  const expected = windowsDigest({
    schema: shape.schema,
    signedBy: shape.signedBy,
    signedAt: shape.signedAt,
    windows,
  });
  if (!/^[0-9a-f]{64}$/.test(shape.signature.toLowerCase())) {
    return refuseWindows(
      'retention_signature_invalid',
      'the signature of the approved windows file is not a digest',
    );
  }
  if (shape.signature.toLowerCase() !== expected) {
    return refuseWindows(
      'retention_signature_invalid',
      'the signature of the approved windows file does not match its content',
    );
  }
  return {
    approved: true,
    code: 'retention_windows_ok',
    reason: '',
    schema: shape.schema,
    signedBy: shape.signedBy,
    signedAt: shape.signedAt,
    signature: shape.signature.toLowerCase(),
    windows,
  };
}

/** ⭐⭐ One row of the plan: the table · the id · the end · the size. */
export interface RetentionPlanRow {
  readonly table: string;
  readonly id: string;
  readonly windowColumn: string;
  readonly windowFrom: string;
  readonly expiresAt: string;
  readonly ageDays: number;
  readonly sizeBytes: number;
}

/** ⭐⭐ The plan: what WOULD be removed (and nothing is removed). */
export interface RetentionPlan {
  readonly generatedAt: string;
  readonly tenantId: string;
  readonly approved: boolean;
  readonly code: string;
  readonly reason: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly signature: string;
  readonly rows: readonly RetentionPlanRow[];
  readonly counts: Readonly<Record<string, number>>;
  readonly bytes: Readonly<Record<string, number>>;
  readonly totalRows: number;
  readonly totalBytes: number;
}

/** ⭐⭐ The outcome of a removal. */
export interface RetentionOutcome {
  readonly tenantId: string;
  readonly removed: Readonly<Record<string, number>>;
  readonly totalRows: number;
  readonly totalBytes: number;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly signature: string;
  readonly removedAt: string;
}

/** ⭐⭐⭐ THE EMPTY PLAN (the map is not approved ⇒ nothing to plan). */
export function emptyRetentionPlan(tenantId: string, approved: ApprovedWindows): RetentionPlan {
  return {
    generatedAt: new Date().toISOString(),
    tenantId,
    approved: approved.approved,
    code: approved.code,
    reason: approved.reason,
    signedBy: approved.signedBy,
    signedAt: approved.signedAt,
    signature: approved.signature,
    rows: [],
    counts: {},
    bytes: {},
    totalRows: 0,
    totalBytes: 0,
  };
}

/** ⭐⭐ The number of days of a table (undefined when it has no window). */
function daysOf(approved: ApprovedWindows, table: RetentionTableName): number | undefined {
  return approved.windows.find((window) => window.table === table)?.days;
}

/**
 * ⭐⭐⭐ THE PLAN: what WOULD be removed.
 * ⭐⭐⭐ It reads and it NEVER writes ⇒ ⇒ ⇒ it is safe to run it on a
 * ⭐⭐⭐ live database at any moment.
 * ⭐⭐⭐ A map that is not approved gives an EMPTY plan with the
 * ⭐⭐⭐ reason of the refusal ⇒ ⇒ ⇒ and the query is not even sent.
 */
export async function planRetentionExpiry(
  uow: UnitOfWork,
  tenantId: string,
  approved: ApprovedWindows,
): Promise<RetentionPlan> {
  if (!approved.approved) return emptyRetentionPlan(tenantId, approved);
  const rows: RetentionPlanRow[] = [];
  const counts: Record<string, number> = {};
  const bytes: Record<string, number> = {};
  let totalBytes = 0;
  for (const [table, windowColumn, planSql] of RETENTION_SPECS) {
    const days = daysOf(approved, table);
    if (days === undefined) continue;
    const result = await uow.query<{
      id: string;
      window_from: Date | string;
      expires_at: Date | string;
      age_days: number | string;
      size_bytes: number | string;
    }>(planSql, [tenantId, days]);
    const tableRows: RetentionPlanRow[] = result.rows.map((row) => ({
      table,
      id: String(row.id),
      windowColumn,
      windowFrom: new Date(row.window_from).toISOString(),
      expiresAt: new Date(row.expires_at).toISOString(),
      ageDays: Number(row.age_days),
      sizeBytes: Number(row.size_bytes),
    }));
    rows.push(...tableRows);
    counts[table] = tableRows.length;
    let tableBytes = 0;
    for (const row of tableRows) tableBytes += row.sizeBytes;
    bytes[table] = tableBytes;
    totalBytes += tableBytes;
  }
  return {
    generatedAt: new Date().toISOString(),
    tenantId,
    approved: true,
    code: approved.code,
    reason: '',
    signedBy: approved.signedBy,
    signedAt: approved.signedAt,
    signature: approved.signature,
    rows,
    counts,
    bytes,
    totalRows: rows.length,
    totalBytes,
  };
}

/** ⭐⭐ The same list of ids (the order does not matter). */
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((id, index) => id === sortedRight[index]);
}

/**
 * ⭐⭐⭐ THE EXECUTOR: the removal of the rows whose window has expired.
 * ⭐⭐⭐ THE CONTRACT:
 *   ① a map that is not approved REFUSES ⇒ ⇒ ⇒ the query is not sent
 *   ⭐⭐⭐      and not one row is removed,
 *   ② the removal of a table happens only after the plan of that
 *   ⭐⭐⭐      table was read ⇒ ⇒ ⇒ and the ids that the removal
 *   ⭐⭐⭐      returned are compared with the ids of the plan ⇒ ⇒ ⇒ a
 *   ⭐⭐⭐      difference throws and the unit of work rolls back,
 *   ③ every removal of the call happens inside ONE unit of work ⇒ ⇒ ⇒
 *   ⭐⭐⭐      a partial removal is impossible,
 *   ④ the removal writes ONE audit event that carries the map, the
 *   ⭐⭐⭐      counts and the signature of the owner.
 */
export async function executeRetentionExpiry(
  uow: UnitOfWork,
  tenantId: string,
  approved: ApprovedWindows,
): Promise<RetentionOutcome> {
  if (!approved.approved) {
    throw new PolicyError(approved.code, approved.reason);
  }
  const removed: Record<string, number> = {};
  let totalRows = 0;
  let totalBytes = 0;
  for (const [table, , planSql, deleteSql] of RETENTION_SPECS) {
    const days = daysOf(approved, table);
    if (days === undefined) continue;
    const planned = await uow.query<{ id: string; size_bytes: number | string }>(
      planSql,
      [tenantId, days],
    );
    const plannedIds = planned.rows.map((row) => String(row.id));
    if (plannedIds.length === 0) {
      removed[table] = 0;
      continue;
    }
    const deleted = await uow.query<{ id: string }>(deleteSql, [tenantId, days]);
    // ⭐⭐⭐ THE READER IS DEFENSIVE: the named column first ⇒ ⇒ ⇒ and the
    // ⭐⭐⭐ first column when the name is different ⇒ ⇒ ⇒ so the promise
    // ⭐⭐⭐ of the executor cannot break because of a name.
    const deletedIds = deleted.rows.map((row) => {
      const values = Object.values(row as Record<string, unknown>);
      const named = (row as Record<string, unknown>)['id'];
      return String(named ?? values[0]);
    });
    if (!sameIds(plannedIds, deletedIds)) {
      throw new PolicyError(
        'retention_promise_broken',
        `the removal of the table \`${table}\` did not match the plan`,
      );
    }
    removed[table] = deletedIds.length;
    totalRows += deletedIds.length;
    for (const row of planned.rows) totalBytes += Number(row.size_bytes);
  }
  const removedAt = new Date().toISOString();
  await uow.query(
    `insert into audit_events (tenant_id, actor_id, operation, result, code, detail)
     values ($1,$2,'privacy.retention.execute','allowed','retention_expiry',$3::jsonb)`,
    [
      tenantId,
      approved.signedBy,
      JSON.stringify({
        signed_by: approved.signedBy,
        signed_at: approved.signedAt,
        signature: approved.signature,
        windows: approved.windows,
        removed,
        total_rows: totalRows,
        total_bytes: totalBytes,
      }),
    ],
  );
  return {
    tenantId,
    removed,
    totalRows,
    totalBytes,
    signedBy: approved.signedBy,
    signedAt: approved.signedAt,
    signature: approved.signature,
    removedAt,
  };
}

/**
 * ⭐⭐⭐ THE ONE ENTRY POINT of the retention.
 * ⭐⭐⭐ `planOnly` is TRUE by default ⇒ ⇒ ⇒ every interface that calls
 * ⭐⭐⭐ this function without saying otherwise PRINTS THE PLAN AND
 * ⭐⭐⭐ REMOVES NOTHING.
 * ⭐⭐⭐ The removal is always a decision.
 */
export async function runRetention(
  uow: UnitOfWork,
  tenantId: string,
  approved: ApprovedWindows,
  options: { readonly planOnly?: boolean } = {},
): Promise<RetentionPlan | RetentionOutcome> {
  const planOnly = options.planOnly !== false;
  if (planOnly) return planRetentionExpiry(uow, tenantId, approved);
  return executeRetentionExpiry(uow, tenantId, approved);
}
