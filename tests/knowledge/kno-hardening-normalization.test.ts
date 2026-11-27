// ============================================================
// WASL AI — الموجة الرابعة (W4) · اختبار التقوية ③
// ⭐ التطبيع العربي — «الذين» و«ال» حروف جر.
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① the function words are checked on the form that still carries the
//      article ⇒ ⇒ so «الذين» and «هاتين» are dropped and never become
//      terms of the vocabulary,
//   ② «ال» alone is a function word ⇒ ⇒ so it never becomes a term
//      either,
//   ③ the Persian letters are NOT unified on purpose ⇒ ⇒ so the
//      behaviour is pinned and it never changes quietly.
// ⛔ Local files only · ⛔ no database · ⛔ no network.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ARABIC_STOPWORDS,
  normalizeArabicToken,
  tokenizeArabic,
} from '../../server/knowledge/arabic.ts';

// ------------------------------------------------------------
// ① the function words are checked before the article is removed
// ------------------------------------------------------------
test('«الذين» is a function word and not a term', () => {
  assert.deepEqual(tokenizeArabic('الذين'), []);
  assert.ok(ARABIC_STOPWORDS.has('الذين'), 'the word must be in the list of the function words');
});

test('«هاتين» is a function word and not a term', () => {
  assert.deepEqual(tokenizeArabic('هاتين'), []);
});

test('the word that comes from an article is not a term of the vocabulary', () => {
  assert.deepEqual(tokenizeArabic('الذين'), []);
  assert.deepEqual(tokenizeArabic('الذين يجلسون'), ['يجلس']);
});

// ------------------------------------------------------------
// ② «ال» alone is a function word
// ------------------------------------------------------------
test('«ال» alone is a function word', () => {
  assert.deepEqual(tokenizeArabic('ال'), []);
  assert.ok(ARABIC_STOPWORDS.has('ال'), 'the word must be in the list of the function words');
});

test('the normalisation of the real words did not change', () => {
  assert.equal(normalizeArabicToken('العملاء'), 'عميل');
  assert.equal(normalizeArabicToken('الموظفين'), 'موظف');
  assert.equal(normalizeArabicToken('بالموظف'), 'موظف');
  assert.equal(normalizeArabicToken('مستوي'), normalizeArabicToken('مستوى'));
});

// ------------------------------------------------------------
// ③ the Persian letters are pinned (the decision is the owner's)
// ------------------------------------------------------------
test('the Persian letters stay apart on purpose and the behaviour is pinned', () => {
  assert.equal(normalizeArabicToken('گل'), 'گل');
  assert.notEqual(normalizeArabicToken('گل'), normalizeArabicToken('كل'));
  assert.equal(normalizeArabicToken('چای'), 'چاي');
  assert.equal(normalizeArabicToken('پول'), 'پول');
});

test('the letters that are unified are still unified', () => {
  assert.equal(normalizeArabicToken('ک'), 'ك');
  assert.equal(normalizeArabicToken('ی'), 'ي');
  assert.equal(normalizeArabicToken('ڪ'), 'ك');
});
