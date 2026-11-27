// ============================================================
// WASL AI — الموجة الثالثة (W3) · وحدة المعرفة
// ------------------------------------------------------------
// ⭐⭐⭐ بناء الفهرس **من الملفات على القرص وقت التشغيل**.
// ------------------------------------------------------------
// ⭐ WHY THE FILES AND NOT A TABLE
//   the knowledge is a set of files that a person writes and reviews ⇒
//   ⇒ it is read from the disk when the index is built ⇒ ⇒ and it is
//   NOT copied into the database ⇒ ⇒ so there is no second copy that
//   can drift from the first one.
// ⭐⭐ THE SCOPE IS THE DIRECTORY
//   the index of one directory knows only that directory ⇒ ⇒ so the
//   isolation between the companies is the isolation between the
//   folders ⇒ ⇒ and it needs no extra column and no extra rule.
// ⭐⭐ THE ORDER IS FIXED
//   the files are read in the alphabetical order and the chunks keep
//   the order of the file ⇒ ⇒ so the index of the same folder is
//   always the same index.
// ⭐ W4-7 · تقوية الوحدة ⇒ السقوف المعلنة · الرمز الرمزي · الملفات
//   المكسورة اختياريًا · ذاكرة الفهرس · المفردات المجمَّدة.
// ⛔ It does not import from `src/core/` · ⛔ no database · ⛔ no network.
// ============================================================

import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { KnowledgeFileError, KnowledgeIndexError } from './errors.ts';
import { parseKnowledgeFile } from './parser.ts';
import {
  DEFAULT_KNOWLEDGE_LIMITS,
  type KnowledgeChunk,
  type KnowledgeDocument,
  type KnowledgeIndex,
  type KnowledgeLimits,
  type KnowledgeSection,
} from './types.ts';

/**
 * ⭐⭐⭐ the options of the build ⇒ and they are the CALLER's (the
 * server) ⇒ never the client's.
 */
export interface BuildKnowledgeOptions {
  /**
   * ⭐ W4-7 · when it is true ⇒ a broken file is skipped and it is
   * reported in `index.problems` ⇒ ⇒ and the rest of the folder is
   * still indexed ⇒ ⇒ and when it is false (the default) ⇒ the build
   * refuses loudly with EVERY problem at once (the old behaviour).
   */
  readonly skipBrokenFiles?: boolean;
  /**
   * ⭐ W4-7 · the root that the directory must live in ⇒ ⇒ and a
   * directory outside it is refused ⇒ ⇒ so the folder that the caller
   * names can never leave the boundary.
   */
  readonly root?: string;
  /** ⭐ W4-7 · the limits of this build ⇒ the declared ones by default. */
  readonly limits?: Partial<KnowledgeLimits>;
}

/** ⭐ One file of the directory ⇒ and what is known about it. */
interface KnowledgeEntry {
  readonly name: string;
  readonly path: string;
  readonly size: number;
  readonly mtimeMs: number;
}

/** ⭐⭐⭐ the listing of the directory ⇒ the files and what was left out. */
interface KnowledgeListing {
  readonly entries: readonly KnowledgeEntry[];
  readonly skipped: readonly KnowledgeFileError[];
  readonly broken: readonly KnowledgeFileError[];
  readonly nestedFileCount: number;
}

/** ⭐⭐⭐ the cache of the built indexes ⇒ one entry per folder and per
 * set of options ⇒ ⇒ and the signature of the files says when it must
 * be thrown away. */
interface CachedIndex {
  readonly signature: string;
  readonly index?: KnowledgeIndex;
  readonly error?: KnowledgeIndexError;
}

const INDEX_CACHE = new Map<string, CachedIndex>();

/** ⭐⭐⭐ W4-7 · the biggest number of the folders that the process keeps
 * in its memory ⇒ ⇒ so a long run does not grow without an end. */
const MAX_CACHED_INDEXES = 64;

/**
 * ⭐⭐⭐ **a map that cannot be changed** ⇒ the contract of the index
 * says `ReadonlyMap` ⇒ ⇒ and the old plain `Map` could still be
 * changed by whoever holds it ⇒ ⇒ and that changed the score of a
 * question on the SAME index.
 */
class ReadonlyMapView<T> implements ReadonlyMap<string, T> {
  #map: Map<string, T>;

  constructor(map: Map<string, T>) {
    this.#map = map;
  }

  get size(): number {
    return this.#map.size;
  }

  get(key: string): T | undefined {
    return this.#map.get(key);
  }

  has(key: string): boolean {
    return this.#map.has(key);
  }

  keys(): IterableIterator<string> {
    return this.#map.keys();
  }

  values(): IterableIterator<T> {
    return this.#map.values();
  }

  entries(): IterableIterator<[string, T]> {
    return this.#map.entries();
  }

  forEach(
    callbackfn: (value: T, key: string, map: ReadonlyMap<string, T>) => void,
    thisArg?: unknown,
  ): void {
    for (const [key, value] of this.#map) {
      callbackfn.call(thisArg, value, key, this);
    }
  }

  [Symbol.iterator](): IterableIterator<[string, T]> {
    return this.#map[Symbol.iterator]();
  }
}

/** ⭐ Is the path inside the root? ⇒ and it compares the real paths. */
function isInside(root: string, target: string): boolean {
  if (target === root) return true;
  const prefix = root.endsWith(sep) ? root : root + sep;
  return target.startsWith(prefix);
}

/** ⭐ The real path of a path ⇒ and null when it does not exist. */
function safeRealpath(path: string): string | null {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

/** ⭐⭐⭐ **the Markdown files that live in the deeper levels** ⇒ they
 * are NOT in the index ⇒ ⇒ and the operator must see the silence. */
function countNestedMarkdownFiles(absolute: string): number {
  let count = 0;
  const walk = (folder: string, depth: number): void => {
    if (depth > 4) return;
    let names: string[];
    try {
      names = readdirSync(folder);
    } catch {
      return;
    }
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const path = join(folder, name);
      let stat;
      try {
        stat = lstatSync(path);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        walk(path, depth + 1);
        continue;
      }
      if (depth === 1) continue;
      if (!name.toLowerCase().endsWith('.md')) continue;
      count += 1;
    }
  };
  walk(absolute, 1);
  return count;
}

/**
 * ⭐⭐⭐ **the files of the directory** ⇒ the Markdown files only ⇒ and
 * in a fixed order ⇒ ⇒ so the index never depends on the order of the
 * disk.
 * ⭐⭐ W4-7 · the symbolic links and the directories never enter the
 * index ⇒ ⇒ and the hidden files do not either ⇒ ⇒ and the extension
 * is compared without the case.
 */
function listKnowledgeEntries(absolute: string): KnowledgeListing {
  let names: string[];
  try {
    names = readdirSync(absolute);
  } catch {
    throw new KnowledgeIndexError(absolute, [
      new KnowledgeFileError(
        'directory-missing',
        absolute,
        0,
        'مجلد المعرفة مش موجود · الفهرس ما ينبنيش',
      ),
    ]);
  }

  const entries: KnowledgeEntry[] = [];
  const skipped: KnowledgeFileError[] = [];
  const broken: KnowledgeFileError[] = [];
  const realRoot = safeRealpath(absolute);

  for (const name of names) {
    if (name.startsWith('.')) continue;
    if (!name.toLowerCase().endsWith('.md')) continue;
    const path = join(absolute, name);
    let stat;
    try {
      stat = lstatSync(path);
    } catch (error) {
      broken.push(
        new KnowledgeFileError(
          'file-unreadable',
          name,
          0,
          `الملف ما اتقراش: ${(error as Error).message}`,
        ),
      );
      continue;
    }
    if (stat.isSymbolicLink()) {
      skipped.push(
        new KnowledgeFileError(
          'symlink-not-allowed',
          name,
          0,
          'الرمز الرمزي مش مسموح داخل مجلد المعرفة · الملف اتخطّى',
        ),
      );
      continue;
    }
    if (!stat.isFile()) {
      skipped.push(
        new KnowledgeFileError(
          'file-not-a-file',
          name,
          0,
          'العنصر ده مش ملف عادي · اتخطّى',
        ),
      );
      continue;
    }
    if (realRoot !== null) {
      const realFile = safeRealpath(path);
      if (realFile !== null && !isInside(realRoot, realFile)) {
        skipped.push(
          new KnowledgeFileError(
            'outside-root',
            name,
            0,
            'المسار الحقيقي للملف برّه مجلد المعرفة · اتخطّى',
          ),
        );
        continue;
      }
    }
    entries.push({ name, path, size: stat.size, mtimeMs: stat.mtimeMs });
  }

  entries.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  );

  return {
    entries,
    skipped,
    broken,
    nestedFileCount: countNestedMarkdownFiles(absolute),
  };
}

/** ⭐⭐⭐ **the files of the directory** ⇒ the Markdown files only ⇒ and
 * in a fixed order ⇒ ⇒ so the index never depends on the order of the
 * disk. */
export function listKnowledgeFiles(directory: string): string[] {
  const absolute = resolve(directory);
  return listKnowledgeEntries(absolute).entries.map((entry) => entry.name);
}

/** ⭐⭐⭐ the limits of the build ⇒ the declared ones and the overrides. */
function resolveLimits(overrides: Partial<KnowledgeLimits> | undefined): KnowledgeLimits {
  const merged: Record<string, number> = { ...DEFAULT_KNOWLEDGE_LIMITS };
  for (const [key, value] of Object.entries(overrides ?? {})) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    merged[key] = Math.floor(value);
  }
  return merged as KnowledgeLimits;
}

/** ⭐⭐⭐ the signature of a folder ⇒ the names and the sizes and the
 * modification times ⇒ ⇒ so a change in any of them rebuilds the index. */
function signatureOf(listing: KnowledgeListing): string {
  const files = listing.entries.map(
    (entry) => `${entry.name}:${entry.size}:${entry.mtimeMs}`,
  );
  const skipped = listing.skipped.map((problem) => `${problem.code}:${problem.file}`);
  return `${files.join('|')}#${skipped.join('|')}`;
}

/** ⭐⭐⭐ the key of the cache ⇒ the folder and the options of the build. */
function cacheKey(
  absolute: string,
  root: string | null,
  skipBrokenFiles: boolean,
  limits: KnowledgeLimits,
): string {
  const limitPart = Object.entries(limits)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join(',');
  return `${absolute}|${root ?? ''}|${skipBrokenFiles ? '1' : '0'}|${limitPart}`;
}

/**
 * ⭐⭐⭐ **build the index of a directory** ⇒ and refuse it loudly when
 * one file is broken ⇒ ⇒ and it lists EVERY problem at once.
 * ⭐⭐ W4-7 · the build is kept in a memory ⇒ ⇒ and it is thrown away
 * and built again when a file of the folder changes.
 */
export function buildKnowledgeIndex(
  directory: string,
  options: BuildKnowledgeOptions = {},
): KnowledgeIndex {
  const absolute = resolve(directory);
  const root = options.root === undefined ? null : resolve(options.root);
  const limits = resolveLimits(options.limits);
  const skipBrokenFiles = options.skipBrokenFiles === true;

  if (root !== null) {
    const realRoot = safeRealpath(root);
    const realTarget = safeRealpath(absolute);
    const outside =
      !isInside(root, absolute) ||
      (realRoot !== null && realTarget !== null && !isInside(realRoot, realTarget));
    if (outside) {
      throw new KnowledgeIndexError(absolute, [
        new KnowledgeFileError(
          'root-not-allowed',
          absolute,
          0,
          `المجلد برّه الجذر المسموح: ${root}`,
        ),
      ]);
    }
  }

  const listing = listKnowledgeEntries(absolute);

  if (listing.entries.length === 0) {
    const nested =
      listing.nestedFileCount > 0
        ? ` · وفيه ${listing.nestedFileCount} ملف في مستويات أعمق مش مفهرس`
        : '';
    throw new KnowledgeIndexError(absolute, [
      new KnowledgeFileError(
        'directory-empty',
        absolute,
        0,
        `مجلد المعرفة فاضي · مفيش ملف \`.md\` واحد يُفهرس${nested}`,
      ),
    ]);
  }

  const signature = signatureOf(listing);
  const key = cacheKey(absolute, root, skipBrokenFiles, limits);
  const cached = INDEX_CACHE.get(key);
  if (cached !== undefined && cached.signature === signature) {
    if (cached.error !== undefined) throw cached.error;
    return cached.index!;
  }

  try {
    const index = buildIndex(absolute, listing, limits, skipBrokenFiles);
    remember(key, { signature, index });
    return index;
  } catch (error) {
    if (error instanceof KnowledgeIndexError) {
      remember(key, { signature, error });
    }
    throw error;
  }
}

/**
 * ⭐⭐⭐ **the real build** ⇒ and every broken file is a problem ⇒ ⇒
 * and the problems are all listed at once.
 */
function buildIndex(
  absolute: string,
  listing: KnowledgeListing,
  limits: KnowledgeLimits,
  skipBrokenFiles: boolean,
): KnowledgeIndex {
  const problems: KnowledgeFileError[] = [...listing.skipped, ...listing.broken];
  const documents: KnowledgeDocument[] = [];
  const chunks: KnowledgeChunk[] = [];
  let brokenFiles = listing.broken.length;

  if (listing.entries.length > limits.maxFiles) {
    throw new KnowledgeIndexError(absolute, [
      new KnowledgeFileError(
        'corpus-too-large',
        absolute,
        0,
        `عدد الملفات ${listing.entries.length} أكبر من السقف ${limits.maxFiles}`,
      ),
    ]);
  }

  for (const entry of listing.entries) {
    if (entry.size > limits.maxFileBytes) {
      problems.push(
        new KnowledgeFileError(
          'file-too-large',
          entry.name,
          0,
          `حجم الملف ${entry.size} بايت أكبر من السقف ${limits.maxFileBytes}`,
        ),
      );
      brokenFiles += 1;
      continue;
    }

    let content = '';
    let modifiedAt = '';
    try {
      // ⭐⭐ W4-7 · the moment of the file is read BEFORE the reading ⇒
      // ⇒ so the date never belongs to a version that was not quoted.
      modifiedAt = statSync(entry.path).mtime.toISOString();
      content = readFileSync(entry.path, 'utf8');
    } catch (error) {
      problems.push(
        new KnowledgeFileError(
          'file-unreadable',
          entry.name,
          0,
          `الملف ما اتقراش: ${(error as Error).message}`,
        ),
      );
      brokenFiles += 1;
      continue;
    }

    let document: KnowledgeDocument;
    try {
      document = parseKnowledgeFile(content, entry.name);
    } catch (error) {
      if (error instanceof KnowledgeFileError) {
        problems.push(error);
      } else {
        problems.push(
          new KnowledgeFileError(
            'file-broken',
            entry.name,
            0,
            `الملف فيه خطأ غير متوقع: ${(error as Error).message}`,
          ),
        );
      }
      brokenFiles += 1;
      continue;
    }

    // ⭐⭐ W4-7 · the version of the file travels with every chunk ⇒
    // ⇒ so the quote says WHICH version it came from.
    const sections: KnowledgeSection[] = [];
    for (const section of document.sections) {
      const kept: KnowledgeChunk[] = [];
      for (const chunk of section.chunks) {
        if (chunk.text.length > limits.maxChunkChars) {
          problems.push(
            new KnowledgeFileError(
              'chunk-too-large',
              entry.name,
              chunk.source.line,
              `حجم المقطع ${chunk.text.length} حرف أكبر من السقف ${limits.maxChunkChars}`,
            ),
          );
          brokenFiles += 1;
          continue;
        }
        const versioned: KnowledgeChunk = {
          ...chunk,
          source: { ...chunk.source, modifiedAt },
        };
        kept.push(versioned);
        chunks.push(versioned);
      }
      sections.push({ ...section, chunks: kept });
    }

    documents.push({ ...document, modifiedAt, sections });
  }

  if (brokenFiles > 0 && !skipBrokenFiles) {
    throw new KnowledgeIndexError(absolute, problems);
  }

  if (chunks.length > limits.maxChunks) {
    throw new KnowledgeIndexError(absolute, [
      ...problems,
      new KnowledgeFileError(
        'corpus-too-large',
        absolute,
        0,
        `عدد المقاطع ${chunks.length} أكبر من السقف ${limits.maxChunks}`,
      ),
    ]);
  }

  // ⭐⭐⭐ the vocabulary ⇒ the term and the number of the chunks that
  // carry it ⇒ ⇒ and it is the base of the rarity (the inverse of it).
  const vocabulary = new Map<string, number>();
  for (const chunk of chunks) {
    const terms = new Set<string>([
      ...chunk.termCounts.keys(),
      ...chunk.headingCounts.keys(),
    ]);
    for (const term of terms) {
      vocabulary.set(term, (vocabulary.get(term) ?? 0) + 1);
    }
  }

  return Object.freeze({
    directory: absolute,
    documents: Object.freeze(documents),
    chunks: Object.freeze(chunks),
    vocabulary: new ReadonlyMapView(vocabulary),
    documentCount: documents.length,
    chunkCount: chunks.length,
    problems: Object.freeze(problems),
    nestedFileCount: listing.nestedFileCount,
  });
}

/**
 * ⭐⭐⭐ W4-7 · **keep the entry in the memory** ⇒ ⇒ and throw the
 * oldest one away when the cache is full.
 */
function remember(key: string, entry: CachedIndex): void {
  INDEX_CACHE.delete(key);
  INDEX_CACHE.set(key, entry);
  while (INDEX_CACHE.size > MAX_CACHED_INDEXES) {
    const oldest = INDEX_CACHE.keys().next();
    if (oldest.done === true) break;
    INDEX_CACHE.delete(oldest.value);
  }
}

/**
 * ⭐⭐⭐ **throw the cache of the built indexes away** ⇒ for the whole
 * process or for one folder ⇒ ⇒ and it changes nothing in the answer.
 */
export function clearKnowledgeIndexCache(directory?: string): void {
  if (directory === undefined) {
    INDEX_CACHE.clear();
    return;
  }
  const absolute = resolve(directory);
  for (const key of [...INDEX_CACHE.keys()]) {
    if (key.startsWith(`${absolute}|`)) INDEX_CACHE.delete(key);
  }
}

/**
 * ⭐⭐⭐ **a short description of the index** ⇒ for the logs and for the
 * operator ⇒ and it carries NO number of readiness ⇒ only what is
 * really on the disk.
 */
export function describeIndex(index: KnowledgeIndex): {
  directory: string;
  documents: number;
  chunks: number;
  terms: number;
  problems: number;
  nestedFiles: number;
  files: readonly { file: string; title: string; tags: readonly string[]; updated: string | null }[];
} {
  return {
    directory: index.directory,
    documents: index.documentCount,
    chunks: index.chunkCount,
    terms: index.vocabulary.size,
    problems: index.problems.length,
    nestedFiles: index.nestedFileCount,
    files: index.documents.map((document) => ({
      file: document.file,
      title: document.title,
      tags: document.tags,
      updated: document.updated,
    })),
  };
}
