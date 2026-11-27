#!/usr/bin/env python3
"""============================================================
W6-1 — باقة قرارات المالك (باقة واحدة يوقّع عليها سطراً سطراً)
------------------------------------------------------------
⭐ WHAT THIS TOOL DOES
   ① it READS the board (`docs/completion-board.json`) ⇒ the
      open items and their titles come from the single source of
      truth ⇒ never from a hand count;
   ② it READS the analysis of `tools/build-open-items.py` ⇒ the
      missing piece, the smallest step, the decision and the
      external dependency are not written here by hand;
   ③ it GUARDS the two against each other ⇒ an item of the
      board that the analysis does not cover (or an analysis of an
      item that is closed) is a FAILURE ⇒ the tool exits with
      the code 1 and writes NOTHING;
   ④ it writes three files (the pack · the signature sheet · the
      JSON) ⇒ and they are DETERMINISTIC ⇒ two runs on the
      same inputs give the same bytes (no timestamp, no counter).

⭐ THE OUTPUT (three files, one folder):
   - `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.md`
   - `docs/wave6/owner-decision-pack/SIGNATURE-SHEET.md`
   - `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.json`

⭐ THE OVERRIDES (the proofs never touch the repository):
   - `WASL_BOARD_INVENTORY` ⇒ the board of the run (a scratch board).
   - `WASL_OWNER_PACK_OUT` ⇒ the folder of the three files.
   - `WASL_OPEN_ITEMS_TOOL` ⇒ the analysis tool that is read.
   - `WASL_OWNER_DECISION_KEYS` ⇒ the file of the keys of the owner.
   - `WASL_DECISION_KEYS_CONTRACT` ⇒ the contract of the keys.

⭐ W8-4 — the decisions of the owner REACH the pack:
  ⭐ the tool READS the file of the keys (the one the owner signs) from
    a path (the argument `--decisions` or the variable
    `WASL_OWNER_DECISION_KEYS`) ⇒ and the REGISTRY of the keys from the
    contract of the wave 7 ⇒ so the name of the key and its type are
    never written by hand;
  ⭐ every open item carries its STATE: «موقّع» or «بانتظار التوقيع»
    ⇒ with the name of its key ⇒ and the file carries the digest of
    its content (the signature of the owner);
  ⭐ the file FAILS CLOSED: a missing file, a missing key, a value of
    the wrong type and a signature that does not match the content are
    all REFUSED ⇒ and the tool exits with the code 1 and writes
    NOTHING;
  ⭐ no file ⇒ the behaviour of today: every item stays open;
  ⭐⭐⭐ A SIGNED ITEM STAYS OPEN: the signature is the decision of the
    owner ⇒ the board is never touched ⇒ the numbers of the board do
    not change ⇒ the pack only SHOWS the state.

⛔ LOCAL ONLY: no network, no database, no test run.
============================================================
"""

from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from types import ModuleType

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
# ⭐⭐⭐ the board of the run (the real one by default).
BOARD = Path(
    os.environ.get("WASL_BOARD_INVENTORY", ROOT / "docs" / "completion-board.json")
)
# ⭐⭐⭐ the analysis tool that is read (the one of the repository).
ANALYSIS_TOOL = Path(
    os.environ.get("WASL_OPEN_ITEMS_TOOL", ROOT / "tools" / "build-open-items.py")
)
# ⭐⭐⭐ the folder of the three files.
OUT_DIR = Path(
    os.environ.get("WASL_OWNER_PACK_OUT", ROOT / "docs" / "wave6" / "owner-decision-pack")
)
# ⭐⭐⭐ W8-4: the CONTRACT of the keys of the owner (the registry of
# ⭐⭐⭐ the wave 7) ⇒ it may be pointed elsewhere (a proof reads a
# ⭐⭐⭐ copy) ⇒ the real contract is never touched.
CONTRACT = Path(
    os.environ.get(
        "WASL_DECISION_KEYS_CONTRACT", ROOT / "server" / "config" / "owner-decisions.ts"
    )
)
# ⭐⭐⭐ W8-4: the FILE of the keys (the one the owner signs) ⇒ the
# ⭐⭐⭐ name of the variable is the name of the contract itself ⇒ no
# ⭐⭐⭐ path ⇒ the default: every key is not decided.
DECISIONS_FILE = os.environ.get("WASL_OWNER_DECISION_KEYS", "")

# ⭐⭐⭐ W8-4: the states of a key of the owner.
STATE_SIGNED = "موقّع"
STATE_PENDING = "بانتظار التوقيع"

USAGE = """usage:
  build-owner-decision-pack.py [--decisions <file>] [--contract <file>] [--check]

  --decisions  the file of the keys of the owner (the default: the
               variable WASL_OWNER_DECISION_KEYS · no path at all ⇒
               every key is not decided)
  --contract   the contract of the keys of the owner (the default:
               server/config/owner-decisions.ts)
  --check      the mode of the guard: the pack is BUILT and the gate is
               checked (the analysis must cover exactly the open set of
               the board) ⇒ and NOTHING is written ⇒ so a guard never
               touches the disk"""

SCHEMA_VERSION = "1.0.0"

ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"

# ⭐⭐⭐ the fields that every item of the analysis must carry ⇒ a
# ⭐⭐⭐ missing one is a FAILURE (an empty cell would hide a decision).
REQUIRED_FIELDS = (
    "missing_exactly",
    "smallest_next_step",
    "decision_text",
    "decision_number",
    "decision_source",
    "external_dependency",
    "external_detail",
    "needs_owner_decision",
)


def to_arabic(value: int) -> str:
    return "".join(ARABIC_DIGITS[int(digit)] for digit in str(value))


def percent(done: int, total: int) -> float:
    return round((done / total) * 100, 1) if total else 0.0


def load_board(path: Path) -> dict:
    if not path.exists():
        raise SystemExit(f"the board is missing: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def load_analysis_tool(path: Path) -> ModuleType:
    """⭐⭐⭐ the analysis is READ from the tool of the repository."""
    if not path.exists():
        raise SystemExit(f"the analysis tool is missing: {path}")
    spec = importlib.util.spec_from_file_location("wasl_build_open_items", path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"the analysis tool could not be loaded: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def parse_arguments(argv: list[str]) -> tuple[str, Path, bool]:
    """⭐⭐⭐ THE ARGUMENTS of the run: the file of the keys and the
    ⭐⭐⭐ contract ⇒ the argument wins over the variable."""
    decisions = DECISIONS_FILE
    contract = CONTRACT
    check_only = False
    index = 0
    while index < len(argv):
        argument = argv[index]
        if argument == "--decisions":
            index += 1
            if index >= len(argv):
                raise SystemExit("the argument `--decisions` needs a path")
            decisions = argv[index]
        elif argument == "--contract":
            index += 1
            if index >= len(argv):
                raise SystemExit("the argument `--contract` needs a path")
            contract = Path(argv[index])
        elif argument == "--check":
            # ⭐⭐⭐ THE MODE OF THE GUARD: the pack is built and the gate
            #   is checked ⇒ and NOTHING is written to the disk.
            check_only = True
        elif argument in ("--help", "-h"):
            print(USAGE)
            raise SystemExit(0)
        else:
            raise SystemExit(f"the argument `{argument}` is not known")
        index += 1
    return decisions, contract, check_only


def load_decisions(
    analysis: ModuleType, decisions_path: str, contract_path: Path
) -> dict:
    """⭐⭐⭐ THE DECISIONS of the owner, read through the contract of
    ⭐⭐⭐ the analysis tool (one truth of the loader) ⇒ and a refusal
    ⭐⭐⭐ stops the tool BEFORE it writes anything."""
    loader = getattr(analysis, "load_owner_decisions", None)
    if loader is None:
        print(
            "OWNER DECISIONS GUARD FAILED: the analysis tool carries no loader of the keys",
            file=sys.stderr,
        )
        sys.exit(1)
    try:
        return loader(decisions_path, contract_path)
    except Exception as error:  # ⭐⭐⭐ the refusal of the loader
        code = getattr(error, "code", "owner_decisions_refused")
        print(f"OWNER DECISIONS GUARD FAILED: {code} ⇒ {error}", file=sys.stderr)
        sys.exit(1)


def attach_owner_states(records: list[dict], decisions: dict) -> None:
    """⭐⭐⭐ THE STATE of the key of every open item ⇒ «موقّع» or
    ⭐⭐⭐ «بانتظار التوقيع» ⇒ and the item STAYS OPEN: the signature
    ⭐⭐⭐ is the decision of the owner and the board is never touched."""
    for record in records:
        state = decisions["states"].get(record["id"])
        if state is None:
            print(
                "OWNER DECISIONS GUARD FAILED: the contract declares no key for: "
                f"{record['id']}",
                file=sys.stderr,
            )
            sys.exit(1)
        record["owner_decision_key"] = state["key"]
        record["owner_decision_type"] = state["type"]
        record["owner_decision_state"] = (
            STATE_SIGNED if state["decided"] else STATE_PENDING
        )
        record["owner_decision_decided"] = state["decided"]
        record["owner_decision_value"] = state["value"]


def value_cell(value: object) -> str:
    """⭐⭐⭐ one cell of the value of a key (a map of durations is
    ⭐⭐⭐ written as a list of «scope: days»)."""
    if value is None:
        return "—"
    if isinstance(value, bool):
        return "نعم" if value else "لا"
    if isinstance(value, dict):
        return " · ".join(f"{name}: {entry}" for name, entry in value.items())
    return str(value)


def cell(text: str) -> str:
    """⭐⭐⭐ one cell of a table: no pipe, no newline, no empty cell."""
    cleaned = " ".join(str(text).split())
    cleaned = cleaned.replace("|", "&#124;")
    cleaned = collapse_arrows(cleaned)
    return cleaned if cleaned else "—"


def collapse_arrows(text: str) -> str:
    """⭐⭐⭐ the rule of the wave: one idea per line ⇒ the repeated
    ⭐⭐⭐ arrow never stays in the same line."""
    return re.sub(r"⇒(?:[ \t]*⇒)+", "⇒", text)


def decision_key(number: str) -> str:
    """⭐⭐⭐ the key of a decision: the D-numbers it carries."""
    found = []
    for token in str(number).replace("+", " ").split():
        if token.startswith("D-") and token[2:].isdigit() and token not in found:
            found.append(token)
    return "+".join(found) if found else "بلا رقم"


def impact_closure(edges: list[tuple[str, str]], open_ids: list[str]) -> dict[str, list[str]]:
    """⭐⭐⭐ the impact order is COMPUTED (the same method as the
    ⭐⭐⭐ analysis tool: the transitive closure over the edges)."""
    direct: dict[str, list[str]] = {item_id: [] for item_id in open_ids}
    for parent, child in edges:
        if parent in direct and child in direct:
            direct[parent].append(child)

    def closure(start: str) -> list[str]:
        seen: set[str] = set()
        stack = list(direct.get(start, []))
        while stack:
            node = stack.pop()
            if node in seen:
                continue
            seen.add(node)
            stack.extend(direct.get(node, []))
        return sorted(seen)

    return {item_id: closure(item_id) for item_id in open_ids}


def build_records(board: dict, analysis: ModuleType) -> tuple[list[dict], dict]:
    """⭐⭐⭐ the records of the pack: one record per OPEN item."""
    items = board.get("items", [])
    open_items = [item for item in items if item.get("done") is not True]
    open_ids = [str(item.get("id", "")) for item in open_items]
    table = analysis.ANALYSIS

    # ---------------------------------------------------------------
    # ⭐⭐⭐ THE GUARD: the analysis must cover EXACTLY the open set.
    # ---------------------------------------------------------------
    missing = sorted(set(open_ids) - set(table))
    extra = sorted(set(table) - set(open_ids))
    if missing or extra:
        message = (
            "the analysis does not match the board: "
            f"missing={missing} extra={extra}"
        )
        print(f"OWNER PACK GUARD FAILED: {message}", file=sys.stderr)
        sys.exit(1)

    # ---------------------------------------------------------------
    # ⭐⭐⭐ every field of every item must be there (no empty cell).
    # ---------------------------------------------------------------
    for item_id in open_ids:
        record = table[item_id]
        for field in REQUIRED_FIELDS:
            if field not in record:
                print(
                    f"OWNER PACK GUARD FAILED: the item {item_id} carries no field {field}",
                    file=sys.stderr,
                )
                sys.exit(1)

    closure = impact_closure(list(analysis.EDGES), open_ids)

    records = []
    for item in open_items:
        item_id = str(item.get("id", ""))
        record = table[item_id]
        records.append(
            {
                "id": item_id,
                "title": str(item.get("title", "")),
                "area": str(item.get("area", "")),
                "missing_exactly": str(record["missing_exactly"]),
                "smallest_next_step": str(record["smallest_next_step"]),
                "decision_required": str(record["decision_text"]),
                "decision_number": str(record["decision_number"]),
                "decision_key": decision_key(record["decision_number"]),
                "decision_source": str(record["decision_source"]),
                "external_dependency": {
                    "type": str(record["external_dependency"]),
                    "detail": str(record["external_detail"]),
                },
                "needs_owner_signature": bool(record["needs_owner_decision"]),
                "category": str(record["category"]),
                "category_label": str(
                    analysis.CATEGORY_LABEL.get(record["category"], record["category"])
                ),
                "exists_verdict": str(record["exists_verdict"]),
                "evidence": [str(line) for line in record["exists_evidence"]],
                "unlocks_transitive": closure[item_id],
                "unlocks_transitive_count": len(closure[item_id]),
            }
        )

    done = len([item for item in items if item.get("done") is True])
    total = len(items)
    signature = len([record for record in records if record["needs_owner_signature"]])
    category_counts = Counter(record["category"] for record in records)
    dependency_counts = Counter(
        record["external_dependency"]["type"] for record in records
    )
    verdict_counts = Counter(record["exists_verdict"] for record in records)
    decision_counts = Counter(record["decision_key"] for record in records)

    totals = {
        "board_total_items": total,
        "board_done": done,
        "board_open": len(records),
        "board_percent": percent(done, total),
        "needs_owner_signature": signature,
        "does_not_need_owner_signature": len(records) - signature,
        "by_category": {
            key: category_counts.get(key, 0) for key in analysis.CATEGORY_LABEL
        },
        "by_external_dependency": dict(sorted(dependency_counts.items())),
        "by_exists_verdict": {
            "yes": verdict_counts.get("yes", 0),
            "partial": verdict_counts.get("partial", 0),
            "no": verdict_counts.get("no", 0),
        },
        "by_decision_key": dict(sorted(decision_counts.items())),
        "decision_fanout": {
            key: sorted(value) for key, value in analysis.DECISION_FANOUT.items()
        },
    }
    return records, totals


def render_pack(records: list[dict], totals: dict) -> str:
    lines: list[str] = []
    lines.append("# ⭐ باقة قرارات المالك — WASL AI")
    lines.append("")
    lines.append(
        "> ⭐ **هذا الملف مُولَّد**: ⭐ `python3 tools/build-owner-decision-pack.py` "
        "⇒ ولا يُكتب بخط اليد ⇒ فلا رقم فيه إلا وهو مُشتقّ."
    )
    lines.append(
        "> ⭐ **المصدر**: ⭐ `docs/completion-board.json` (اللوحة · المصدر الوحيد "
        "لأرقام البنود) ⇐ ⭐ وتحليل `tools/build-open-items.py` (ما الناقص · أصغر خطوة "
        "· القرار · الاعتماد الخارجي)."
    )
    lines.append(
        "> ⭐ **الحارس**: ⭐ البند المفتوح يظهر **مرة واحدة** ⇒ والبند المغلق "
        "**لا يظهر** ⇒ وأي انحراف بين اللوحة والتحليل يوقف المولّد بالرمز 1 "
        "قبل أن يكتب أي ملف."
    )
    lines.append(
        f"> ⭐ **الانتظار**: ⭐ **{to_arabic(totals['board_open'])}** بنداً مفتوحاً "
        f"(من {to_arabic(totals['board_total_items'])} بنداً في اللوحة) ⇒ "
        f"**{to_arabic(totals['needs_owner_signature'])}** منها تنتظر توقيعك ⇒ "
        f"و**{to_arabic(totals['does_not_need_owner_signature'])}** لا يحتاج توقيعاً مستقلاً."
    )
    lines.append("")

    lines.append("## ١. ⭐⭐⭐ كيف تُقرأ الباقة")
    lines.append("")
    lines.append("- ⭐ **سطر واحد = بند واحد** ⇒ والبند المغلق لا يرد في أي سطر.")
    lines.append(
        "- ⭐ **«توقيع المالك»** هي الخانة التي تنتظر قرارك ⇒ و«رقم القرار» "
        "مرجعه `docs/OWNER-DECISIONS-WAVE2.md` (D-1..D-7)."
    )
    lines.append(
        "- ⭐ **«الاعتماد الخارجي»** هو ما لا تملكه ⇒ (مزوّد · مستضيف · محامٍ · "
        "عميل · صلاحية توكن · مراجع بشري · لا شيء)."
    )
    lines.append(
        "- ⭐ **ورقة التوقيع** في `docs/wave6/owner-decision-pack/SIGNATURE-SHEET.md` "
        "⇒ وكل بند فيها سطر واحد بخانات فارغة."
    )
    lines.append("")

    lines.append(f"## ٢. ⭐⭐⭐ البنود المفتوحة ({to_arabic(totals['board_open'])})")
    lines.append("")
    lines.append(
        "| المعرّف | العنوان | ما الناقص بالضبط | أصغر خطوة | القرار المطلوب | "
        "الاعتماد الخارجي | توقيع المالك | رقم القرار | حالة القرار |"
    )
    lines.append("|---|---|---|---|---|---|---|---|---|")
    for record in records:
        signature_cell = "نعم" if record["needs_owner_signature"] else "لا"
        lines.append(
            "| `{id}` | {title} | {missing} | {step} | {decision} | {dependency} | "
            "{signature} | {number} | {state} |".format(
                id=cell(record["id"]),
                title=cell(record["title"]),
                missing=cell(record["missing_exactly"]),
                step=cell(record["smallest_next_step"]),
                decision=cell(record["decision_required"]),
                dependency=cell(record["external_dependency"]["type"]),
                signature=signature_cell,
                number=cell(record["decision_number"]),
                state=cell(record["owner_decision_state"]),
            )
        )
    lines.append("")

    lines.append("## ٣. ⭐⭐⭐ أرقام الباقة (كلها مُشتقّة)")
    lines.append("")
    lines.append(
        "> ⭐ أرقام هذا القسم **لاتينية** عمداً ⇒ فهي تُقارَن آلياً باللوحة ⇒ "
        "وكل نسبة مكتوبة مع أساسها."
    )
    lines.append("")
    lines.append(
        "- البنود في اللوحة: "
        f"{totals['board_total_items']} (المصدر: `docs/completion-board.json` ⇒ `items`)"
    )
    lines.append(
        "- البنود المُنجَزة: "
        f"{totals['board_done']} (المصدر: نفس اللوحة ⇒ `done = true`)"
    )
    lines.append(
        "- البنود المفتوحة: "
        f"{totals['board_open']} (المصدر: نفس اللوحة ⇒ `done` ليس `true`)"
    )
    lines.append(
        "- نسبة اللوحة: "
        f"{totals['board_percent']}% (الأساس: {totals['board_done']} من "
        f"{totals['board_total_items']} ⇒ نفس اللوحة)"
    )
    lines.append(
        "- بنود تنتظر توقيعاً: "
        f"{totals['needs_owner_signature']} (المصدر: تحليل "
        "`tools/build-open-items.py` ⇒ `needs_owner_decision` = true)"
    )
    lines.append(
        "- بنود بلا توقيع مستقل: "
        f"{totals['does_not_need_owner_signature']} (المصدر: نفس التحليل ⇒ "
        "`needs_owner_decision` = false)"
    )
    lines.append("")

    lines.append("## ٤. ⭐⭐⭐ البنود التي لا تحتاج توقيعاً مستقلاً")
    lines.append("")
    for record in records:
        if record["needs_owner_signature"]:
            continue
        lines.append(
            "- `{id}` — {title} ⇒ {step} ⇒ الاعتماد: {dependency} ⇒ رقم القرار: {number}".format(
                id=cell(record["id"]),
                title=cell(record["title"]),
                step=cell(record["smallest_next_step"]),
                dependency=cell(record["external_dependency"]["type"]),
                number=cell(record["decision_number"]),
            )
        )
    lines.append("")

    lines.append("## ٥. ⭐⭐⭐ الترتيب حسب الأثر (يبدأ من هنا)")
    lines.append("")
    lines.append(
        "> ⭐ الأثر **محسوب**: ⭐ عدد البنود التي يفتحها البند إغلاقاً غير مباشر "
        "(الإغلاق المتعدّي على حوافّ `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` §4)."
    )
    lines.append("")
    lines.append("| المعرّف | العنوان | يفتح (غير مباشر) | عدد البنود |")
    lines.append("|---|---|---|---:|")
    by_impact = sorted(
        records,
        key=lambda record: (-record["unlocks_transitive_count"], record["id"]),
    )
    for record in by_impact:
        lines.append(
            "| `{id}` | {title} | {unlocks} | {count} |".format(
                id=cell(record["id"]),
                title=cell(record["title"]),
                unlocks=cell(", ".join(record["unlocks_transitive"])) or "—",
                count=record["unlocks_transitive_count"],
            )
        )
    lines.append("")

    lines.append("## ٦. ⭐⭐⭐ الدليل سطراً لكل بند (من تحليل `tools/build-open-items.py`)")
    lines.append("")
    for record in records:
        head = record["evidence"][0] if record["evidence"] else "—"
        lines.append(f"- `{record['id']}` ⇒ {cell(head)}")
    lines.append("")
    lines.extend(render_owner_section(records, totals))
    return collapse_arrows("\n".join(lines))


def render_owner_section(records: list[dict], totals: dict) -> list[str]:
    """⭐⭐⭐ THE SECTION of the state of the keys of the owner ⇒ and it
    ⭐⭐⭐ says the rule in its first line: a signed item STAYS OPEN in
    ⭐⭐⭐ the board ⇒ the signature is the decision of the owner and the
    ⭐⭐⭐ structure closes nothing."""
    owner = totals["owner_decisions"]
    lines: list[str] = []
    lines.append("## ٧. ⭐⭐⭐ حالة قرارات المالك (مفاتيح البنود المفتوحة)")
    lines.append("")
    lines.append(
        "> ⭐⭐⭐ **القاعدة**: ⭐ البند الموقّع **يبقى مفتوحاً في اللوحة** ⇒ "
        "التوقيع قرار المالك ⇒ والبنية لا تُغلق بنداً ولا تُعدّل الأرقام المنشورة ⇒ "
        "فلا يتغيّر عدد البنود المفتوحة ولا نسبة اللوحة."
    )
    lines.append("")
    lines.append(
        "> ⭐ **مصدر الحالة**: ⭐ ملف المفاتيح الذي يوقّعه المالك ⇒ "
        "واسم المفتاح ونوعه من سجل المفاتيح (الموجة السابعة) ⇒ فلا اسم ولا نوع "
        "مكتوب بخط اليد."
    )
    lines.append("")
    lines.append("| البيان | القيمة |")
    lines.append("|---|---|")
    lines.append(f"| مصدر الحالة | {cell(owner['source'])} |")
    if owner["source"] == "file":
        lines.append(f"| مسار الملف | `{cell(owner['path'])}` |")
        lines.append(f"| موقّع بواسطة | {cell(owner['signed_by'])} |")
        lines.append(f"| وقت التوقيع | {cell(owner['signed_at'])} |")
        lines.append(f"| بصمة الملف | `{cell(owner['digest'])}` |")
    lines.append(f"| مفاتيح السجل | {owner['keys']} |")
    lines.append(f"| بنود موقّعة | {owner['decided']} |")
    lines.append(f"| بنود بانتظار التوقيع | {owner['undecided']} |")
    lines.append("")
    signed = [record for record in records if record["owner_decision_decided"]]
    if signed:
        lines.append("### ⭐⭐⭐ البنود الموقّعة (وقيمها)")
        lines.append("")
        lines.append("| المعرّف | المفتاح | نوع القيمة | القيمة الموقّعة |")
        lines.append("|---|---|---|---|")
        for record in signed:
            lines.append(
                "| `{id}` | `{key}` | `{type}` | {value} |".format(
                    id=cell(record["id"]),
                    key=cell(record["owner_decision_key"]),
                    type=cell(record["owner_decision_type"]),
                    value=cell(value_cell(record["owner_decision_value"])),
                )
            )
        lines.append("")
    else:
        lines.append("### ⭐⭐⭐ البنود الموقّعة")
        lines.append("")
        lines.append("- ⭐ لا بند موقّع بعد ⇒ كل البنود المفتوحة بانتظار التوقيع.")
        lines.append("")
    pending = [record["id"] for record in records if not record["owner_decision_decided"]]
    lines.append(
        "- ⭐ بنود بانتظار التوقيع: "
        + (" · ".join(pending) if pending else "لا شيء")
    )
    lines.append("")
    return lines


def render_signature_sheet(records: list[dict], totals: dict) -> str:
    lines: list[str] = []
    lines.append("# ⭐ ورقة توقيع قرارات المالك — WASL AI")
    lines.append("")
    lines.append(
        "> ⭐ **هذه الورقة مُولَّدة**: ⭐ `python3 tools/build-owner-decision-pack.py` "
        "⇒ ولا تُكتب بخط اليد."
    )
    lines.append(
        "> ⭐ **المصدر**: ⭐ `docs/completion-board.json` + تحليل "
        "`tools/build-open-items.py` ⇒ والخانات **فارغة عمداً** ⇒ والقرار "
        "للمالك وحده."
    )
    lines.append(
        f"> ⭐ **الانتظار**: ⭐ **{to_arabic(totals['needs_owner_signature'])}** سطراً "
        f"(من {to_arabic(totals['board_open'])} بنداً مفتوحاً) ⇒ وكل سطر بند واحد لا يتكرّر."
    )
    lines.append(
        "> ⭐ **القاعدة**: ⭐ التوقيع هنا لا يرفع الجاهزية الرسمية ولا يغيّر التقدير "
        "المعتمد ⇒ ونفس قاعدة `docs/OWNER-DECISIONS-WAVE2.md`."
    )
    lines.append(
        "> ⭐⭐⭐ **البند الموقّع يبقى مفتوحاً في اللوحة**: ⭐ التوقيع قرار المالك ⇒ "
        "والبنية لا تُغلق بنداً ⇒ فالبنود الموقّعة تُعلَّم هنا ولا تُشطب من اللوحة."
    )
    lines.append("")
    lines.append("## ⭐⭐⭐ كيف توقّع")
    lines.append("")
    lines.append(
        "- ⭐ لكل سطر: ⭐ ضع علامة في «القيمة المختارة» ⇒ ثم اكتب التاريخ ⇒ "
        "ثم ملاحظة (اختياري)."
    )
    lines.append(
        "- ⭐ القيمة المختارة: ⭐ ☐ موافق ☐ موافق بقيمة أخرى ☐ مرفوض ☐ مؤجَّل ⇒ "
        "و«موافق بقيمة أخرى» ⇒ اكتب قيمتها في خانة الملاحظة."
    )
    lines.append(
        "- ⭐ السطر الذي يحمل «موقّع» ⇒ وقّعه المالك فعلاً ⇒ وقيمته في ملف المفاتيح "
        "الموسوم ببصمة صالحة ⇒ والبند يبقى مفتوحاً."
    )
    lines.append(
        "- ⭐ الدليل الكامل لكل بند في §٦ من "
        "`docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.md`."
    )
    lines.append("")
    lines.append(
        "| # | المعرّف | العنوان | ما الناقص بالضبط | القرار المطلوب | رقم القرار | "
        "الاعتماد الخارجي | القيمة المختارة | التاريخ | ملاحظة |"
    )
    lines.append("|---|---|---|---|---|---|---|---|---|---|")
    number = 0
    for record in records:
        if not record["needs_owner_signature"]:
            continue
        number += 1
        if record["owner_decision_decided"]:
            choice = "موقّع — {value}".format(
                value=cell(value_cell(record["owner_decision_value"]))
            )
        else:
            choice = "☐ موافق ☐ موافق بقيمة أخرى ☐ مرفوض ☐ مؤجَّل"
        lines.append(
            "| {n} | `{id}` | {title} | {missing} | {decision} | {decision_number} | "
            "{dependency} | {choice} |  |  |".format(
                n=to_arabic(number),
                id=cell(record["id"]),
                title=cell(record["title"]),
                missing=cell(record["missing_exactly"]),
                decision=cell(record["decision_required"]),
                decision_number=cell(record["decision_number"]),
                dependency=cell(record["external_dependency"]["type"]),
                choice=choice,
            )
        )
    lines.append("")
    return collapse_arrows("\n".join(lines))


def build_payload(records: list[dict], totals: dict) -> dict:
    return {
        "schema_version": SCHEMA_VERSION,
        "generated_by": "wave6/w6-1-owner-pack/build-owner-decision-pack.py",
        "source_of_truth": "docs/completion-board.json (read-only)",
        "analysis_source": "tools/build-open-items.py",
        "totals": totals,
        "items": records,
    }


def main() -> None:
    decisions_path, contract_path, check_only = parse_arguments(sys.argv[1:])
    board = load_board(BOARD)
    analysis = load_analysis_tool(ANALYSIS_TOOL)
    records, totals = build_records(board, analysis)

    # ---------------------------------------------------------------
    # ⭐⭐⭐ W8-4: the decisions of the owner (the file of the keys)
    # ⭐⭐⭐ ⇒ it FAILS CLOSED ⇒ and nothing is written when it fails.
    # ---------------------------------------------------------------
    decisions = load_decisions(analysis, decisions_path, contract_path)
    attach_owner_states(records, decisions)
    totals["owner_decisions"] = {
        "source": decisions["source"],
        "path": decisions["path"],
        "schema": decisions["schema"],
        "signed": decisions["signed"],
        "signed_by": decisions["signed_by"],
        "signed_at": decisions["signed_at"],
        "signature": decisions["signature"],
        "digest": decisions["digest"],
        "keys": len(decisions["states"]),
        "decided": decisions["decided_count"],
        "undecided": decisions["undecided_count"],
        "decided_ids": sorted(
            identifier
            for identifier, state in decisions["states"].items()
            if state["decided"]
        ),
        "board_open_after": totals["board_open"],
        "board_done_after": totals["board_done"],
    }

    pack = render_pack(records, totals)
    sheet = render_signature_sheet(records, totals)
    payload = build_payload(records, totals)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pack_path = OUT_DIR / "OWNER-DECISION-PACK.md"
    sheet_path = OUT_DIR / "SIGNATURE-SHEET.md"
    json_path = OUT_DIR / "OWNER-DECISION-PACK.json"
    if check_only:
        # ⭐⭐⭐ THE MODE OF THE GUARD: everything is built and checked
        #   ⇒ and NOTHING is written ⇒ so the guard leaves no trace.
        print("=== the check mode ⇒ nothing was written ===")
    else:
        pack_path.write_text(pack, encoding="utf-8")
        sheet_path.write_text(sheet, encoding="utf-8")
        json_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    print("=== the board (read-only) ===")
    print(
        f"the board: {totals['board_done']}/{totals['board_total_items']}"
        f" = {totals['board_percent']}% ⇒ open: {totals['board_open']}"
    )
    print("=== the pack ===")
    print(f"the items of the pack: {totals['board_open']}")
    print(f"the ones that wait for a signature: {totals['needs_owner_signature']}")
    print(f"the ones without an independent signature: {totals['does_not_need_owner_signature']}")
    # ⭐⭐⭐ W8-4: the state of the keys of the owner.
    owner = totals["owner_decisions"]
    print("=== the decisions of the owner ===")
    print(f"the source: {owner['source']}")
    print(f"the keys of the registry: {owner['keys']}")
    print(f"the signed: {owner['decided']}")
    print(f"the awaiting a signature: {owner['undecided']}")
    if owner["source"] == "file":
        print(f"the signed by: {owner['signed_by']}")
        print(f"the signed at: {owner['signed_at']}")
        print(f"the digest: {owner['digest']}")
    print("the board after the signatures (unchanged): "
          f"{owner['board_done_after']}/{totals['board_total_items']}"
          f" ⇒ open: {owner['board_open_after']}")
    if check_only:
        print("=== the check mode ⇒ nothing was written ===")
    else:
        print(f"=== written: {pack_path}")
        print(f"=== written: {sheet_path}")
        print(f"=== written: {json_path}")


if __name__ == "__main__":
    main()
