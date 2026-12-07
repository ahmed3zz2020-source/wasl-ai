// ============================================================
// WASL AI — THE ASSET MAP IS TESTED (the gaps are found)
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The map is only worth something when it FAILS on a broken
//   project ⇒ ⭐⭐⭐ and a tool that never fails is a tool that
//   ⭐⭐⭐ proves nothing.
//
// ⭐⭐⭐ WHAT IS PROVED HERE
//   ⭐ the POSITIVE: a clean project passes (the tool does not block
//     the work),
//   ⭐ the NEGATIVE: a broken project is refused (the tool catches
//     the gap) — and the four gaps are proved ONE BY ONE:
//
//     ⭐ (١) a route with NO test,
//     ⭐ (٢) a table with NO test,
//     ⭐ (٣) a test file on the disk that is NOT listed in `npm test`
//         (the trap of M-81: the file was written and never runs),
//     ⭐ (٤) a test file listed in `package.json` that does NOT exist
//         on the disk (the file was listed and never written).
//
// ⭐⭐⭐ THE FIXTURE IS SYNTHETIC
//   The tree is built in a temporary directory ⇒ ⭐ the tool is
//   exercised through its REAL command line (`--root` and `--out`)
//   ⇒ ⭐⭐ the test measures the tool as the owner runs it.
//
// ⛔ No file of the real project is touched by this file.
// ⛔ No PostgreSQL and no network: the tool reads files only.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'asset-map.ts');

interface Fixture {
  readonly dir: string;
  readonly out: string;
  readonly run: (args: string[]) => { status: number; output: string };
}

/** ⭐ The server of the fixture: the same grammar as the real one. */
const FIXTURE_SERVER = `// the fixture of the asset map
import { listThings } from '../db/queries.ts';

export class FixtureApi {
  async #route(method: string, url: URL): Promise<string> {
    const path = url.pathname.replace(/\\/+$/, '') || '/';

    if (method === 'GET' && path === '/api/health') {
      return this.#health();
    }

    const segments = path.split('/').filter((part) => part.length > 0);
    if (segments[0] !== 'api') {
      return 'route_not_found';
    }

    const context = await this.#requestContext();

    if (method === 'GET' && path === '/api/things') {
      return this.#listThings(context);
    }

    if (segments[1] === 'things' && segments[2]) {
      if (method === 'GET' && segments.length === 3) {
        return this.#readThing(context, segments[2]);
      }
    }

    return 'route_not_found';
  }

  async #requestContext(): Promise<string> {
    return 'tenant';
  }

  async #health(): Promise<string> {
    return 'ok';
  }

  async #listThings(context: string): Promise<string> {
    return listThings(context);
  }

  async #readThing(context: string, ref: string): Promise<string> {
    return context + ':' + ref;
  }
}
`;

const FIXTURE_QUERIES = `// the queries of the fixture
export async function listThings(tenantId: string): Promise<number> {
  const rows = await pool.query(
    ` + "`" + `select id from things where tenant_id = $1` + "`" + `,
    [tenantId],
  );
  return rows.rows.length;
}
`;

const FIXTURE_MIGRATION = `-- the migration of the fixture
CREATE TABLE IF NOT EXISTS things (
  id        text PRIMARY KEY,
  tenant_id text NOT NULL,
  name      text NOT NULL
);

ALTER TABLE things ENABLE ROW LEVEL SECURITY;
ALTER TABLE things FORCE ROW LEVEL SECURITY;

CREATE POLICY things_isolation ON things
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
`;

interface FixtureOptions {
  /** ⭐ The text of the test file that IS listed in `npm test`. */
  readonly covered?: string;
  /** ⭐⭐⭐ THE ALIAS: one return site answers to TWO paths. */
  readonly healthAlias?: boolean;
  /** ⭐ The text of the test file that is on the disk and NOT listed. */
  readonly orphan?: string;
  /** ⭐ The files of `npm test` (a listed file may NOT exist). */
  readonly npmTest?: readonly string[];
  /** ⭐ The files of the groups. */
  readonly groups?: Record<string, readonly string[]>;
}

/** ⭐ Build a synthetic project. */
function buildFixture(options: FixtureOptions = {}): Fixture {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-asset-map-'));
  fs.mkdirSync(path.join(dir, 'server', 'api'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'server', 'db', 'migrations'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });

  // ⭐⭐⭐ THE ALIAS: one return site that answers to '/health' AND to
  //   '/api/health' ⇒ ⇒ ⇒ and the code behind them is one thing ⇒ ⇒ ⇒
  //   so a test that reaches one of them reaches the other.
  const server =
    options.healthAlias === true
      ? FIXTURE_SERVER.replace(
          "if (method === 'GET' && path === '/api/health') {",
          "if (method === 'GET' && (path === '/api/health' || path === '/health')) {",
        )
      : FIXTURE_SERVER;
  fs.writeFileSync(path.join(dir, 'server', 'api', 'server.ts'), server, 'utf8');
  fs.writeFileSync(path.join(dir, 'server', 'db', 'queries.ts'), FIXTURE_QUERIES, 'utf8');
  fs.writeFileSync(
    path.join(dir, 'server', 'db', 'migrations', '001_fixture.sql'),
    FIXTURE_MIGRATION,
    'utf8',
  );

  const covered = options.covered ?? `import test from 'node:test';
test('the list of the records', () => {
  const response = await fetch('http://127.0.0.1:8787/api/things');
  assert.ok(response.ok);
  const health = await fetch('http://127.0.0.1:8787/api/health');
  assert.ok(health.ok);
});
`;
  fs.writeFileSync(path.join(dir, 'tests', 'covered.test.ts'), covered, 'utf8');

  if (options.orphan !== undefined) {
    fs.writeFileSync(path.join(dir, 'tests', 'orphan.test.ts'), options.orphan, 'utf8');
  }

  const npmTest = options.npmTest ?? ['tests/covered.test.ts', 'tests/ghost.test.ts'];
  const groups = options.groups ?? {
    unit: ['tests/covered.test.ts'],
    integration: options.orphan === undefined ? [] : ['tests/orphan.test.ts'],
    security: ['tests/ghost.test.ts'],
    recovery: [],
  };
  const scripts: Record<string, string> = {
    test: ['node', '--experimental-strip-types', '--test', ...npmTest].join(' '),
  };
  for (const [group, files] of Object.entries(groups)) {
    scripts[`test:${group}`] = ['node', '--experimental-strip-types', '--test', ...files].join(' ');
  }
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'fixture', type: 'module', scripts }, null, 2),
    'utf8',
  );

  const out = path.join(dir, 'asset-map.json');
  return {
    dir,
    out,
    run: (args: string[]) => {
      const command = [
        'node',
        '--experimental-strip-types',
        TOOL,
        '--root',
        dir,
        '--out',
        out,
        ...args,
      ];
      try {
        const output = execFileSync(command[0]!, command.slice(1), {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        return { status: 0, output };
      } catch (error) {
        const failure = error as { status?: number; stdout?: string; stderr?: string };
        return {
          status: failure.status ?? 1,
          output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
        };
      }
    },
  };
}

/** ⭐ The gaps of a run, read from the json that the tool wrote. */
function gapsOf(fixture: Fixture): { kind: string; subject: string; detail: string }[] {
  const map = JSON.parse(fs.readFileSync(fixture.out, 'utf8')) as {
    gaps: { kind: string; subject: string; detail: string }[];
  };
  return map.gaps;
}

test('THE ASSET MAP FINDS THE GAPS (and refuses a broken project)', async (t) => {
  await t.test('⭐ the positive: a clean project passes (the tool does not block the work)', () => {
    // ⭐ Every route has a test, every table has a test, every file of
    //   the disk is listed in `npm test` and every listed file exists.
    const fixture = buildFixture({
      covered: `import test from 'node:test';
test('the things', () => {
  const response = await fetch('http://127.0.0.1:8787/api/things');
  assert.ok(response.ok);
  const one = await fetch('http://127.0.0.1:8787/api/things/t_1');
  assert.ok(one.ok);
  const health = await fetch('http://127.0.0.1:8787/api/health');
  assert.ok(health.ok);
  const things = await pool.query('select id from things');
  assert.ok(things);
});
`,
      npmTest: ['tests/covered.test.ts'],
      groups: { unit: ['tests/covered.test.ts'], integration: [], security: [], recovery: [] },
    });
    try {
      const result = fixture.run([]);
      assert.equal(result.status, 0, `the tool refused a clean project: ${result.output}`);
      assert.match(result.output, /ASSET MAP OK/);
      assert.deepEqual(gapsOf(fixture), []);
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐ (١) a route with NO test is refused', () => {
    // ⭐ The fixture uses `/api/things` and `/api/health` ⇒ ⭐ but
    //   never `/api/things/{ref}` ⇒ ⭐ so that route has no test.
    const fixture = buildFixture();
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 0, 'the tool accepted a route with no test');
      const gaps = gapsOf(fixture);
      const route = gaps.find((gap) => gap.kind === 'route_without_test');
      assert.ok(route, `the route gap was not found: ${JSON.stringify(gaps)}`);
      assert.match(route.subject, /\/api\/things\/:param/);
      assert.ok(route.detail.length > 0, 'the gap carries no detail');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐ (٢) a table with NO test is refused', () => {
    // ⭐ The test of the fixture does NOT name the table `things`
    //   ⇒ ⭐ so the table of the request path has no test.
    const fixture = buildFixture({
      covered: `import test from 'node:test';
test('the list of the records', () => {
  const response = await fetch('http://127.0.0.1:8787/api/things');
  assert.ok(response.ok);
});
`,
    });
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 0, 'the tool accepted a table with no test');
      const gaps = gapsOf(fixture);
      const table = gaps.find((gap) => gap.kind === 'table_without_test');
      assert.ok(table, `the table gap was not found: ${JSON.stringify(gaps)}`);
      assert.equal(table.subject, 'things');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐ (٣) a test file on the disk that is NOT in `npm test` is refused', () => {
    // ⭐⭐⭐ THE TRAP OF M-81: the file was written and it never runs
    //   ⇒ ⭐⭐ its success can never be published.
    const fixture = buildFixture({
      orphan: `import test from 'node:test';
test('a test that nobody runs', () => {});
`,
    });
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 0, 'the tool accepted a test file that never runs');
      const gaps = gapsOf(fixture);
      const orphan = gaps.find((gap) => gap.kind === 'test_file_not_listed');
      assert.ok(orphan, `the orphan gap was not found: ${JSON.stringify(gaps)}`);
      assert.equal(orphan.subject, 'tests/orphan.test.ts');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐ (٤) a test file listed in `npm test` that does NOT exist is refused', () => {
    // ⭐⭐⭐ `tests/ghost.test.ts` is listed and never written ⇒ ⭐⭐
    //   the command of the owner fails on a file that is not there.
    const fixture = buildFixture();
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 0, 'the tool accepted a listed file that does not exist');
      const gaps = gapsOf(fixture);
      const ghost = gaps.find((gap) => gap.kind === 'test_file_listed_but_missing');
      assert.ok(ghost, `the ghost gap was not found: ${JSON.stringify(gaps)}`);
      assert.equal(ghost.subject, 'tests/ghost.test.ts');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐⭐ (٥) an ALIAS of a tested route is NOT a gap', () => {
    // ⭐⭐⭐ THE FALSE ALARM THAT WAS IN THE MAP SINCE THE WAVE THREE:
    //   ⭐ the probe of the readiness answers to '/ready' AND to
    //   ⭐ '/api/ready' ⇒ ⇒ ⇒ and the map reported the second one as a
    //   ⭐ route with no test ⇒ ⇒ ⇒ while the handler '#ready' was
    //   ⭐ covered by three test files ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the map cried
    //   ⭐⭐⭐ and the clean project was refused.
    // ⭐⭐⭐ THIS TEST FAILS ON THE OLD CODE ⇒ ⇒ ⇒ and it passes now.
    const fixture = buildFixture({
      healthAlias: true,
      covered: `import test from 'node:test';
test('the probe and the things', () => {
  const health = await fetch('http://127.0.0.1:8787/health');
  assert.ok(health.ok);
  const things = await fetch('http://127.0.0.1:8787/api/things');
  assert.ok(things.ok);
  const one = await fetch('http://127.0.0.1:8787/api/things/t_1');
  assert.ok(one.ok);
  const rows = await pool.query('select id from things');
  assert.ok(rows);
});
`,
      npmTest: ['tests/covered.test.ts'],
      groups: { unit: ['tests/covered.test.ts'], integration: [], security: [], recovery: [] },
    });
    try {
      const result = fixture.run([]);
      assert.equal(
        result.status,
        0,
        `the tool refused a project whose alias is covered: ${result.output}`,
      );
      assert.deepEqual(gapsOf(fixture), []);
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐⭐ (٦) the alias does NOT hide a route that has no test at all', () => {
    // ⭐⭐⭐ THE TEETH STAY: if NO test reaches the alias ⇒ ⇒ ⇒ then the
    //   map must still report it ⇒ ⇒ ⇒ (the rule is not a blanket).
    const fixture = buildFixture({
      healthAlias: true,
      covered: `import test from 'node:test';
test('the things only', () => {
  const things = await fetch('http://127.0.0.1:8787/api/things');
  assert.ok(things.ok);
  const rows = await pool.query('select id from things');
  assert.ok(rows);
});
`,
      npmTest: ['tests/covered.test.ts'],
      groups: { unit: ['tests/covered.test.ts'], integration: [], security: [], recovery: [] },
    });
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 0, 'the tool accepted a route that no test reaches');
      const route = gapsOf(fixture).find(
        (gap) => gap.kind === 'route_without_test' && gap.subject.includes('/api/health'),
      );
      assert.ok(route, `the gap of the alias was not found: ${JSON.stringify(gapsOf(fixture))}`);
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐⭐ (۷) the map carries NO path of the machine', () => {
    // ⭐⭐⭐ THE HIDDEN GUARD: the old code wrote the absolute path of
    //   the tree that it read ⇒ ⇒ ⇒ and the map travels inside a PUBLIC
    //   repository ⇒ ⇒ ⇒ so the path of the environment travelled
    //   with it ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the root is written as `.`
    //   ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the machine never shows up in the
    //   published file ⇒ ⇒ ⇒.
    // ⭐⭐⭐ THIS TEST FAILS ON THE OLD CODE ⇒ ⇒ ⇒ and it passes now.
    const fixture = buildFixture();
    try {
      const result = fixture.run([]);
      assert.notEqual(result.status, 2, `the tool could not read the tree: ${result.output}`);
      const text = fs.readFileSync(fixture.out, 'utf8');
      const map = JSON.parse(text) as { root: string; commit: string | null };
      assert.equal(map.root, '.', 'the map carries the root of the machine');
      assert.ok(!path.isAbsolute(map.root), `the root of the map is absolute: ${map.root}`);
      assert.ok(
        !text.includes(fixture.dir),
        `the map carries the path of the tree that was read: ${fixture.dir}`,
      );
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐⭐ (۸) the commit of a worktree is read', () => {
    // ⭐⭐⭐ A WORKTREE: the `.git` is a FILE that points at the git
    //   directory ⇒ ⇒ ⇒ and the branch of the worktree lives in the
    //   common directory ⇒ ⇒ ⇒ so the commit is read from the two of
    //   them ⇒ ⇒ ⇒ (before this it was `null` in every worktree).
    // ⭐⭐⭐ THIS TEST FAILS ON THE OLD CODE ⇒ ⇒ ⇒ and it passes now.
    const fixture = buildFixture();
    const sha = '0123456789abcdef0123456789abcdef01234567';
    const gitDir = `${fixture.dir}-git`;
    try {
      fs.writeFileSync(
        path.join(fixture.dir, '.git'),
        `gitdir: ../${path.basename(gitDir)}\n`,
        'utf8',
      );
      fs.mkdirSync(path.join(gitDir, 'common', 'refs', 'heads'), { recursive: true });
      fs.writeFileSync(path.join(gitDir, 'HEAD'), 'ref: refs/heads/w15-i\n', 'utf8');
      fs.writeFileSync(path.join(gitDir, 'commondir'), 'common\n', 'utf8');
      fs.writeFileSync(path.join(gitDir, 'common', 'refs', 'heads', 'w15-i'), `${sha}\n`, 'utf8');
      const result = fixture.run([]);
      assert.notEqual(result.status, 2, `the tool could not read the tree: ${result.output}`);
      const map = JSON.parse(fs.readFileSync(fixture.out, 'utf8')) as { commit: string | null };
      assert.equal(map.commit, sha, 'the commit of the worktree was not read');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
      fs.rmSync(gitDir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the map is written even when a gap is found', () => {
    const fixture = buildFixture();
    try {
      fixture.run([]);
      assert.ok(fs.existsSync(fixture.out), 'the map was not written');
      const map = JSON.parse(fs.readFileSync(fixture.out, 'utf8')) as {
        schema: string;
        routes: { method: string; path: string; tables: string[]; tests: unknown[] }[];
        tables: { name: string; columns: { name: string }[] }[];
        test_files: { path: string; group: string | null }[];
      };
      assert.equal(map.schema, 'wasl.asset-map/2');
      // ⭐ The routes of the fixture are read from the code.
      const paths = map.routes.map((route) => `${route.method} ${route.path}`);
      assert.ok(paths.includes('GET /api/things'), `the routes are wrong: ${paths.join(', ')}`);
      assert.ok(
        paths.includes('GET /api/things/:param'),
        `the dynamic route is wrong: ${paths.join(', ')}`,
      );
      // ⭐ The table of the fixture is read from the migration.
      const table = map.tables.find((candidate) => candidate.name === 'things');
      assert.ok(table, 'the table of the migration was not found');
      assert.deepEqual(
        table.columns.map((column) => column.name),
        ['id', 'tenant_id', 'name'],
      );
      // ⭐ The group of the test file is read from package.json.
      const covered = map.test_files.find((file) => file.path === 'tests/covered.test.ts');
      assert.ok(covered, 'the test file of the fixture was not found');
      assert.equal(covered.group, 'unit');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the tenant scoping of a route is read from the code', () => {
    const fixture = buildFixture();
    try {
      fixture.run([]);
      const map = JSON.parse(fs.readFileSync(fixture.out, 'utf8')) as {
        routes: {
          method: string;
          path: string;
          tenant_scoping: { mode: string; session_required: boolean };
        }[];
      };
      const list = map.routes.find((route) => route.path === '/api/things');
      assert.ok(list, 'the route of the fixture was not found');
      // ⭐ The route is AFTER the session is resolved ⇒ ⭐ it asks for
      //   a session ⇒ ⭐ and the tenant is the one of the session.
      assert.equal(list.tenant_scoping.mode, 'session');
      assert.equal(list.tenant_scoping.session_required, true);
      const health = map.routes.find((route) => route.path === '/api/health');
      assert.ok(health, 'the probe of the fixture was not found');
      assert.equal(health.tenant_scoping.mode, 'public');
    } finally {
      fs.rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the tool refuses a root that carries no package.json', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-asset-map-empty-'));
    try {
      const result = (() => {
        try {
          const output = execFileSync(
            'node',
            ['--experimental-strip-types', TOOL, '--root', empty, '--out', path.join(empty, 'o.json')],
            { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
          );
          return { status: 0, output };
        } catch (error) {
          const failure = error as { status?: number; stdout?: string; stderr?: string };
          return {
            status: failure.status ?? 1,
            output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
          };
        }
      })();
      assert.notEqual(result.status, 0, 'the tool accepted a root that carries no package.json');
      assert.equal(result.status, 2);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the real project is mapped without a database and without a network', () => {
    // ⭐⭐ The tool is run against the REAL project ⇒ ⭐ and the map
    //   carries the routes, the tables and the tests of the owner.
    //   ⛔ The map is written OUTSIDE the project (the tool never
    //   writes inside the tree it reads).
    if (!fs.existsSync(path.join(ROOT, 'server', 'api', 'server.ts'))) {
      return;
    }
    const out = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-asset-map-real-')),
      'asset-map.json',
    );
    const result = (() => {
      try {
        const output = execFileSync(
          'node',
          ['--experimental-strip-types', TOOL, '--root', ROOT, '--out', out],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
        );
        return { status: 0, output };
      } catch (error) {
        const failure = error as { status?: number; stdout?: string; stderr?: string };
        return {
          status: failure.status ?? 1,
          output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
        };
      }
    })();
    const map = JSON.parse(fs.readFileSync(out, 'utf8')) as {
      routes: unknown[];
      tables: unknown[];
      test_files: unknown[];
      gaps: { kind: string }[];
      commit: string | null;
    };
    assert.ok(map.routes.length > 0, 'the real project carries no route');
    assert.ok(map.tables.length > 0, 'the real project carries no table');
    assert.ok(map.test_files.length > 0, 'the real project carries no test file');
    for (const gap of map.gaps) {
      assert.ok(
        [
          'route_without_test',
          'table_without_test',
          'test_file_not_listed',
          'test_file_listed_but_missing',
        ].includes(gap.kind),
        `the tool reported an unknown gap: ${gap.kind}`,
      );
    }
    // ⭐⭐ The exit code of the real project is NOT asserted here ⇒
    //   ⭐⭐ the real project HAS gaps (that is the finding) ⇒ ⭐⭐ and
    //   ⭐⭐ this test only proves that the tool works on it.
    assert.ok(result.status === 0 || result.status === 1, `the tool failed: ${result.output}`);
    // ⭐⭐ The commit of the tree is read when the tree carries a `.git`
    //   ⇒ ⇒ ⇒ and it was `null` in every worktree before the fix
    //   ⇒ ⇒ ⇒ and a map without a commit cannot be tied to a state
    //   of the code ⇒ ⇒ ⇒.
    if (fs.existsSync(path.join(ROOT, '.git'))) {
      assert.match(map.commit ?? '', /^[0-9a-f]{40}$/, 'the commit of the tree was not read');
    }
  });
});
