// ============================================================
// WASL AI — الموجة الرابعة (W4) · اختبار التقوية ②
// ⭐ `kno-hardening-retrieve` — حراسة الاسترجاع.
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① the limits of the caller are CHECKED ⇒ a number that is not a
//      number never opens the refusal ⇒ and an answered result always
//      carries hits,
//   ② the coverage is measured over the terms of the question that
//      exist in the index ⇒ ⇒ so a longer question does not push the
//      right chunk out ⇒ ⇒ and the answer of the short question and of
//      the long one is the same chunk,
//   ③ the question that is longer than the declared limit is refused
//      with a clear reason.
// ⛔ Local files only · ⛔ no database · ⛔ no network · ⛔ no model of
//    any kind.
// ============================================================

import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { answer } from '../../server/knowledge/answer.ts';
import { buildKnowledgeIndex } from '../../server/knowledge/index.ts';
import { NO_ANSWER_TEXT, retrieve } from '../../server/knowledge/retriever.ts';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KNOWLEDGE = join(REPO, 'knowledge');

const index = buildKnowledgeIndex(KNOWLEDGE);
const QUESTION = 'كيف أُسند محادثة إلى موظف؟';

// ------------------------------------------------------------
// ① the limits of the caller are checked
// ------------------------------------------------------------
test('a topK that is not a number never gives an answered result without hits', () => {
  const result = retrieve(index, QUESTION, { topK: NaN });
  assert.equal(result.status, 'refused');
  assert.equal(result.hits.length, 0);
  assert.ok(result.reason !== '', 'the refusal must say why');
});

test('the answer of a topK that is not a number is the refusal and it carries no source', () => {
  const result = answer(index, QUESTION, { topK: NaN });
  assert.equal(result.status, 'refused');
  assert.equal(result.text, NO_ANSWER_TEXT);
  assert.equal(result.sources.length, 0);
  assert.equal(result.hits.length, 0);
});

test('a minScore that is not a number falls back to the declared value', () => {
  const withDefault = retrieve(index, QUESTION);
  const withBroken = retrieve(index, QUESTION, { minScore: NaN });
  assert.deepEqual(withBroken.hits, withDefault.hits);
});

test('a minCoverage that is not a number falls back to the declared value', () => {
  const withDefault = retrieve(index, QUESTION);
  const withBroken = retrieve(index, QUESTION, { minCoverage: NaN });
  assert.deepEqual(withBroken.hits, withDefault.hits);
});

test('the topK is kept inside its declared range', () => {
  const many = retrieve(index, QUESTION, { topK: 100 });
  assert.ok(many.hits.length <= 10, 'the topK must not pass ten');
  const one = retrieve(index, QUESTION, { topK: 0 });
  assert.ok(one.hits.length >= 1, 'the topK must not be zero');
  const zero = retrieve(index, QUESTION, { topK: 0 });
  assert.equal(zero.hits.length, 1);
});

test('a question with no relation to the folder is refused even when the coverage is zero', () => {
  const result = retrieve(index, 'ما هو ارتفاع برج في طور؟', { minCoverage: 0, minScore: 0 });
  assert.equal(result.status, 'refused');
  assert.equal(result.hits.length, 0);
});

test('no hit carries a chunk without a term of the question', () => {
  const result = retrieve(index, QUESTION, { minScore: 0, minCoverage: 0, topK: 10 });
  for (const hit of result.hits) {
    assert.ok(hit.matchedTerms.length > 0, 'a hit must carry at least one term');
    assert.ok(hit.coverage > 0, 'the coverage of a hit must be more than zero');
  }
});

// ------------------------------------------------------------
// ② the coverage is measured over the terms that exist in the index
// ------------------------------------------------------------
test('the long question gives the same chunk as the short one', () => {
  const short = retrieve(index, 'ما هي مدة الاحتفاظ بالبيانات؟');
  const long = retrieve(index, 'ما هي مدة الاحتفاظ بالبيانات في نظام الفوترة والضريبة؟');
  assert.equal(short.status, 'answered');
  assert.equal(long.status, 'answered');
  assert.equal(long.hits[0]!.chunk.id, short.hits[0]!.chunk.id);
  assert.equal(long.hits[0]!.chunk.source.section, short.hits[0]!.chunk.source.section);
});

test('the unknown words of the question do not change the coverage of the hit', () => {
  const short = retrieve(index, 'ما هي مدة الاحتفاظ بالبيانات؟');
  const long = retrieve(index, 'ما هي مدة الاحتفاظ بالبيانات في الفوترة والضريبة؟');
  assert.equal(long.hits[0]!.coverage, short.hits[0]!.coverage);
  assert.equal(long.hits[0]!.coverage, 1, 'the unknown words must not lower the coverage');
});

test('the coverage is still a share and it is never more than one', () => {
  const result = retrieve(index, QUESTION, { topK: 10 });
  for (const hit of result.hits) {
    assert.ok(hit.coverage > 0 && hit.coverage <= 1, 'the coverage must be a share');
  }
});

// ------------------------------------------------------------
// ③ the question has a declared limit
// ------------------------------------------------------------
test('a question that is longer than the declared limit is refused with a clear reason', () => {
  const long = 'موظف '.repeat(200);
  const result = retrieve(index, long);
  assert.equal(result.status, 'refused');
  assert.match(result.reason, /أطول من السقف/);
  assert.equal(result.hits.length, 0);
});

test('the limit of the question belongs to the caller and it can be raised', () => {
  const long = 'موظف '.repeat(200);
  const result = retrieve(index, long, { maxQuestionChars: 5000 });
  assert.notEqual(result.status, 'refused');
});
