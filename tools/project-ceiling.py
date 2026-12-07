#!/usr/bin/env python3
"""============================================================
B8 — the ceiling of the owner's decisions (سقف قرارات المالك)
------------------------------------------------------------
⭐⭐ WHAT THIS TOOL DOES
   it imports the REPO'S OWN board tool (tools/completion_board.py)
   and computes every number from its functions ⇒ ⇒ ⇒ the numbers
   are never written by hand.
   it never writes the repo ⇒ ⇒ ⇒ the repo stays read-only.

   the scenarios are built on an IN-MEMORY COPY of the inventory
   ⇒ ⇒ ⇒ the file on disk is never touched.

   the domain measure reads the disk ⇒ ⇒ ⇒ so a capability that
   claims a file that does NOT exist is NOT counted ⇒ ⇒ ⇒ and the
   projection tree (VIRTUAL) shows exactly what would have to be
   built for a ceiling number to appear.

⭐⭐ THE SCENARIOS
   S0  as the owner sees it right now (the working tree, not HEAD)
   S1  the owner's signature alone + the local work it allows
   S2  every decision + every external dependency satisfied
   S3  what never moves (forbidden by the rules in force)

⭐⭐ LOCAL ONLY: no network, no database, no external service.
============================================================
"""

from __future__ import annotations

import contextlib
import copy
import importlib.util
import json
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
# the repo root: the env var wins, then the parent (when this script sits
# inside the repo's own tools/), then the measured path
REPO = pathlib.Path(
    os.environ.get(
        "WASL_REPO",
        str(HERE.parent if (HERE.parent / "tools" / "completion_board.py").exists()
            else "/workspace/wasl-ai"),
    )
)
BOARD_TOOL = REPO / "tools" / "completion_board.py"
INVENTORY = REPO / "docs" / "completion-board.json"

# ------------------------------------------------------------
# load the repo's own tool (the numbers come from ITS functions)
# ------------------------------------------------------------
spec = importlib.util.spec_from_file_location("wasl_completion_board", BOARD_TOOL)
cb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cb)

# ------------------------------------------------------------
# the virtual files: what would have to EXIST on the disk for a
# ceiling number to appear. they do NOT exist in the repo.
# ------------------------------------------------------------
VIRTUAL: set[str] = set()
_real_exists = pathlib.Path.exists


def _patched_exists(self) -> bool:
    if str(self) in VIRTUAL:
        return True
    return _real_exists(self)


@contextlib.contextmanager
def with_virtual(paths: set[str]):
    """Run the repo's function with a set of 'would exist' files."""
    global VIRTUAL
    saved = VIRTUAL
    VIRTUAL = set(paths)
    pathlib.Path.exists = _patched_exists
    try:
        yield
    finally:
        pathlib.Path.exists = _real_exists
        VIRTUAL = saved


# ------------------------------------------------------------
# the open board items, classified (the classification is taken
# from the documents: see DECISION-IMPACT-MAP.md for the quotes)
# ------------------------------------------------------------
# ⭐⭐ THE BUCKETS — taken from the audit's own classification
# (BOARD-RECONCILIATION.md §3-1 · §3-2 · §3-3), minus the four
# items that were registered after the audit (pf-21 · pf-26 · pf-30 · pf-33)

# bucket 1: local work only ⇒ no external party, no provider, no money
BUCKET_LOCAL = {
    "pf-17": "تنبيه يصل فعلاً (يُجرَّب) — المعيار محقَّق محلياً",
    "pf-23": "تشغيل آلي على كل commit (صلاحية التوكن + تصحيح BASELINE_LOG)",
    "pf-24": "قائمة مراجعة موقّعة (توقيع المالك)",
    "pf-28": "واجهة بلغة ثانية (تأجيلٌ بالاختيار لا بالقرار)",
    "pf-32": "توثيق منشور ومراجع",
}

# bucket 2: the owner / a provider / a lawyer ⇒ an external dependency
BUCKET_EXTERNAL = {
    "pf-08": "مزوّد هوية حقيقي (D-4) + عزل مُقاس بين حسابين",
    "pf-09": "مزوّد استضافة (D-3) + نطاق + TLS + منطقة",
    "pf-10": "حدود مكتوبة + اختبار عزل في الإنتاج (D-4 + D-3)",
    "pf-11": "أرقام الاحتفاظ معتمدة في الإعدادات (D-7)",
    "pf-18": "مزوّد أسرار + اشتراك",
    "pf-19": "مزوّد تخزين + استعادة على بيئة نظيفة",
    "pf-20": "قيم RPO/RTO مكتوبة في قرار معتمَد (D-7)",
    "pf-25": "قائمة اعتماديات + رأي مكتوب (محامي · D-2)",
    "pf-27": "تقرير بأرقام سعة (يحتاج pf-16)",
    "pf-29": "فاتورة واحدة لكل شركة (بعد أول عميل + عقد)",
    "pf-31": "جدول مناوبة + قناة نداء (D-7: من يستجيب)",
}

# bucket 3: the rules in force forbid them ⇒ the owner decision lifts the rule
BUCKET_RULE_LIFTED = {
    "pf-12": "بيانات عملاء حقيقية (D-1 + D-2 + تصريح صريح)",
    "pf-13": "محادثة حقيقية واحدة (D-5 + حساب أعمال)",
    "pf-15": "سقف تكلفة معتمد (D-7) + تصريح شراء (D-3)",
    "pf-16": "‎/api/health‎ = 200 من خارج الجهاز (D-3 + pf-09)",
    "pf-22": "دِرل يعمل (D-3 + قرار جديد + مُشغِّل فيه Docker)",
}

# bucket 4: they never move under the rules in force
BUCKET_NEVER = {
    "pf-14": "ذكاء اصطناعي خارجي ⛔ — ولا قرار من D-1..D-10 يفتحه (D-6 يقرّر عكسه)",
    "pf-34": "ترقية النواة — التجميد مرفوع (D-098 · ٢٩ نوفمبر ٢٠٢٦) ⇒ والإغلاق يحتاج رقعة مسجّلة بنصّ صريح من المالك",
    "pf-35": "توسيع src/core — التجميد مرفوع (D-098 · ٢٩ نوفمبر ٢٠٢٦) ⇒ والتوسيع يحتاج نصّاً صريحاً يفتح ROLE_CAPABILITIES",
}


def inventory() -> dict:
    return json.loads(INVENTORY.read_text(encoding="utf-8"))


def mark(items: dict, done_ids: set[str]) -> dict:
    """Return a copy of the inventory with the given ids marked done."""
    inv = copy.deepcopy(items)
    for item in inv.get("items", []):
        if item.get("id") in done_ids:
            item["done"] = True
            item["round"] = "B8-projection"
            item["evidence"] = "B8-projection (the evidence that would have to exist)"
    return inv


def board_line(inv: dict) -> str:
    computed = cb.compute(inv)
    parts = []
    for area in computed["areas"]:
        parts.append(f"{area['name']} {area['done']}/{area['total']}")
    return (
        f"{computed['done']}/{computed['total']} = {computed['percent']:.1f}%  "
        f"[{' · '.join(parts)}]"
    )


def domains_line(inv: dict, rows: bool = False) -> str:
    computed = cb.compute_domains(inv)
    head = (
        f"{computed['weighted_percent']:.1f}%  "
        f"(مراجَع {computed['reviewed']} · بانتظار مراجعة {computed['pending_review']})"
    )
    if not rows:
        return head
    detail = []
    for row in computed["rows"]:
        mark = "✳️" if row["needs_review"] else "  "
        detail.append(
            f"      {mark} {row['id']:<13} {row['done']}/{row['total']} = {row['percent']:.1f}%"
            + ("  (يحتاج إعادة تقييم)" if row["needs_review"] else "")
        )
    return head + "\n" + "\n".join(detail)


def main() -> int:
    base = inventory()
    print("=" * 78)
    print("B8 — السقف محسوب بدوال المستودع نفسها (tools/completion_board.py)")
    print(f"المستودع: {REPO} · HEAD: e3b4b07 · الشجرة الحالية (غير مرفوعة)")
    print("=" * 78)

    print("\n--- S0 : الحالة الآن (كما يراها المالك) ---")
    print("  القائمة الداخلية : ", board_line(base))
    print("  المجالات        : ", domains_line(base))

    s1 = mark(base, set(BUCKET_LOCAL))
    print("\n--- S1 : + السلة الأولى (عمل محلي فقط · بلا قرار من D-1..D-10) ---")
    print("  القائمة الداخلية : ", board_line(s1))
    print("  بنود تُقفل      : ", " · ".join(sorted(BUCKET_LOCAL)))

    s2 = mark(base, set(BUCKET_LOCAL) | set(BUCKET_EXTERNAL))
    print("\n--- S2 : + السلة الثانية (المالك أو مزوّد أو محامٍ) ---")
    print("  القائمة الداخلية : ", board_line(s2))
    print("  بنود تُقفل      : ", " · ".join(sorted(BUCKET_EXTERNAL)))

    s3 = mark(base, set(BUCKET_LOCAL) | set(BUCKET_EXTERNAL) | set(BUCKET_RULE_LIFTED))
    print("\n--- S3 : + السلة الثالثة (ما يرفعه قرار المالك من القواعد) = السقف ---")
    print("  القائمة الداخلية : ", board_line(s3))
    print("  بنود تُقفل      : ", " · ".join(sorted(BUCKET_RULE_LIFTED)))
    print("  ما لا يتحرك      : ", " · ".join(sorted(BUCKET_NEVER)))

    # ---------------------------------------------------------
    # the domains: the measure reads the disk ⇒ the only way a
    # domain number moves is a file that REALLY exists
    # ---------------------------------------------------------
    print("\n" + "=" * 78)
    print("المجالات الاثنا عشر — كل صف يحتاج ملفاً حقيقياً على القرص")
    print("=" * 78)

    d0 = copy.deepcopy(base)
    print("\nD0  كما هي :", domains_line(d0))

    # D1: the knowledge capability (the files exist today)
    d1 = copy.deepcopy(base)
    for dom in d1["commercial_domains"]:
        for cap in dom["capabilities"]:
            if cap["id"] == "kno-source":
                cap["needs_review"] = False
                cap["evidence"] = [
                    "server/knowledge/answer.ts",
                    "tests/knowledge/kno-source.test.ts",
                ]
    print("D1  + مصدر المعرفة (ملفاه موجودان اليوم) :", domains_line(d1, rows=True))

    # D2: the staff capability ⇒ it needs a written boundaries doc
    d2 = copy.deepcopy(d1)
    for dom in d2["commercial_domains"]:
        for cap in dom["capabilities"]:
            if cap["id"] == "rol-bridge":
                cap["needs_review"] = False
                cap["evidence"] = [
                    "server/tickets/policy.ts",
                    "tests/server/foundation-ticket-rights.test.ts",
                    "docs/production/ticket-rights-boundaries.md",
                ]
    print("D2  + جسر الصلاحيات (بلا وثيقة الحدود ⇒ لا يُحتسب) :", domains_line(d2, rows=True))
    with with_virtual({str(cb.ROOT / "docs/production/ticket-rights-boundaries.md")}):
        print("D2' + جسر الصلاحيات (مع وثيقة الحدود موجودة) :", domains_line(d2, rows=True))

    # D3: the channels capability ⇒ it needs a real integration
    d3 = copy.deepcopy(d2)
    for dom in d3["commercial_domains"]:
        for cap in dom["capabilities"]:
            if cap["id"] == "chn-whatsapp":
                cap["needs_review"] = False
                cap["evidence"] = [
                    "server/channels/whatsapp.ts",
                    "tests/server/channels/whatsapp.test.ts",
                ]
    with with_virtual(
        {
            str(cb.ROOT / "docs/production/ticket-rights-boundaries.md"),
            str(cb.ROOT / "server/channels/whatsapp.ts"),
            str(cb.ROOT / "tests/server/channels/whatsapp.test.ts"),
        }
    ):
        print("D3  + قناة واتساب (مع الملفات ⇒ السقف الأقصى للمجالات) :", domains_line(d3, rows=True))

    # ---------------------------------------------------------
    # the readiness 9/21 (EA-001..EA-007) and the estimate
    # ---------------------------------------------------------
    print("\n" + "=" * 78)
    print("المقياسان الثالث والرابع — لا يحسبهما هذا الجهاز")
    print("=" * 78)
    series = base.get("project_estimate", [])
    owner_rows = [r for r in series if r.get("status") == "owner"]
    print(f"التقدير المعتمد : {owner_rows[-1]['value'] if owner_rows else '—'}%"
          "  (سلسلة في الجرد · تتغيّر بتوقيع المالك فقط)")
    print(f"آخر سطر في السلسلة: {series[-1].get('round')} = {series[-1].get('value')}% "
          f"({series[-1].get('status')})")
    print("الجاهزية الرسمية : 9/21 (EA-001..EA-007 × 3) — تُقاس بالتنفيذ لا بالقرار")

    return 0


if __name__ == "__main__":
    sys.exit(main())
