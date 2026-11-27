// ============================================================
// WASL AI — W4-6 — the invariants of the test suite itself
// ------------------------------------------------------------
// ⭐⭐ WHY THIS FILE EXISTS
//   The suite has grown to ninety-four files and the four groups of
//   `package.json` are the ONLY thing that decides what really runs.
//   ⭐⭐ A file that is written and never listed is a SILENT SUCCESS
//   (the trap of M-81) and a file that is listed and never written is
//   a COMMAND THAT CRASHES ⇒ ⇒ ⇒ and a file that is listed TWICE is
//   a file that runs twice ⇒ ⇒ ⇒ and a tool that a test calls and
//   that does not exist is a test that fails for the wrong reason.
//
// ⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL)
//   ① ⭐⭐⭐ EVERY test file on the disk is REGISTERED: a file of
//      `tests/` that `npm test` does not name never runs.
//   ② ⭐⭐⭐ NO test file is REGISTERED TWICE: not inside `npm test`,
//      not inside a group, and not inside two groups.
//   ③ ⭐⭐⭐ EVERY tool a test uses EXISTS on the disk.
//   ④ ⭐⭐⭐ `npm test` NAMES NO FILE THAT IS MISSING.
//   ⑤ ⭐⭐⭐ THE FOUR GROUPS PARTITION `npm test` exactly.
//   ⑥ ⭐⭐ THE NAMESPACE DETECTOR WORKS: two files that take the same
//      namespace share the same rows of the database ⇒ ⇒ ⇒ and the
//      detector finds the collision (the fixture proves it) ⇒ ⇒ ⇒ and
//      the report names the collision that the audit found.
//   ⑦ ⭐⭐⭐ THE FOLDER OF THE TOOLS IS THE ONE OF THE ROOT: a folder
//      that is named `tools` and that lives INSIDE another folder is
//      NOT the folder of the tools ⇒ ⇒ ⇒ and the detector proves both
//      directions (the fixture of ⑦ proves it).
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ The whole file reads files ⇒ ⇒ ⇒ it can run while the
//   ⭐ database is busy with the official measurement.
//
// ⭐⭐ THE ROOT OF THE TREE
//   The root is the directory that holds `package.json` and `tests/`.
//   ⭐⭐ It is found by walking UP from this file ⇒ ⇒ ⇒ so the file
//   ⭐⭐ works wherever it is checked out.
//   ⭐⭐ The variable `WASL_TEST_REPO_ROOT` overrides the walk ⇒ ⇒ ⇒
//   ⭐⭐ so the file can be exercised against a COPY of the tree
//   ⭐⭐ (that is how the fixture of ⑥ proves the detector).
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const GROUPS = ['unit', 'integration', 'security', 'recovery'] as const;

/** ⭐⭐ The path of this file inside the tree (it is exempt of the scan). */
const DETECTOR_PATH = 'tests/tools/test-suite-invariants.test.ts';

/** ⭐⭐ The root of the tree: the directory that holds `package.json`. */
function findRoot(start: string): string | null {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, 'package.json'))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'package.json')) &&
      fs.existsSync(path.join(current, 'tests')) &&
      fs.existsSync(path.join(current, 'tools'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

const ROOT = findRoot(import.meta.dirname);

// ============================================================
// the readers ⭐⭐ every number is READ, never written by hand
// ============================================================

interface Scripts {
  readonly [name: string]: string;
}

function readScripts(root: string): Scripts {
  const raw = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
  return (JSON.parse(raw) as { scripts?: Scripts }).scripts ?? {};
}

/** ⭐⭐ The test files of a command, in the order of the command. */
function filesOf(command: string): string[] {
  return command.split(/\s+/).filter((token) => token.endsWith('.test.ts'));
}

/** ⭐⭐ Every test file of the disk, sorted, with forward slashes. */
function testFilesOnDisk(root: string): string[] {
  const found: string[] = [];
  const walk = (directory: string): void => {
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.test.ts')) {
        found.push(path.relative(root, full).split(path.sep).join('/'));
      }
    }
  };
  walk(path.join(root, 'tests'));
  return found.sort();
}

// ============================================================
// the tools a test uses ⭐⭐ three shapes, all of them precise
// ============================================================

/** ⭐⭐ A static import of the form `import { x } from '...'`. */
const STATIC_IMPORT = /^\s*(?:import|export)\b[^\n]*?\bfrom\s*['"]([^'"]+)['"]/gm;

/** ⭐⭐ A dynamic import of the form `import('...')`. */
const DYNAMIC_IMPORT = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

/**
* ⭐⭐ A call of the shape `join(<base>, <segment>, …)`.
* ⭐⭐ WHY THE WHOLE CALL: the rule must know WHICH folder the segment
* `tools` belongs to ⇒ ⇒ ⇒ and the folder that comes BEFORE it decides
* the question ⇒ ⇒ ⇒ and `join(root, 'tests', 'tools', 'x.ts')` is the
* folder of the tests ⇒ ⇒ ⇒ and NOT the folder of the tools of the root.
*/
const JOIN_CALL = /\bjoin\(([^()]*)\)/g;

/** ⭐⭐ A plain string that STARTS with `tools/`. */
const TOOLS_STRING = /['"](tools\/[^'"]+)['"]/g;

/**
* ⭐⭐ Splits the arguments of a call into their parts.
* ⭐⭐ A quoted string KEEPS its quotes ⇒ ⇒ ⇒ and the caller sees the
* shape of every part ⇒ ⇒ ⇒ and a part that is not a string is not a
* path segment.
*/
function splitArguments(list: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote = '';
  for (const character of list) {
    if (quote) {
      current += character;
      if (character === quote) quote = '';
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      current += character;
      continue;
    }
    if (character === ',') {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

/** ⭐⭐ The value of a part (null when the part is not a quoted string). */
function quotedValue(part: string): string | null {
  const first = part[0];
  if (first !== "'" && first !== '"') return null;
  if (part.length < 2 || part[part.length - 1] !== first) return null;
  return part.slice(1, -1);
}

const TOOL_EXTENSIONS = ['.ts', '.py', '.mjs', '.js'];

/** ⭐⭐ Is this name a file of the `tools/` directory? */
function isToolName(name: string): boolean {
  return TOOL_EXTENSIONS.some((extension) => name.endsWith(extension));
}

/**
* ⭐⭐ The CODE of a file: the comments are removed and the content of
* ⭐⭐ the templates is blanked.
* ⭐⭐ WHY: a comment that shows an example of a path is NOT a
* ⭐⭐ reference ⇒ ⇒ ⇒ and a fixture that is written inside a template
* ⭐⭐ is NOT a file of the tree ⇒ ⇒ ⇒.
*/
function codeOnly(text: string): string {
  let out = '';
  let index = 0;
  let quote: string | null = null;
  while (index < text.length) {
    const character = text[index]!;
    if (quote === '`') {
      // ⭐⭐ a template: its content is blanked ⇒ ⭐⭐ the fixtures are
      // ⭐⭐ not mistaken for the code of the tree.
      if (character === '\\') {
        out += '  ';
        index += 2;
        continue;
      }
      if (character === '`') {
        out += character;
        quote = null;
        index += 1;
        continue;
      }
      out += character === '\n' ? '\n' : ' ';
      index += 1;
      continue;
    }
    if (quote) {
      out += character;
      if (character === '\\') {
        out += text[index + 1] ?? '';
        index += 2;
        continue;
      }
      if (character === quote) quote = null;
      index += 1;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      out += character;
      index += 1;
      continue;
    }
    if (character === '/' && text[index + 1] === '/') {
      while (index < text.length && text[index] !== '\n') index += 1;
      continue;
    }
    if (character === '/' && text[index + 1] === '*') {
      index += 2;
      while (index < text.length && !(text[index] === '*' && text[index + 1] === '/')) {
        if (text[index] === '\n') out += '\n';
        index += 1;
      }
      index += 2;
      continue;
    }
    out += character;
    index += 1;
  }
  return out;
}

/**
* ⭐⭐ The tools that a test file uses.
* ⭐⭐ An import that RESOLVES inside `<root>/tools/` is a tool.
* ⭐⭐ A join of the shape `join(ROOT, 'tools', 'x.ts')` is a tool.
* ⭐⭐ A string that STARTS with `tools/` is a tool.
* ⭐⭐ The tail of `tests/tools/...` is NOT a tool ⇒ ⇒ ⇒ the fixtures
* ⭐⭐ of the tests are not mistaken for the tools of the project.
*/
function toolsUsedBy(root: string, file: string): string[] {
  const full = path.join(root, file);
  const text = codeOnly(fs.readFileSync(full, 'utf8'));
  const used = new Set<string>();

  for (const match of text.matchAll(STATIC_IMPORT)) {
    const specifier = match[1] ?? '';
    if (!specifier.startsWith('.')) continue;
    const resolved = path.resolve(path.dirname(full), specifier);
    const relative = path.relative(root, resolved).split(path.sep).join('/');
    if (relative.startsWith('tools/') && isToolName(relative)) {
      used.add(relative);
    }
  }

  for (const match of text.matchAll(DYNAMIC_IMPORT)) {
    const specifier = match[1] ?? '';
    if (!specifier.startsWith('.')) continue;
    const resolved = path.resolve(path.dirname(full), specifier);
    const relative = path.relative(root, resolved).split(path.sep).join('/');
    if (relative.startsWith('tools/') && isToolName(relative)) {
      used.add(relative);
    }
  }

  // ⭐⭐ THE FOLDER OF THE TOOLS MUST BE THE ONE OF THE ROOT.
  // ⭐⭐ THE SEGMENT THAT COMES BEFORE `tools` DECIDES:
  //   `join(root, 'tools', 'x.ts')`         ⇒ `tools` is the FIRST segment ⇒ it is the root.
  //   `join(here, '..', '..', 'tools', 'x')` ⇒ `..` goes UP ⇒ it can be the root.
  //   `join(root, 'tests', 'tools', 'x.ts')` ⇒ a folder comes before ⇒ it is NOT the root.
  for (const match of text.matchAll(JOIN_CALL)) {
    const parts = splitArguments(match[1] ?? '');
    for (let index = 0; index < parts.length; index += 1) {
      if (quotedValue(parts[index] ?? '') !== 'tools') continue;
      if (index > 1 && quotedValue(parts[index - 1] ?? '') !== '..') continue;
      const name = quotedValue(parts[index + 1] ?? '');
      if (name && isToolName(name)) used.add(`tools/${name}`);
    }
  }

  for (const match of text.matchAll(TOOLS_STRING)) {
    const reference = match[1] ?? '';
    if (isToolName(reference)) used.add(reference);
  }

  return [...used].sort();
}

// ============================================================
// the namespaces ⭐⭐ the rows of the database are keyed by the tenant
// ============================================================

/** ⭐⭐ A declaration of the form `const NS = 'value'`. */
const NS_CONSTANT = /^\s*const\s+NS\s*=\s*['"]([A-Za-z0-9_-]+)['"]/m;

/** ⭐⭐ An option of the form `namespace: 'value'`. */
const NS_OPTION = /namespace\s*:\s*['"]([A-Za-z0-9_-]+)['"]/g;

/** ⭐⭐ The namespace that a test file takes (null when it takes none). */
function namespaceOf(file: string): string | null {
  const text = fs.readFileSync(file, 'utf8');
  const declared = NS_CONSTANT.exec(text);
  if (declared?.[1]) return declared[1];
  for (const match of text.matchAll(NS_OPTION)) {
    if (match[1]) return match[1];
  }
  return null;
}

/**
* ⭐⭐ The namespaces that more than one file takes.
* ⭐⭐ Two files that take the SAME namespace share the SAME rows ⇒ ⇒ ⇒
* ⭐⭐ and the reset of one of them erases the data of the other.
*/
function namespaceCollisions(root: string, files: readonly string[]): Map<string, string[]> {
  const owners = new Map<string, string[]>();
  for (const file of files) {
    const namespace = namespaceOf(path.join(root, file));
    if (!namespace) continue;
    const list = owners.get(namespace) ?? [];
    list.push(file);
    owners.set(namespace, list);
  }
  const collisions = new Map<string, string[]>();
  for (const [namespace, list] of owners) {
    if (list.length > 1) collisions.set(namespace, list.sort());
  }
  return collisions;
}

// ============================================================
// the proof
// ============================================================

test('FOUNDATION 96) the invariants of the test suite (W4-6)', async (t) => {
  await t.test('⭐⭐⭐ ① every test file on the disk is registered in `npm test`', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const scripts = readScripts(root);
    const registered = new Set(filesOf(scripts['test'] ?? ''));
    const onDisk = testFilesOnDisk(root);
    const orphans = onDisk.filter((file) => !registered.has(file));
    assert.deepEqual(
      orphans,
      [],
      `these files are on the disk and never run: ${orphans.join(', ')}`,
    );
    assert.ok(onDisk.length > 0, 'the tree carries no test file');
  });

  await t.test('⭐⭐⭐ ② no test file is registered twice', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const scripts = readScripts(root);

    const count = (files: readonly string[]): Map<string, number> => {
      const seen = new Map<string, number>();
      for (const file of files) seen.set(file, (seen.get(file) ?? 0) + 1);
      return seen;
    };

    const inNpmTest = filesOf(scripts['test'] ?? '');
    const repeated = [...count(inNpmTest).entries()].filter(([, times]) => times > 1);
    assert.deepEqual(
      repeated,
      [],
      `these files are listed twice in \`npm test\`: ${repeated
        .map(([file, times]) => `${file} (${times})`)
        .join(', ')}`,
    );

    const owner = new Map<string, string>();
    const overlaps: string[] = [];
    for (const group of GROUPS) {
      const files = filesOf(scripts[`test:${group}`] ?? '');
      const inGroup = [...count(files).entries()].filter(([, times]) => times > 1);
      assert.deepEqual(
        inGroup,
        [],
        `these files are listed twice in \`test:${group}\`: ${inGroup
          .map(([file, times]) => `${file} (${times})`)
          .join(', ')}`,
      );
      for (const file of files) {
        const first = owner.get(file);
        if (first && first !== group) {
          overlaps.push(`${file} (${first} and ${group})`);
          continue;
        }
        owner.set(file, group);
      }
    }
    assert.deepEqual(
      overlaps,
      [],
      `these files are in two groups at once: ${overlaps.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ③ every tool a test uses exists on the disk', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const missing: string[] = [];
    const distinct = new Set<string>();
    let used = 0;
    for (const file of testFilesOnDisk(root)) {
      // ⭐⭐ THE DETECTOR ITSELF IS EXEMPT: it carries the PATTERNS
      // ⭐⭐ of the tools ⇒ ⇒ ⇒ and a pattern is not a reference.
      if (file === DETECTOR_PATH) continue;
      for (const tool of toolsUsedBy(root, file)) {
        used += 1;
        distinct.add(tool);
        if (!fs.existsSync(path.join(root, tool))) {
          missing.push(`${tool} (used by ${file})`);
        }
      }
    }
    t.diagnostic(
      `the test files that were read: ${testFilesOnDisk(root).length} · the references to the tools of the root: ${used} · the tools themselves: ${distinct.size} · the ones that are missing on the disk: ${missing.length}`,
    );
    assert.deepEqual(
      missing,
      [],
      `these tools are used by a test and are not on the disk: ${missing.join(', ')}`,
    );
    assert.ok(used > 0, 'no tool was found at all ⇒ the detector proves nothing');
  });

  await t.test('⭐⭐⭐ ④ `npm test` names no file that is missing on the disk', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const scripts = readScripts(root);
    const missing = filesOf(scripts['test'] ?? '').filter(
      (file) => !fs.existsSync(path.join(root, file)),
    );
    assert.deepEqual(
      missing,
      [],
      `\`npm test\` names files that are not on the disk: ${missing.join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ⑤ the four groups partition `npm test` exactly', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const scripts = readScripts(root);
    const inNpmTest = new Set(filesOf(scripts['test'] ?? ''));
    const owned = new Set<string>();
    for (const group of GROUPS) {
      const command = scripts[`test:${group}`];
      assert.ok(command, `the script \`test:${group}\` does not exist`);
      for (const file of filesOf(command)) owned.add(file);
    }
    const outside = [...owned].filter((file) => !inNpmTest.has(file));
    assert.deepEqual(
      outside,
      [],
      `these files are in a group and not in \`npm test\`: ${outside.join(', ')}`,
    );
    const ungrouped = [...inNpmTest].filter((file) => !owned.has(file));
    assert.deepEqual(
      ungrouped,
      [],
      `these files are in \`npm test\` and in no group: ${ungrouped.join(', ')}`,
    );
  });

  await t.test('⭐⭐ ⑥ the detector of the namespaces finds a collision', () => {
    const root = ROOT;
    assert.ok(root, 'the root of the tree was not found');
    const scripts = readScripts(root);

    // ⭐⭐ THE POSITIVE: a tree without a collision ⇒ the detector is
    // ⭐⭐ quiet ⇒ the detector does not accuse the healthy tree.
    const healthy = namespaceCollisions(root, [
      'tests/server/foundation-api.test.ts',
      'tests/server/foundation-isolation.test.ts',
    ]);
    assert.equal(
      healthy.size,
      0,
      `the detector accused a healthy tree: ${[...healthy.keys()].join(', ')}`,
    );

    // ⭐⭐ THE NEGATIVE: a synthetic tree where two files take the
    // ⭐⭐ SAME namespace ⇒ the detector must find the collision ⇒ ⇒ ⇒
    // ⭐⭐ and it must name BOTH files.
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w46-ns-'));
    const write = (name: string, namespace: string): void => {
      fs.writeFileSync(
        path.join(scratch, name),
        `const NS = '${namespace}';\nexport const value = NS;\n`,
        'utf8',
      );
    };
    try {
      write('first.test.ts', 'same');
      write('second.test.ts', 'same');
      write('third.test.ts', 'other');
      const collisions = namespaceCollisions(scratch, [
        'first.test.ts',
        'second.test.ts',
        'third.test.ts',
      ]);
      assert.equal(collisions.size, 1, `the detector found ${collisions.size} collisions`);
      const [namespace, owners] = [...collisions.entries()][0]!;
      assert.equal(namespace, 'same');
      assert.deepEqual(owners, ['first.test.ts', 'second.test.ts']);
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }

    // ⭐⭐ THE REAL TREE: the collision that the audit found is
    // ⭐⭐ REPORTED (it is a known open finding of W4-6) ⇒ ⇒ ⇒ and the
    // ⭐⭐ report is printed so the reader sees it in the log.
    const files = testFilesOnDisk(root);
    const real = namespaceCollisions(root, files);
    t.diagnostic(
      `the namespaces that more than one file takes: ${
        real.size === 0
          ? 'none'
          : [...real.entries()]
              .map(([namespace, owners]) => `${namespace} => ${owners.join(' + ')}`)
              .join(' · ')
      }`,
    );
    assert.ok(
      files.length > 0,
      'the tree carries no test file ⇒ the report is meaningless',
    );
    assert.ok(
      typeof scripts['test'] === 'string',
      'the script `test` does not exist ⇒ the tree is not a project',
    );
  });

  await t.test('⭐⭐⭐ ⑦ the detector reads the tools of the ROOT and not the folders that carry the same name', () => {
    // ⭐⭐ THE POSITIVE: the tool of the root is STILL found ⇒ ⇒ ⇒ and
    // ⭐⭐ the rule did not lose its teeth.
    // ⭐⭐ THE NEGATIVE: a folder that is named `tools` and that lives
    // ⭐⭐ INSIDE another folder is NOT the folder of the tools ⇒ ⇒ ⇒ and
    // ⭐⭐ the detector must stay quiet about it.
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w46-tools-'));
    try {
      const probe = path.join(scratch, 'probe.test.ts');
      fs.writeFileSync(
        probe,
        [
          "const direct = path.join(root, 'tools', 'direct.ts');",
          "const above = path.join(here, '..', '..', 'tools', 'above.ts');",
          "const nested = path.join(root, 'tests', 'tools', 'nested.test.ts');",
          '',
        ].join('\n'),
        'utf8',
      );
      const found = toolsUsedBy(scratch, 'probe.test.ts');
      assert.ok(
        found.includes('tools/direct.ts'),
        `the detector lost the tool of the root: ${found.join(', ')}`,
      );
      assert.ok(
        found.includes('tools/above.ts'),
        `the detector lost the tool that is above: ${found.join(', ')}`,
      );
      assert.ok(
        !found.some((item) => item.includes('nested')),
        `the detector called a folder of the tests a tool of the root: ${found.join(', ')}`,
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });
});
