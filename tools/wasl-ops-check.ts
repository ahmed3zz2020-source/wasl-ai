// ============================================================
// WASL AI — the checklist of the operational preconditions
// ------------------------------------------------------------
// ⭐ WHAT THIS IS: one READ-ONLY command that answers the two
//   questions the operator has at the start of a shift:
//     ① is the local environment ready to take the traffic?
//     ② if it is not, what is the EXACT command that fixes it?
//
// ⭐ THE COMMAND:
//     node --experimental-strip-types tools/wasl-ops-check.ts
//
// ⭐ WHAT IT CHECKS (nine lines)
//   ① the Node version,
//   ② the reachability of PostgreSQL (the socket, never the data),
//   ③ the presence of the credentials file (never its content),
//   ④ the reachability of the service,
//   ⑤ the `db_ok` of the service,
//   ⑥ the version of the schema,
//   ⑦ the migrations that the repository ships against the applied ones,
//   ⑧ the free space of the disk,
//   ⑨ the size of the database.
//
// ⛔ IT IS READ-ONLY: it opens a socket, it reads a file, it asks a
//   URL and it runs ONE `select`. It never writes, never migrates,
//   never restores, never restarts and never drops anything.
// ⛔ IT USES THE BUILT-INS OF NODE ONLY: no package is added, so
//   the command answers before `npm install` has ever been run,
//   which is exactly the moment it is needed.
// ⛔ IT NEVER PRINTS A SECRET: the credentials file is checked by
//   its shape (the keys that must be there) and never by its value.
// ⭐ THE EXIT CODE IS THE CONTRACT: 0 when every precondition is
//   met, 1 when at least one is missing.
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip';

export interface CheckItem {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly detail: string;
  /** ⭐⭐ The EXACT command that fixes the item (null when nothing is missing). */
  readonly fix: string | null;
}

export interface HealthAnswer {
  /** ⭐ The HTTP code (0 when nothing answered). */
  readonly status: number;
  readonly body: Record<string, unknown> | null;
}

export interface CredentialsFacts {
  readonly present: boolean;
  readonly parseable: boolean;
  readonly hasAppPassword: boolean;
  readonly hasOwnerPassword: boolean;
}

export interface MigrationFacts {
  /** ⭐ The versions the repository ships (the file names without `.sql`). */
  readonly shipped: readonly string[];
  /** ⭐ The newest version the repository ships (null when there is none). */
  readonly latest: string | null;
}

export interface DatabaseFacts {
  readonly schemaVersion: string | null;
  readonly appliedMigrations: number;
  readonly sizeBytes: number | null;
  /** ⭐ The reason of the failure (null when the query answered). */
  readonly error: string | null;
}

export interface DiskFacts {
  readonly freeBytes: number;
  readonly totalBytes: number;
}

export interface DatabaseProbeOptions {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly user: string;
  readonly timeoutMs: number;
}

export interface OpsProbes {
  readonly nodeVersion: () => string;
  readonly tcpReachable: (host: string, port: number, timeoutMs: number) => Promise<boolean>;
  readonly credentials: (file: string) => CredentialsFacts;
  readonly health: (url: string, timeoutMs: number) => Promise<HealthAnswer>;
  readonly database: (options: DatabaseProbeOptions) => Promise<DatabaseFacts>;
  readonly disk: (target: string) => DiskFacts;
  readonly migrations: (repoRoot: string) => MigrationFacts;
}

export interface OpsEnvironment {
  readonly repoRoot: string;
  readonly pgHost: string;
  readonly pgPort: number;
  readonly pgDatabase: string;
  readonly pgUser: string;
  readonly serverHost: string;
  readonly serverPort: number;
  readonly credentialsFile: string;
  readonly timeoutMs: number;
  /** ⭐ The Node major version the project needs (the doctor requires 22). */
  readonly minNodeMajor: number;
  /** ⭐ Below this free space the disk is FULL (the precondition fails). */
  readonly minDiskFreeBytes: number;
  /** ⭐ Below this free space the disk is nearly full (the item warns). */
  readonly warnDiskFreeBytes: number;
  /** ⭐ The warning threshold of the size of the database (monitoring-design §3). */
  readonly dbSizeWarnBytes: number;
  /** ⭐ The critical threshold of the size of the database (monitoring-design §3). */
  readonly dbSizeCriticalBytes: number;
}

// ============================================================
// ⭐ The thresholds that come from a MEASUREMENT
// ------------------------------------------------------------
// ⭐⭐⭐ The two thresholds of the size of the database are the ones
//   of `docs/ops-pilot-package/monitoring-design.md` §3: the warning
//   is +50% over the measured baseline 14548327 bytes and the
//   critical is +100% over the same baseline.
// ⭐⭐⭐ The two thresholds of the disk are NOT measurements: this
//   environment has no measured disk baseline, so they are declared
//   operational thresholds of this tool and they are written down
//   here so nobody mistakes them for a measurement.
// ============================================================
export const DEFAULT_DB_SIZE_WARN_BYTES = 21822490;
export const DEFAULT_DB_SIZE_CRITICAL_BYTES = 29096654;
export const DEFAULT_MIN_DISK_FREE_BYTES = 512 * 1024 * 1024;
export const DEFAULT_WARN_DISK_FREE_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * ⭐⭐⭐ The ONE query of this tool.
 * ⛔ It is a `select` and nothing else: the tool never writes to the
 *   database, not even a temporary table and not even a comment.
 */
export const READ_ONLY_SQL =
  'select ' +
  '(select version from wasl_schema_migrations order by applied_at desc limit 1) as schema_version, ' +
  '(select count(*)::text from wasl_schema_migrations) as applied_migrations, ' +
  'pg_database_size(current_database())::text as size_bytes';

export function defaultEnvironment(repoRoot: string, env: NodeJS.ProcessEnv = process.env): OpsEnvironment {
  const port = Number(env['WASL_PG_PORT'] ?? '5432');
  const serverPort = Number(env['WASL_SERVER_PORT'] ?? '8787');
  return {
    repoRoot,
    pgHost: env['WASL_PG_HOST'] ?? '127.0.0.1',
    pgPort: Number.isInteger(port) && port > 0 ? port : 5432,
    pgDatabase: env['WASL_PG_DATABASE'] ?? 'wasl_local',
    pgUser: env['WASL_PG_USER'] ?? 'postgres',
    serverHost: env['WASL_SERVER_HOST'] ?? '127.0.0.1',
    serverPort: Number.isInteger(serverPort) && serverPort > 0 ? serverPort : 8787,
    credentialsFile: path.join(repoRoot, '.local', 'pg-credentials.json'),
    timeoutMs: 2000,
    minNodeMajor: 22,
    minDiskFreeBytes: DEFAULT_MIN_DISK_FREE_BYTES,
    warnDiskFreeBytes: DEFAULT_WARN_DISK_FREE_BYTES,
    dbSizeWarnBytes: DEFAULT_DB_SIZE_WARN_BYTES,
    dbSizeCriticalBytes: DEFAULT_DB_SIZE_CRITICAL_BYTES,
  };
}

// ============================================================
// ⭐ The checklist itself — the pure part (the probes are injected)
// ============================================================

function item(
  id: string,
  label: string,
  status: CheckStatus,
  detail: string,
  fix: string | null = null,
): CheckItem {
  return { id, label, status, detail, fix };
}

/** ⭐ The major version of a Node string (`v22.19.0` ⇒ 22). */
export function nodeMajor(version: string): number {
  const cleaned = version.trim().replace(/^v/, '');
  const major = Number(cleaned.split('.')[0]);
  return Number.isInteger(major) ? major : 0;
}

/** ⭐ A short size in bytes that a human reads (`9.0 MB`). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '?';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(1)} ${units[index]}`;
}

export async function buildChecklist(
  env: OpsEnvironment,
  probes: OpsProbes,
): Promise<CheckItem[]> {
  const items: CheckItem[] = [];

  // ---------------------------------------------------------------- ① the Node
  const version = probes.nodeVersion();
  const major = nodeMajor(version);
  items.push(
    major >= env.minNodeMajor
      ? item('node', 'the Node version', 'ok', `v${version}`)
      : item(
          'node',
          'the Node version',
          'fail',
          `v${version} — the project needs ${env.minNodeMajor} or newer`,
          `the image of the container must ship Node ${env.minNodeMajor} or newer — check it with: node --version`,
        ),
  );

  // ---------------------------------------------------------------- ② PostgreSQL
  const reachable = await probes.tcpReachable(env.pgHost, env.pgPort, env.timeoutMs);
  items.push(
    reachable
      ? item('postgres', 'PostgreSQL', 'ok', `${env.pgHost}:${env.pgPort}`)
      : item(
          'postgres',
          'PostgreSQL',
          'fail',
          `${env.pgHost}:${env.pgPort} did not answer`,
          'start the cluster with: pg_ctlcluster 15 main start  then check it with: pg_isready -h /tmp -p 5432',
        ),
  );

  // ---------------------------------------------------------------- ③ the credentials file
  const credentials = probes.credentials(env.credentialsFile);
  if (!credentials.present) {
    items.push(
      item(
        'credentials',
        'the credentials file',
        'fail',
        'MISSING',
        'run: npm run db:setup  (it writes .local/pg-credentials.json — the file is git ignored)',
      ),
    );
  } else if (!credentials.parseable) {
    items.push(
      item(
        'credentials',
        'the credentials file',
        'fail',
        'not valid JSON',
        'run: npm run db:setup  (it rewrites the file with fresh local passwords)',
      ),
    );
  } else if (!credentials.hasAppPassword) {
    items.push(
      item(
        'credentials',
        'the credentials file',
        'fail',
        'the key "app_password" is missing',
        'run: npm run db:setup  (it rewrites the file with fresh local passwords)',
      ),
    );
  } else if (!credentials.hasOwnerPassword) {
    items.push(
      item(
        'credentials',
        'the credentials file',
        'warn',
        'the key "owner_password" is missing',
        'the migrations and the seed cannot run without it — run: npm run db:setup',
      ),
    );
  } else {
    items.push(
      item(
        'credentials',
        'the credentials file',
        'ok',
        path.relative(env.repoRoot, env.credentialsFile) || env.credentialsFile,
      ),
    );
  }

  // ---------------------------------------------------------------- ④ the service
  const healthUrl = `http://${env.serverHost}:${env.serverPort}/api/health`;
  const answer = await probes.health(healthUrl, env.timeoutMs);
  if (answer.status === 200 && answer.body !== null) {
    items.push(item('service', 'the service', 'ok', `${healthUrl} — HTTP 200`));
  } else if (answer.status === 503) {
    items.push(
      item(
        'service',
        'the service',
        'fail',
        `${healthUrl} — HTTP 503 (the service is up, the database is not)`,
        'start the database with: pg_ctlcluster 15 main start  then restart the service with: npm run start:local',
      ),
    );
  } else {
    items.push(
      item(
        'service',
        'the service',
        'fail',
        `${healthUrl} — HTTP ${answer.status === 0 ? '000 (nothing answered)' : answer.status}`,
        'start the service with: npm run start:local',
      ),
    );
  }

  // ---------------------------------------------------------------- ⑤ the db_ok
  const dbOk = answer.body !== null ? answer.body['db_ok'] : null;
  if (answer.body === null) {
    items.push(
      item(
        'db_ok',
        'the database of the service',
        'skip',
        'not measured (the service did not answer)',
      ),
    );
  } else if (dbOk === true) {
    items.push(item('db_ok', 'the database of the service', 'ok', 'db_ok: true'));
  } else {
    items.push(
      item(
        'db_ok',
        'the database of the service',
        'fail',
        `db_ok: ${String(dbOk)}`,
        'the service cannot reach the database — run: npm run db:setup  then: npm run start:local',
      ),
    );
  }

  // ---------------------------------------------------------------- ⑥ the schema
  const reportedSchema =
    answer.body !== null && typeof answer.body['schema_version'] === 'string'
      ? (answer.body['schema_version'] as string)
      : null;
  const shipped = probes.migrations(env.repoRoot);
  if (reportedSchema === null) {
    items.push(
      item(
        'schema',
        'the schema',
        'fail',
        'the service reports no schema version',
        'the migrations are not applied — run: npm run db:setup  then: npm run start:local',
      ),
    );
  } else if (shipped.latest !== null && reportedSchema !== shipped.latest) {
    items.push(
      item(
        'schema',
        'the schema',
        'fail',
        `the service reports ${reportedSchema} — the repository ships ${shipped.latest}`,
        `the database is behind the repository — run: npm run db:setup  then: npm run start:local`,
      ),
    );
  } else {
    items.push(item('schema', 'the schema', 'ok', reportedSchema));
  }

  // ---------------------------------------------------------------- ⑦ the migrations
  // ⛔ The tool never reads a secret FROM A FILE. The password (when the
  //   cluster does not accept trust) comes from the environment only, and
  //   it is never printed.
  const facts = await probes.database({
    host: env.pgHost,
    port: env.pgPort,
    database: env.pgDatabase,
    user: env.pgUser,
    timeoutMs: env.timeoutMs,
  });
  if (facts.error !== null) {
    items.push(
      item(
        'migrations',
        'the migrations',
        'skip',
        `not measured (${facts.error})`,
        isAuthenticationError(facts.error)
          ? facts.error.includes('auth_password_missing')
            ? 'the cluster asks for a password — put it in WASL_PG_PASSWORD (the tool never reads a password from a file)'
            : 'the cluster does not accept trust — the authentication lives in /etc/postgresql/15/main/pg_hba.conf — or put the password in WASL_PG_PASSWORD'
          : null,
      ),
    );
  } else if (facts.appliedMigrations < shipped.shipped.length) {
    items.push(
      item(
        'migrations',
        'the migrations',
        'fail',
        `${facts.appliedMigrations} applied of ${shipped.shipped.length} shipped`,
        'the database is behind the repository — run: npm run db:setup',
      ),
    );
  } else if (facts.appliedMigrations > shipped.shipped.length) {
    items.push(
      item(
        'migrations',
        'the migrations',
        'warn',
        `${facts.appliedMigrations} applied of ${shipped.shipped.length} shipped`,
        'the database is AHEAD of the repository — do not run the migrations — report it to the owner',
      ),
    );
  } else {
    items.push(
      item(
        'migrations',
        'the migrations',
        'ok',
        `${facts.appliedMigrations} applied of ${shipped.shipped.length} shipped`,
      ),
    );
  }

  // ---------------------------------------------------------------- ⑧ the disk
  const disk = probes.disk(env.repoRoot);
  const free = formatBytes(disk.freeBytes);
  if (disk.freeBytes < env.minDiskFreeBytes) {
    items.push(
      item(
        'disk',
        'the disk',
        'fail',
        `${free} free of ${formatBytes(disk.totalBytes)}`,
        'the disk is full — measure the backups with: du -sh .local/backups  — deleting a backup by hand during an incident is forbidden — escalate to the owner',
      ),
    );
  } else if (disk.freeBytes < env.warnDiskFreeBytes) {
    items.push(
      item(
        'disk',
        'the disk',
        'warn',
        `${free} free of ${formatBytes(disk.totalBytes)}`,
        'the disk is nearly full — measure the backups with: du -sh .local/backups',
      ),
    );
  } else {
    items.push(
      item('disk', 'the disk', 'ok', `${free} free of ${formatBytes(disk.totalBytes)}`),
    );
  }

  // ---------------------------------------------------------------- ⑨ the size of the database
  if (facts.sizeBytes === null) {
    items.push(
      item(
        'database_size',
        'the size of the database',
        'skip',
        facts.error !== null ? `not measured (${facts.error})` : 'not measured',
      ),
    );
  } else if (facts.sizeBytes > env.dbSizeCriticalBytes) {
    items.push(
      item(
        'database_size',
        'the size of the database',
        'fail',
        `${facts.sizeBytes} bytes (${formatBytes(facts.sizeBytes)}) — over the critical threshold ${env.dbSizeCriticalBytes}`,
        'the thresholds come from monitoring-design.md §3 — the growth and the retention are decisions of the owner (pf-20) — escalate',
      ),
    );
  } else if (facts.sizeBytes > env.dbSizeWarnBytes) {
    items.push(
      item(
        'database_size',
        'the size of the database',
        'warn',
        `${facts.sizeBytes} bytes (${formatBytes(facts.sizeBytes)}) — over the warning threshold ${env.dbSizeWarnBytes}`,
        'the thresholds come from monitoring-design.md §3 — watch the growth and report it to the owner',
      ),
    );
  } else {
    items.push(
      item(
        'database_size',
        'the size of the database',
        'ok',
        `${facts.sizeBytes} bytes (${formatBytes(facts.sizeBytes)})`,
      ),
    );
  }

  return items;
}

/** ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 1 when a precondition is missing. */
export function exitCodeFor(items: readonly CheckItem[]): number {
  return items.some((entry) => entry.status === 'fail') ? 1 : 0;
}

/**
 * ⭐⭐⭐ Is this failure an authentication failure?
 * ⭐ `28P01` is `invalid_password` and `28000` is
 *   `invalid_authorization_specification` — the two codes of the server
 *   when the credentials do not fit the cluster.
 */
export function isAuthenticationError(error: string): boolean {
  return (
    error.startsWith('pg_auth') ||
    error.includes('pg_server_28P01') ||
    error.includes('pg_server_28000')
  );
}

const STATUS_SYMBOL: Readonly<Record<CheckStatus, string>> = {
  ok: '✅',
  warn: '⚠️',
  fail: '❌',
  skip: '–',
};

export function renderChecklist(items: readonly CheckItem[]): string {
  const lines: string[] = [];
  lines.push('WASL AI — the checklist of the operational preconditions (read-only)');
  lines.push('');
  for (const entry of items) {
    lines.push(`  ${STATUS_SYMBOL[entry.status]} ${entry.label} — ${entry.detail}`);
    if (entry.fix !== null) lines.push(`     fix: ${entry.fix}`);
  }
  const ready = items.filter((entry) => entry.status === 'ok').length;
  const broken = items.filter((entry) => entry.status === 'fail').length;
  const warning = items.filter((entry) => entry.status === 'warn').length;
  const skipped = items.filter((entry) => entry.status === 'skip').length;
  lines.push('');
  lines.push(
    `the summary: ${ready} ready · ${broken} broken · ${warning} warning · ${skipped} skipped`,
  );
  lines.push('');
  return lines.join('\n');
}

// ============================================================
// ⭐ The real probes — the only part that touches the machine
// ------------------------------------------------------------
// ⛔ Every probe below READS. None of them writes.
// ============================================================

export const realProbes: OpsProbes = {
  nodeVersion: () => process.versions.node,

  tcpReachable: (host, port, timeoutMs) =>
    new Promise<boolean>((resolve) => {
      const socket = net.connect({ host, port });
      const done = (value: boolean): void => {
        socket.destroy();
        resolve(value);
      };
      socket.on('connect', () => done(true));
      socket.on('error', () => done(false));
      socket.setTimeout(timeoutMs, () => done(false));
    }),

  credentials: (file) => {
    if (!fs.existsSync(file)) {
      return {
        present: false,
        parseable: false,
        hasAppPassword: false,
        hasOwnerPassword: false,
      };
    }
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (typeof parsed !== 'object' || parsed === null) {
        return {
          present: true,
          parseable: false,
          hasAppPassword: false,
          hasOwnerPassword: false,
        };
      }
      const record = parsed as Record<string, unknown>;
      const app = record['app_password'] ?? record['password'];
      const owner = record['owner_password'];
      return {
        present: true,
        parseable: true,
        hasAppPassword: typeof app === 'string' && app !== '',
        hasOwnerPassword: typeof owner === 'string' && owner !== '',
      };
    } catch {
      return {
        present: true,
        parseable: false,
        hasAppPassword: false,
        hasOwnerPassword: false,
      };
    }
  },

  health: async (url, timeoutMs) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      const body = (await response.json()) as Record<string, unknown>;
      return { status: response.status, body };
    } catch {
      return { status: 0, body: null };
    }
  },

  disk: (target) => {
    const stats = fs.statfsSync(target);
    return {
      freeBytes: stats.bavail * stats.bsize,
      totalBytes: stats.blocks * stats.bsize,
    };
  },

  migrations: (repoRoot) => {
    const directory = path.join(repoRoot, 'server', 'db', 'migrations');
    let names: string[] = [];
    try {
      names = fs
        .readdirSync(directory)
        .filter((name) => name.endsWith('.sql'))
        .map((name) => name.slice(0, -'.sql'.length))
        .sort();
    } catch {
      names = [];
    }
    return { shipped: names, latest: names.length > 0 ? names[names.length - 1]! : null };
  },

  database: async (options) => {
    // ⛔ The password comes from the ENVIRONMENT only — never from the
    //   credentials file — and it is never printed. The local cluster
    //   accepts trust on 127.0.0.1, so it is normally null.
    const password = process.env['WASL_PG_PASSWORD'] ?? null;
    try {
      const result = await pgQuery({ ...options, password });
      const schema = result.rows[0]?.['schema_version'] ?? null;
      const applied = Number(result.rows[0]?.['applied_migrations'] ?? '0');
      const size = Number(result.rows[0]?.['size_bytes'] ?? '0');
      return {
        schemaVersion: typeof schema === 'string' ? schema : null,
        appliedMigrations: Number.isFinite(applied) ? applied : 0,
        sizeBytes: Number.isFinite(size) ? size : null,
        error: null,
      };
    } catch (error) {
      return {
        schemaVersion: null,
        appliedMigrations: 0,
        sizeBytes: null,
        error: `pg_${String((error as Error)?.message ?? error).slice(0, 80)}`,
      };
    }
  },
};

// ============================================================
// ⭐ The PostgreSQL wire protocol — the built-ins of Node only
// ------------------------------------------------------------
// ⭐⭐⭐ Why not the `pg` package: the package is not installed when
//   the container has just been renewed, and the first check of the
//   shift is exactly the moment when the package may be missing.
// ⭐⭐⭐ The client speaks the version 3 of the protocol and it
//   supports the three authentications of the local cluster:
//   trust · cleartext · md5.
// ⛔ The only statement it can send is `READ_ONLY_SQL`.
// ============================================================

interface PgRow {
  readonly [column: string]: string;
}

interface PgResult {
  readonly rows: readonly PgRow[];
}

function pgFrame(type: string, body: Buffer): Buffer {
  const header = Buffer.alloc(5);
  header.write(type, 0, 1, 'latin1');
  header.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([header, body]);
}

function pgStartup(user: string, database: string): Buffer {
  // ⭐ The layout of the version 3: the protocol number (4 bytes), then
  //   the pairs "name\0value\0", then the terminator of the list (\0).
  const body = Buffer.concat([
    Buffer.from([0x00, 0x03, 0x00, 0x00]),
    Buffer.from('user\0', 'utf8'),
    Buffer.from(user, 'utf8'),
    Buffer.from('\0', 'utf8'),
    Buffer.from('database\0', 'utf8'),
    Buffer.from(database, 'utf8'),
    Buffer.from('\0', 'utf8'),
    Buffer.from('\0', 'utf8'),
  ]);
  const header = Buffer.alloc(4);
  header.writeInt32BE(body.length + 4, 0);
  return Buffer.concat([header, body]);
}

function pgPassword(password: string): Buffer {
  return pgFrame('p', Buffer.from(`${password}\0`, 'utf8'));
}

function pgQueryFrame(sql: string): Buffer {
  return pgFrame('Q', Buffer.from(`${sql}\0`, 'utf8'));
}

/** ⭐ The md5 answer of the server (the salt is the four bytes after the code). */
function pgMd5(password: string, user: string, salt: Buffer): string {
  const inner = crypto.createHash('md5').update(`${password}${user}`).digest('hex');
  const outer = crypto
    .createHash('md5')
    .update(Buffer.concat([Buffer.from(inner, 'utf8'), salt]))
    .digest('hex');
  return `md5${outer}`;
}

// ============================================================
// ⭐⭐⭐ The SCRAM-SHA-256 exchange (RFC 7677)
// ------------------------------------------------------------
// ⭐⭐⭐ PostgreSQL 14 and newer store the passwords with SCRAM by
//   default, so a cluster that asks for a password asks for SCRAM.
// ⭐⭐⭐ The proof is computed with the built-ins of Node (`pbkdf2` ·
//   `hmac` · `sha256`) and the answer of the server is verified ⇒
//   ⇒ ⇒ ⇒ so the tool never believes a wrong password.
// ============================================================

const SCRAM_MECHANISM = 'SCRAM-SHA-256';
/** ⭐ The gs2 header "n,," (no channel binding) in base64. */
const SCRAM_CHANNEL_BINDING = 'biws';

interface ScramState {
  readonly password: string;
  readonly clientNonce: string;
  readonly clientFirstBare: string;
  expectedServerSignature: string | null;
}

function scramClientNonce(): string {
  return crypto.randomBytes(18).toString('base64');
}

/** ⭐⭐⭐ The proof of the client and the signature the server must answer. */
export function scramCompute(
  password: string,
  clientNonce: string,
  clientFirstBare: string,
  serverFirst: string,
): { readonly final: string; readonly serverSignature: string } {
  const attributes = new Map<string, string>();
  for (const piece of serverFirst.split(',')) {
    const separator = piece.indexOf('=');
    if (separator > 0) attributes.set(piece.slice(0, separator), piece.slice(separator + 1));
  }
  const combinedNonce = attributes.get('r') ?? '';
  if (!combinedNonce.startsWith(clientNonce)) {
    throw new Error('scram_nonce_mismatch');
  }
  const salt = Buffer.from(attributes.get('s') ?? '', 'base64');
  const iterations = Number(attributes.get('i') ?? '0');
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new Error('scram_iterations_invalid');
  }
  const saltedPassword = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const clientKey = crypto.createHmac('sha256', saltedPassword).update('Client Key').digest();
  const storedKey = crypto.createHash('sha256').update(clientKey).digest();
  const finalWithoutProof = `c=${SCRAM_CHANNEL_BINDING},r=${combinedNonce}`;
  const authMessage = `${clientFirstBare},${serverFirst},${finalWithoutProof}`;
  const clientSignature = crypto.createHmac('sha256', storedKey).update(authMessage).digest();
  const proof = Buffer.alloc(clientKey.length);
  for (let index = 0; index < clientKey.length; index += 1) {
    proof[index] = clientKey[index]! ^ clientSignature[index]!;
  }
  const serverKey = crypto.createHmac('sha256', saltedPassword).update('Server Key').digest();
  return {
    final: `${finalWithoutProof},p=${proof.toString('base64')}`,
    serverSignature: crypto.createHmac('sha256', serverKey).update(authMessage).digest('base64'),
  };
}

/** ⭐ The mechanisms the server offers (the list ends with an empty name). */
function pgSaslMechanisms(payload: Buffer): string[] {
  const mechanisms: string[] = [];
  let offset = 4;
  for (;;) {
    const end = payload.indexOf(0, offset);
    if (end < 0) break;
    const name = payload.subarray(offset, end).toString('utf8');
    if (name === '') break;
    mechanisms.push(name);
    offset = end + 1;
  }
  return mechanisms;
}

/** ⭐ The first message of the client (the gs2 header and the bare part). */
function pgSaslInitial(mechanism: string, clientFirst: string): Buffer {
  const body = Buffer.concat([
    Buffer.from(`${mechanism}\0`, 'utf8'),
    (() => {
      const length = Buffer.alloc(4);
      length.writeInt32BE(Buffer.byteLength(clientFirst, 'utf8'), 0);
      return length;
    })(),
    Buffer.from(clientFirst, 'utf8'),
  ]);
  return pgFrame('p', body);
}

/** ⭐ The answer of the client (the proof). */
function pgSaslResponse(data: string): Buffer {
  return pgFrame('p', Buffer.from(data, 'utf8'));
}

/** ⭐ The fields of an error message of the server. */
function pgErrorMessage(payload: Buffer): string {
  const parts: string[] = [];
  let offset = 0;
  while (offset < payload.length) {
    const code = payload[offset];
    if (code === 0) break;
    const end = payload.indexOf(0, offset + 1);
    if (end < 0) break;
    const value = payload.subarray(offset + 1, end).toString('utf8');
    if (code === 0x4d || code === 0x43) parts.push(value);
    offset = end + 1;
  }
  return parts.join(' | ');
}

function pgRowDescription(payload: Buffer): string[] {
  const count = payload.readInt16BE(0);
  const names: string[] = [];
  let offset = 2;
  for (let index = 0; index < count; index += 1) {
    const end = payload.indexOf(0, offset);
    if (end < 0) break;
    names.push(payload.subarray(offset, end).toString('utf8'));
    offset = end + 1 + 18;
  }
  return names;
}

function pgDataRow(payload: Buffer): (string | null)[] {
  const count = payload.readInt16BE(0);
  const values: (string | null)[] = [];
  let offset = 2;
  for (let index = 0; index < count; index += 1) {
    const length = payload.readInt32BE(offset);
    offset += 4;
    if (length === -1) {
      values.push(null);
      continue;
    }
    values.push(payload.subarray(offset, offset + length).toString('utf8'));
    offset += length;
  }
  return values;
}

interface PgQueryOptions extends DatabaseProbeOptions {
  readonly password: string | null;
}

async function pgQuery(options: PgQueryOptions): Promise<PgResult> {
  const { host, port, database, user, password, timeoutMs } = options;
  return new Promise<PgResult>((resolve, reject) => {
    const socket = net.connect({ host, port });
    let buffer = Buffer.alloc(0);
    let querySent = false;
    let columns: string[] = [];
    const rows: PgRow[] = [];
    let settled = false;
    let scram: ScramState | null = null;

    const finish = (error: Error | null, result?: PgResult): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error === null) resolve(result ?? { rows });
      else reject(error);
    };

    socket.setTimeout(timeoutMs, () => finish(new Error('timeout')));
    socket.on('error', (error: Error) =>
      finish(new Error(`socket_${String((error as NodeJS.ErrnoException).code ?? 'error')}`)),
    );
    socket.on('connect', () => socket.write(pgStartup(user, database)));
    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        if (buffer.length < 5) break;
        const type = String.fromCharCode(buffer[0]);
        const length = buffer.readInt32BE(1);
        if (buffer.length < length + 1) break;
        const payload = buffer.subarray(5, length + 1);
        buffer = buffer.subarray(length + 1);

        if (type === 'R') {
          const code = payload.readInt32BE(0);
          if (code === 0) continue;
          if (code === 3) {
            socket.write(pgPassword(password ?? ''));
            continue;
          }
          if (code === 5) {
            const salt = payload.subarray(4, 8);
            socket.write(pgPassword(pgMd5(password ?? '', user, salt)));
            continue;
          }
          if (code === 10) {
            // ⭐⭐⭐ AuthenticationSASL: the mechanisms the server offers.
            const mechanisms = pgSaslMechanisms(payload);
            if (!mechanisms.includes(SCRAM_MECHANISM)) {
              finish(new Error(`auth_unsupported_${code}_${mechanisms.join('-') || 'none'}`));
              return;
            }
            if (password === null || password === '') {
              finish(new Error('auth_password_missing'));
              return;
            }
            const clientNonce = scramClientNonce();
            const clientFirstBare = `n=,r=${clientNonce}`;
            scram = {
              password,
              clientNonce,
              clientFirstBare,
              expectedServerSignature: null,
            };
            socket.write(pgSaslInitial(SCRAM_MECHANISM, `n,,${clientFirstBare}`));
            continue;
          }
          if (code === 11) {
            // ⭐⭐⭐ AuthenticationSASLContinue: the first message of the server.
            if (scram === null) {
              finish(new Error('auth_scram_unexpected_continue'));
              return;
            }
            const serverFirst = payload.subarray(4).toString('utf8');
            try {
              const computed = scramCompute(
                scram.password,
                scram.clientNonce,
                scram.clientFirstBare,
                serverFirst,
              );
              scram.expectedServerSignature = computed.serverSignature;
              socket.write(pgSaslResponse(computed.final));
            } catch (error) {
              finish(new Error(`auth_scram_${String((error as Error).message)}`));
              return;
            }
            continue;
          }
          if (code === 12) {
            // ⭐⭐⭐ AuthenticationSASLFinal: the server proves itself.
            const serverFinal = payload.subarray(4).toString('utf8');
            const signature = serverFinal
              .split(',')
              .map((piece) => piece.trim())
              .find((piece) => piece.startsWith('v='))
              ?.slice(2);
            if (
              scram === null ||
              scram.expectedServerSignature === null ||
              signature !== scram.expectedServerSignature
            ) {
              finish(new Error('auth_scram_server_signature_mismatch'));
              return;
            }
            continue;
          }
          finish(new Error(`auth_unsupported_${code}`));
          return;
        }
        if (type === 'E') {
          finish(new Error(`server_${pgErrorMessage(payload) || 'error'}`));
          return;
        }
        if (type === 'T') {
          columns = pgRowDescription(payload);
          continue;
        }
        if (type === 'D') {
          const values = pgDataRow(payload);
          const row: Record<string, string> = {};
          columns.forEach((name, index) => {
            const value = values[index];
            row[name] = value === null || value === undefined ? '' : value;
          });
          rows.push(row);
          continue;
        }
        if (type === 'Z') {
          if (!querySent) {
            querySent = true;
            socket.write(pgQueryFrame(READ_ONLY_SQL));
            continue;
          }
          finish(null, { rows });
          return;
        }
        // ⭐ 'S' (parameter) and 'K' (key) carry nothing we need.
      }
    });
  });
}

// ============================================================
// ⭐ The command line
// ============================================================

const USAGE = [
  'usage: node --experimental-strip-types tools/wasl-ops-check.ts [--json] [--repo <path>]',
  '',
  '  --json      print the checklist as JSON (for a script that reads it)',
  '  --repo      the root of the repository (default: the parent of tools/)',
  '',
  '⛔ the command is READ-ONLY: it never writes, never migrates, never restores.',
  '⛔ the exit code is 0 when every precondition is met, 1 when one is missing.',
].join('\n');

export async function main(argv: readonly string[]): Promise<number> {
  let repoRoot = path.resolve(import.meta.dirname, '..');
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
    } else if (argument === '--repo') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('ops_check_repo_missing: --repo needs a path\n');
        return 1;
      }
      repoRoot = path.resolve(value);
      index += 1;
    } else if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    } else {
      process.stderr.write(`ops_check_unknown_argument: ${argument}\n${USAGE}\n`);
      return 1;
    }
  }

  const environment = defaultEnvironment(repoRoot);
  const items = await buildChecklist(environment, realProbes);
  const code = exitCodeFor(items);
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ items, exit_code: code }, null, 2)}\n`);
  } else {
    process.stdout.write(renderChecklist(items));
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
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`the checklist failed: ${String((error as Error)?.message ?? error)}\n`);
      process.exitCode = 1;
    },
  );
}
