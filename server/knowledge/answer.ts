// ============================================================
// WASL AI — الموجة الثالثة (W3) · وحدة المعرفة
// ------------------------------------------------------------
// ⭐⭐⭐ الإجابة — **مقتبسة ومصدرها معلن**.
// ------------------------------------------------------------
// ⭐⭐⭐ THE RULE OF THIS FILE
//   ⭐ the text of the answer is the text of the chunks **verbatim** ⇒
//   ⇒ nothing is written here that the index does not carry ⇒ ⇒ and
//   every chunk that appears in the answer brings its source ⇒ ⇒ so
//   an answer without a source cannot be built.
// ⭐⭐⭐ THE REFUSAL
//   when the retrieval refuses ⇒ the answer is «لا إجابة في الفهرس» ⇒
//   ⇒ and it carries no source ⇒ ⇒ because there is no text to cite.
// ⭐ W4-7 · تقوية الوحدة ⇒ وسم الاقتباس · النسخة المختصرة من المطابقات
//   · تاريخ الفهرس · سقف الإجابة · استشهاد العرض.
// ⛔ It does not import from `src/core/`.
// ============================================================

import { NO_ANSWER_TEXT, retrieve, type RetrievalOptions } from './retriever.ts';
import {
  DEFAULT_KNOWLEDGE_LIMITS,
  type KnowledgeAnswer,
  type KnowledgeIndex,
  type KnowledgeMatch,
  type KnowledgeSource,
  type RetrievalHit,
} from './types.ts';

/**
 * ⭐⭐⭐ **the readable form of a source** ⇒ the file · the section ·
 * the line ⇒ ⇒ so the person can open the file and read the line.
 */
export function formatSource(source: KnowledgeSource): string {
  return `${source.file} · «${source.section}» · سطر ${source.line}`;
}

/**
 * ⭐⭐⭐ W4-7 · **the readable form of a source for the customer** ⇒
 * the name of the document and its section ⇒ ⇒ and the internal file
 * name and the line stay behind ⇒ ⇒ so the answer does not carry the
 * inside of the disk.
 * ⭐⭐ WHICH ONE IS SHOWN IS THE OWNER'S DECISION ⇒ ⇒ this function
 * exists so the choice is one line and not a change in the module.
 */
export function formatSourcePublic(source: KnowledgeSource): string {
  return `«${source.title}» · ${source.section}`;
}

/** ⭐⭐⭐ the newest moment of the files of the index ⇒ the version of
 * the knowledge behind the answer. */
function newestModifiedAt(index: KnowledgeIndex): string {
  let newest = '';
  for (const document of index.documents) {
    if (document.modifiedAt === '') continue;
    if (document.modifiedAt > newest) newest = document.modifiedAt;
  }
  return newest;
}

/** ⭐⭐⭐ the compact form of the hits ⇒ without the text of the chunks. */
function compactMatches(hits: readonly RetrievalHit[]): KnowledgeMatch[] {
  return hits.map((hit) => ({
    chunkId: hit.chunk.id,
    score: hit.score,
    coverage: hit.coverage,
    matchedTerms: hit.matchedTerms,
  }));
}

/**
 * ⭐⭐⭐ **the answer** ⇒ the quoted chunks and their sources ⇒ ⇒ or
 * the refusal ⇒ ⇒ and it never writes a sentence of its own.
 */
export function answer(
  index: KnowledgeIndex,
  question: string,
  options: RetrievalOptions = {},
): KnowledgeAnswer {
  const result = retrieve(index, question, options);
  const indexUpdatedAt = newestModifiedAt(index);

  if (result.status === 'refused') {
    return {
      status: 'refused',
      text: NO_ANSWER_TEXT,
      sources: [],
      hits: [],
      matches: [],
      quoted: false,
      indexUpdatedAt,
      reason: result.reason,
      queryTerms: result.queryTerms,
      matchedTerms: result.matchedTerms,
    };
  }

  const sources: KnowledgeSource[] = [];
  const parts: string[] = [];
  for (const hit of result.hits) {
    sources.push(hit.chunk.source);
    parts.push(`${hit.chunk.text}\n[المصدر: ${formatSource(hit.chunk.source)}]`);
  }

  const text = parts.join('\n\n');

  // ⭐⭐ W4-7 · the answer does not pass the declared limit ⇒ ⇒ and it
  // is REFUSED and not cut ⇒ because a cut quote is not a quote.
  const maxAnswerChars =
    typeof options.maxAnswerChars === 'number' &&
    Number.isFinite(options.maxAnswerChars) &&
    options.maxAnswerChars > 0
      ? Math.floor(options.maxAnswerChars)
      : DEFAULT_KNOWLEDGE_LIMITS.maxAnswerChars;
  if (text.length > maxAnswerChars) {
    return {
      status: 'refused',
      text: NO_ANSWER_TEXT,
      sources: [],
      hits: [],
      matches: [],
      quoted: false,
      indexUpdatedAt,
      reason: `الإجابة أطول من السقف المسموح (${maxAnswerChars} حرف)`,
      queryTerms: result.queryTerms,
      matchedTerms: result.matchedTerms,
    };
  }

  return {
    status: 'answered',
    text,
    sources,
    hits: result.hits,
    matches: compactMatches(result.hits),
    // ⭐⭐ W4-7 · the text is a quote of the files ⇒ ⇒ and it is
    // declared as a quote ⇒ ⇒ so nobody reads it as an instruction.
    quoted: true,
    indexUpdatedAt,
    reason: '',
    queryTerms: result.queryTerms,
    matchedTerms: result.matchedTerms,
  };
}
