#!/usr/bin/env python3
"""WASL AI — the guard of the shadow numbers.

=========================== WHY THIS TOOL EXISTS ===========================
  The two defects of this wave were the SAME defect wearing two masks:
    (1) a document published a test total as the CURRENT one while the
        published total was another number (STATUS.md said 1034 while
        CURRENT-STATE.md said 1109);
    (2) a document pointed the reader at the log of ANOTHER round while
        it published the numbers of the CURRENT round
        (GPT-REVIEW-061-REQUEST.md pointed the four GROUP logs at the
        wave-1 files while the numbers came from the wave-2 run).
  A "shadow number" is a number that LOOKS current and IS NOT:
  it lives in a published document, it is written in the voice of the
  present, and it contradicts the measured truth.

=========================== WHAT IT CHECKS ===========================
  1) THE SHADOW TOTAL      a test total presented as the current state
     that is not the published total.
  2) THE SHADOW PARTITION  a partition presented as the current one that
     is not the published partition.
  3) THE SHADOW POINTER    a passage that publishes the current numbers
     and points the reader at the log of another round.

=========================== THE HISTORY IS NOT TOUCHED ===========================
  The history is a record and the guard never asks the owner to delete
  it. A number is a legitimate number when it belongs to a round that
  not the current one, and the guard knows that from FIVE places:
    a) the SCOPE: only the current scope of a document is read (the cut
       is the cut of tools/published_numbers_audit.py);
    b) the NAME: a document whose name carries the identity of a round
       (a reply, a wave, a date, a decision, a note, a slice, a phase)
       is the record of that round;
    c) the DECLARATION: the block that opens a document and names the
       round of that document binds the whole document => but a document
       that declares itself the live view of the state is always read;
    d) the PASSAGE: a passage that carries a dated round, a "history /
       سجل / السابقة" context, or a section that is explicitly
       superseded is a record;
    (e) the FENCE: a fenced block holds a literal message that was
       quoted => its numbers are the numbers of that message.

  The digits: the documents write the numbers in TWO systems (the Latin
  and the Arabic-Indic ones) => both are read => otherwise the shadow
  hides in the Arabic digits.

الاستخدام:
    python3 tools/shadow_numbers_audit.py
    python3 tools/shadow_numbers_audit.py --root <dir>
    python3 tools/shadow_numbers_audit.py --verbose
"""
import argparse
import re
import sys
from pathlib import Path

# The documents that are published (the reader reads them).
PUBLISHED_GLOBS = [
    "DECISIONS.md",
    "CURRENT-STATE.md",
    "SESSION-NOTES.md",
    "docs/*.md",
    "logs/*.md",
]

# The defect (1) lived OUTSIDE the globs above (STATUS.md) => every
# top-level .md is read too => a shadow cannot hide in a document the
# guard does not know.
TOP_LEVEL_GLOBS = ["*.md"]

# The documents that carry a KNOWN current scope (the same cut that
# tools/published_numbers_audit.py uses => the two guards read the same
# thing).
SCOPES = {
    "CURRENT-STATE.md": "first-dot-zero",
    "DECISIONS.md": "last-decision",
    "docs/CHATGPT-REVIEW-LOG.md": "third-heading",
    "docs/TEST-MATRIX.md": "first-heading",
}

# The marker of the CURRENT totals (the machine-readable truth).
TOTAL_MARKER = re.compile(
    r"<!--\s*wasl:current-total\s+(\d+)\s*=\s*(\d+)\s+pass\s*\+\s*(\d+)\s+fail"
    r"\s*\+\s*(\d+)\s+skipped\s*-->"
)

# The marker of the CURRENT partition.
PARTITION_MARKER = re.compile(
    r"<!--\s*wasl:current-partition\s+([0-9\s+]+?)\s*=\s*(\d+)\s*-->"
)

# The digits (the Latin ones and the Arabic-Indic ones).
DIACRITICS = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u0640]")
DIGITS = {chr(0x0660 + i): str(i) for i in range(10)}
DIGITS.update({str(i): str(i) for i in range(10)})

# A project-wide total has never been below 111 => a smaller number that
# carries the word "test" is a count of a file or of a case, and it is
# not a published total.
PROJECT_FLOOR = 100

# The words that say "this passage talks about the present".
CURRENCY = [
    r"النسخة\s+الحالية",
    r"المصدر\s+الأساسي",
    r"الحالة\s+الآن",
    r"الحيه",
    r"الحالية",
    r"الحالي",
    r"آخر\s+(?:رد|حزمة|جولة|نسخة|تحديث|مراجعة|دفعة|قياس|دليل|وضع)",
    r"\blatest\b",
    r"\bcurrent\b",
]

# The words that say "this passage is a record of the past".
HISTORY = [
    r"الموجة\s+السابقة",
    r"الجولات\s+السابقة",
    r"نسخة\s+أقدم",
    r"أرشيف",
    r"الأرشيف",
    r"سابقة",
    r"السابقة",
    r"سجل\s+الردود",
    r"سجل\s+الجولة",
    r"سجل\s+الجولات",
    r"سجل\s+افتراضات",
    r"سجل\s+القياس",
    r"سجل\s+القياسات",
    r"تاريخ",
    r"التاريخ",
    r"خط\s*أساس",
    r"\bbaseline\b",
    r"ما\s+تم\s+إنجازه",
    r"اتعمل",
    r"اتنفذ",
    r"العمل\s+المنجز",
    r"أقدم",
    r"قديم",
    r"لم\s+ينشر",
    r"لم\s+تنشر",
    r"مستبدل",
    r"استبدل",
    r"ملغى",
    r"قبل",
    r"\bsuperseded\b",
    r"\bdeprecated\b",
    r"\barchive\b",
]

# The words that say "this document is the live view of the state"
# => it is never the record of an old round.
LIVE_VIEW = [
    r"عرض\s+مشتق",
    r"المصدر\s+الأساسي",
    r"الحالة\s+الحيه",
]

# The words that mean "the number before them is a DELTA, not a total".
DELTA = [
    r"(?:وال)?زيادة",
    r"بزيادة",
]

# The candidates: (the name, the pattern, the role).
CANDIDATES = [
    ("total", re.compile(r"(\d+)\s*اختبار(?:ا)?(?![ا])"), "total"),
    ("total", re.compile(r"الاختبارات\s*[:\-–—=]?\s*(\d+)"), "total"),
    ("total", re.compile(r"(\d+)\s+tests?\b"), "total"),
    ("total", re.compile(r"(\d+)\s*/\s*(\d+)\s+اختبار"), "total"),
    ("pass", re.compile(r"(\d+)\s*ناجح"), "passed"),
    ("partition", re.compile(r"(\d+)\s*\+\s*(\d+)\s*\+\s*(\d+)\s*\+\s*(\d+)\s*=\s*(\d+)"), "partition"),
]

# A date (the Arabic one, the Latin one and the ISO one).
DATE_AR = re.compile(
    r"(\d{1,2})\s*(نوفمبر|أكتوبر|سبتمبر|أغسطس|يوليو|يونيو|مايو|أبريل|مارس|فبراير|يناير)\s*(\d{4})"
)
DATE_LA = re.compile(
    r"(\d{1,2})\s*(November|October|September|August|July|June|May|April|March|February|January)\s*(\d{4})"
)
DATE_ISO = re.compile(r"(20\d{2})-(\d{2})-(\d{2})")

# A log path (the measurement that holds the numbers).
LOG_PATH = re.compile(r"logs/[A-Za-z0-9._*-]+")

# A commit SHA (the tree that was measured).
SHA = re.compile(r"\b[0-9a-f]{7,40}\b")

# A reply number ("ردّ #60").
REPLY = re.compile(r"#\s*(\d{1,3})")

# A round label (a decision, a note, a session, a slice, a phase).
ROUND_LABEL = re.compile(
    r"\bD-?\d{2,3}\b|\bM-?\d{2,3}\b|\bR\d{3}\b|\bS\d{2}-\d\b|\bSLICE\b|\bPHASE\b|\bBUILD\b"
)

# The identity of a round IN A FILE NAME (a reply, a wave, a date, a
# decision, a note, a slice, a phase, a pack).
NAME_REPLY = re.compile(r"REVIEW-(\d+)")
NAME_WAVE = re.compile(r"WAVE-?(\d+)", re.IGNORECASE)
NAME_DATE = re.compile(r"(20\d{2})-(\d{2})-(\d{2})")
NAME_ROUND = re.compile(
    r"D-?\d{2,3}|M-?\d{2,3}|R-?\d{3}|S\d{2}-\d|SLICE|BUILD|PHASE|PACK", re.IGNORECASE
)

MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "مايو": 5, "يونيو": 6,
    "يوليو": 7, "أغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12,
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
}


def latin(text: str) -> str:
    """The Arabic-Indic digits become Latin ones."""
    return "".join(DIGITS.get(char, char) for char in text)


def normalize(text: str) -> str:
    """The diacritics go away and the digits become Latin ones."""
    return latin(DIACRITICS.sub("", text))


def headings(text: str) -> list:
    return [(match.start(), match.group(1)) for match in re.finditer(r"^## (.+)$", text, re.M)]


def scope_bounds(text: str, kind: str) -> tuple:
    """The bounds of the current scope of a document (the history is cut
    away).

    The cut is THE SAME as the cut of tools/published_numbers_audit.py
    => the two guards never disagree about what "now" means.
    """
    marks = headings(text)
    if kind == "whole":
        return 0, len(text)
    if kind == "first-heading":
        if not marks:
            return 0, len(text)
        start = marks[0][0]
        end = marks[1][0] if len(marks) > 1 else len(text)
        return start, end
    if kind == "third-heading":
        if len(marks) < 3:
            return 0, len(text)
        start = marks[2][0]
        end = marks[3][0] if len(marks) > 3 else len(text)
        return start, end
    if kind == "first-dot-zero":
        for start, title in marks:
            if re.match(r"^\S+\.\S+-", title.strip()):
                end = len(text)
                for other_start, _ in marks:
                    if other_start > start:
                        end = other_start
                        break
                return start, end
        return 0, len(text)
    if kind == "last-decision":
        chosen = None
        for start, title in marks:
            if re.match(r"^D-\d+", title.strip()):
                chosen = start
        if chosen is None:
            return 0, len(text)
        end = len(text)
        for other_start, _ in marks:
            if other_start > chosen:
                end = other_start
                break
        return chosen, end
    return 0, len(text)


def newest_request(root: Path) -> Path | None:
    """The newest published reply request (the current round)."""
    best = None
    best_number = -1
    for path in (root / "docs").glob("GPT-REVIEW-*-REQUEST.md"):
        found = re.search(r"GPT-REVIEW-(\d+)-REQUEST", path.name)
        if not found:
            continue
        number = int(found.group(1))
        if number > best_number:
            best_number = number
            best = path
    return best


def published_files(root: Path) -> list:
    """EVERY published document (the globs of the other guard + the
    top-level .md files) => the shadow cannot hide in a document the
    guard does not know."""
    seen = set()
    files = []
    for pattern in PUBLISHED_GLOBS + TOP_LEVEL_GLOBS:
        for path in sorted(root.glob(pattern)):
            if path.is_file() and path not in seen:
                seen.add(path)
                files.append(path)
    return files


def line_of(text: str, index: int) -> int:
    """The line number (1) of a character index."""
    return text.count("\n", 0, index) + 1


def log_stem_of(path: str) -> str:
    """The stem of a log (the round it belongs to)."""
    stem = re.sub(r"\.log$", "", path)
    stem = re.sub(r"-(npm-test|group-[a-z]+|groups|summary)(\.txt)?$", "", stem)
    return stem


def dates_in(text: str) -> list:
    """The dates of a text => (year, month, day) tuples."""
    found = []
    for match in DATE_AR.finditer(text):
        month = MONTHS.get(match.group(2))
        if month:
            found.append((int(match.group(3)), month, int(match.group(1))))
    for match in DATE_LA.finditer(text):
        month = MONTHS.get(match.group(2).lower())
        if month:
            found.append((int(match.group(3)), month, int(match.group(1))))
    for match in DATE_ISO.finditer(text):
        found.append((int(match.group(1)), int(match.group(2)), int(match.group(3))))
    return found


# ==================================================================
# the reference: what the project publishes as the CURRENT truth
# ==================================================================
class Reference:
    """The published numbers and the identity of the current round."""

    def __init__(self) -> None:
        self.total = None
        self.passed = None
        self.failed = None
        self.skipped = None
        self.partition = None
        self.log = None
        self.log_stem = None
        self.sha = None
        self.date = None
        self.reply = None
        self.wave = None
        self.problems = []


def build_reference(root: Path) -> Reference:
    """Read the published truth out of the documents themselves."""
    reference = Reference()

    state_path = root / "CURRENT-STATE.md"
    if not state_path.exists():
        reference.problems.append("the document CURRENT-STATE.md does not exist")
        return reference
    state_text = state_path.read_text(encoding="utf-8", errors="replace")
    start, end = scope_bounds(state_text, SCOPES["CURRENT-STATE.md"])
    flat = normalize(state_text[start:end])

    found = TOTAL_MARKER.search(flat)
    if found is None:
        reference.problems.append("CURRENT-STATE.md declares no current-total marker")
    else:
        reference.total = int(found.group(1))
        reference.passed = int(found.group(2))
        reference.failed = int(found.group(3))
        reference.skipped = int(found.group(4))

    found = PARTITION_MARKER.search(normalize(state_text))
    if found is None:
        reference.problems.append("CURRENT-STATE.md declares no current-partition marker")
    else:
        parts = [int(value) for value in found.group(1).split("+")]
        if len(parts) == 4:
            reference.partition = tuple(parts) + (int(found.group(2)),)
        else:
            reference.problems.append("the current partition of CURRENT-STATE.md is not four groups")

    logs = LOG_PATH.findall(flat)
    if logs:
        reference.log = logs[0]
        reference.log_stem = log_stem_of(reference.log)
        wave = re.search(r"wave-?(\d+)", reference.log, re.IGNORECASE)
        if wave:
            reference.wave = int(wave.group(1))
    else:
        reference.problems.append("CURRENT-STATE.md names no log of the current round")

    shas = [value for value in SHA.findall(flat) if len(value) >= 7]
    if shas:
        reference.sha = shas[0]

    dates = dates_in(flat)
    if dates:
        reference.date = dates[0]

    request = newest_request(root)
    if request is not None:
        found = re.search(r"GPT-REVIEW-(\d+)-REQUEST", request.name)
        if found:
            reference.reply = int(found.group(1))

    return reference


def declaration_of(raw: str) -> str:
    """The declaration block of a document (the preamble before the
    first heading) => the block that names the round of the document."""
    index = raw.find("\n## ")
    return raw[:index] if index > 0 else raw[:1200]


def is_record_by_declaration(raw: str, reference: Reference) -> bool:
    """Does the declaration block of this document name a round that is
    not the current one? => the document is the record of that round.

    A document that declares itself the live view of the state is never
    a record => it is always read.
    """
    flat = normalize(declaration_of(raw))
    if has_any(flat, LIVE_VIEW):
        return False
    if reference.date is not None:
        for date in dates_in(flat):
            if date != reference.date:
                return True
    if reference.reply is not None:
        for value in REPLY.findall(flat):
            if int(value) != reference.reply:
                return True
    return False


def is_record_of_a_round(name: str, reference: Reference) -> bool:
    """⭐⭐ Is the NAME of this document the identity of a round that is
    not the current one? => the document is the record of that round."""
    found = NAME_REPLY.search(name)
    if found and reference.reply is not None:
        return int(found.group(1)) != reference.reply
    found = NAME_WAVE.search(name)
    if found and reference.wave is not None:
        return int(found.group(1)) != reference.wave
    found = NAME_DATE.search(name)
    if found and reference.date is not None:
        stamp = (int(found.group(1)), int(found.group(2)), int(found.group(3)))
        return stamp != reference.date
    return bool(NAME_ROUND.search(name))


# ==================================================================
# the classification of a passage
# ==================================================================
def quote_bounds(lines: list, index: int) -> tuple:
    """The bounds of the quote block that holds a line (the lines above
    and below that start with ">") => the block is the unit of a round
    record."""
    if not lines[index].lstrip().startswith(">"):
        return index, index
    start = index
    while start > 0 and lines[start - 1].lstrip().startswith(">"):
        start -= 1
    end = index
    while end + 1 < len(lines) and lines[end + 1].lstrip().startswith(">"):
        end += 1
    return start, end


def quote_block(lines: list, index: int) -> str:
    """The quote block that holds a line."""
    start, end = quote_bounds(lines, index)
    return "\n".join(lines[start:end + 1])


def foreign_log_citations(lines: list, start: int, end: int, reference: Reference) -> list:
    """The citations of a log of ANOTHER round inside a block.

    A citation that is marked as a record on its own line (a baseline, a
    comparison, a run that was not published) is legitimate => it is not
    returned.
    """
    found = []
    if reference.log_stem is None:
        return found
    for index in range(start, end + 1):
        flat = normalize(lines[index])
        for path in LOG_PATH.findall(flat):
            if log_stem_of(path).startswith(reference.log_stem):
                continue
            if has_any(flat, HISTORY):
                continue
            found.append((index, path))
    return found


def has_any(text: str, patterns: list) -> bool:
    return any(re.search(pattern, text) for pattern in patterns)


class Verdict:
    """Why a passage is (or is not) a shadow."""

    def __init__(self) -> None:
        self.currency = False
        self.history = False
        self.foreign_log = None
        self.past_date = None
        self.past_reply = None
        self.round_label = False


def classify(line: str, context: str, heading: str, reference: Reference) -> Verdict:
    """Is this passage presenting the present or recording the past?

    The currency claim and the pointer to a log are read from the LINE
    (the sentence that carries the number) => a word that belongs to a
    neighbouring paragraph never decides for the number.
    The round identity is read from the BLOCK (the quote block that
    holds the line) and from the heading => the record of a round is
    recognised however it is written.
    """
    verdict = Verdict()
    flat = normalize(context)
    flat_line = normalize(line)
    flat_heading = normalize(heading)

    verdict.currency = has_any(flat_line, CURRENCY)
    verdict.history = has_any(flat, HISTORY) or has_any(flat_heading, HISTORY)
    verdict.round_label = bool(ROUND_LABEL.search(flat) or ROUND_LABEL.search(flat_heading))

    if reference.log_stem is not None:
        for path in LOG_PATH.findall(flat_line):
            if not log_stem_of(path).startswith(reference.log_stem):
                verdict.foreign_log = path
                break

    if reference.date is not None:
        for date in dates_in(flat) + dates_in(flat_heading):
            if date != reference.date:
                verdict.past_date = date
                break

    if reference.reply is not None:
        for value in REPLY.findall(flat) + REPLY.findall(flat_heading):
            if int(value) != reference.reply:
                verdict.past_reply = int(value)
                break

    return verdict


def is_delta(context: str, start: int) -> bool:
    """Is the number before a position a DELTA ("the increase of 60")?"""
    before = normalize(context[max(0, start - 24):start])
    return has_any(before, DELTA)


# ==================================================================
# the audit
# ==================================================================
class Findings:
    """The findings of the audit => one entry per site (the file + the
    line) => the reader gets one line per shadow, not three."""

    def __init__(self) -> None:
        self.sites = {}

    def add(self, relative: str, line: int, message: str) -> None:
        self.sites.setdefault((relative, line), []).append(message)

    def list(self) -> list:
        out = []
        for (relative, line), messages in self.sites.items():
            out.append(relative + ":" + str(line) + " — " + " · ".join(messages))
        return out

    def numbers(self) -> int:
        return sum(len(messages) for messages in self.sites.values())


def audit(root: Path, verbose: bool = False) -> tuple:
    found = Findings()
    pointers = {}
    notes = []
    reference = build_reference(root)

    for problem in reference.problems:
        found.add("the published truth", 0, problem)
    if reference.total is None:
        return found.list(), notes

    notes.append(
        "the published total: " + str(reference.total) + " = " + str(reference.passed)
        + " pass + " + str(reference.failed) + " fail + " + str(reference.skipped) + " skipped"
    )
    if reference.partition:
        notes.append(
            "the published partition: "
            + " + ".join(str(value) for value in reference.partition[:4])
            + " = " + str(reference.partition[4])
        )
    if reference.log:
        notes.append("the log of the current round: " + reference.log)
    if reference.date:
        notes.append("the date of the current round: " + "-".join(str(value) for value in reference.date))

    request = newest_request(root)
    scope_kind = dict(SCOPES)
    if request is not None:
        scope_kind[request.relative_to(root).as_posix()] = "whole"

    for path in published_files(root):
        relative = path.relative_to(root).as_posix()
        raw = path.read_text(encoding="utf-8", errors="replace")

        kind = scope_kind.get(relative)
        if kind is None:
            # (b) the NAME: the record of a round that is not the current
            #     one => the whole document is a record.
            if is_record_of_a_round(path.name, reference):
                if verbose:
                    notes.append(relative + " — the record of a round (the name carries its identity)")
                continue
            # (c) the DECLARATION: the same rule for the block that
            #     names the round of the document.
            if is_record_by_declaration(raw, reference):
                if verbose:
                    notes.append(relative + " — the record of a round (the declaration names it)")
                continue
            start, end = 0, len(raw)
        else:
            start, end = scope_bounds(raw, kind)
        offset = line_of(raw, start)
        scope = normalize(raw[start:end])
        lines = scope.split("\n")

        heading = ""
        fenced = False
        for index, line in enumerate(lines):
            if re.match(r"^## (.+)$", line):
                heading = line[3:]
            if line.lstrip().startswith("```"):
                fenced = not fenced
                continue

            for name, pattern, role in CANDIDATES:
                for match in pattern.finditer(line):
                    values = [int(value) for value in match.groups() if value is not None]
                    if role == "partition":
                        if len(values) != 5:
                            continue
                        published = reference.partition
                        current = published is not None and tuple(values) == published
                        label = " + ".join(str(value) for value in values)
                    else:
                        if role == "total" and len(values) == 2:
                            # the "598/598" shape => both numbers are the total
                            if values[0] != values[1]:
                                continue
                        value = values[0]
                        if value < PROJECT_FLOOR:
                            continue
                        published = {
                            "total": reference.total,
                            "passed": reference.passed,
                        }.get(role)
                        current = value == published
                        label = str(value)

                    # (d) the FENCE: a quoted message is a record
                    if fenced:
                        if verbose:
                            notes.append(relative + ":" + str(offset + index)
                                         + " — history (a quoted message)")
                        continue

                    # The number is not the published one => it is a shadow
                    # unless the passage records the past.
                    if role == "total" and is_delta(line, match.start()):
                        continue

                    context = quote_block(lines, index)
                    verdict = classify(line, context, heading, reference)
                    block_start, block_end = quote_bounds(lines, index)
                    citations = foreign_log_citations(lines, block_start, block_end, reference)

                    if citations:
                        # The passage points at the measurement of another
                        # round => the numbers belong to that round => but
                        # if it publishes the CURRENT numbers beside it, the
                        # pointer itself is the shadow.
                        if not current:
                            if verbose:
                                notes.append(relative + ":" + str(offset + index)
                                             + " — history (the log of another round)")
                            continue
                        cited_line, cited = citations[0]
                        pointer = pointers.setdefault(
                            (relative, offset + cited_line), {"cited": cited, "numbers": []}
                        )
                        if label not in pointer["numbers"]:
                            pointer["numbers"].append(label)
                        continue

                    if current:
                        if verbose:
                            notes.append(relative + ":" + str(offset + index) + " — the published "
                                         + name + " " + label)
                        continue

                    if verdict.currency:
                        found.add(
                            relative, offset + index,
                            "the shadow " + name + " " + label + " while the published one is "
                            + str(published if published is not None else "the current partition")
                        )
                        continue

                    if verdict.history:
                        continue
                    if verdict.past_date is not None:
                        continue
                    if verdict.past_reply is not None:
                        continue
                    if verdict.round_label:
                        continue

                    found.add(
                        relative, offset + index,
                        "the shadow " + name + " " + label + " while the published one is "
                        + str(published if published is not None else "the current partition")
                    )

    for (relative, line), pointer in pointers.items():
        found.add(
            relative, line,
            "the shadow pointer: the numbers " + " / ".join(pointer["numbers"])
            + " are published beside the log of another round (" + pointer["cited"] + ")"
        )

    return found.list(), notes


def main(argv: list | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    parser.add_argument("--verbose", action="store_true", help="print the passages that were read")
    args = parser.parse_args(argv)

    findings, notes = audit(Path(args.root), verbose=args.verbose)
    for note in notes:
        print("- " + note)
    for finding in findings:
        print("FAIL " + finding)
    if findings:
        print("\n" + str(len(findings)) + " shadow number(s)")
        return 1
    print("\nSHADOW NUMBERS AUDIT OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
