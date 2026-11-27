// ============================================================
// WASL AI — الموجة الرابعة (W4) · اختبار التقوية ①
// ⭐ `kno-hardening-index` — بناء الفهرس.
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① the chunk identifier is UNIQUE (a repeated section title does not
//      make two chunks share one identifier),
//   ② the symbolic link and the file that is not a file NEVER enter the
//      index (the folder is a real boundary),
//   ③ a broken file can be skipped on request ⇒ and the rest of the
//      folder is still indexed ⇒ and the loud refusal is still the
//      default,
//   ④ the declared limits are real ⇒ a file that is too big and a corpus
//      that is too big are refused with a declared code,
//   ⑤ the vocabulary of the index CANNOT be changed ⇒ so the score of a
//      question on the same index never changes,
//   ⑥ the extension is compared without the case ⇒ the hidden files stay
//      out ⇒ and the files of the deeper levels are counted and not lost
//      in silence,
//   ⑦ the index is built ONCE for the same folder ⇒ and it is built
//      again when a file of the folder changes.
// ⛔ Local files only · ⛔ no database · ⛔ no network · ⛔ no external
//    service · ⛔ nothing is written outside the temporary folders of
//    the test.
// ============================================================

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  DEFAULT_KNOWLEDGE_LIMITS,
  KnowledgeIndexError,
  buildKnowledgeIndex,
  clearKnowledgeIndexCache,
  describeIndex,
  listKnowledgeFiles,
} from '../../server/knowledge/index.ts';
import { retrieve } from '../../server/knowledge/retriever.ts';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KNOWLEDGE = join(REPO, 'knowledge');

/** ⭐ A file that the parser accepts. */
const GOOD = '---\ntitle: ملف\ntags: [تجربة]\n---\n\n## قسم\n\nنصّ الفقرة الأولى.\n';
/** ⭐ A file that the parser refuses (no title). */
const BROKEN = '---\ntags: [تجربة]\n---\n\n## قسم\n\nنصّ.\n';

/** ⭐ A folder with files in it ⇒ and it is removed after the test. */
function withFolder(files: Record<string, string>, run: (folder: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), 'wasl-knowledge-hardening-'));
  try {
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(folder, name), content, 'utf8');
    }
    run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------
// ① the identifier of the chunk is unique
// ------------------------------------------------------------
test('two sections with the same title do not share one identifier', () => {
  withFolder(
    {
      'dup.md':
        '---\ntitle: ملف\ntags: [تجربة]\n---\n\n## الفواتير\n\nنصّ الفقرة الأولى.\n\n## الفواتير\n\nنصّ الفقرة الثانية.\n',
    },
    (folder) => {
      const index = buildKnowledgeIndex(folder);
      const ids = index.chunks.map((chunk) => chunk.id);
      assert.equal(ids.length, 2);
      assert.equal(new Set(ids).size, ids.length, 'the identifiers must be unique');
      assert.equal(new Set(index.documents[0]!.chunkIds).size, ids.length);
      const lines = index.chunks.map((chunk) => chunk.source.line);
      assert.notEqual(lines[0], lines[1], 'the two chunks must point at two places');
    },
  );
});

test('two long titles that share their first forty characters do not share one identifier', () => {
  const long = 'عنوان طويل جدا يتجاوز اربعين حرفا لاختبار القص';
  withFolder(
    {
      'long.md':
        `---\ntitle: ملف\ntags: [تجربة]\n---\n\n## ${long} الأول\n\nنصّ.\n\n## ${long} الثاني\n\nنصّ.\n`,
    },
    (folder) => {
      const index = buildKnowledgeIndex(folder);
      const ids = index.chunks.map((chunk) => chunk.id);
      assert.equal(new Set(ids).size, ids.length, 'the identifiers must be unique');
    },
  );
});

// ------------------------------------------------------------
// ② the symbolic link never enters the index
// ------------------------------------------------------------
test('a symbolic link to a file outside the folder never enters the index', () => {
  const outside = mkdtempSync(join(tmpdir(), 'wasl-knowledge-outside-'));
  try {
    const outsideFile = join(outside, 'secret.md');
    writeFileSync(
      outsideFile,
      '---\ntitle: سرّ\ntags: [تجربة]\n---\n\n## سرّي\n\nمحتوى لا يجوز أن يُفهرس.\n',
      'utf8',
    );
    withFolder({ 'good.md': GOOD }, (folder) => {
      symlinkSync(outsideFile, join(folder, 'linked.md'));
      const index = buildKnowledgeIndex(folder);
      const text = index.chunks.map((chunk) => chunk.text).join('\n');
      assert.ok(!text.includes('محتوى لا يجوز'), 'the content of the link must not be in the index');
      assert.ok(
        index.chunks.every((chunk) => chunk.source.file !== 'linked.md'),
        'the link must not be a source of any chunk',
      );
      const codes = index.problems.map((problem) => problem.code);
      assert.ok(codes.includes('symlink-not-allowed'), 'the link must be reported');
    });
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});

test('a directory whose name ends with .md is skipped and it does not sink the index', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    mkdirSync(join(folder, 'dir.md'), { recursive: true });
    const index = buildKnowledgeIndex(folder);
    assert.equal(index.documentCount, 1, 'the folder must still be indexed');
    assert.equal(index.documents[0]!.file, 'good.md');
    assert.ok(
      index.problems.some((problem) => problem.code === 'file-not-a-file'),
      'the directory must be reported',
    );
  });
});

// ------------------------------------------------------------
// ③ a broken file is skipped on request and the loud refusal is the default
// ------------------------------------------------------------
test('a broken file is refused loudly by default and every problem is listed', () => {
  withFolder({ 'good.md': GOOD, 'broken.md': BROKEN }, (folder) => {
    assert.throws(
      () => buildKnowledgeIndex(folder),
      (error: unknown) => {
        assert.ok(error instanceof KnowledgeIndexError);
        assert.equal(error.problems.length, 1);
        assert.equal(error.problems[0]!.code, 'title-missing');
        return true;
      },
    );
  });
});

test('the broken file is skipped when the caller asks for it and it is reported', () => {
  withFolder({ 'good.md': GOOD, 'broken.md': BROKEN }, (folder) => {
    const index = buildKnowledgeIndex(folder, { skipBrokenFiles: true });
    assert.equal(index.documentCount, 1);
    assert.equal(index.documents[0]!.file, 'good.md');
    assert.ok(index.chunkCount > 0, 'the good file must still be indexed');
    assert.ok(
      index.problems.some((problem) => problem.code === 'title-missing'),
      'the broken file must be reported in the problems of the index',
    );
  });
});

// ------------------------------------------------------------
// ④ the declared limits are real
// ------------------------------------------------------------
test('a file that is bigger than the declared limit is refused with its code', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    assert.throws(
      () => buildKnowledgeIndex(folder, { limits: { maxFileBytes: 10 } }),
      (error: unknown) => {
        assert.ok(error instanceof KnowledgeIndexError);
        assert.equal(error.problems[0]!.code, 'file-too-large');
        return true;
      },
    );
  });
});

test('a corpus that has more files than the declared limit is refused with its code', () => {
  withFolder({ 'one.md': GOOD, 'two.md': GOOD }, (folder) => {
    assert.throws(
      () => buildKnowledgeIndex(folder, { limits: { maxFiles: 1 } }),
      (error: unknown) => {
        assert.ok(error instanceof KnowledgeIndexError);
        assert.equal(error.problems[0]!.code, 'corpus-too-large');
        return true;
      },
    );
  });
});

test('a chunk that is bigger than the declared limit is refused with its code', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    assert.throws(
      () => buildKnowledgeIndex(folder, { limits: { maxChunkChars: 5 } }),
      (error: unknown) => {
        assert.ok(error instanceof KnowledgeIndexError);
        assert.equal(error.problems[0]!.code, 'chunk-too-large');
        return true;
      },
    );
  });
});

test('the declared limits are all positive and they are the ones of the module', () => {
  for (const value of Object.values(DEFAULT_KNOWLEDGE_LIMITS)) {
    assert.ok(Number.isFinite(value) && value > 0, 'every limit must be a positive number');
  }
});

// ------------------------------------------------------------
// ⑤ the vocabulary cannot be changed
// ------------------------------------------------------------
test('the vocabulary of the index cannot be changed and the score never moves', () => {
  const index = buildKnowledgeIndex(KNOWLEDGE);
  const question = 'كيف أُسند محادثة إلى موظف؟';
  const before = retrieve(index, question).hits[0]!.score;

  const vocabulary = index.vocabulary as unknown as { set?: unknown };
  assert.equal(typeof vocabulary.set, 'undefined', 'the vocabulary must not have a setter');

  const after = retrieve(index, question).hits[0]!.score;
  assert.equal(after, before, 'the score must not change');
  assert.ok(index.vocabulary.size > 0, 'the vocabulary must still be readable');
  assert.equal(typeof index.vocabulary.get('موظف'), 'number');
});

// ------------------------------------------------------------
// ⑥ the listing rules
// ------------------------------------------------------------
test('the extension is compared without the case and the hidden files stay out', () => {
  withFolder({ 'good.md': GOOD, 'UPPER.MD': GOOD }, (folder) => {
    const files = listKnowledgeFiles(folder);
    assert.ok(files.includes('UPPER.MD'), 'the file with the upper extension must be indexed');
    writeFileSync(join(folder, '.hidden.md'), GOOD, 'utf8');
    const withHidden = listKnowledgeFiles(folder);
    assert.ok(!withHidden.includes('.hidden.md'), 'the hidden file must not be indexed');
  });
});

test('the files of the deeper levels are counted and they are not in the index', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    const nested = join(folder, 'nested');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'inner.md'), GOOD, 'utf8');
    const index = buildKnowledgeIndex(folder);
    assert.equal(index.nestedFileCount, 1, 'the nested file must be counted');
    assert.ok(
      index.chunks.every((chunk) => chunk.source.file === 'good.md'),
      'the nested file must not be in the index',
    );
    assert.equal(describeIndex(index).nestedFiles, 1);
  });
});

// ------------------------------------------------------------
// ⑦ the index is built once and it is built again when a file changes
// ------------------------------------------------------------
test('the same folder is built once and it is built again when a file changes', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    const first = buildKnowledgeIndex(folder);
    const second = buildKnowledgeIndex(folder);
    assert.equal(second, first, 'the second build must reuse the index of the folder');

    writeFileSync(
      join(folder, 'good.md'),
      '---\ntitle: ملف\ntags: [تجربة]\n---\n\n## قسم جديد\n\nنصّ مختلف تمامًا.\n',
      'utf8',
    );
    const third = buildKnowledgeIndex(folder);
    assert.notEqual(third, first, 'a changed file must rebuild the index');
    assert.equal(third.chunks[0]!.source.section, 'قسم جديد');
    assert.equal(third.chunks[0]!.text, 'نصّ مختلف تمامًا.');
  });
});

test('the cache of the index can be thrown away', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    const first = buildKnowledgeIndex(folder);
    clearKnowledgeIndexCache(folder);
    const second = buildKnowledgeIndex(folder);
    assert.notEqual(second, first, 'the index must be built again');
    assert.deepEqual(
      second.chunks.map((chunk) => chunk.id),
      first.chunks.map((chunk) => chunk.id),
      'the index must be the same index',
    );
  });
});

// ------------------------------------------------------------
// the boundary of the folder (the root that the caller allows)
// ------------------------------------------------------------
test('a folder outside the root that the caller allows is refused', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    assert.throws(
      () => buildKnowledgeIndex(folder, { root: join(folder, 'another') }),
      (error: unknown) => {
        assert.ok(error instanceof KnowledgeIndexError);
        assert.equal(error.problems[0]!.code, 'root-not-allowed');
        return true;
      },
    );
  });
});

test('a folder inside the root that the caller allows is accepted', () => {
  withFolder({ 'good.md': GOOD }, (folder) => {
    const index = buildKnowledgeIndex(folder, { root: folder });
    assert.equal(index.documentCount, 1);
  });
});
