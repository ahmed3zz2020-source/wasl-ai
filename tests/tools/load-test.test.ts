// ============================================================
// WASL AI — pf-27 — the guard of the load-test harness
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE PERCENTILE MATHS is right — the nearest rank, on
//      hand-computed values (nothing is taken from the tool itself);
//   ② ⭐⭐⭐ THE WRITE ROUTE IS REFUSED — every write method is
//      refused, and the refusal happens BEFORE any request is sent;
//   ③ ⭐⭐⭐ THE RUN measures what it says — a fake fetch, a fake
//      clock: the numbers of the report are the numbers of the samples;
//   ④ ⭐⭐⭐ NO TOKEN AND NO PASSWORD IS EVER PRINTED;
//   ⑤ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 (report) · 1 (refused)
//      · 2 (the report exists AND a threshold was broken).
// ⛔ No database, no network, no service: the fetch is a function.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  assertRoutesAllowed,
  buildPlan,
  buildReport,
  evaluateThresholds,
  formatReport,
  LoadTestRefusal,
  main,
  parseRouteSpec,
  percentile,
  redact,
  resolveBaseUrl,
  runLoadTest,
  sanitizeUrl,
  summarizeLatencies,
  type FetchInitLike,
  type FetchLikeResponse,
} from '../../tools/wasl-load-test.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.resolve(HERE, '..', '..', 'tools', 'wasl-load-test.ts');

/** ⭐⭐⭐ A base URL that is never contacted: the fetch is a function. */
const FAKE_URL = 'http://127.0.0.1:9/';

/** ⭐⭐⭐ The fake fetch — it records every call and answers from a script. */
function fakeFetch(bodyFor: (url: string, method: string) => string): {
  impl: (url: string, init: FetchInitLike) => Promise<FetchLikeResponse>;
  calls: { url: string; method: string; authorization: string | undefined }[];
} {
  const calls: { url: string; method: string; authorization: string | undefined }[] = [];
  const impl = async (url: string, init: FetchInitLike): Promise<FetchLikeResponse> => {
    calls.push({
      url,
      method: init.method,
      authorization: init.headers['authorization'],
    });
    const bytes = new TextEncoder().encode(bodyFor(url, init.method));
    return {
      status: 200,
      arrayBuffer: async (): Promise<ArrayBuffer> =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    };
  };
  return { impl, calls };
}

/** ⭐⭐⭐ A clock that only moves when it is asked to — no real time passes. */
function steppedClock(stepMs: number): () => number {
  let value = 0;
  return (): number => {
    const current = value;
    value += stepMs;
    return current;
  };
}

/** ⭐⭐⭐ Run the CLI in-process and catch its exit code.
 *  ⭐⭐⭐ The streams are NOT swallowed: the writes are forwarded, so the
 *  ⭐⭐⭐ report of the test runner is never lost. */
async function runMain(argv: readonly string[]): Promise<{ code: number }> {
  return { code: await main(argv) };
}

/** ⭐⭐⭐ Run the tool as a real process — the streams are its own.
 *  ⭐⭐⭐ Every call of this helper refuses BEFORE any request is sent. */
function runTool(args: readonly string[]): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: path.resolve(HERE, '..', '..'), stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { code: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

/** ⭐⭐⭐ A temporary file for the report of the CLI — the body is awaited. */
async function withReportFile(body: (file: string) => Promise<void>): Promise<void> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-load-'));
  const file = path.join(directory, 'report.json');
  try {
    await body(file);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('pf-27 — the load-test harness: the maths, the guards, and the silence', async (t) => {
  await t.test('⭐⭐⭐ ① the PERCENTILE maths is the nearest rank', () => {
    // ⭐⭐⭐ 1..100 ⇒ p50 = 50 · p95 = 95 · p99 = 99 · max = 100.
    const hundred = Array.from({ length: 100 }, (_, index) => index + 1);
    assert.equal(percentile(hundred, 50), 50, '⭐⭐⭐ the p50 of 1..100 is not 50');
    assert.equal(percentile(hundred, 95), 95, '⭐⭐⭐ the p95 of 1..100 is not 95');
    assert.equal(percentile(hundred, 99), 99, '⭐⭐⭐ the p99 of 1..100 is not 99');
    assert.equal(percentile(hundred, 100), 100, '⭐⭐⭐ the p100 of 1..100 is not 100');

    // ⭐⭐⭐ the nearest rank on an even count: ceil(0.5 × 4) = 2 ⇒ the second.
    assert.equal(percentile([40, 10, 30, 20], 50), 20, '⭐⭐⭐ the p50 of four values is wrong');
    assert.equal(percentile([40, 10, 30, 20], 100), 40, '⭐⭐⭐ the p100 is not the maximum');
    assert.equal(percentile([40, 10, 30, 20], 25), 10, '⭐⭐⭐ the p25 of four values is wrong');
    assert.equal(percentile([7], 99), 7, '⭐⭐⭐ one value is its own percentile');
    assert.equal(percentile([5, 5, 5], 95), 5, '⭐⭐⭐ the same values must give the same percentile');

    // ⭐⭐⭐ the array of the caller is NEVER modified.
    const unsorted = [30, 10, 20];
    assert.equal(percentile(unsorted, 50), 20, '⭐⭐⭐ the p50 of an unsorted array is wrong');
    assert.deepEqual(unsorted, [30, 10, 20], '⭐⭐⭐ the tool sorted the array of the caller');

    // ⭐⭐⭐ the refusals of the maths.
    assert.throws(
      () => percentile([], 50),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_percentile_invalid',
      '⭐⭐⭐ an empty list has no percentile',
    );
    assert.throws(
      () => percentile([1, 2], 0),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_percentile_invalid',
      '⭐⭐⭐ the percentile 0 is refused',
    );
    assert.throws(
      () => percentile([1, 2], 101),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_percentile_invalid',
      '⭐⭐⭐ the percentile 101 is refused',
    );

    // ⭐⭐⭐ the summary of a list of latencies.
    const summary = summarizeLatencies([10, 20, 30, 40]);
    assert.equal(summary.count, 4, '⭐⭐⭐ the summary lost a latency');
    assert.equal(summary.min, 10, '⭐⭐⭐ the minimum is wrong');
    assert.equal(summary.p50, 20, '⭐⭐⭐ the p50 of the summary is wrong');
    assert.equal(summary.p95, 40, '⭐⭐⭐ the p95 of the summary is wrong');
    assert.equal(summary.p99, 40, '⭐⭐⭐ the p99 of the summary is wrong');
    assert.equal(summary.max, 40, '⭐⭐⭐ the maximum is wrong');
    assert.equal(summarizeLatencies([]).p50, null, '⭐⭐⭐ an empty list has no p50');
  });

  await t.test('⭐⭐⭐ ② the WRITE ROUTE is refused before any request', async () => {
    // ⭐⭐⭐ the parser reads the method of the route.
    assert.equal(parseRouteSpec('GET /api/health').method, 'GET', '⭐⭐⭐ the method was lost');
    assert.equal(parseRouteSpec('GET /api/health').path, '/api/health', '⭐⭐⭐ the path was lost');
    assert.equal(parseRouteSpec('/api/health').method, 'GET', '⭐⭐⭐ the default method is not GET');
    assert.equal(parseRouteSpec('post /api/tickets').method, 'POST', '⭐⭐⭐ the method was not raised');
    assert.throws(
      () => parseRouteSpec('FETCH /api/health'),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_route_method_unknown',
      '⭐⭐⭐ an unknown method was accepted',
    );
    assert.throws(
      () => parseRouteSpec('api/health'),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_route_path_invalid',
      '⭐⭐⭐ a path without a slash was accepted',
    );

    // ⭐⭐⭐ every write method is refused.
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const routes = [parseRouteSpec(`${method} /api/tickets`)];
      assert.throws(
        () => assertRoutesAllowed(routes, false),
        (error: unknown) =>
          error instanceof LoadTestRefusal && error.code === 'load_test_write_route_refused',
        `⭐⭐⭐ the write method ${method} was not refused`,
      );
    }

    // ⭐⭐⭐ the read methods pass.
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      assert.doesNotThrow(
        () => assertRoutesAllowed([parseRouteSpec(`${method} /api/health`)], false),
        `⭐⭐⭐ the read method ${method} was refused`,
      );
    }

    // ⭐⭐⭐ the flag opens the write route (the runbook says: never for the pilot).
    assert.doesNotThrow(
      () => assertRoutesAllowed([parseRouteSpec('POST /api/tickets')], true),
      '⭐⭐⭐ the flag did not open the write route',
    );

    // ⭐⭐⭐ the forbidden route stays forbidden even with the flag.
    assert.throws(
      () => assertRoutesAllowed([parseRouteSpec('POST /api/privacy/deletion/execute')], true),
      (error: unknown) =>
        error instanceof LoadTestRefusal && error.code === 'load_test_forbidden_route_refused',
      '⭐⭐⭐ the deletion route was opened by the flag',
    );
    assert.throws(
      () => assertRoutesAllowed([parseRouteSpec('DELETE /api/session')], true),
      (error: unknown) =>
        error instanceof LoadTestRefusal && error.code === 'load_test_forbidden_route_refused',
      '⭐⭐⭐ the logout route was opened by the flag',
    );

    // ⭐⭐⭐ and the refusal happens BEFORE the first request.
    const fake = fakeFetch(() => 'ok');
    await assert.rejects(
      () =>
        runLoadTest({
          baseUrl: FAKE_URL,
          routes: [parseRouteSpec('POST /api/tickets')],
          virtualUsers: 3,
          durationMs: 50,
          fetchImpl: fake.impl,
        }),
      (error: unknown) =>
        error instanceof LoadTestRefusal && error.code === 'load_test_write_route_refused',
      '⭐⭐⭐ the run accepted a write route',
    );
    assert.equal(fake.calls.length, 0, '⭐⭐⭐ a request was sent despite the refusal');
  });

  await t.test('⭐⭐⭐ ②-bis the BASE URL must be written by the operator', () => {
    assert.throws(
      () => resolveBaseUrl(undefined),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_base_url_missing',
      '⭐⭐⭐ a missing base URL was accepted',
    );
    assert.throws(
      () => resolveBaseUrl('   '),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_base_url_missing',
      '⭐⭐⭐ an empty base URL was accepted',
    );
    assert.throws(
      () => resolveBaseUrl('not a url'),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_base_url_invalid',
      '⭐⭐⭐ a broken base URL was accepted',
    );
    assert.throws(
      () => resolveBaseUrl('ftp://127.0.0.1:8787'),
      (error: unknown) =>
        error instanceof LoadTestRefusal && error.code === 'load_test_base_url_scheme_refused',
      '⭐⭐⭐ a base URL that is not http was accepted',
    );
    assert.equal(
      resolveBaseUrl('http://127.0.0.1:8787'),
      'http://127.0.0.1:8787',
      '⭐⭐⭐ the base URL was not normalised',
    );

    // ⭐⭐⭐ and the plan refuses before anything is sent.
    assert.throws(
      () => buildPlan({ baseUrl: '', routes: [parseRouteSpec('GET /api/health')], virtualUsers: 1, durationMs: 10 }),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_base_url_missing',
      '⭐⭐⭐ the plan accepted a missing base URL',
    );
    assert.throws(
      () => buildPlan({ baseUrl: FAKE_URL, routes: [], virtualUsers: 1, durationMs: 10 }),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_routes_missing',
      '⭐⭐⭐ the plan accepted an empty route list',
    );
    assert.throws(
      () => buildPlan({ baseUrl: FAKE_URL, routes: [parseRouteSpec('GET /api/health')], virtualUsers: 0, durationMs: 10 }),
      (error: unknown) =>
        error instanceof LoadTestRefusal && error.code === 'load_test_virtual_users_invalid',
      '⭐⭐⭐ the plan accepted zero virtual users',
    );
    assert.throws(
      () => buildPlan({ baseUrl: FAKE_URL, routes: [parseRouteSpec('GET /api/health')], virtualUsers: 1, durationMs: -1 }),
      (error: unknown) => error instanceof LoadTestRefusal && error.code === 'load_test_duration_invalid',
      '⭐⭐⭐ the plan accepted a negative duration',
    );
  });

  await t.test('⭐⭐⭐ ③ the RUN measures what it says', async () => {
    const fake = fakeFetch(() => 'x'.repeat(20));
    const routes = [
      parseRouteSpec('GET /api/health'),
      parseRouteSpec('GET /api/inbox/conversations'),
      parseRouteSpec('GET /api/tickets'),
    ];
    // ⭐⭐⭐ the clock moves 5 ms per call and the run lasts 100 ms:
    // ⭐⭐⭐ each iteration costs three calls (the check, the start, the end)
    // ⭐⭐⭐ ⇒ 7 iterations ⇒ 7 requests, each one 5 ms long.
    const report = await runLoadTest({
      baseUrl: FAKE_URL,
      routes,
      virtualUsers: 1,
      durationMs: 100,
      fetchImpl: fake.impl,
      now: steppedClock(5),
    });

    assert.equal(report.requests, 7, `⭐⭐⭐ the run made ${report.requests} requests instead of 7`);
    assert.equal(fake.calls.length, 7, '⭐⭐⭐ the fetch was not called once per request');
    assert.equal(report.latency.count, 7, '⭐⭐⭐ a latency was lost');
    assert.equal(report.latency.p50, 5, '⭐⭐⭐ the p50 is not the measured 5 ms');
    assert.equal(report.latency.p95, 5, '⭐⭐⭐ the p95 is not the measured 5 ms');
    assert.equal(report.latency.p99, 5, '⭐⭐⭐ the p99 is not the measured 5 ms');
    assert.equal(report.latency.max, 5, '⭐⭐⭐ the maximum is not the measured 5 ms');
    assert.equal(report.error_rate, 0, '⭐⭐⭐ the error rate is not zero');
    assert.equal(report.ok, 7, '⭐⭐⭐ the count of the good answers is wrong');
    assert.equal(report.client_errors, 0, '⭐⭐⭐ a 4xx was counted');
    assert.equal(report.server_errors, 0, '⭐⭐⭐ a 5xx was counted');
    assert.equal(report.network_failures, 0, '⭐⭐⭐ a network failure was counted');
    assert.equal(report.bytes, 140, '⭐⭐⭐ the bytes are not the measured 7 × 20');
    assert.equal(report.duration_ms, 115, '⭐⭐⭐ the measured duration is not 115 ms');
    assert.equal(
      report.requests_per_second,
      report.requests / (report.duration_ms / 1000),
      '⭐⭐⭐ the requests per second do not match the report itself',
    );

    // ⭐⭐⭐ the routes are hit in turn: 7 requests over 3 routes ⇒ 3 · 2 · 2.
    const counts = report.routes.map((route) => route.requests);
    assert.deepEqual(counts, [3, 2, 2], '⭐⭐⭐ the routes were not hit in turn');
    assert.equal(
      report.routes.reduce((total, route) => total + route.requests, 0),
      report.requests,
      '⭐⭐⭐ the routes do not add up to the requests',
    );
    assert.equal(report.routes[0]?.route, 'GET /api/health', '⭐⭐⭐ the first route is wrong');
    assert.equal(
      report.routes[0]?.p95,
      5,
      '⭐⭐⭐ the p95 of a route is not the measured latency',
    );

    // ⭐⭐⭐ the URL of the request carries the base URL and the path.
    assert.equal(
      fake.calls[0]?.url,
      'http://127.0.0.1:9/api/health',
      '⭐⭐⭐ the URL of the request is wrong',
    );

    // ⭐⭐⭐ many users: the samples are the calls, whatever the order.
    const many = fakeFetch(() => 'ok');
    const manyReport = await runLoadTest({
      baseUrl: FAKE_URL,
      routes,
      virtualUsers: 3,
      durationMs: 100,
      fetchImpl: many.impl,
      now: steppedClock(5),
    });
    assert.equal(manyReport.requests, many.calls.length, '⭐⭐⭐ a sample was lost');
    assert.ok(manyReport.requests > 0, '⭐⭐⭐ the run sent nothing');
    assert.equal(manyReport.error_rate, 0, '⭐⭐⭐ the error rate is not zero');
    assert.equal(
      manyReport.routes.reduce((total, route) => total + route.requests, 0),
      manyReport.requests,
      '⭐⭐⭐ the routes do not add up to the requests',
    );

    // ⭐⭐⭐ a failing server is counted as an error (5xx) and not as a success.
    const broken = await runLoadTest({
      baseUrl: FAKE_URL,
      routes: [parseRouteSpec('GET /api/health')],
      virtualUsers: 1,
      durationMs: 50,
      fetchImpl: async (): Promise<FetchLikeResponse> => ({
        status: 503,
        arrayBuffer: async (): Promise<ArrayBuffer> => new ArrayBuffer(0),
      }),
      now: steppedClock(5),
    });
    assert.equal(broken.server_errors, broken.requests, '⭐⭐⭐ the 5xx was not counted');
    assert.equal(broken.error_rate, 1, '⭐⭐⭐ the error rate is not one');
    assert.equal(broken.ok, 0, '⭐⭐⭐ a 5xx was counted as a good answer');

    // ⭐⭐⭐ a 4xx is NOT an error of the service: it is the guard answering.
    const denied = await runLoadTest({
      baseUrl: FAKE_URL,
      routes: [parseRouteSpec('GET /api/health')],
      virtualUsers: 1,
      durationMs: 50,
      fetchImpl: async (): Promise<FetchLikeResponse> => ({
        status: 401,
        arrayBuffer: async (): Promise<ArrayBuffer> => new ArrayBuffer(0),
      }),
      now: steppedClock(5),
    });
    assert.equal(denied.client_errors, denied.requests, '⭐⭐⭐ the 4xx was not counted');
    assert.equal(denied.error_rate, 0, '⭐⭐⭐ a 4xx was counted as an error of the service');
  });

  await t.test('⭐⭐⭐ ④ NO TOKEN AND NO PASSWORD is ever printed', async () => {
    const secret = 'SEKRIT_TOKEN_zzz_9137';
    const fake = fakeFetch(() => 'ok');
    const report = await runLoadTest({
      baseUrl: FAKE_URL,
      routes: [parseRouteSpec('GET /api/tickets')],
      virtualUsers: 1,
      durationMs: 50,
      token: secret,
      fetchImpl: fake.impl,
      now: steppedClock(5),
    });

    // ⭐⭐⭐ the token IS sent (in the header) — otherwise the run measures the guard.
    assert.equal(
      fake.calls[0]?.authorization,
      `Bearer ${secret}`,
      '⭐⭐⭐ the token did not reach the header',
    );
    // ⭐⭐⭐ and it is NOT in the report.
    const printed = formatReport(report);
    assert.ok(!printed.includes(secret), '⭐⭐⭐ the report printed the token');
    const asJson = JSON.stringify(report);
    assert.ok(!asJson.includes(secret), '⭐⭐⭐ the JSON printed the token');
    assert.ok(!asJson.includes('authorization'), '⭐⭐⭐ the JSON printed the header');
    assert.ok(!asJson.includes('Bearer'), '⭐⭐⭐ the JSON printed the kind of the header');

    // ⭐⭐⭐ the redaction is the last wall.
    assert.equal(
      redact(`the token is ${secret} here`, [secret]),
      'the token is <hidden> here',
      '⭐⭐⭐ the redaction did not hide the token',
    );
    assert.equal(redact('nothing to hide', [undefined, '']), 'nothing to hide', '⭐⭐⭐ the redaction broke');

    // ⭐⭐⭐ the URL of the report carries no user and no password.
    assert.equal(
      sanitizeUrl('http://user:pass@127.0.0.1:8787/api?token=abc'),
      'http://127.0.0.1:8787/api',
      '⭐⭐⭐ the URL of the report kept the secret',
    );

    // ⭐⭐⭐ the real process refuses the forbidden route and the refusal
    // ⭐⭐⭐ does not print the token — neither in the report nor in the error.
    const refused = runTool([
      '--base-url',
      FAKE_URL,
      '--routes',
      'POST /api/privacy/deletion/execute',
      '--token',
      secret,
      '--duration',
      '1',
    ]);
    assert.equal(refused.code, 1, '⭐⭐⭐ the process did not refuse the forbidden route');
    assert.equal(refused.stdout, '', '⭐⭐⭐ the process printed a report beside the refusal');
    assert.ok(!refused.stdout.includes(secret), '⭐⭐⭐ the refusal printed the token');
    assert.ok(!refused.stderr.includes(secret), '⭐⭐⭐ the refusal printed the token');
    assert.match(refused.stderr, /load_test_forbidden_route_refused/, '⭐⭐⭐ the refusal has no code');
  });

  await t.test('⭐⭐⭐ ⑤ the exit code is the contract', async () => {
    // ⭐⭐⭐ 1 ⇒ the run was refused (nothing was sent).
    const refused = await runMain([
      '--base-url',
      FAKE_URL,
      '--routes',
      'POST /api/tickets',
      '--duration',
      '1',
    ]);
    assert.equal(refused.code, 1, '⭐⭐⭐ the CLI accepted a write route');

    // ⭐⭐⭐ 1 ⇒ the base URL was not written.
    const noUrl = await runMain(['--routes', 'GET /api/health', '--duration', '1']);
    assert.equal(noUrl.code, 1, '⭐⭐⭐ the CLI ran without a base URL');

    // ⭐⭐⭐ 0 and 2 ⇒ the report (the fetch is replaced for the whole call).
    const originalFetch = globalThis.fetch;
    // ⭐⭐⭐ the fake answers after 2 ms ⇒ the measured latency is never zero
    // ⭐⭐⭐ ⇒ the threshold of 0 ms is broken for a reason.
    globalThis.fetch = (async (): Promise<FetchLikeResponse> => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      const bytes = new TextEncoder().encode('ok');
      return {
        status: 200,
        arrayBuffer: async (): Promise<ArrayBuffer> =>
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      };
    }) as unknown as typeof globalThis.fetch;
    try {
      await withReportFile(async (file) => {
        const good = await runMain([
          '--base-url',
          FAKE_URL,
          '--routes',
          'GET /api/health',
          '--users',
          '2',
          '--duration',
          '0.05',
          '--json',
          '--quiet',
          '--out',
          file,
        ]);
        assert.equal(good.code, 0, '⭐⭐⭐ the exit code of a report is not zero');
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as {
          report: { requests: number; requests_per_second: number; latency: { p95: number | null } };
        };
        assert.ok(parsed.report.requests > 0, '⭐⭐⭐ the report holds no request');
        assert.equal(parsed.report.requests_per_second > 0, true, '⭐⭐⭐ the report holds no rate');
        assert.ok(parsed.report.latency.p95 !== null, '⭐⭐⭐ the report holds no p95');
        assert.ok(
          (parsed.report.latency.p95 as number) > 0,
          '⭐⭐⭐ the measured latency is zero although the fake waits 2 ms',
        );
      });

      await withReportFile(async (file) => {
        const broken = await runMain([
          '--base-url',
          FAKE_URL,
          '--routes',
          'GET /api/health',
          '--users',
          '2',
          '--duration',
          '0.05',
          '--json',
          '--quiet',
          '--p95-threshold',
          '0',
          '--max-error-rate',
          '0',
          '--out',
          file,
        ]);
        assert.equal(broken.code, 2, '⭐⭐⭐ the exit code of a broken threshold is not two');
        const brokenParsed = JSON.parse(fs.readFileSync(file, 'utf8')) as {
          thresholds: { breached: boolean; checks: { name: string }[] };
        };
        assert.equal(brokenParsed.thresholds.breached, true, '⭐⭐⭐ the threshold was not broken');
        assert.equal(brokenParsed.thresholds.checks.length, 2, '⭐⭐⭐ the thresholds were not checked');
      });
    } finally {
      globalThis.fetch = originalFetch;
    }

    // ⭐⭐⭐ the thresholds: no threshold in the code ⇒ nothing is invented.
    const report = buildReport(
      [
        {
          method: 'GET',
          path: '/api/health',
          route: 'GET /api/health',
          status: 200,
          latency_ms: 10,
          bytes: 2,
          error: null,
        },
      ],
      1000,
      { base_url: FAKE_URL, virtual_users: 1, requested_duration_ms: 1000 },
    );
    assert.equal(evaluateThresholds(report, {}).breached, false, '⭐⭐⭐ a threshold was invented');
    assert.equal(evaluateThresholds(report, {}).checks.length, 0, '⭐⭐⭐ a check was invented');
    assert.equal(
      evaluateThresholds(report, { p95ThresholdMs: 5 }).breached,
      true,
      '⭐⭐⭐ the p95 threshold did not break',
    );
    assert.equal(
      evaluateThresholds(report, { p95ThresholdMs: 50 }).breached,
      false,
      '⭐⭐⭐ the p95 threshold broke without a reason',
    );
    assert.equal(
      evaluateThresholds(report, { maxErrorRate: 0.01 }).breached,
      false,
      '⭐⭐⭐ the error rate threshold broke without a reason',
    );
  });

  await t.test('⭐⭐⭐ ⑤-bis the real process refuses too (no socket is opened)', () => {
    const refused = runTool([
      '--base-url',
      FAKE_URL,
      '--routes',
      'POST /api/tickets',
      '--users',
      '1',
      '--duration',
      '1',
    ]);
    assert.equal(refused.code, 1, '⭐⭐⭐ the process accepted a write route');
    assert.equal(refused.stdout, '', '⭐⭐⭐ the process printed a report beside the refusal');
    assert.match(refused.stderr, /load_test_write_route_refused/, '⭐⭐⭐ the refusal has no code');

    const noUrl = runTool(['--routes', 'GET /api/health', '--duration', '1']);
    assert.equal(noUrl.code, 1, '⭐⭐⭐ the process ran without a base URL');
    assert.equal(noUrl.stdout, '', '⭐⭐⭐ the process printed a report beside the refusal');
    assert.match(noUrl.stderr, /load_test_base_url_missing/, '⭐⭐⭐ the refusal has no code');

    const help = runTool(['--help']);
    assert.equal(help.code, 0, '⭐⭐⭐ the help did not return zero');
    assert.match(help.stdout, /--base-url/, '⭐⭐⭐ the help does not name the base URL');
    assert.match(help.stdout, /http:\/\/127\.0\.0\.1:8787/, '⭐⭐⭐ the help does not name the local default');
    assert.match(help.stdout, /GET \/api\/health/, '⭐⭐⭐ the help does not name a read route');
  });
});
