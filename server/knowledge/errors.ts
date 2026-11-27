// ============================================================
// WASL AI — الموجة الثالثة (W3) · وحدة المعرفة
// ------------------------------------------------------------
// ⭐⭐⭐ أخطاء وحدة المعرفة — **كل خطأ يقول مكانه وسببه**.
// ------------------------------------------------------------
// ⭐ WHY THE ERRORS CARRY A LINE
//   a broken knowledge file is a hole in the answer ⇒ the person who
//   fixes it must see WHERE the file is broken ⇒ ⇒ so every problem
//   carries the file, the line and a reason in Arabic.
// ⭐ W4-7 · تقوية الوحدة ⇒ أكواد جديدة معلنة للسطح والرمز والمجلد.
// ⛔ It does not import from `src/core/`.
// ============================================================

/** ⭐ One problem in one knowledge file ⇒ with its place and its reason. */
export class KnowledgeFileError extends Error {
  /** ⭐ The machine-readable code of the problem. */
  readonly code: string;
  /** ⭐ The file the problem is in. */
  readonly file: string;
  /** ⭐ The line the problem is on (one-based) ⇒ zero when it is the file. */
  readonly line: number;

  constructor(code: string, file: string, line: number, message: string) {
    super(`${file}${line > 0 ? `:${line}` : ''} — ${message}`);
    this.name = 'KnowledgeFileError';
    this.code = code;
    this.file = file;
    this.line = line;
  }
}

/**
 * ⭐ The index could not be built ⇒ and it carries **every** problem of
 * every file ⇒ so the person sees the whole list and not the first one.
 */
export class KnowledgeIndexError extends Error {
  /** ⭐ Every problem that stopped the index. */
  readonly problems: readonly KnowledgeFileError[];
  /** ⭐ The directory the index was meant to be built from. */
  readonly directory: string;

  constructor(directory: string, problems: readonly KnowledgeFileError[]) {
    const lines = problems.map((problem) => `  - ${problem.message}`).join('\n');
    super(
      `تعذّر بناء فهرس المعرفة من ${directory} ⇒ ${problems.length} مشكلة:\n${lines}`,
    );
    this.name = 'KnowledgeIndexError';
    this.problems = problems;
    this.directory = directory;
  }
}

/**
 * ⭐⭐⭐ W4-7 · the codes that the **builder** raises ⇒ declared in ONE
 * place ⇒ so a caller (or a log) can tell them apart without guessing.
 * ⭐ the codes of the parser (the front matter and the sections) stay
 * where they are ⇒ in `parser.ts`.
 */
export const KNOWLEDGE_INDEX_ERROR_CODES = Object.freeze({
  /** ⭐ The directory of the knowledge does not exist. */
  'directory-missing': 'مجلد المعرفة مش موجود',
  /** ⭐ The directory has no Markdown file in it. */
  'directory-empty': 'مجلد المعرفة فاضي',
  /** ⭐ The file could not be read from the disk. */
  'file-unreadable': 'الملف ما اتقراش',
  /** ⭐ The file is broken in a way the parser did not expect. */
  'file-broken': 'الملف فيه خطأ غير متوقع',
  /** ⭐ W4-7 · the file is bigger than the declared limit. */
  'file-too-large': 'الملف أكبر من السقف المعلَن',
  /** ⭐ W4-7 · the element is not a regular file (a directory for example). */
  'file-not-a-file': 'العنصر ده مش ملف عادي',
  /** ⭐ W4-7 · the element is a symbolic link ⇒ it never enters the index. */
  'symlink-not-allowed': 'الرمز الرمزي مش مسموح داخل مجلد المعرفة',
  /** ⭐ W4-7 · the real path of the element is outside the folder. */
  'outside-root': 'المسار الحقيقي خارج مجلد المعرفة',
  /** ⭐ W4-7 · the directory is outside the root that the caller allowed. */
  'root-not-allowed': 'المجلد برّه الجذر المسموح',
  /** ⭐ W4-7 · the corpus is bigger than the declared limit. */
  'corpus-too-large': 'المعرفة أكبر من السقف المعلَن',
  /** ⭐ W4-7 · the chunk is bigger than the declared limit. */
  'chunk-too-large': 'المقطع أكبر من السقف المعلَن',
});
