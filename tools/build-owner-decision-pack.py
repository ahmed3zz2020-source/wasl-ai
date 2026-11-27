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
        "الاعتماد الخارجي | توقيع المالك | رقم القرار |"
    )
    lines.append("|---|---|---|---|---|---|---|---|")
    for record in records:
        signature_cell = "نعم" if record["needs_owner_signature"] else "لا"
        lines.append(
            "| `{id}` | {title} | {missing} | {step} | {decision} | {dependency} | "
            "{signature} | {number} |".format(
                id=cell(record["id"]),
                title=cell(record["title"]),
                missing=cell(record["missing_exactly"]),
                step=cell(record["smallest_next_step"]),
                decision=cell(record["decision_required"]),
                dependency=cell(record["external_dependency"]["type"]),
                signature=signature_cell,
                number=cell(record["decision_number"]),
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
    return collapse_arrows("\n".join(lines))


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
        lines.append(
            "| {n} | `{id}` | {title} | {missing} | {decision} | {decision_number} | "
            "{dependency} | ☐ موافق ☐ موافق بقيمة أخرى ☐ مرفوض ☐ مؤجَّل |  |  |".format(
                n=to_arabic(number),
                id=cell(record["id"]),
                title=cell(record["title"]),
                missing=cell(record["missing_exactly"]),
                decision=cell(record["decision_required"]),
                decision_number=cell(record["decision_number"]),
                dependency=cell(record["external_dependency"]["type"]),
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
    board = load_board(BOARD)
    analysis = load_analysis_tool(ANALYSIS_TOOL)
    records, totals = build_records(board, analysis)

    pack = render_pack(records, totals)
    sheet = render_signature_sheet(records, totals)
    payload = build_payload(records, totals)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pack_path = OUT_DIR / "OWNER-DECISION-PACK.md"
    sheet_path = OUT_DIR / "SIGNATURE-SHEET.md"
    json_path = OUT_DIR / "OWNER-DECISION-PACK.json"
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
    print(f"=== written: {pack_path}")
    print(f"=== written: {sheet_path}")
    print(f"=== written: {json_path}")


if __name__ == "__main__":
    main()
