// ============================================================
// WASL AI — أداة اختبار الحِمل (pf-27)
// ------------------------------------------------------------
// ⭐ WHAT IT IS
//   أداة قياس: ترسل طلبات قراءة إلى الخدمة وتقيس لكل طلب الحالة
//   وزمن الوصول بالحِمل وحجم الردّ بالبايت، ثم تطبع تقريراً.
//
// ⭐ THE RULES ARE IN THE CODE (not only in the document):
//   ① العنوان لازم يكون مكتوباً صراحةً — الأداة ما بتخمّنش عنواناً.
//   ② المسارات لازم تكون قراءة — أي مسار كتابة مرفوض.
//   ③ مسار الحذف مرفوض دائماً — حتى مع --allow-write.
//   ④ التوكن ما بيطبعش أبداً — لا في التقرير ولا في رسالة الخطأ.
//
// ⛔ No dependency: Node built-ins only.
// ⛔ The tool READS: it never writes to the database.
// ⛔ The tool never invents a number: every number in the report is measured.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** ⭐⭐ The local default — written in the help and in the runbook.
 *  ⭐⭐ It is NOT used implicitly: the operator must state the base URL. */
export const LOCAL_DEFAULT_BASE_URL = 'http://127.0.0.1:8787';

/** ⭐ The methods that only read. */
export const SAFE_METHODS: readonly string[] = Object.freeze(['GET', 'HEAD', 'OPTIONS']);

/** ⭐⭐⭐ The methods that write — refused without --allow-write. */
export const WRITE_METHODS: readonly string[] = Object.freeze(['POST', 'PUT', 'PATCH', 'DELETE']);

/** ⭐ Every method the tool understands. */
export const KNOWN_METHODS: readonly string[] = Object.freeze([...SAFE_METHODS, ...WRITE_METHODS]);

/** ⭐⭐⭐ A route the tool refuses even with --allow-write. */
export interface ForbiddenRoute {
  readonly method: string;
  readonly path: string;
  readonly reason: string;
}

/** ⭐⭐⭐ The routes that stay forbidden whatever the operator writes.
 *  ⭐⭐⭐ They are read from the server's own routing table
 *  ⭐⭐⭐ (server/api/server.ts — the deletion route and the logout route). */
export const FORBIDDEN_ROUTES: readonly ForbiddenRoute[] = Object.freeze([
  {
    method: 'POST',
    path: '/api/privacy/deletion/execute',
    reason: 'the route deletes the data of the company',
  },
  {
    method: 'DELETE',
    path: '/api/session',
    reason: 'the route revokes the session that the run is using',
  },
]);

/** ⭐ The safety net of one request (milliseconds).
 *  ⭐ It is read from the server's own limits: the statement timeout is
 *  ⭐ 15 000 ms and the connection timeout is 10 000 ms
 *  ⭐ (server/db/pool.ts) ⇒ 30 000 ms covers both plus the network. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/** ⭐⭐⭐ The refusal of the tool: a code and a human message. */
export class LoadTestRefusal extends Error {
  readonly code: string;
  readonly details: readonly string[];
  constructor(code: string, message: string, details: readonly string[] = []) {
    super(message);
    this.name = 'LoadTestRefusal';
    this.code = code;
    this.details = details;
  }
}

// ------------------------------------------------------------ the route plan

/** ⭐ One route of the plan: a method and a path. */
export interface RouteSpec {
  readonly raw: string;
  readonly method: string;
  readonly path: string;
}

/** ⭐⭐ Parse one route: "GET /api/health" or "/api/health" (the method is GET). */
export function parseRouteSpec(raw: string): RouteSpec {
  const trimmed = raw.trim();
  if (trimmed === '') {
    throw new LoadTestRefusal('load_test_route_invalid', 'a route cannot be empty');
  }
  const parts = trimmed.split(/\s+/);
  let method = 'GET';
  let routePath = parts[0] ?? '';
  if (parts.length > 1) {
    method = (parts[0] ?? '').toUpperCase();
    routePath = parts[1] ?? '';
    if (parts.length > 2) {
      throw new LoadTestRefusal(
        'load_test_route_invalid',
        `a route takes a method and a path only: ${trimmed}`,
      );
    }
  }
  if (!KNOWN_METHODS.includes(method)) {
    throw new LoadTestRefusal(
      'load_test_route_method_unknown',
      `the method ${method} is not known: ${trimmed}`,
    );
  }
  if (!routePath.startsWith('/')) {
    throw new LoadTestRefusal(
      'load_test_route_path_invalid',
      `the path must start with a slash: ${trimmed}`,
    );
  }
  return { raw: trimmed, method, path: routePath };
}

/** ⭐⭐⭐ Compare two paths without the query and without the trailing slash. */
export function samePath(left: string, right: string): boolean {
  const strip = (value: string): string => {
    const withoutQuery = value.split('?')[0] ?? '';
    return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : withoutQuery;
  };
  return strip(left) === strip(right);
}

/** ⭐⭐⭐ THE GUARD — the plan is refused when it can write.
 *  ⭐⭐⭐ The forbidden routes are refused first: --allow-write cannot open them. */
export function assertRoutesAllowed(routes: readonly RouteSpec[], allowWrite: boolean): void {
  const forbidden: string[] = [];
  for (const route of routes) {
    for (const rule of FORBIDDEN_ROUTES) {
      if (route.method === rule.method && samePath(route.path, rule.path)) {
        forbidden.push(`${route.raw} — ${rule.reason}`);
      }
    }
  }
  if (forbidden.length > 0) {
    throw new LoadTestRefusal(
      'load_test_forbidden_route_refused',
      'the plan holds a forbidden route — it is refused even with --allow-write',
      forbidden,
    );
  }
  const writes = routes.filter((route) => WRITE_METHODS.includes(route.method)).map((route) => route.raw);
  if (writes.length > 0 && !allowWrite) {
    throw new LoadTestRefusal(
      'load_test_write_route_refused',
      'the plan holds a write route — refused without the explicit --allow-write',
      writes,
    );
  }
}

/** ⭐⭐⭐ THE GUARD — the base URL must be written by the operator. */
export function resolveBaseUrl(raw: string | undefined | null): string {
  if (raw === undefined || raw === null || raw.trim() === '') {
    throw new LoadTestRefusal(
      'load_test_base_url_missing',
      `the base URL must be given with --base-url (the local default is ${LOCAL_DEFAULT_BASE_URL})`,
    );
  }
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new LoadTestRefusal('load_test_base_url_invalid', `the base URL is not a URL: ${trimmed}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new LoadTestRefusal(
      'load_test_base_url_scheme_refused',
      `the base URL must be http or https: ${trimmed}`,
    );
  }
  parsed.hash = '';
  parsed.search = '';
  const text = parsed.toString();
  return text.endsWith('/') ? text.slice(0, -1) : text;
}

// ------------------------------------------------------------ the maths

/** ⭐⭐⭐ THE PERCENTILE — the nearest rank.
 *  ⭐⭐⭐ p is a number in (0, 100]; the rank is ceil(p/100 × N) and the
 *  ⭐⭐⭐ value is the one at that rank of the sorted array (1-indexed).
 *  ⭐⭐⭐ The array of the caller is NEVER modified (a copy is sorted). */
export function percentile(values: readonly number[], p: number): number {
  if (!Array.isArray(values) || values.length === 0) {
    throw new LoadTestRefusal('load_test_percentile_invalid', 'a percentile needs at least one value');
  }
  if (!Number.isFinite(p) || p <= 0 || p > 100) {
    throw new LoadTestRefusal('load_test_percentile_invalid', `the percentile must be in (0, 100]: ${p}`);
  }
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new LoadTestRefusal('load_test_percentile_invalid', 'a latency must be a finite number');
    }
  }
  const sorted = [...values].sort((left, right) => left - right);
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(Math.max(rank, 1), sorted.length) - 1;
  return sorted[index] as number;
}

/** ⭐⭐⭐ The percentiles of a list of latencies (milliseconds). */
export interface LatencySummary {
  readonly count: number;
  readonly min: number | null;
  readonly p50: number | null;
  readonly p95: number | null;
  readonly p99: number | null;
  readonly max: number | null;
}

/** ⭐⭐⭐ Summarise the latencies of a run (milliseconds). */
export function summarizeLatencies(latencies: readonly number[]): LatencySummary {
  if (latencies.length === 0) {
    return { count: 0, min: null, p50: null, p95: null, p99: null, max: null };
  }
  const sorted = [...latencies].sort((left, right) => left - right);
  return {
    count: sorted.length,
    min: sorted[0] as number,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1] as number,
  };
}

// ------------------------------------------------------------ the run

/** ⭐ One measured request. */
export interface RequestSample {
  readonly method: string;
  readonly path: string;
  readonly route: string;
  readonly status: number;
  readonly latency_ms: number;
  readonly bytes: number;
  readonly error: string | null;
}

/** ⭐⭐ The response the tool needs from a fetch (the real one fits). */
export interface FetchLikeResponse {
  readonly status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** ⭐⭐ The request the tool sends (the real fetch fits). */
export interface FetchInitLike {
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly signal?: AbortSignal | undefined;
}

/** ⭐⭐ The fetch the tool calls — it can be replaced (the tests replace it). */
export type FetchLike = (url: string, init: FetchInitLike) => Promise<FetchLikeResponse>;

/** ⭐⭐⭐ The options of a run. */
export interface LoadTestOptions {
  readonly baseUrl: string;
  readonly routes: readonly RouteSpec[];
  readonly virtualUsers: number;
  readonly durationMs: number;
  readonly token?: string | undefined;
  readonly allowWrite?: boolean;
  readonly requestTimeoutMs?: number | undefined;
  readonly fetchImpl?: FetchLike | undefined;
  readonly now?: (() => number) | undefined;
  readonly onSample?: ((sample: RequestSample) => void) | undefined;
}

/** ⭐⭐⭐ The plan after the guards — nothing runs before it is built. */
export interface LoadPlan {
  readonly base_url: string;
  readonly routes: readonly RouteSpec[];
  readonly virtual_users: number;
  readonly duration_ms: number;
  readonly request_timeout_ms: number;
  readonly allow_write: boolean;
}

/** ⭐⭐⭐ Build the plan — every refusal happens here, before any request. */
export function buildPlan(options: LoadTestOptions): LoadPlan {
  const baseUrl = resolveBaseUrl(options.baseUrl);
  if (!Array.isArray(options.routes) || options.routes.length === 0) {
    throw new LoadTestRefusal('load_test_routes_missing', 'the plan needs at least one route');
  }
  for (const route of options.routes) {
    if (!route || typeof route.method !== 'string' || typeof route.path !== 'string') {
      throw new LoadTestRefusal('load_test_route_invalid', 'a route must hold a method and a path');
    }
  }
  const allowWrite = options.allowWrite === true;
  assertRoutesAllowed(options.routes, allowWrite);
  const virtualUsers = options.virtualUsers;
  if (!Number.isInteger(virtualUsers) || virtualUsers < 1) {
    throw new LoadTestRefusal(
      'load_test_virtual_users_invalid',
      `the number of virtual users must be a whole number of at least 1: ${String(virtualUsers)}`,
    );
  }
  const durationMs = options.durationMs;
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    throw new LoadTestRefusal(
      'load_test_duration_invalid',
      `the duration must be a number of milliseconds of at least 0: ${String(durationMs)}`,
    );
  }
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  if (!Number.isFinite(requestTimeoutMs) || requestTimeoutMs <= 0) {
    throw new LoadTestRefusal(
      'load_test_request_timeout_invalid',
      `the request timeout must be a positive number: ${String(requestTimeoutMs)}`,
    );
  }
  return {
    base_url: baseUrl,
    routes: [...options.routes],
    virtual_users: virtualUsers,
    duration_ms: durationMs,
    request_timeout_ms: requestTimeoutMs,
    allow_write: allowWrite,
  };
}

/** ⭐⭐⭐ The statistics of one route. */
export interface RouteStat {
  readonly route: string;
  readonly requests: number;
  readonly ok: number;
  readonly client_errors: number;
  readonly server_errors: number;
  readonly network_failures: number;
  readonly bytes: number;
  readonly p50: number | null;
  readonly p95: number | null;
  readonly p99: number | null;
  readonly max: number | null;
}

/** ⭐⭐⭐ The report of a run. */
export interface LoadReport {
  readonly base_url: string;
  readonly virtual_users: number;
  readonly requested_duration_ms: number;
  readonly duration_ms: number;
  readonly requests: number;
  readonly ok: number;
  readonly client_errors: number;
  readonly server_errors: number;
  readonly network_failures: number;
  readonly error_rate: number;
  readonly client_error_rate: number;
  readonly bytes: number;
  readonly bytes_per_request: number;
  readonly requests_per_second: number;
  readonly latency: LatencySummary;
  readonly routes: readonly RouteStat[];
}

/** ⭐⭐⭐ Build the report from the samples of a run. */
export function buildReport(
  samples: readonly RequestSample[],
  elapsedMs: number,
  meta: { readonly base_url: string; readonly virtual_users: number; readonly requested_duration_ms: number },
): LoadReport {
  const latencies = samples.map((sample) => sample.latency_ms);
  const latency = summarizeLatencies(latencies);
  let ok = 0;
  let clientErrors = 0;
  let serverErrors = 0;
  let networkFailures = 0;
  let bytes = 0;
  for (const sample of samples) {
    bytes += sample.bytes;
    if (sample.status === 0) {
      networkFailures += 1;
    } else if (sample.status >= 500) {
      serverErrors += 1;
    } else if (sample.status >= 400) {
      clientErrors += 1;
    } else {
      ok += 1;
    }
  }
  const requests = samples.length;
  const failures = serverErrors + networkFailures;
  const byRoute = new Map<string, RequestSample[]>();
  for (const sample of samples) {
    const bucket = byRoute.get(sample.route);
    if (bucket === undefined) {
      byRoute.set(sample.route, [sample]);
    } else {
      bucket.push(sample);
    }
  }
  const routes: RouteStat[] = [];
  for (const [route, bucket] of byRoute) {
    const routeLatencies = bucket.map((sample) => sample.latency_ms);
    const summary = summarizeLatencies(routeLatencies);
    let routeOk = 0;
    let routeClientErrors = 0;
    let routeServerErrors = 0;
    let routeNetworkFailures = 0;
    let routeBytes = 0;
    for (const sample of bucket) {
      routeBytes += sample.bytes;
      if (sample.status === 0) {
        routeNetworkFailures += 1;
      } else if (sample.status >= 500) {
        routeServerErrors += 1;
      } else if (sample.status >= 400) {
        routeClientErrors += 1;
      } else {
        routeOk += 1;
      }
    }
    routes.push({
      route,
      requests: bucket.length,
      ok: routeOk,
      client_errors: routeClientErrors,
      server_errors: routeServerErrors,
      network_failures: routeNetworkFailures,
      bytes: routeBytes,
      p50: summary.p50,
      p95: summary.p95,
      p99: summary.p99,
      max: summary.max,
    });
  }
  const seconds = elapsedMs > 0 ? elapsedMs / 1000 : 0;
  return {
    base_url: meta.base_url,
    virtual_users: meta.virtual_users,
    requested_duration_ms: meta.requested_duration_ms,
    duration_ms: elapsedMs,
    requests,
    ok,
    client_errors: clientErrors,
    server_errors: serverErrors,
    network_failures: networkFailures,
    error_rate: requests > 0 ? failures / requests : 0,
    client_error_rate: requests > 0 ? clientErrors / requests : 0,
    bytes,
    bytes_per_request: requests > 0 ? bytes / requests : 0,
    requests_per_second: seconds > 0 ? requests / seconds : 0,
    latency,
    routes,
  };
}

/** ⭐⭐⭐ Run the plan and return the report — nothing is printed here. */
export async function runLoadTest(options: LoadTestOptions): Promise<LoadReport> {
  const plan = buildPlan(options);
  const fetchImpl: FetchLike =
    options.fetchImpl ?? ((globalThis.fetch as unknown as FetchLike) as FetchLike);
  const now = options.now ?? ((): number => performance.now());
  const onSample = options.onSample;
  const token = options.token === undefined || options.token === '' ? undefined : options.token;
  const samples: RequestSample[] = [];
  const start = now();
  const deadline = start + plan.duration_ms;

  const oneRequest = async (route: RouteSpec): Promise<void> => {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (token !== undefined) {
      headers['authorization'] = `Bearer ${token}`;
    }
    let url: string;
    try {
      url = new URL(route.path, `${plan.base_url}/`).toString();
    } catch {
      url = `${plan.base_url}${route.path}`;
    }
    const started = now();
    try {
      const response = await fetchImpl(url, {
        method: route.method,
        headers,
        signal: AbortSignal.timeout(plan.request_timeout_ms),
      });
      const buffer = await response.arrayBuffer();
      const finished = now();
      samples.push({
        method: route.method,
        path: route.path,
        route: `${route.method} ${route.path}`,
        status: response.status,
        latency_ms: finished - started,
        bytes: buffer.byteLength,
        error: null,
      });
    } catch (error) {
      const finished = now();
      samples.push({
        method: route.method,
        path: route.path,
        route: `${route.method} ${route.path}`,
        status: 0,
        latency_ms: finished - started,
        bytes: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (onSample !== undefined) {
      onSample(samples[samples.length - 1] as RequestSample);
    }
  };

  const oneUser = async (): Promise<void> => {
    let index = 0;
    while (now() < deadline) {
      const route = plan.routes[index % plan.routes.length] as RouteSpec;
      index += 1;
      await oneRequest(route);
    }
  };

  const workers: Promise<void>[] = [];
  for (let index = 0; index < plan.virtual_users; index += 1) {
    workers.push(oneUser());
  }
  await Promise.all(workers);
  const elapsed = now() - start;
  return buildReport(samples, elapsed, {
    base_url: plan.base_url,
    virtual_users: plan.virtual_users,
    requested_duration_ms: plan.duration_ms,
  });
}

// ------------------------------------------------------------ the report

/** ⭐⭐⭐ The URL as it may be printed: no user, no password, no query. */
export function sanitizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    const text = url.toString();
    return text.endsWith('/') && url.pathname === '/' ? text.slice(0, -1) : text;
  } catch {
    return '(the url could not be read)';
  }
}

/** ⭐⭐⭐ A path as it may be printed: the query is hidden. */
export function sanitizePath(raw: string): string {
  const index = raw.indexOf('?');
  return index < 0 ? raw : `${raw.slice(0, index)}?<hidden>`;
}

/** ⭐⭐⭐ THE SECRET GUARD — no token and no password is ever printed. */
export function redact(text: string, secrets: readonly (string | undefined)[]): string {
  let output = text;
  for (const secret of secrets) {
    if (secret === undefined || secret === '') continue;
    output = output.split(secret).join('<hidden>');
  }
  return output;
}

function ms(value: number | null): string {
  return value === null ? '—' : value.toFixed(1);
}

function percent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

/** ⭐⭐⭐ The report as text — the numbers are the measured ones. */
export function formatReport(report: LoadReport): string {
  const lines: string[] = [];
  const rule = '='.repeat(78);
  const thin = '-'.repeat(78);
  lines.push(rule);
  lines.push('تقرير اختبار الحِمل (pf-27)');
  lines.push(rule);
  lines.push(`الخدمة                  : ${sanitizeUrl(report.base_url)}`);
  lines.push(`المستخدمون الافتراضيون  : ${report.virtual_users}`);
  lines.push(`المدة المطلوبة          : ${(report.requested_duration_ms / 1000).toFixed(2)} ثانية`);
  lines.push(`المدة المقاسة           : ${(report.duration_ms / 1000).toFixed(2)} ثانية`);
  lines.push(`عدد الطلبات (requests)  : ${report.requests}`);
  lines.push(`نسبة الخطأ (error_rate) : ${percent(report.error_rate)}`);
  lines.push(`طلبات 4xx (client)      : ${report.client_errors} (${percent(report.client_error_rate)})`);
  lines.push(`طلبات 5xx (server)      : ${report.server_errors}`);
  lines.push(`فشل الشبكة (network)    : ${report.network_failures}`);
  lines.push(
    `زمن الاستجابة (ms)      : p50=${ms(report.latency.p50)} p95=${ms(report.latency.p95)} ` +
      `p99=${ms(report.latency.p99)} max=${ms(report.latency.max)}`,
  );
  lines.push(`الحجم (bytes)           : ${report.bytes} — المتوسط ${report.bytes_per_request.toFixed(1)}`);
  lines.push(`الطلبات في الثانية (rps): ${report.requests_per_second.toFixed(2)}`);
  lines.push(thin);
  lines.push('# | المسار | الطلبات | 2xx | 4xx | 5xx | فشل | p50 | p95 | p99 | max | bytes');
  report.routes.forEach((route, index) => {
    lines.push(
      `${index + 1} | ${sanitizePath(route.route)} | ${route.requests} | ${route.ok} | ` +
        `${route.client_errors} | ${route.server_errors} | ${route.network_failures} | ` +
        `${ms(route.p50)} | ${ms(route.p95)} | ${ms(route.p99)} | ${ms(route.max)} | ${route.bytes}`,
    );
  });
  lines.push(rule);
  return `${lines.join('\n')}\n`;
}

/** ⭐⭐⭐ The thresholds — the operator writes them, the tool has no default. */
export interface ThresholdOptions {
  readonly p95ThresholdMs?: number | undefined;
  readonly maxErrorRate?: number | undefined;
}

/** ⭐⭐⭐ One checked threshold. */
export interface ThresholdCheck {
  readonly name: string;
  readonly value: number;
  readonly limit: number;
  readonly breached: boolean;
}

/** ⭐⭐⭐ The result of the thresholds of a run. */
export interface ThresholdResult {
  readonly checks: readonly ThresholdCheck[];
  readonly breached: boolean;
}

/** ⭐⭐⭐ Check the thresholds of a report (no threshold ⇒ nothing is checked). */
export function evaluateThresholds(report: LoadReport, options: ThresholdOptions): ThresholdResult {
  const checks: ThresholdCheck[] = [];
  if (options.p95ThresholdMs !== undefined) {
    const value = report.latency.p95 ?? 0;
    checks.push({
      name: 'p95_ms',
      value,
      limit: options.p95ThresholdMs,
      breached: value > options.p95ThresholdMs,
    });
  }
  if (options.maxErrorRate !== undefined) {
    checks.push({
      name: 'error_rate',
      value: report.error_rate,
      limit: options.maxErrorRate,
      breached: report.error_rate > options.maxErrorRate,
    });
  }
  return { checks, breached: checks.some((check) => check.breached) };
}

/** ⭐⭐⭐ The thresholds as text (a breach is printed first). */
export function formatThresholds(result: ThresholdResult): string {
  if (result.checks.length === 0) {
    return 'العتبات: (لم تُكتب عتبة — الأداة لا تخترع رقماً)\n';
  }
  const lines = ['العتبات:'];
  for (const check of result.checks) {
    const verdict = check.breached ? 'مكسورة' : 'داخلة';
    lines.push(`  ${check.name} = ${check.value.toFixed(4)} (الحد ${check.limit}) — ${verdict}`);
  }
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

const USAGE = [
  'usage: node --experimental-strip-types tools/wasl-load-test.ts \\',
  '  --base-url <url> --routes "<METHOD> <path>[, ...]" --users <n> --duration <seconds> \\',
  '  [--route "<METHOD> <path>"]... [--token <bearer>] [--request-timeout-ms <n>] \\',
  '  [--p95-threshold <ms>] [--max-error-rate <ratio>] [--out <file>] [--json] [--quiet]',
  '  [--allow-write]',
  '',
  `the base URL is required (the local default is ${LOCAL_DEFAULT_BASE_URL}, never used implicitly)`,
  'the routes must be read routes: a write route is refused without --allow-write',
  '--quiet prints nothing on stdout (the report is still written with --out)',
  'a token is read from --token or from the environment variable WASL_LOAD_TOKEN and is never printed',
  '',
  'the read routes of the service:',
  '  GET /api/health            (no token needed)',
  '  GET /api/ready             (no token needed)',
  '  GET /api/inbox/conversations?limit=50',
  '  GET /api/tickets?limit=25&offset=0',
  '  GET /api/crm/customers?limit=25',
].join('\n');

/** ⭐⭐⭐ The exit code of a report: 0 when the thresholds are met, 2 when
 *  ⭐⭐⭐ one of them is broken (the refusal of the plan is 1). */
export function exitCodeForReport(thresholds: ThresholdResult): number {
  return thresholds.breached ? 2 : 0;
}

/** ⭐⭐⭐ The CLI — the exit code is part of the contract.
 *  ⭐⭐⭐ 0 ⇒ the report was produced (and the thresholds were met),
 *  ⭐⭐⭐ 1 ⇒ the run was refused (nothing was sent),
 *  ⭐⭐⭐ 2 ⇒ the report was produced AND a threshold was broken. */
export async function main(argv: readonly string[]): Promise<number> {
  const args = [...argv];
  let baseUrl: string | undefined;
  const routeArgs: string[] = [];
  let users = 5;
  let durationSeconds = 30;
  let token: string | undefined = process.env['WASL_LOAD_TOKEN'];
  let requestTimeoutMs: number | undefined;
  let p95ThresholdMs: number | undefined;
  let maxErrorRate: number | undefined;
  let outFile: string | null = null;
  let asJson = false;
  let quiet = false;
  let allowWrite = false;

  const readValue = (index: number, flag: string): string => {
    const value = args[index + 1];
    if (value === undefined) {
      throw new LoadTestRefusal('load_test_option_invalid', `${flag} needs a value`);
    }
    return value;
  };

  try {
    for (let index = 0; index < args.length; index += 1) {
      const arg = args[index];
      if (arg === '--base-url') {
        baseUrl = readValue(index, '--base-url');
        index += 1;
      } else if (arg === '--routes') {
        for (const part of readValue(index, '--routes').split(',')) {
          const trimmed = part.trim();
          if (trimmed !== '') routeArgs.push(trimmed);
        }
        index += 1;
      } else if (arg === '--route') {
        routeArgs.push(readValue(index, '--route').trim());
        index += 1;
      } else if (arg === '--users') {
        users = Number.parseInt(readValue(index, '--users'), 10);
        index += 1;
      } else if (arg === '--duration') {
        durationSeconds = Number.parseFloat(readValue(index, '--duration'));
        index += 1;
      } else if (arg === '--token') {
        token = readValue(index, '--token');
        index += 1;
      } else if (arg === '--request-timeout-ms') {
        requestTimeoutMs = Number.parseInt(readValue(index, '--request-timeout-ms'), 10);
        index += 1;
      } else if (arg === '--p95-threshold') {
        p95ThresholdMs = Number.parseInt(readValue(index, '--p95-threshold'), 10);
        index += 1;
      } else if (arg === '--max-error-rate') {
        maxErrorRate = Number.parseFloat(readValue(index, '--max-error-rate'));
        index += 1;
      } else if (arg === '--out') {
        outFile = readValue(index, '--out');
        index += 1;
      } else if (arg === '--json') {
        asJson = true;
      } else if (arg === '--quiet') {
        quiet = true;
      } else if (arg === '--allow-write') {
        allowWrite = true;
      } else if (arg === '--help' || arg === '-h') {
        process.stdout.write(`${USAGE}\n`);
        return 0;
      } else {
        throw new LoadTestRefusal('load_test_option_unknown', `the option is not known: ${arg}`);
      }
    }

    const routes = routeArgs.map((raw) => parseRouteSpec(raw));
    const report = await runLoadTest({
      baseUrl: baseUrl as string,
      routes,
      virtualUsers: users,
      durationMs: Math.round(durationSeconds * 1000),
      token,
      allowWrite,
      requestTimeoutMs,
    });
    const thresholds = evaluateThresholds(report, { p95ThresholdMs, maxErrorRate });
    const secrets = [token];
    const text = asJson
      ? `${redact(JSON.stringify({ report, thresholds }, null, 2), secrets)}\n`
      : redact(`${formatReport(report)}${formatThresholds(thresholds)}`, secrets);
    if (!quiet) {
      process.stdout.write(text);
    }
    if (outFile !== null) {
      const target = path.resolve(outFile);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text, 'utf8');
      process.stderr.write(`the report was written: ${target}\n`);
    }
    return exitCodeForReport(thresholds);
  } catch (error) {
    const code = error instanceof LoadTestRefusal ? error.code : 'load_test_failed';
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`load test refused: ${redact(message, [token])}\n`);
    process.stderr.write(`code: ${code}\n`);
    if (error instanceof LoadTestRefusal && error.details.length > 0) {
      for (const detail of error.details) {
        process.stderr.write(`  - ${redact(detail, [token])}\n`);
      }
    }
    return 1;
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
