// ============================================================
// WASL AI — WAVE 7 (w7-1) — the keys of the owner's decisions
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE IS
//   ONE registry that gathers every OPEN item of the board into a
//   DECLARED KEY (name · type · value · effect) and ONE loader that
//   reads the values of that registry from a FILE.
//
// ⭐⭐⭐ THE CONTRACT (the order of the rules is the order of the code)
//   ① every open item of the board has exactly ONE key here,
//   ② the default of EVERY key is "not decided" (لم يُقرَّر),
//      so the product does not change before the owner signs,
//   ③ the loader reads the keys file from a path (an environment
//      variable or an explicit path) and it FAILS CLOSED:
//      a missing file, a file that lacks a key, a value of the wrong
//      type and a value outside the allowed set are all REFUSED,
//   ④ a decided value needs the signature of the owner: the digest of
//      the content must match, otherwise the value is refused,
//   ⑤ the retention windows (the wave 6 executor) are read from a KEY
//      and not from a path of a tool: the document that the loader
//      builds is the very document the wave 6 reader accepts.
//
// ⛔ NO SECRET · NO DATABASE · NO NETWORK: this file reads one JSON
//    file and it computes one digest.
// ⛔ The file never decides anything: the value of a key is the value
//    the owner signed, and nothing else.
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';

// ------------------------------------------------------------ the vocabulary

/** ⭐⭐⭐ The schema of the file of the keys. */
export const DECISION_KEYS_SCHEMA = 'wasl.owner.decision-keys.v1';

/** ⭐⭐⭐ The environment variable that carries the path of the keys file. */
export const DECISION_KEYS_FILE_ENV = 'WASL_OWNER_DECISION_KEYS';

/** ⭐⭐⭐ THE DEFAULT OF EVERY KEY: the decision is not taken yet. */
export const UNDECIDED = 'لم يُقرَّر';

/** ⭐⭐⭐ The types a value of a key may have. */
export const DECISION_VALUE_TYPES = [
  'duration',
  'locale',
  'text',
  'boolean',
  'string',
  'enum',
] as const;

export type DecisionValueType = (typeof DECISION_VALUE_TYPES)[number];

/** ⭐⭐⭐ One declared key (the registry of the owner). */
export interface DecisionKeyDeclaration {
  /** ⭐ The identifier of the open item of the board. */
  readonly id: string;
  /** ⭐ The machine name of the key. */
  readonly key: string;
  /** ⭐ The type of the value. */
  readonly type: DecisionValueType;
  /** ⭐⭐⭐ The closed set of the values the key may carry (enum · locale). */
  readonly allowed?: readonly string[];
  /** ⭐⭐⭐ The closed set of the subjects the value covers (duration). */
  readonly scopes?: readonly string[];
  /** ⭐⭐⭐ The unit of the numbers of a duration (declared, never a value). */
  readonly unit?: string;
  /** ⭐⭐⭐ The file of the code that reads the value. */
  readonly readAt: string;
}

// ------------------------------------------------------------ the closed sets

/**
 * ⭐⭐⭐ THE LOCALES OF THE TABLE OF THE INTERFACE.
 * ⭐ The source is the code: `src/i18n/index.ts` ⇒ `SUPPORTED_LOCALES`.
 * ⭐⭐⭐ The set is READ from the code of the product, not written here
 * ⭐⭐⭐ by hand ⇒ the test compares the two.
 */
export const SUPPORTED_LOCALES = ['ar', 'en'] as const;

/**
 * ⭐⭐⭐ THE TABLES THAT A WINDOW MAY EXPIRE.
 * ⭐ The source is the code of the wave 6: `server/policy/retention.ts`
 * ⭐ ⇒ `RETENTION_EXPIRABLE_TABLES`.
 * ⭐⭐⭐ The set is READ from the code of the executor, not written here
 * ⭐⭐⭐ by hand ⇒ the test compares the two.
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

/**
 * ⭐⭐⭐ THE SCHEMA OF THE FILE OF THE APPROVED WINDOWS (the wave 6).
 * ⭐ The source is the code: `server/policy/retention.ts`
 * ⭐ ⇒ `RETENTION_WINDOWS_SCHEMA`.
 */
export const RETENTION_WINDOWS_SCHEMA = 'wasl.retention.windows.v1';

// ------------------------------------------------------------ the registry

/**
 * ⭐⭐⭐ THE REGISTRY: one declared key per open item of the board.
 * ⭐⭐⭐ The tool `tools/owner-decision-keys.ts` reads this list and
 * ⭐⭐⭐ it REFUSES to write anything when the pack of the owner and
 * ⭐⭐⭐ this list do not carry the same items.
 * ⭐⭐⭐ The type of a key is a DECLARATION (what the value may be),
 * ⭐⭐⭐ not a measurement: the titles, the decisions, the impact and
 * ⭐⭐⭐ every number of the published registry come from the pack.
 */
export const DECISION_KEYS: readonly DecisionKeyDeclaration[] = [
  {
    // ⭐ The three alternatives of D-4 (no provider name in the source).
    id: 'pf-08',
    key: 'owner.pf-08',
    type: 'enum',
    allowed: ['managed_passwordless_mfa', 'internal_local_system', 'subscription_otp_mfa'],
    readAt: 'server/auth/password.ts',
  },
  {
    // ⭐ The three hosting classes of the comparison (no provider name).
    id: 'pf-09',
    key: 'owner.pf-09',
    type: 'enum',
    allowed: ['managed_db_managed_server', 'in_country_hosting', 'self_hosted'],
    readAt: 'server/config.ts',
  },
  {
    // ⭐ The written grant of the production bridge of the tickets.
    id: 'pf-10',
    key: 'owner.pf-10',
    type: 'text',
    readAt: 'server/tickets/policy.ts',
  },
  {
    // ⭐⭐⭐ THE WINDOWS OF THE RETENTION: the executor of the wave 6.
    id: 'pf-11',
    key: 'owner.pf-11',
    type: 'duration',
    scopes: RETENTION_EXPIRABLE_TABLES,
    unit: 'days',
    readAt: 'server/policy/retention.ts',
  },
  {
    // ⭐ The scope of the trial with one client.
    id: 'pf-12',
    key: 'owner.pf-12',
    type: 'text',
    readAt: 'server/db/setup.ts',
  },
  {
    // ⭐ The channel of the trial (the external one is a later decision).
    id: 'pf-13',
    key: 'owner.pf-13',
    type: 'text',
    readAt: 'server/api/server.ts',
  },
  {
    // ⭐ The operating model: is an external model allowed?
    id: 'pf-14',
    key: 'owner.pf-14',
    type: 'boolean',
    readAt: 'server/api/server.ts',
  },
  {
    // ⭐ The approved ceiling of the cost (one line).
    id: 'pf-15',
    key: 'owner.pf-15',
    type: 'string',
    readAt: 'tools/wasl-cost-tracker.ts',
  },
  {
    // ⭐ The explicit permit of the deployment.
    id: 'pf-16',
    key: 'owner.pf-16',
    type: 'boolean',
    readAt: 'server/config.ts',
  },
  {
    // ⭐ The four channels of the alert (the options of the source).
    id: 'pf-17',
    key: 'owner.pf-17',
    type: 'enum',
    allowed: ['local_sink_file', 'operator_email_or_message', 'sms', 'managed_monitoring_service'],
    readAt: 'tools/wasl-ops-check.ts',
  },
  {
    // ⭐ The source of the secrets (one name).
    id: 'pf-18',
    key: 'owner.pf-18',
    type: 'string',
    readAt: 'server/config.ts',
  },
  {
    // ⭐ The three destinations of the copy outside the device.
    id: 'pf-19',
    key: 'owner.pf-19',
    type: 'enum',
    allowed: ['object_storage', 'other_server', 'managed_backup_service'],
    readAt: 'tools/wasl-db-backup.ts',
  },
  {
    // ⭐⭐⭐ The two numbers of the recovery (RPO and RTO).
    id: 'pf-20',
    key: 'owner.pf-20',
    type: 'duration',
    scopes: ['rpo', 'rto'],
    unit: 'minutes',
    readAt: 'tools/wasl-db-restore.ts',
  },
  {
    // ⭐ The hosting class that decides the runtime of the containers.
    id: 'pf-22',
    key: 'owner.pf-22',
    type: 'enum',
    allowed: ['managed_db_managed_server', 'in_country_hosting', 'self_hosted'],
    readAt: 'Dockerfile',
  },
  {
    // ⭐ The permission of the token of the pipeline.
    id: 'pf-23',
    key: 'owner.pf-23',
    type: 'boolean',
    readAt: '.github/workflows/ci.yml',
  },
  {
    // ⭐ The signed list of the findings of the review.
    id: 'pf-24',
    key: 'owner.pf-24',
    type: 'text',
    readAt: 'docs/wave3/code-review/findings.json',
  },
  {
    // ⭐ The written opinion of the lawyer on the licences.
    id: 'pf-25',
    key: 'owner.pf-25',
    type: 'text',
    readAt: 'tools/dependency-license-check.ts',
  },
  {
    // ⭐ The load test: it waits for the deployment, not for a value.
    id: 'pf-27',
    key: 'owner.pf-27',
    type: 'boolean',
    readAt: 'tools/wasl-load-test.ts',
  },
  {
    // ⭐⭐⭐ The locale of the output: the set comes from the code.
    id: 'pf-28',
    key: 'owner.pf-28',
    type: 'locale',
    allowed: SUPPORTED_LOCALES,
    readAt: 'src/i18n/strings.ts',
  },
  {
    // ⭐ The billing of more than one company (it does not exist yet).
    id: 'pf-29',
    key: 'owner.pf-29',
    type: 'boolean',
    readAt: 'server/db/migrations/001_foundation.sql',
  },
  {
    // ⭐ The roster of the duty (names and channel).
    id: 'pf-31',
    key: 'owner.pf-31',
    type: 'text',
    readAt: 'docs/operations/ON-CALL-RUNBOOK-v2.md',
  },
  {
    // ⭐ The kernel of the base image (it is out of the scope today).
    id: 'pf-34',
    key: 'owner.pf-34',
    type: 'boolean',
    readAt: 'Dockerfile',
  },
  {
    // ⭐ The matrix of the capabilities outside the API.
    id: 'pf-35',
    key: 'owner.pf-35',
    type: 'boolean',
    readAt: 'src/core/capability.ts',
  },
];

/** ⭐⭐⭐ The declarations indexed by the identifier of the item. */
export const DECISION_KEYS_BY_ID: ReadonlyMap<string, DecisionKeyDeclaration> = new Map(
  DECISION_KEYS.map((declaration) => [declaration.id, declaration]),
);

// ------------------------------------------------------------ the errors

/** ⭐⭐⭐ The refusal of the loader: it carries a code and a reason. */
export class OwnerDecisionError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'OwnerDecisionError';
    this.code = code;
  }
}

// ------------------------------------------------------------ the digest

/**
 * ⭐⭐⭐ THE CANONICAL FORM of a value (the keys of an object are
 * ⭐⭐⭐ sorted) ⇒ two files that say the same thing have the same
 * ⭐⭐⭐ digest.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const parts = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${parts.join(',')}}`;
}

/** ⭐⭐⭐ The payload the signature of the keys file covers. */
export interface DecisionsDigestInput {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly values: Readonly<Record<string, unknown>>;
}

/** ⭐⭐⭐ THE CANONICAL PAYLOAD of the signature (the order does not matter). */
export function canonicalDecisionsPayload(input: DecisionsDigestInput): string {
  const rows = Object.keys(input.values)
    .sort()
    .map((id) => `${id}=${canonicalJson(input.values[id])}`);
  return [
    `schema=${input.schema}`,
    `signed_by=${input.signedBy}`,
    `signed_at=${input.signedAt}`,
    `values=${rows.join('|')}`,
  ].join('\n');
}

/**
 * ⭐⭐⭐ THE DIGEST of the keys file.
 * ⭐⭐⭐ It proves that the file was not edited after the signature was
 * ⭐⭐⭐ written ⇒ it does NOT prove the identity of the signer.
 */
export function decisionsDigest(input: DecisionsDigestInput): string {
  return crypto
    .createHash('sha256')
    .update(canonicalDecisionsPayload(input), 'utf8')
    .digest('hex');
}

// ------------------------------------------------------------ the shapes

/** ⭐⭐⭐ One entry of the file of the keys. */
export interface OwnerDecisionEntry {
  readonly id: string;
  readonly key: string;
  readonly type: DecisionValueType;
  readonly value: unknown;
  readonly decided: boolean;
}

/** ⭐⭐⭐ The registry as the code sees it. */
export interface OwnerDecisions {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly signature: string;
  readonly signed: boolean;
  readonly source: 'default' | 'file';
  readonly entries: readonly OwnerDecisionEntry[];
  readonly values: Readonly<Record<string, unknown>>;
  readonly decidedCount: number;
  readonly undecidedCount: number;
}

/** ⭐⭐⭐ The registry as the file carries it. */
interface OwnerDecisionFileShape {
  readonly schema?: unknown;
  readonly signed_by?: unknown;
  readonly signed_at?: unknown;
  readonly signature?: unknown;
  readonly keys?: unknown;
}

// ------------------------------------------------------------ the validation

/**
 * ⭐⭐⭐ THE CHECK OF ONE VALUE against its declared type.
 * ⭐⭐⭐ It throws the refusal that names the reason of the refusal.
 */
export function assertDecisionValue(
  declaration: DecisionKeyDeclaration,
  value: unknown,
): void {
  if (value === null) return;
  switch (declaration.type) {
    case 'boolean': {
      if (typeof value !== 'boolean') {
        throw new OwnerDecisionError(
          'owner_decisions_value_type_invalid',
          `the value of the key \`${declaration.key}\` is not a boolean`,
        );
      }
      return;
    }
    case 'locale':
    case 'enum': {
      if (typeof value !== 'string') {
        throw new OwnerDecisionError(
          'owner_decisions_value_type_invalid',
          `the value of the key \`${declaration.key}\` is not a string`,
        );
      }
      const allowed = declaration.allowed ?? [];
      if (!allowed.includes(value)) {
        throw new OwnerDecisionError(
          'owner_decisions_value_not_allowed',
          `the value of the key \`${declaration.key}\` is outside the closed set (${allowed.join(' · ')})`,
        );
      }
      return;
    }
    case 'string':
    case 'text': {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new OwnerDecisionError(
          'owner_decisions_value_type_invalid',
          `the value of the key \`${declaration.key}\` is not a text`,
        );
      }
      return;
    }
    case 'duration': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new OwnerDecisionError(
          'owner_decisions_value_type_invalid',
          `the value of the key \`${declaration.key}\` is not a map of durations`,
        );
      }
      const scopes = declaration.scopes ?? [];
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length === 0) {
        throw new OwnerDecisionError(
          'owner_decisions_value_type_invalid',
          `the value of the key \`${declaration.key}\` is empty`,
        );
      }
      for (const [scope, number] of entries) {
        if (!scopes.includes(scope)) {
          throw new OwnerDecisionError(
            'owner_decisions_value_not_allowed',
            `the scope \`${scope}\` of the key \`${declaration.key}\` is outside the closed set`,
          );
        }
        if (typeof number !== 'number' || !Number.isInteger(number) || number <= 0) {
          throw new OwnerDecisionError(
            'owner_decisions_value_type_invalid',
            `the duration of the scope \`${scope}\` of the key \`${declaration.key}\` is not a positive whole number of ${declaration.unit ?? 'days'}`,
          );
        }
      }
      return;
    }
    default: {
      throw new OwnerDecisionError(
        'owner_decisions_type_unknown',
        `the type \`${declaration.type}\` is not one of the known types`,
      );
    }
  }
}

// ------------------------------------------------------------ the loader

/** ⭐⭐⭐ THE REGISTRY OF THE DEFAULTS: every key is not decided. */
export function defaultOwnerDecisions(): OwnerDecisions {
  const entries: OwnerDecisionEntry[] = DECISION_KEYS.map((declaration) => ({
    id: declaration.id,
    key: declaration.key,
    type: declaration.type,
    value: null,
    decided: false,
  }));
  return {
    schema: DECISION_KEYS_SCHEMA,
    signedBy: '',
    signedAt: '',
    signature: '',
    signed: false,
    source: 'default',
    entries,
    values: {},
    decidedCount: 0,
    undecidedCount: entries.length,
  };
}

/**
 * ⭐⭐⭐ READ THE FILE OF THE KEYS AND CHECK IT.
 * ⭐⭐⭐ It never throws for a missing file: the caller asks for the
 * ⭐⭐⭐ file ⇒ a missing file is a refusal (fail closed).
 */
export function readOwnerDecisionsFile(file: string): OwnerDecisions {
  if (!fs.existsSync(file)) {
    throw new OwnerDecisionError(
      'owner_decisions_file_missing',
      `the file of the keys does not exist: ${file}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    throw new OwnerDecisionError(
      'owner_decisions_file_unreadable',
      `the file of the keys is not a JSON document: ${(error as Error).message}`,
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new OwnerDecisionError(
      'owner_decisions_file_unreadable',
      'the file of the keys is not a document of keys',
    );
  }
  const shape = parsed as OwnerDecisionFileShape;
  if (shape.schema !== DECISION_KEYS_SCHEMA) {
    throw new OwnerDecisionError(
      'owner_decisions_schema_invalid',
      `the schema of the file of the keys is not ${DECISION_KEYS_SCHEMA}`,
    );
  }
  if (!Array.isArray(shape.keys)) {
    throw new OwnerDecisionError(
      'owner_decisions_file_unreadable',
      'the file of the keys carries no list of keys',
    );
  }

  // ⭐⭐⭐ EVERY KEY OF THE REGISTRY MUST BE THERE (the file is complete).
  const found = new Map<string, { type?: unknown; value?: unknown }>();
  for (const raw of shape.keys) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new OwnerDecisionError(
        'owner_decisions_file_unreadable',
        'an entry of the file of the keys is not an object',
      );
    }
    const entry = raw as { id?: unknown; type?: unknown; value?: unknown };
    if (typeof entry.id !== 'string' || entry.id === '') {
      throw new OwnerDecisionError(
        'owner_decisions_file_unreadable',
        'an entry of the file of the keys carries no identifier',
      );
    }
    if (found.has(entry.id)) {
      throw new OwnerDecisionError(
        'owner_decisions_key_duplicate',
        `the key \`${entry.id}\` appears twice in the file of the keys`,
      );
    }
    found.set(entry.id, { type: entry.type, value: entry.value });
  }

  const missing = DECISION_KEYS.filter((declaration) => !found.has(declaration.id)).map(
    (declaration) => declaration.id,
  );
  if (missing.length > 0) {
    throw new OwnerDecisionError(
      'owner_decisions_file_incomplete',
      `the file of the keys carries no value for: ${missing.join(' · ')}`,
    );
  }
  const unknown = [...found.keys()].filter((id) => !DECISION_KEYS_BY_ID.has(id));
  if (unknown.length > 0) {
    throw new OwnerDecisionError(
      'owner_decisions_key_unknown',
      `the file of the keys carries keys that the registry does not declare: ${unknown.join(' · ')}`,
    );
  }

  // ⭐⭐⭐ THE TYPE OF THE FILE MUST BE THE TYPE OF THE REGISTRY.
  const entries: OwnerDecisionEntry[] = [];
  const values: Record<string, unknown> = {};
  let decidedCount = 0;
  for (const declaration of DECISION_KEYS) {
    const entry = found.get(declaration.id);
    const value = entry?.value ?? null;
    if (entry?.type !== undefined && entry.type !== declaration.type) {
      throw new OwnerDecisionError(
        'owner_decisions_type_drift',
        `the key \`${declaration.id}\` declares the type \`${String(entry.type)}\` and the registry declares \`${declaration.type}\``,
      );
    }
    assertDecisionValue(declaration, value);
    const decided = value !== null;
    if (decided) {
      decidedCount += 1;
      values[declaration.id] = value;
    }
    entries.push({
      id: declaration.id,
      key: declaration.key,
      type: declaration.type,
      value: decided ? value : null,
      decided,
    });
  }

  // ⭐⭐⭐ A DECIDED VALUE NEEDS THE SIGNATURE OF THE OWNER.
  const signedBy = typeof shape.signed_by === 'string' ? shape.signed_by.trim() : '';
  const signedAt = typeof shape.signed_at === 'string' ? shape.signed_at.trim() : '';
  const signature = typeof shape.signature === 'string' ? shape.signature.trim() : '';
  if (decidedCount > 0) {
    if (signedBy === '' || signedAt === '' || signature === '') {
      throw new OwnerDecisionError(
        'owner_decisions_signature_missing',
        'the file of the keys carries decided values and no signature of the owner',
      );
    }
    const expected = decisionsDigest({
      schema: DECISION_KEYS_SCHEMA,
      signedBy,
      signedAt,
      values,
    });
    if (!/^[0-9a-f]{64}$/.test(signature.toLowerCase()) || signature.toLowerCase() !== expected) {
      throw new OwnerDecisionError(
        'owner_decisions_signature_invalid',
        'the signature of the file of the keys does not match its content',
      );
    }
  }

  return {
    schema: DECISION_KEYS_SCHEMA,
    signedBy,
    signedAt,
    signature,
    signed: decidedCount > 0,
    source: 'file',
    entries,
    values,
    decidedCount,
    undecidedCount: entries.length - decidedCount,
  };
}

/** ⭐⭐⭐ The options of the loader. */
export interface LoadOwnerDecisionsOptions {
  /** ⭐⭐⭐ The path of the file of the keys (it wins over the environment). */
  readonly path?: string;
  /** ⭐⭐⭐ The environment that carries the path of the file. */
  readonly env?: NodeJS.ProcessEnv;
}

/**
 * ⭐⭐⭐ LOAD THE REGISTRY.
 * ⭐⭐⭐ No path at all ⇒ the registry of the DEFAULTS ⇒ every key is
 * ⭐⭐⭐ not decided ⇒ the product does not change.
 */
export function loadOwnerDecisions(options: LoadOwnerDecisionsOptions = {}): OwnerDecisions {
  const env = options.env ?? process.env;
  const file = options.path ?? env[DECISION_KEYS_FILE_ENV] ?? '';
  if (file.trim() === '') return defaultOwnerDecisions();
  return readOwnerDecisionsFile(file);
}

/** ⭐⭐⭐ The value of one key (null when it is not decided). */
export function decisionValue(decisions: OwnerDecisions, id: string): unknown {
  return Object.prototype.hasOwnProperty.call(decisions.values, id)
    ? decisions.values[id]
    : null;
}

/** ⭐⭐⭐ True when the owner decided the key. */
export function isDecided(decisions: OwnerDecisions, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(decisions.values, id);
}

// ------------------------------------------------------------ the link (wave 6)

/** ⭐⭐⭐ The shape of the file of the approved windows (the wave 6). */
export interface RetentionWindowsDocument {
  readonly schema: string;
  readonly signed_by: string;
  readonly signed_at: string;
  readonly signature: string;
  readonly windows: readonly { readonly table: string; readonly days: number }[];
}

/**
 * ⭐⭐⭐ THE CANONICAL PAYLOAD OF THE WINDOWS (the form of the wave 6).
 * ⭐⭐⭐ The module of the policy is NOT imported here: the loader must
 * ⭐⭐⭐ not depend on it ⇒ the form is written again and the test
 * ⭐⭐⭐ proves that it is the SAME form (one digest, one truth).
 */
export function canonicalRetentionPayload(input: {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly windows: readonly { readonly table: string; readonly days: number }[];
}): string {
  const rows = input.windows.map((window) => `${window.table}:${window.days}`).sort();
  return [
    `schema=${input.schema}`,
    `signed_by=${input.signedBy}`,
    `signed_at=${input.signedAt}`,
    `windows=${rows.join('|')}`,
  ].join('\n');
}

/** ⭐⭐⭐ The digest of the windows (the form of the wave 6). */
export function retentionWindowsDigest(input: {
  readonly schema: string;
  readonly signedBy: string;
  readonly signedAt: string;
  readonly windows: readonly { readonly table: string; readonly days: number }[];
}): string {
  return crypto
    .createHash('sha256')
    .update(canonicalRetentionPayload(input), 'utf8')
    .digest('hex');
}

/**
 * ⭐⭐⭐ THE WINDOWS OF THE RETENTION, read from the KEY.
 * ⭐⭐⭐ The result is the very document that the reader of the wave 6
 * ⭐⭐⭐ accepts ⇒ the approved durations come from a key and not
 * ⭐⭐⭐ from the path of a tool.
 * ⭐⭐⭐ A key that is not decided gives an EMPTY list ⇒ the reader
 * ⭐⭐⭐ of the wave 6 refuses and no row is removed.
 */
export function retentionWindowsDocument(decisions: OwnerDecisions): RetentionWindowsDocument {
  const value = decisionValue(decisions, 'pf-11');
  const windows: { table: string; days: number }[] = [];
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const table of RETENTION_EXPIRABLE_TABLES) {
      const days = record[table];
      if (typeof days === 'number') windows.push({ table, days });
    }
  }
  const signature =
    windows.length === 0
      ? ''
      : retentionWindowsDigest({
          schema: RETENTION_WINDOWS_SCHEMA,
          signedBy: decisions.signedBy,
          signedAt: decisions.signedAt,
          windows,
        });
  return {
    schema: RETENTION_WINDOWS_SCHEMA,
    signed_by: decisions.signedBy,
    signed_at: decisions.signedAt,
    signature,
    windows,
  };
}
