#!/usr/bin/env python3
"""============================================================
W4-4 — باني بيانات البنود غير المنجزة (العدد من اللوحة)
------------------------------------------------------------
⭐ WHAT THIS DOES
   ① it READS the board (`docs/completion-board.json`) and keeps
      ONLY the items whose `done` is false ⇒ the open items come
      from the single source of truth, never from a hand count;
   ② it holds, for every open item, the analysis that a human
      wrote with a line of evidence for each claim;
   ③ it computes the DEPENDENCY GRAPH from the edges declared in
      `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` §4 (the column
      «يعتمد على») and prints the transitive closure ⇒ the
      impact order is computed, not guessed;
   ④ it writes `open-items.json` — and NOTHING else in the
      repository ⇒ the repository is never touched.

⭐ W10-2 — the check mode (the guard that writes nothing):
  ⭐ the flag `--check` builds the WHOLE result in memory and PRINTS it
    ⇒ and it writes NO file at all
    ⇒ so the guard runs on every push and leaves no trace on the disk;
  ⭐ the default behaviour is the one of today (the two files are
    written) ⇒ so the user is not affected;
  ⭐ the exit code does not change ⇒ 0 on success and 1 on a refusal.

⭐ W6-1 — the guard against the drift (the pinned deviation):
   ⭐ the analysis must cover EXACTLY the open set of the board;
   ⭐ a deviation (an item of the board that the analysis does not
     cover, or an analysis of an item that is closed) is a FAILURE:
     the tool prints the deviation and exits with the code 1;
   ⭐ nothing is written when the guard fails;
   ⭐ the board may be pointed elsewhere with `WASL_BOARD_INVENTORY`
     (a scratch board) and the output folder with `WASL_OPEN_ITEMS_OUT`.

⭐ W8-4 — the decisions of the owner REACH the analysis:
  ⭐ the tool READS the file of the keys (the one the owner signs)
    from a path (the argument `--decisions` or the variable
    `WASL_OWNER_DECISION_KEYS`) ⇒ and it reads the REGISTRY of the
    keys from the contract of the wave 7
    (`server/config/owner-decisions.ts`) ⇒ so the name of the key and
    its type are never written by hand;
  ⭐ every open item carries its STATE: «موقّع» or «بانتظار التوقيع»
    ⇒ with the name of its key ⇒ and the file carries the digest of
    its content (the signature of the owner);
  ⭐ the file FAILS CLOSED: a missing file, a file that lacks a key,
    a value of the wrong type, a value outside the closed set and a
    signature that does not match the content are all REFUSED ⇒ and
    the tool exits with the code 1 and writes NOTHING;
  ⭐ no file ⇒ the behaviour of today: every key is not decided and
    every item stays open;
  ⭐⭐⭐ A SIGNED ITEM STAYS OPEN: the signature is the decision of
    the owner ⇒ the board is never touched ⇒ the numbers of the board
    do not change ⇒ the tool only SHOWS the state.

⛔ LOCAL ONLY: no network, no database, no test run.
============================================================
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
# ⭐⭐⭐ W6-1: the root is the tree that holds the tool (the same
# ⭐⭐⭐ method as `tools/completion_board.py`) ⇒ the tool finds
# ⭐⭐⭐ its own board wherever the tree is checked out.
REPO = HERE.parent
# ⭐⭐⭐ W6-1: the board may be pointed elsewhere (a scratch board
# ⭐⭐⭐ proves the guard) ⇒ the real board is never touched.
BOARD = Path(
    os.environ.get("WASL_BOARD_INVENTORY", REPO / "docs" / "completion-board.json")
)
# ⭐⭐⭐ W8-4: the CONTRACT of the keys of the owner (the registry of
# ⭐⭐⭐ the wave 7) ⇒ it may be pointed elsewhere (a proof reads a
# ⭐⭐⭐ copy) ⇒ the real contract is never touched.
CONTRACT = Path(
    os.environ.get(
        "WASL_DECISION_KEYS_CONTRACT", REPO / "server" / "config" / "owner-decisions.ts"
    )
)
# ⭐⭐⭐ W8-4: the FILE of the keys (the one the owner signs) ⇒ the
# ⭐⭐⭐ name of the variable is the name of the contract itself ⇒ no
# ⭐⭐⭐ path ⇒ the default: every key is not decided.
DECISIONS_FILE = os.environ.get("WASL_OWNER_DECISION_KEYS", "")
# ⭐⭐⭐ W6-1: the output folder may be pointed elsewhere (a run of
# ⭐⭐⭐ a proof writes outside the repository) ⇒ the default is the
# ⭐⭐⭐ same folder as before.
# ⭐⭐⭐ THE OUTPUT GOES OUTSIDE THE TREE THAT GIT WATCHES:
# ⭐⭐⭐ a tool that writes into the repository dirties it ⇒ ⇒ ⇒ and
# ⭐⭐⭐ the wave five proved the lesson (the previews ⇒ `.local/`).
OUT_DIR = Path(
    os.environ.get("WASL_OPEN_ITEMS_OUT", str(REPO / ".local" / "open-items")),
)

SCHEMA_VERSION = "1.0.0"

# ---------------------------------------------------------------
# ⭐⭐⭐ THE ANALYSIS — every claim carries its own line of proof.
# The key order is fixed so the JSON is diffable between rounds.
# ---------------------------------------------------------------
ANALYSIS: dict[str, dict] = {
    "pf-08": {
        "missing_exactly": "مزوّد هوية مُدار مُشترى بحساب حقيقي: لا حساب ولا مفتاح عميل ولا توكن ⇒ والدليل على النقص أن مصادقة الخادم نفسها معلَّنة تجريبية.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "server/auth/password.ts:14-17 — «This is still an EXPERIMENTAL local identity system: it is not a production authentication (no second factor, no identity provider, no production policy)».",
            "docs/hosting-pilot-package/identity-requirements.md:96 — «تدقيق أحداث الدخول ⇒ ⛔ لا يوجد».",
            "docs/hosting-pilot-package/identity-requirements.md:97 — «إبطال الجلسة عند تغيّر الاعتماد ⇒ ⛔ لا يوجد».",
        ],
        "smallest_next_step": "توقيع `D-4` ثم تنفيذ البند ٤ في `docs/hosting-pilot-package/identity-requirements.md:94` (الحرس قائم والتنفيذ في طبقة المصادقة) وتفعيل مصدر خارجي في السطر :92.",
        "needs_owner_decision": True,
        "decision_number": "D-4",
        "decision_text": "آلية الدخول الإنتاجية — التوصية: مزوّد هوية مُدار بلا كلمة مرور مع MFA ⇒ ما يصبح مسموحاً: حسابات موظفين وعزل شركات موثّق.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:77",
        "external_dependency": "مزوّد",
        "external_detail": "اشتراك مزوّد هوية مُدار (تكلفة شهرية بالمستخدمين) + حساب المالك.",
        "category": "owner_decision",
    },
    "pf-09": {
        "missing_exactly": "خادم مُستضاف + نطاق + شهادة TLS + منطقة إقامة متفق عليها: الملف المقارن موجود بلا أسعار ولا توصية شراء، فالاسم والشراء لم يحدثا.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/hosting-pilot-package/hosting-options.md:1 — «مقارنة الفئات الثلاث (بلا أسعار وبلا توصية شراء)».",
            "docs/hosting-pilot-package/hosting-options.md:15 — «بلا أسعار ⇒ لا رقم مالي ولا نسبة ولا مدة اشتراك».",
            "DECISION-REGISTER.md:48 — «⛔ قرار المزوّد المستضاف (Neon أو Supabase أو غيره) يبقى قراراً منفصلاً لم يُحسم».",
        ],
        "smallest_next_step": "توقيع `D-3` (منطقة الاستضافة ومزوّدها) ثم شراء المضيف بالاسم المُختار ⇒ فتصبح المقارنة في `docs/hosting-pilot-package/hosting-options.md` اختياراً قابلاً للتنفيذ.",
        "needs_owner_decision": True,
        "decision_number": "D-3",
        "decision_text": "منطقة الاستضافة ومزوّدها — التوصية: مزوّد مُدار خارج مصر مع ذكر نقل البيانات في العقد ⇒ ما يصبح مسموحاً: نشر إنتاجي على بنية حقيقية.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:76",
        "external_dependency": "مستضيف",
        "external_detail": "شراء خادم مُدار + نطاق + رسوم egress — كلّها تفتح بقرار D-3 وبسقف D-7.",
        "category": "owner_decision",
    },
    "pf-10": {
        "missing_exactly": "تصديق المالك للجسر الإنتاجي + بيئة إنتاج تعتمد عليها: المصفوفة المحلية مُصادق عليها، وأدوار الإنتاج ومصدر الهوية الإنتاجي غير مُصادق عليهما.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "server/tickets/policy.ts:51-57 — المصفوفة المعتمدة محلياً (خمس عمليات).",
            "docs/OPEN-DECISIONS.md:50 — «صلاحيات التذاكر في الإنتاج ⇒ التصديق محلي فقط (D-078) ⇒ صلاحيات التشغيل الإنتاجي لم تُصادق».",
            "docs/OPEN-DECISIONS.md:50 — الحالة «مفتوح (إنتاج)» و«مطلوب الآن؟ لا».",
        ],
        "smallest_next_step": "توقيع `D-4` (مصدر هوية الإنتاج) ثم كتابة حدود الجسر الإنتاجي في `docs/hosting-pilot-package/identity-requirements.md` بسطر واحد باسم المصفوفة نفسها.",
        "needs_owner_decision": True,
        "decision_number": "D-4",
        "decision_text": "آلية الدخول الإنتاجية — لأن صلاحيات التذاكر في الإنتاج مرتبطة بمصدر هوية الإنتاج وأدواره.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:77 + docs/OPEN-DECISIONS.md:50",
        "external_dependency": "مزوّد",
        "external_detail": "مصدر هوية مُدار + بيئة إنتاج ⇒ يعتمد على `pf-09` و`pf-16`.",
        "category": "owner_decision",
    },
    "pf-11": {
        "missing_exactly": "أرقام الاحتفاظ المعتمدة لكل فئة: الجدول جاهز بأرقامه لكن كل رقم موسوم «مقترح المالك — غير معتمد» فلا وجود لرقم مُعمول به في الإعدادات.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/legal-pilot-package/retention-proposal.md:3 — «🟡 موسوم صراحةً: «مقترح المالك — غير معتمد»».",
            "docs/legal-pilot-package/retention-proposal.md:35 — محتوى المحادثات: «٣٠ يوماً» موسوم مقترح.",
            "server/policy/retention.ts:5-6 — «The retention windows are synthetic configuration values used by the tests. They are NOT approved retention periods».",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:200 — دليل القبول «أرقام معتمدة في الإعدادات» وحالته «لم يبدأ».",
        ],
        "smallest_next_step": "توقيع `D-2` (الأساس القانوني) ليصل رأي المحامي ثم كتابة الأرقام المعتمدة في جدول `retention_policies` (القارئ في `server/policy/retention.ts:74`) بدل القيم الاختبارية.",
        "needs_owner_decision": True,
        "decision_number": "D-2",
        "decision_text": "الأساس القانوني واتفاقية المعالجة — التوصية: رأي محامٍ مستقل ثم اتفاقية جاهزة ⇒ ما يصبح مسموحاً: تشغيل بيانات حقيقية.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:75 + docs/OPEN-DECISIONS.md:48",
        "external_dependency": "محامٍ",
        "external_detail": "رأي قانوني مستقل يحوّل الأرقام المقترحة إلى أرقام معتمدة — «يعتمد على الرأي القانوني».",
        "category": "owner_decision",
    },
    "pf-12": {
        "missing_exactly": "عميل واحد حقيقي ببياناته: التصريح الصريح + أول محادثة + عقد معالجة — المجلدات كلها صناعية بحكم `D-063`.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "DECISIONS.md:1347 — «نطاق أول Private MVP = تجربة داخلية مغلقة ببيانات صناعية فقط».",
            "DECISIONS.md:1357-1358 — «لا عميل خارجي» و«كل بيانات التجربة صناعية».",
            "PROTOCOL.md:56 — «أي بيانات شخصية حقيقية من غير مراجعة» ممنوعة.",
            "docs/pilot-scope/pilot-scope-document.md — ملف النطاق موجود (٢٩٣٤٢ بايت).",
        ],
        "smallest_next_step": "توقيع `D-1` (نطاق المسار التجاري) ثم `D-2`، ثم اختيار عميل واحد من معايير `docs/pilot-scope/client-selection-criteria.md`.",
        "needs_owner_decision": True,
        "decision_number": "D-1 + D-2",
        "decision_text": "نطاق المسار التجاري (A ثم B بعميل واحد محدود) + الأساس القانوني واتفاقية المعالجة.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:74-75",
        "external_dependency": "عميل",
        "external_detail": "عميل واحد محدود يوقّع اتفاقية معالجة، والمحادثات الأولى بيانات شخصية حقيقية تحتاج مراجعة.",
        "category": "owner_decision",
    },
    "pf-13": {
        "missing_exactly": "ربط قناة واتساب: لا حساب Meta ولا رقم أعمال ولا اشتراك — المواصفة مكتوبة لكن الربط معدوم تماماً.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "tests/server/foundation-boundaries.test.ts:71-74 — «whatsapp» و«graph.facebook» على قائمة الخدمات الممنوعة التي يؤكد الاختبار غيابها.",
            "docs/channel-pilot-package/whatsapp-integration-spec.md — المواصفة موجودة (٣٨٥٣٧ بايت).",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:202 — «بحث فقط (DR-8)».",
        ],
        "smallest_next_step": "توقيع `D-5` (قناة التواصل) الذي يجعل واتساب قراراً منفصلاً لاحقاً ⇒ فتُنفَّذ طبقة القناة الداخلية أولاً بلا حساب خارجي.",
        "needs_owner_decision": True,
        "decision_number": "D-5",
        "decision_text": "قناة التواصل في التجربة — التوصية: قناة داخل المنتج ووواتساب قرار منفصل لاحق ⇒ ما يصبح مسموحاً: محادثة مضمونة بلا اعتماد خارجي.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:78",
        "external_dependency": "مزوّد",
        "external_detail": "حساب Meta للأعمال + اشتراك الرسائل (رسوم لكل رسالة) + موافقة العميل على القناة في العقد.",
        "category": "owner_decision",
    },
    "pf-14": {
        "missing_exactly": "مزوّد ذكاء خارجي مع مفتاح وتقرير جودة: لا استدعاء خارجي واحد في الكود — وهو ممنوع بالقواعد السارية فليس ناقصاً تقنياً بل مؤجَّل عن قصد.",
        "exists_verdict": "no",
        "exists_evidence": [
            "tests/server/foundation-boundaries.test.ts:73-76 — أربعة مزوّدين خارجيين بأسمائهم في قائمة الخدمات الممنوعة.",
            "docs/channel-pilot-package/human-operated-mode.md:4 — «⛔ لا ذكاء خارجي · ولا واتساب · ولا رقم · ولا إرسال رسالة · ولا استدعاء أي مزوّد».",
            "docs/IMPLEMENTATION-WAVE-PLAN.md:23 — «لا يشغّل واتساب ولا ذكاء خارجي».",
        ],
        "smallest_next_step": "توقيع `D-6` (نموذج التشغيل بلا ذكاء خارجي) فيصير الإغلاق بسطر واحد لأن النسخة البشرية في `docs/channel-pilot-package/human-operated-mode.md` جاهزة.",
        "needs_owner_decision": True,
        "decision_number": "D-6",
        "decision_text": "نموذج التشغيل بلا ذكاء خارجي — التوصية: يُسمح صراحةً بتشغيل بشري مدعوم بالنظام ⇒ ما يصبح مسموحاً: تجربة عميل محدودة وقائمة «ما لن يعمل».",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:79",
        "external_dependency": "مزوّد",
        "external_detail": "مزوّد ذكاء خارجي برسوم لكل استدعاء — لكن تأجيله لا يعطّل عميلاً ⇒ `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:203`.",
        "category": "owner_decision",
    },
    "pf-15": {
        "missing_exactly": "سقف تكلفة معتمد وأشهر اشتراكات مدفوعة: ملف الإعداد موجود وكل سعر فيه `null` والسقف `null`، والأداة ترفض الملف كله ما دام أي بند بلا سعر.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/ops-pilot-package/cost-config.example.json — «unit_cost»: null في كل بند و«ceiling»: null.",
            "tools/wasl-cost-tracker.ts:5 — «بلا أي سعر افتراضي: بند بلا سعر ⇒ يرفض الأداة كلها».",
            "tools/wasl-cost-tracker.ts:26 — «1 ⇒_the configuration was refused (nothing was printed)».",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:204 — «لا «تشغيل» بلا خادم ⇒ يفتح B3 و B4».",
        ],
        "smallest_next_step": "توقيع `D-7` (سقف التكلفة الشهري) ثم ملء `unit_cost` في `.local/cost-config.json` من القالب، فتعمل أداة التدقيق بلا رفض.",
        "needs_owner_decision": True,
        "decision_number": "D-7",
        "decision_text": "التشغيل بعد الإقلاع (ميزانية + مناوبة + تدقيق التكاليف) — التوصية: سقف تكلفة معتمد + تدقيق التكاليف (بنده مُنجَز في اللوحة) + من يستجيب باسمه.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:80 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:507",
        "external_dependency": "مزوّد",
        "external_detail": "اشتراكات مدفوعة (استضافة · قاعدة · هوية · تخزين) — كل واحدة تفتح بقرار الشراء.",
        "category": "owner_decision",
    },
    "pf-16": {
        "missing_exactly": "نشر فعلي على خادم: الـrunbook مكتوب والبوابة تعمل، لكن البوابة تخرج بالرمز 1 على تسعة متغيّرات بيئة ناقصة ⇒ لا خادم ولا نطاق ولا نشر.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/hosting-pilot-package/deploy-runbook.md:6 — «لا يبدأ أي خطوة أدناه قبل توقيع D-2 ثم D-3 ثم تصريح صريح بالنشر».",
            "docs/production/release-gates.md:40 — «١٤ سليمة · ٢٠ تحذير · ٩ أخطاء · الخروج 1».",
            "docs/production/release-gates.md:44-52 — التسعة كلها `WASL_ENV` · `WASL_SERVER_HOST` · `WASL_PG_*` · `WASL_TEST_PASSCODE` وكلها مربوطة بـ D-3 أو D-2.",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:205 — دليل القبول «/api/health = 200 من خارج الجهاز».",
        ],
        "smallest_next_step": "توقيع `D-2` ثم `D-3`، ثم تصريف متغيّرات البيئة التسعة في بوابة `docs/production/release-gates.md` فتخرج بالرمز 0.",
        "needs_owner_decision": True,
        "decision_number": "D-2 + D-3",
        "decision_text": "الأساس القانوني (البوابة) ثم منطقة الاستضافة ومزوّدها (الأرضية) ثم تصريح صريح بالنشر.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:75-76 + docs/hosting-pilot-package/deploy-runbook.md:6",
        "external_dependency": "مستضيف",
        "external_detail": "خادم ونطاق وشهادة TLS — الاعتماد على `pf-09`.",
        "category": "owner_decision",
    },
    "pf-17": {
        "missing_exactly": "قناة تنبيه خارجية وفحص دوري: المسار مُجرَّب محلياً على ملف sink، فلا فحص دوري ولا قناة خارجية ولا تنبيه يصل للمالك.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/ops-pilot-package/monitoring-design.md:6 — «ما لم يُنفَّذ: لا نظام إنذار كامل · ولا اشتراك · ولا قناة خارجية · ولا نشر».",
            "docs/ops-pilot-package/monitoring-design.md:3 — «موسوم: «مقترح المالك — غير معتمد»».",
            "docs/ops-pilot-package/evidence/monitor-03-alert-probe.sh + monitor-03-alert-sink.txt — المسار أُشعل محلياً وحمل سطر التنبيه.",
            "docs/operations/ON-CALL-RUNBOOK-v2.md:433 — «لا فحص دوري · ولا قناة خارجية · ولا تنبيه بيوصل للمالك».",
        ],
        "smallest_next_step": "توقيع `D-7` (السقف + قناة النداء) ثم اختيار قناة من §٤ في `docs/ops-pilot-package/monitoring-design.md:75` وتوصيل الـsink بها.",
        "needs_owner_decision": True,
        "decision_number": "D-7",
        "decision_text": "التشغيل بعد الإقلاع — التوصية: سقف تكلفة معتمد + تدقيق التكاليف (بنده مُنجَز في اللوحة) + من يستجيب باسمه ⇒ ما يصبح مسموحاً: إقلاع تشغيلي بانقطاع مُقاس.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:80 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:507",
        "external_dependency": "مزوّد",
        "external_detail": "اشتراك مراقبة أو سجلات مدفوعة + قناة نداء (بريد أو هاتف) — قناة التنبيه قرار مالك صريح.",
        "category": "owner_decision",
    },
    "pf-18": {
        "missing_exactly": "خزنة أسرار مُنفَّذة: الخطة موثّقة والحارس `.github/workflows/scripts/no-secret-check.py` يمنع السرّ في المستودع، والحارس ليس خزنة ⇒ لا تدوير ولا إبطال.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/hosting-pilot-package/secrets-plan.md:6 — «الخطة أدناه تُنفَّذ بعد قرار المالك بالمصدر — وهي لا تختار مزوّداً ولا تشتري شيئاً».",
            "docs/hosting-pilot-package/secrets-plan.md:93 — «اعتماد مزوّد الهوية ⇒ ⛔ لا وجود — pf-08 لم يبدأ».",
            "docs/operations/ON-CALL-RUNBOOK-v2.md:436 — «لا مدير أسرار مُنفَّذ».",
        ],
        "smallest_next_step": "توقيع `D-4` (مصدر الأسرار) ثم تنفيذ البند ٧ في `docs/hosting-pilot-package/secrets-plan.md:93` بتخزين أسرار الإنتاج خارج الكود.",
        "needs_owner_decision": True,
        "decision_number": "D-4",
        "decision_text": "آلية الدخول الإنتاجية — لأن أسرار مزوّد الهوية «تنشأ مع D-4» ⇒ «pf-08 و pf-18 متلازمان».",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:77 + docs/hosting-pilot-package/secrets-plan.md:79",
        "external_dependency": "مزوّد",
        "external_detail": "مخزن أسرار باشتراك أو خادم أسرار داخلي — والاختيار قرار المالك.",
        "category": "owner_decision",
    },
    "pf-19": {
        "missing_exactly": "وجهة نسخة خارج الجهاز: الأداة تعمل والتمرين مُقاس، لكن النسخة كلها على نفس القرص الذي عليه القاعدة ⇒ فقدان الجهاز يفقد النسخة معه.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/ops-pilot-package/backup-architecture.md:1 — «بنية النسخ الاحتياطي خارج الجهاز» و«تصميم موثَّق — غير معتمد».",
            "docs/ops-pilot-package/backup-architecture.md:43-44 — البديلان: مخزن كائنات أو خادم آخر، وكلاهما اشتراك.",
            "docs/operations/ON-CALL-RUNBOOK-v2.md:434 — «النسخة كلها على نفس القرص اللي فيه القاعدة».",
            "docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md:172 — «مجلد النسخ والـworkspace على نفس نظام الملفات».",
        ],
        "smallest_next_step": "توقيع `D-3` ثم `D-7` (المساحة المدفوعة) ثم إرسال نسخة `npm run db:backup` إلى مخزن كائنات وفحص البصمة.",
        "needs_owner_decision": True,
        "decision_number": "D-3 + D-7",
        "decision_text": "منطقة الاستضافة ومزوّدها (لاختيار الوجهة) + سقف التكلفة (رسوم المساحة و egress).",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:76 + docs/OWNER-DECISIONS-WAVE2.md:80",
        "external_dependency": "مزوّد",
        "external_detail": "مخزن كائنات أو خادم ثانٍ — مساحة مدفوعة ورسوم egress.",
        "category": "owner_decision",
    },
    "pf-20": {
        "missing_exactly": "رقم RPO ورقم RTO معتمدان: الملف فيه قيم مقترحة مبنية على أرقام مقيسة، وكلها موسومة «مقترح المالك — غير معتمد».",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/ops-pilot-package/rpo-rto-proposal.md:3 — «موسوم: «مقترح المالك — غير معتمد» — هذا مستند تحضيري لا قرار».",
            "docs/ops-pilot-package/rpo-rto-proposal.md:41 — «الاقتراح الأوّلي (غير معتمد): RPO = 1 ساعة».",
            "docs/ops-pilot-package/rpo-rto-proposal.md:27 — «كل قيمة في القسم ٢ و ٣ هي قيمة «مقترحة» … ولا واحدة منها رقم مقيس بذاتها».",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:209 — دليل القبول «قيم مكتوبة في قرار معتمَد».",
        ],
        "smallest_next_step": "توقيع `D-7` ثم كتابة الرقمين سطرين في سجل قرار جديد، فتصبح «قيمة» لا «اقتراحاً».",
        "needs_owner_decision": True,
        "decision_number": "D-7",
        "decision_text": "التشغيل بعد الإقلاع (ميزانية + مناوبة) — وبه يُقاس نجاح النسخ خارج الجهاز والتمرين (B7 و B9).",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:80 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:507",
        "external_dependency": "لا شيء",
        "external_detail": "لا اعتماد خارجي — قرار أرقام داخلي للمالك وحده.",
        "category": "owner_decision",
    },
    "pf-22": {
        "missing_exactly": "بيئة تسمح بالحاوية: المحرّك والـdaemon يعملان، لكن `docker run` يخرج بالرمز 125 ⇒ البيئة تمنع إنشاء نطاق أسماء ⇒ لا حاوية تُقلع.",
        "exists_verdict": "no",
        "exists_evidence": [
            "docs/production/docker-review.md:23 — «docker run --rm --network none hello-world ⇒ فشل ⇒ خروج 125 ⇒ Error creating mount namespace before pivot: operation not permitted».",
            "docs/production/docker-review.md:26 — «نواة البيئة 5.10.134-18.0.12.lifsea8.x86_64 ⇒ الحجب عند طبقة البيئة لا عند طبقة المشروع».",
            "tests/server/foundation-docker-hosting.test.ts:145 — «the dynamic drill is BLOCKED in this environment».",
            "docs/production/docker-review.md:13 — «المطلوب من المالك قرار واحد لا كود».",
        ],
        "smallest_next_step": "توقيع `D-3` (بنية التشغيل) وتشغيل البند على رانر فيه Docker daemon حقيقي (خط ٢ في `docs/production/docker-review.md:53`).",
        "needs_owner_decision": True,
        "decision_number": "D-3",
        "decision_text": "منطقة الاستضافة ومزوّدها — لأنه يحدّد بنية التشغيل التي يُقاس عليها RPO و RTO.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:76 + docs/OWNER-DECISIONS-WAVE2.md:82",
        "external_dependency": "مستضيف",
        "external_detail": "رانر أو استضافة فيها Docker daemon حقيقي — لا يمكن الحصول عليها من داخل البيئة المعزولة.",
        "category": "external",
    },
    "pf-23": {
        "missing_exactly": "سرّ واحد في إعدادات المستودع + صلاحية `workflow` للتوكن + تصريح صريح: ملفات الـCI موجودة ومحفوظة، والمهمة `tests` لا تعمل بلا السرّ.",
        "exists_verdict": "partial",
        "exists_evidence": [
            ".github/workflows/ci.yml:13-15 — «the `tests` job waits for ONE thing only: the secret WASL_CI_POSTGRES_PASSWORD».",
            ".github/workflows/ci.yml:95 — «the secret is not set ⇒ the full test job is SKIPPED (the guards above still ran)».",
            ".github/workflows/ci.yml:52-121 — مهمة `guards` فيها ستّة حرّاس تعمل بلا سرّ.",
            "git log -- .github/workflows ⇒ 977071c «the workflow files wait for ONE permission of the owner's token».",
            "docs/OWNER-DECISIONS-WAVE2.md:64 — «بند pf-23 ⇒ يُغلق بقرار صريح ⇒ وهو البند الوحيد الذي يغلقه هذا الإذن».",
        ],
        "smallest_next_step": "إضافة سرّ `WASL_CI_POSTGRES_PASSWORD` في إعدادات المستودع وتوسيع صلاحية التوكن بـ`workflow` — سطران في `docs/OWNER-DECISIONS-WAVE2.md:47-52`.",
        "needs_owner_decision": True,
        "decision_number": "لا رقم — تصريح صريح في §١ من docs/OWNER-DECISIONS-WAVE2.md",
        "decision_text": "«صلاحية `workflow` للتوكن ⇒ خطأ واحد يمنع سطر الـCI» — البند الوحيد الذي يغلقه هذا الإذن.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:13 و :64",
        "external_dependency": "صلاحية توكن",
        "external_detail": "Personal Access Token بصلاحية `workflow` + سرّ مستودع واحد.",
        "category": "permission",
    },
    "pf-24": {
        "missing_exactly": "توقيع المالك على قائمة المراجعة: قائمتان مكتوبتان ومراجعتان مستقلتان بالأدلة، ولا ثقة موقّعة ⇒ البند لا يُغلق إلا بإجراء لا بكود.",
        "exists_verdict": "yes",
        "exists_evidence": [
            "docs/quality-pilot-package/code-review-findings.md:14 — «٩ ملاحظات ⇒ ٤ متوسطة · ٤ منخفضة · ١ غير مؤكدة».",
            "docs/quality-pilot-package/code-review-findings.md:25-33 — جدول الملاحظات التسع بملفها وسطرها وخطورتها.",
            "docs/wave3/code-review/CODE-REVIEW-2.md:16 — «٩ ملاحظات — ١ عالية · ٥ متوسطة · ٣ منخفضة» على `server/` كاملاً.",
            "docs/wave3/code-review/findings.json — ٩ كائنات (١ high · ٥ medium · ٣ low) مقيسة بالآلة.",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:213 — «قائمة مراجعة موقّعة» و«تُغلق بإجراء لا بكود».",
        ],
        "smallest_next_step": "توقيع المالك على `docs/wave3/code-review/findings.json` سطراً واحداً (قبول/رفض لكل ملاحظة) فيتحوّل البند إلى مقفل.",
        "needs_owner_decision": True,
        "decision_number": "لا رقم — توقيع على القائمة",
        "decision_text": "«توقيع المالك على القائمة فقط» — البند حُدد في المراجعة الشاملة بأنه «حماية لا اختبار ⇒ تُغلق بإجراء لا بكود».",
        "decision_source": "docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md:156 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:213",
        "external_dependency": "لا شيء",
        "external_detail": "لا اعتماد خارجي — مراجعة داخلية وتوقيع المالك.",
        "category": "owner_decision",
    },
    "pf-25": {
        "missing_exactly": "رأي مكتوب في ترخيص الاعتماديات: الفحص الميكانيكي مبني ومختبَر وسياسة مكتوبة، لكن معيار القبول «قائمة اعتماديات + رأي مكتوب» ⇒ الرأي وحده ناقص.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/dependencies/LICENSE-POLICY.md:1 — «سياسة ترخيص الاعتماديات — WASL AI (pf-25)» والقاعدة الحاكمة في :11-14.",
            "tools/dependency-license-check.ts + tests/tools/dependency-license.test.ts — الحارس يعمل (سطر في `.github/workflows/ci.yml:115`).",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:214 — «قائمة اعتماديات + رأي مكتوب» و«سؤاله قانوني ⇒ يُرسل للمحامي مع البوابة ١».",
            "docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md:174 — «الفحص عمل محلي، لكن الرأي المكتوب سؤال قانوني».",
        ],
        "smallest_next_step": "إرفاق تقرير `tools/dependency-license-check.ts` ببريد الدليل `docs/legal-pilot-package/legal-acceptance-fill-guide.md` في طلب رأي المحامي عند توقيع `D-2`.",
        "needs_owner_decision": True,
        "decision_number": "D-2",
        "decision_text": "الأساس القانوني واتفاقية المعالجة — البند يذهب للمحامي مع البوابة ١ ولا يُنفَّذ وحده.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:75 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:214",
        "external_dependency": "محامٍ",
        "external_detail": "رأي قانوني مكتوب في التزامات رخص MIT/ISC/BSD على كود مغلق المصدر.",
        "category": "external",
    },
    "pf-27": {
        "missing_exactly": "تقرير بأرقام سعة مقيسة: الأداة والدليل موجودان، لكن أول تشغيل حقيقي لم يحدث ⇒ صفر رقم أداء في المستودع.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/operations/LOAD-TEST-RUNBOOK.md:4 — «أول تشغيل حقيقي ما زال معلّقاً — لم يُقَس أي رقم أداء بعد».",
            "docs/operations/LOAD-TEST-RUNBOOK.md:14 — «⛔ لا يوجد رقم أداء واحد في هذا الدليل».",
            "docs/operations/LOAD-TEST-RUNBOOK.md:300 — «⛔ أي رقم أداء مقيس ⛔ لا يوجد».",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:216 — «يعتمد على pf-16» و«تقرير بأرقام سعة».",
        ],
        "smallest_next_step": "توقيع `D-3` ونشر `pf-16` ثم تشغيل `tools/wasl-load-test.ts` مرة واحدة على الخادم المنشور وتصدير التقرير.",
        "needs_owner_decision": False,
        "decision_number": "لا قرار مستقل — يعتمد على D-3",
        "decision_text": "لا يحتاج قراراً مستقلاً: مواصفة المراجعة تشترط «يُقاس بعد النشر» ⇒ فالنشر شرطه `D-3`.",
        "decision_source": "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:216",
        "external_dependency": "مستضيف",
        "external_detail": "بيئة منشورة (خادم + نطاق) — لا قياس على بيئة محلية.",
        "category": "external",
    },
    "pf-28": {
        "missing_exactly": "قرار لغة الواجهة ومراجعة ترجمة بشرية: جدول النصوص موجود بنسختين، لكن المخرج يبقى عربياً حتى يقرر المالك، ومراجعة الترجمة تحتاج متحدثاً عربياً أصلياً.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "src/i18n/strings.ts:2-10 — «WASL — pf-28 — the string table of the interface» ولكل مفتاح قيمة `ar` وقيمة `en`.",
            "docs/i18n/LOCALISATION-PLAN.md:4 — «العربي المخرج من الشغل ده ما يتغيّرش لحد ما المالك يقرر».",
            "docs/i18n/LOCALISATION-PLAN.md:82 — «مراجعة ترجمة حقيقية من متحدث عربي أصلي … محتاجة المالك».",
            "docs/i18n/LOCALISATION-PLAN.md:84 — «اتجاه الصفحة عند الإنجليزية … دلوقتي dir=\"rtl\"».",
        ],
        "smallest_next_step": "قرار المالك بسطر واحد: يبقى المخرج عربياً أم يُفعَّل الإنجليزية ⇒ ثم `dir=\"rtl\"` يُنقلب حسب اللغة في سطر واحد.",
        "needs_owner_decision": True,
        "decision_number": "لا رقم — قرار لغة داخل نطاق المالك",
        "decision_text": "«العربي المخرج ما يتغيّرش لحد ما المالك يقرر» — وهي أسبق جملة في خطة التعريب.",
        "decision_source": "docs/i18n/LOCALISATION-PLAN.md:4",
        "external_dependency": "مراجع بشري",
        "external_detail": "متحدث عربي أصلي يراجع الترجمة — لا أداة تحلّ محلّه، والمراجعة الشاملة: «بعد أول عميل ⇒ بالعربية أولاً».",
        "category": "owner_decision",
    },
    "pf-29": {
        "missing_exactly": "جدول فوترة لكل شركة ومزوّد دفع: صفر ورود لكلمات الفوترة في الهجرات الثماني (١٣٥٥ سطراً) ⇒ ولا فوترة ولا اشتراك ولا عقد ثانٍ.",
        "exists_verdict": "no",
        "exists_evidence": [
            "grep -ciE \"billing|invoice|subscription|plan\" server/db/migrations/*.sql ⇒ ثمانية أصفار ⇒ صفر نتيجة في ١٣٥٥ سطراً.",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:218 — «شرط تعاقدي مع العميل الثاني ⇒ لا يُبني بلا عقد».",
            "docs/LAUNCH-SLICE-DECISION-PACK.md:126 — «بعد أول عميل».",
        ],
        "smallest_next_step": "توقيع `D-1` ثم اختيار عميل ثانٍ بعقد يفرض فاتورة مستقلة ⇒ بعدها تُبنى الفوترة بمخطط جديد.",
        "needs_owner_decision": True,
        "decision_number": "D-1",
        "decision_text": "نطاق المسار التجاري — لأن الفوترة المتعدّدة تبدأ بانتقال المسار.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:74 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:218",
        "external_dependency": "عميل",
        "external_detail": "مزوّد دفع + عقد العميل الثاني — بند تعاقدي لا هندسي.",
        "category": "owner_decision",
    },
    "pf-31": {
        "missing_exactly": "جدول مناوبة ومُعيَّن بالاسم وقناة نداء: الدليل مُقاس والأداة تعمل، لكن الجدول والمُعيَّن فاضيان ⇒ البند يبقى «لم يبدأ» حتى يوقّع المالك.",
        "exists_verdict": "partial",
        "exists_evidence": [
            "docs/operations/ON-CALL-RUNBOOK-v2.md:448 — «الجدول والمُعيَّن لسه فاضيين ⇒ pf-31 بيفضل «لم يبدأ» لحد ما المالك يوقّع».",
            "docs/operations/ON-CALL-RUNBOOK-v2.md:477 — «دليل تشغيل مقيس بلا توقيع · والجدول والمُعيَّن فاضيان».",
            "docs/operations/ON-CALL-RUNBOOK-v2.md:462 — «تسعة فحوص» في `tools/wasl-ops-check.ts`.",
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:220 — «جدول مناوبة + قناة نداء» و«قرار المالك ⇒ يحدّد من يستجيب حينها».",
        ],
        "smallest_next_step": "كتابة اسم المستجيب واسم البديل وقناة النداء في جدول المناوبة داخل `docs/operations/ON-CALL-RUNBOOK-v2.md` — ثلاثة خانات.",
        "needs_owner_decision": True,
        "decision_number": "D-7",
        "decision_text": "التشغيل بعد الإقلاع — «سقف تكلفة معتمد + تدقيق التكاليف (بنده مُنجَز في اللوحة) + من يستجيب باسمه» ⇒ ما يصبح مسموحاً: إقلاع تشغيلي بانقطاع مُقاس.",
        "decision_source": "docs/OWNER-DECISIONS-WAVE2.md:80 + docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:507",
        "external_dependency": "لا شيء",
        "external_detail": "لا اعتماد خارجي — أشخاص المالك وقناة نداءه.",
        "category": "owner_decision",
    },
    "pf-34": {
        "missing_exactly": "ترقية منتهية للنواة: التجميد مرفوع بقرار المالك D-098 (٢٩ نوفمبر ٢٠٢٦) ⇒ فالنواة مفتوحة قراراً ⇒ لكن ما فيش رقعة مسجّلة مطبَّقة ⇒ فالبند ناقص تقنياً لا ممنوع بالقواعد.",
        "exists_verdict": "no",
        "exists_evidence": [
            "DECISIONS.md §D-098 — «تجميد النواة مرفوع» ⇒ فالفتح قرارٌ للمستقبل وأول سطر داخل النواة يبقى بسؤال صريح للمالك.",
            "docs/IMPLEMENTATION-WAVE-PLAN.md:23 — «لا يمسّ src/core/ ولا ROLE_CAPABILITIES ولا مخطط القاعدة».",
            "CURRENT-STATE.md:47 — «وبلا سطر في src/core/ ولا في ROLE_CAPABILITIES ولا في مخطط القاعدة».",
        ],
        "smallest_next_step": "اختيار المالك للرقعة المسجّلة من حزمة قرار النواة (docs/core-pilot-package/core-decision-pack.md) ⇒ ثم تنفيذها بأمر صريح ⇒ والبند يُقفل بدليل.",
        "needs_owner_decision": True,
        "decision_number": "D-098",
        "decision_text": "«B» — تجميد النواة مرفوع ⇒ الفتح قرارٌ للمستقبل ⇒ وأول سطر داخل النواة يبقى موجّهاً بسؤال صريح للمالك.",
        "decision_source": "DECISIONS.md §D-098",
        "external_dependency": "لا شيء",
        "external_detail": "لا اعتماد خارجي — قرار داخلي للمالك.",
        "category": "owner_decision",
    },
    "pf-35": {
        "missing_exactly": "قدرات جديدة مثبتة داخل `src/core/`: التجميد مرفوع بقرار D-098 ⇒ لكن `ROLE_CAPABILITIES` ما اتفتحش ⇒ فالبند ناقص تقنياً تحت قيد الموافقة الصريحة.",
        "exists_verdict": "no",
        "exists_evidence": [
            "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:224 — «⛔ src/core/ خارج نطاق هذه المراجعة ⇒ يُذكر ولا يُنفَّذ».",
            "docs/OPEN-DECISIONS.md:60 — «توسيع مصفوفة الصلاحيات للعمليات خارج الـAPI ⇒ مفتوح».",
            "CURRENT-STATE.md:128 — «src/core/: صفر سطر · وROLE_CAPABILITIES بلا تغيير».",
        ],
        "smallest_next_step": "نصّ صريح من المالك يفتح `ROLE_CAPABILITIES` بعد ما يختار ما يُضاف ⇒ والبند يُقفل بدليل (حزمة قرار النواة جاهزة).",
        "needs_owner_decision": True,
        "decision_number": "D-098",
        "decision_text": "«B» — تجميد النواة مرفوع ⇒ وبقاء مصفوفة الصلاحيات بلا سطر واحد قرارٌ معتمد ⇒ فالتوسيع يحتاج نصّاً صريحاً.",
        "decision_source": "DECISIONS.md §D-098 + docs/OPEN-DECISIONS.md:60",
        "external_dependency": "لا شيء",
        "external_detail": "لا اعتماد خارجي — قرار داخلي للمالك.",
        "category": "owner_decision",
    },
}

# ---------------------------------------------------------------
# ⭐⭐⭐ THE DEPENDENCY EDGES — taken from the column «يعتمد على»
# of `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` (the table that
# starts at line 194). Only edges between board items are kept.
# ---------------------------------------------------------------
EDGES: list[tuple[str, str]] = [
    ("pf-09", "pf-08"),
    ("pf-09", "pf-15"),
    ("pf-09", "pf-16"),
    ("pf-09", "pf-19"),
    ("pf-16", "pf-10"),
    ("pf-16", "pf-18"),
    ("pf-16", "pf-27"),
    ("pf-19", "pf-12"),
]

# ⭐ the guards that the `guards` job of the CI runs (ci.yml:112-121)
# ⭐ ⇒ pf-23 is what makes them automatic — a SECOND kind of unlock,
# ⭐ and it is labelled as such so the two are never mixed.
GUARD_WIRING: dict[str, list[str]] = {
    "pf-23": ["pf-25", "pf-27", "pf-28", "pf-32"],
}

# ⭐⭐⭐ the decisions and the items each one opens (the fan-out of
# the owner's signature) — from `docs/OWNER-DECISIONS-WAVE2.md` §2
# and §3 plus `docs/IMPLEMENTATION-WAVE-PLAN.md` §3.4.
DECISION_FANOUT: dict[str, list[str]] = {
    "D-1": ["pf-12", "pf-29"],
    "D-2": ["pf-11", "pf-12", "pf-16", "pf-25"],
    "D-3": ["pf-09", "pf-10", "pf-16", "pf-19", "pf-22", "pf-27"],
    "D-4": ["pf-08", "pf-10", "pf-18"],
    "D-5": ["pf-13"],
    "D-6": ["pf-14"],
    "D-7": ["pf-15", "pf-17", "pf-20", "pf-31"],
}

CATEGORY_LABEL = {
    "owner_decision": "يحتاج قراراً",
    "permission": "يحتاج صلاحية",
    "internal": "يحتاج تنفيذاً داخلياً",
    "external": "يحتاج اعتماداً خارجياً",
}


# ---------------------------------------------------------------
# ⭐⭐⭐ W8-4 — THE DECISIONS OF THE OWNER (the file of the keys)
# ---------------------------------------------------------------
# ⭐⭐⭐ THE CONTRACT (the order of the rules is the order of the code):
#   ① the REGISTRY of the keys is READ from the contract of the wave 7
#      (`server/config/owner-decisions.ts`) ⇒ the name of the key and
#      its type are never written here by hand;
#   ② the FILE of the keys is read from a path (an argument or the
#      variable `WASL_OWNER_DECISION_KEYS`) ⇒ no path ⇒ the default:
#      every key is not decided and the behaviour is today's one;
#   ③ the file FAILS CLOSED: a missing file, a missing key, a value of
#      the wrong type, a value outside the closed set and a signature
#      that does not match the content are all REFUSED;
#   ④ a decided value needs the signature of the owner: the digest of
#      the content must match ⇒ and the digest is computed here the
#      way the contract computes it (one truth, two languages);
#   ⑤ ⭐⭐⭐ A SIGNED ITEM STAYS OPEN: the signature is the decision of
#      the owner ⇒ the board is never touched ⇒ the tool only SHOWS.
# ---------------------------------------------------------------

DECISION_KEYS_SCHEMA = "wasl.owner.decision-keys.v1"
DECISION_VALUE_TYPES = (
    "duration",
    "locale",
    "text",
    "boolean",
    "string",
    "enum",
)
STATE_SIGNED = "موقّع"
STATE_PENDING = "بانتظار التوقيع"

USAGE = """usage:
  build-open-items.py [--decisions <file>] [--contract <file>] [--check]

  --decisions  the file of the keys of the owner (the default: the
               variable WASL_OWNER_DECISION_KEYS · no path at all ⇒
               every key is not decided)
  --contract   the contract of the keys of the owner (the default:
               server/config/owner-decisions.ts)
  --check      the mode of the guard: the whole result is BUILT in
               memory and PRINTED
               ⇒ and NOTHING is written
               ⇒ so the guard leaves no trace on the disk"""


class OwnerDecisionError(Exception):
    """⭐⭐⭐ the refusal of the loader: it carries a code and a reason."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


# ------------------------------------------------------------ the canonical form


def canonical_json(value: object) -> str:
    """⭐⭐⭐ THE CANONICAL FORM of a value (the keys of an object are
    ⭐⭐⭐ sorted) ⇒ two files that say the same thing have the same
    ⭐⭐⭐ digest ⇒ and it is the form of the contract itself."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else repr(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(entry) for entry in value) + "]"
    if isinstance(value, dict):
        parts = [
            f"{json.dumps(str(name), ensure_ascii=False)}:{canonical_json(value[name])}"
            for name in sorted(value.keys())
        ]
        return "{" + ",".join(parts) + "}"
    raise OwnerDecisionError(
        "owner_decisions_value_type_invalid",
        f"a value of type `{type(value).__name__}` is not a value of a key",
    )


def normalize_value(value: object) -> object:
    """⭐⭐⭐ the value as the contract writes it: a whole number stays
    ⭐⭐⭐ a whole number ⇒ so the digest of both languages agrees."""
    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {name: normalize_value(entry) for name, entry in value.items()}
    if isinstance(value, list):
        return [normalize_value(entry) for entry in value]
    return value


def decisions_digest(schema: str, signed_by: str, signed_at: str, values: dict) -> str:
    """⭐⭐⭐ THE DIGEST of the file of the keys (the signature of the
    ⭐⭐⭐ owner) ⇒ the same form as the contract ⇒ the same bytes."""
    rows = [f"{name}={canonical_json(values[name])}" for name in sorted(values.keys())]
    payload = "\n".join(
        [
            f"schema={schema}",
            f"signed_by={signed_by}",
            f"signed_at={signed_at}",
            f"values={'|'.join(rows)}",
        ]
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


# ------------------------------------------------------------ the registry


def _quoted_field(entry: str, name: str) -> str:
    """⭐⭐⭐ one field of an entry of the registry (a quoted text)."""
    match = re.search(rf"\b{name}:\s*'([^']*)'", entry)
    return match.group(1) if match else ""


def _constant_array(contract: str, name: str) -> list[str]:
    """⭐⭐⭐ a constant of the contract that holds a list of texts."""
    match = re.search(rf"export const {name}\b[^=]*=\s*\[([^\]]*)\]", contract, re.S)
    if not match:
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            f"the constant `{name}` of the contract could not be read",
        )
    return re.findall(r"'([^']*)'", match.group(1))


def _set_field(entry: str, name: str, contract: str) -> list[str] | None:
    """⭐⭐⭐ the closed set of a key ⇒ either written in place or named
    ⭐⭐⭐ by a constant of the contract ⇒ and the constant is READ."""
    literal = re.search(rf"\b{name}:\s*\[([^\]]*)\]", entry)
    if literal:
        return re.findall(r"'([^']*)'", literal.group(1))
    named = re.search(rf"\b{name}:\s*([A-Za-z_][A-Za-z0-9_]*)", entry)
    if named:
        return _constant_array(contract, named.group(1))
    return None


def read_declaration(entry: str, contract: str) -> dict | None:
    """⭐⭐⭐ ONE declaration of the registry of the keys."""
    identifier = _quoted_field(entry, "id")
    if identifier == "":
        return None
    declaration = {
        "id": identifier,
        "key": _quoted_field(entry, "key"),
        "type": _quoted_field(entry, "type"),
        "allowed": _set_field(entry, "allowed", contract),
        "scopes": _set_field(entry, "scopes", contract),
        "unit": _quoted_field(entry, "unit"),
    }
    if declaration["key"] == "" or declaration["type"] == "":
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            f"the key `{identifier}` of the contract carries no name or no type",
        )
    if declaration["type"] not in DECISION_VALUE_TYPES:
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            f"the type `{declaration['type']}` of the key `{identifier}` is not a known type",
        )
    return declaration


def read_contract_keys(path: Path) -> list[dict]:
    """⭐⭐⭐ THE REGISTRY of the keys, READ from the contract of the
    ⭐⭐⭐ wave 7 ⇒ the name of the key and its type are not written
    ⭐⭐⭐ here by hand ⇒ and a contract that cannot be read is a
    ⭐⭐⭐ refusal (the tool never guesses)."""
    if not path.exists():
        raise OwnerDecisionError(
            "owner_decisions_contract_missing",
            f"the contract of the keys does not exist: {path}",
        )
    contract = path.read_text(encoding="utf-8")
    start = contract.find("export const DECISION_KEYS")
    if start < 0:
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            "the contract carries no registry of the keys",
        )
    opening = contract.find("[", start)
    closing = contract.find("\n];", opening)
    if opening < 0 or closing < 0:
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            "the registry of the keys of the contract could not be found",
        )
    body = contract[opening + 1 : closing]
    lines = [line for line in body.split("\n") if not line.strip().startswith("//")]
    declarations: list[dict] = []
    for match in re.finditer(r"\{([^{}]*)\}", "\n".join(lines), re.S):
        declaration = read_declaration(match.group(1), contract)
        if declaration is not None:
            declarations.append(declaration)
    if not declarations:
        raise OwnerDecisionError(
            "owner_decisions_contract_unreadable",
            "the registry of the keys of the contract is empty",
        )
    return declarations


# ------------------------------------------------------------ the validation


def assert_decision_value(declaration: dict, value: object) -> None:
    """⭐⭐⭐ THE CHECK OF ONE VALUE against its declared type ⇒ and it
    ⭐⭐⭐ throws the refusal that names the reason of the refusal."""
    if value is None:
        return
    kind = declaration["type"]
    if kind == "boolean":
        if not isinstance(value, bool):
            raise OwnerDecisionError(
                "owner_decisions_value_type_invalid",
                f"the value of the key `{declaration['key']}` is not a boolean",
            )
        return
    if kind in ("locale", "enum"):
        if not isinstance(value, str):
            raise OwnerDecisionError(
                "owner_decisions_value_type_invalid",
                f"the value of the key `{declaration['key']}` is not a string",
            )
        allowed = declaration["allowed"] or []
        if value not in allowed:
            raise OwnerDecisionError(
                "owner_decisions_value_not_allowed",
                f"the value of the key `{declaration['key']}` is outside the closed set "
                f"({' · '.join(allowed)})",
            )
        return
    if kind in ("string", "text"):
        if not isinstance(value, str) or value.strip() == "":
            raise OwnerDecisionError(
                "owner_decisions_value_type_invalid",
                f"the value of the key `{declaration['key']}` is not a text",
            )
        return
    if kind == "duration":
        if not isinstance(value, dict):
            raise OwnerDecisionError(
                "owner_decisions_value_type_invalid",
                f"the value of the key `{declaration['key']}` is not a map of durations",
            )
        if not value:
            raise OwnerDecisionError(
                "owner_decisions_value_type_invalid",
                f"the value of the key `{declaration['key']}` is empty",
            )
        scopes = declaration["scopes"] or []
        unit = declaration["unit"] or "days"
        for scope, number in value.items():
            if scope not in scopes:
                raise OwnerDecisionError(
                    "owner_decisions_value_not_allowed",
                    f"the scope `{scope}` of the key `{declaration['key']}` is outside the closed set",
                )
            whole = isinstance(number, (int, float)) and not isinstance(number, bool)
            if not whole or float(number) != int(number) or number <= 0:
                raise OwnerDecisionError(
                    "owner_decisions_value_type_invalid",
                    f"the duration of the scope `{scope}` of the key `{declaration['key']}` "
                    f"is not a positive whole number of {unit}",
                )
        return
    raise OwnerDecisionError(
        "owner_decisions_type_unknown",
        f"the type `{kind}` is not one of the known types",
    )


# ------------------------------------------------------------ the loader


def load_owner_decisions(decisions_path: str, contract_path: Path) -> dict:
    """⭐⭐⭐ READ THE FILE OF THE KEYS AND CHECK IT ⇒ and it FAILS
    ⭐⭐⭐ CLOSED: every refusal raises ⇒ and the caller writes
    ⭐⭐⭐ NOTHING when it raises."""
    declarations = read_contract_keys(contract_path)
    by_id = {declaration["id"]: declaration for declaration in declarations}
    states = {
        declaration["id"]: {
            "key": declaration["key"],
            "type": declaration["type"],
            "decided": False,
            "value": None,
        }
        for declaration in declarations
    }
    if decisions_path.strip() == "":
        # ⭐⭐⭐ THE DEFAULT: every key is not decided ⇒ the behaviour
        # ⭐⭐⭐ of today (every item open, every key waiting).
        return {
            "source": "default",
            "path": "",
            "schema": DECISION_KEYS_SCHEMA,
            "signed": False,
            "signed_by": "",
            "signed_at": "",
            "signature": "",
            "digest": "",
            "decided_count": 0,
            "undecided_count": len(declarations),
            "states": states,
        }

    path = Path(decisions_path)
    if not path.exists():
        raise OwnerDecisionError(
            "owner_decisions_file_missing",
            f"the file of the keys does not exist: {path}",
        )
    try:
        parsed = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise OwnerDecisionError(
            "owner_decisions_file_unreadable",
            f"the file of the keys is not a JSON document: {error}",
        ) from error
    if not isinstance(parsed, dict):
        raise OwnerDecisionError(
            "owner_decisions_file_unreadable",
            "the file of the keys is not a document of keys",
        )
    if parsed.get("schema") != DECISION_KEYS_SCHEMA:
        raise OwnerDecisionError(
            "owner_decisions_schema_invalid",
            f"the schema of the file of the keys is not {DECISION_KEYS_SCHEMA}",
        )
    entries = parsed.get("keys")
    if not isinstance(entries, list):
        raise OwnerDecisionError(
            "owner_decisions_file_unreadable",
            "the file of the keys carries no list of keys",
        )

    found: dict[str, dict] = {}
    for raw in entries:
        if not isinstance(raw, dict):
            raise OwnerDecisionError(
                "owner_decisions_file_unreadable",
                "an entry of the file of the keys is not an object",
            )
        identifier = raw.get("id")
        if not isinstance(identifier, str) or identifier == "":
            raise OwnerDecisionError(
                "owner_decisions_file_unreadable",
                "an entry of the file of the keys carries no identifier",
            )
        if identifier in found:
            raise OwnerDecisionError(
                "owner_decisions_key_duplicate",
                f"the key `{identifier}` appears twice in the file of the keys",
            )
        found[identifier] = {"type": raw.get("type"), "value": raw.get("value")}

    # ⭐⭐⭐ EVERY KEY OF THE REGISTRY MUST BE THERE (the file is whole).
    missing = sorted(set(by_id) - set(found))
    if missing:
        raise OwnerDecisionError(
            "owner_decisions_file_incomplete",
            f"the file of the keys carries no value for: {' · '.join(missing)}",
        )
    unknown = sorted(set(found) - set(by_id))
    if unknown:
        raise OwnerDecisionError(
            "owner_decisions_key_unknown",
            "the file of the keys carries keys that the registry does not declare: "
            f"{' · '.join(unknown)}",
        )

    # ⭐⭐⭐ THE TYPE OF THE FILE MUST BE THE TYPE OF THE REGISTRY.
    values: dict[str, object] = {}
    for identifier, declaration in by_id.items():
        entry = found[identifier]
        declared_type = entry["type"]
        if declared_type is not None and declared_type != declaration["type"]:
            raise OwnerDecisionError(
                "owner_decisions_type_drift",
                f"the key `{identifier}` declares the type `{declared_type}` "
                f"and the registry declares `{declaration['type']}`",
            )
        value = entry["value"]
        assert_decision_value(declaration, value)
        if value is not None:
            values[identifier] = normalize_value(value)
            states[identifier]["decided"] = True
            states[identifier]["value"] = normalize_value(value)

    signed_by = parsed.get("signed_by")
    signed_by = signed_by.strip() if isinstance(signed_by, str) else ""
    signed_at = parsed.get("signed_at")
    signed_at = signed_at.strip() if isinstance(signed_at, str) else ""
    signature = parsed.get("signature")
    signature = signature.strip() if isinstance(signature, str) else ""

    # ⭐⭐⭐ A DECIDED VALUE NEEDS THE SIGNATURE OF THE OWNER.
    digest = decisions_digest(DECISION_KEYS_SCHEMA, signed_by, signed_at, values)
    if values:
        if signed_by == "" or signed_at == "" or signature == "":
            raise OwnerDecisionError(
                "owner_decisions_signature_missing",
                "the file of the keys carries decided values and no signature of the owner",
            )
        if not re.fullmatch(r"[0-9a-f]{64}", signature.lower()) or signature.lower() != digest:
            raise OwnerDecisionError(
                "owner_decisions_signature_invalid",
                "the signature of the file of the keys does not match its content",
            )

    return {
        "source": "file",
        "path": str(path),
        "schema": DECISION_KEYS_SCHEMA,
        "signed": bool(values),
        "signed_by": signed_by,
        "signed_at": signed_at,
        "signature": signature,
        "digest": digest,
        "decided_count": len(values),
        "undecided_count": len(declarations) - len(values),
        "states": states,
    }


def parse_arguments(argv: list[str]) -> tuple[str, Path, bool]:
    """⭐⭐⭐ THE ARGUMENTS of the run: the file of the keys, the
    ⭐⭐⭐ contract and the mode of the guard ⇒ the argument wins over
    ⭐⭐⭐ the variable."""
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
            # ⭐⭐⭐ THE MODE OF THE GUARD: the whole result is built in
            #   memory and printed ⇒ and NOTHING is written to the disk.
            check_only = True
        elif argument in ("--help", "-h"):
            print(USAGE)
            raise SystemExit(0)
        else:
            raise SystemExit(f"the argument `{argument}` is not known")
        index += 1
    return decisions, contract, check_only


def load_board() -> dict:
    return json.loads(BOARD.read_text(encoding="utf-8"))


def main() -> None:
    decisions_path, contract_path, check_only = parse_arguments(sys.argv[1:])
    board = load_board()
    items = board["items"]
    open_items = [item for item in items if item.get("done") is not True]
    open_ids = [item["id"] for item in open_items]

    # ---------------------------------------------------------------
    # ⭐ the sanity gate: the analysis must cover EXACTLY the open set.
    # ---------------------------------------------------------------
    missing_analysis = sorted(set(open_ids) - set(ANALYSIS))
    extra_analysis = sorted(set(ANALYSIS) - set(open_ids))
    if missing_analysis or extra_analysis:
        # ⭐⭐⭐ W6-1: the deviation is a FAILURE, not a warning ⇒ the
        # ⭐⭐⭐ code is 1 and NOTHING is written (the files of the run
        # ⭐⭐⭐ before stay untouched).
        message = (
            "the analysis does not match the board: "
            f"missing={missing_analysis} extra={extra_analysis}"
        )
        print(f"OPEN ITEMS GUARD FAILED: {message}", file=sys.stderr)
        sys.exit(1)

    # ---------------------------------------------------------------
    # ⭐⭐⭐ W8-4: the decisions of the owner (the file of the keys)
    # ⭐⭐⭐ ⇒ it FAILS CLOSED ⇒ and nothing is written when it fails.
    # ---------------------------------------------------------------
    try:
        decisions = load_owner_decisions(decisions_path, contract_path)
    except OwnerDecisionError as error:
        print(
            f"OWNER DECISIONS GUARD FAILED: {error.code} ⇒ {error}",
            file=sys.stderr,
        )
        sys.exit(1)
    undeclared = [item_id for item_id in open_ids if item_id not in decisions["states"]]
    if undeclared:
        print(
            "OWNER DECISIONS GUARD FAILED: the contract declares no key for: "
            f"{' · '.join(undeclared)}",
            file=sys.stderr,
        )
        sys.exit(1)

    # ---------------------------------------------------------------
    # ⭐ the impact graph: the transitive closure over the edges.
    # ---------------------------------------------------------------
    direct: dict[str, list[str]] = {item_id: [] for item_id in open_ids}
    for parent, child in EDGES:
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

    transitive = {item_id: closure(item_id) for item_id in open_ids}

    # ---------------------------------------------------------------
    # ⭐ the records.
    # ---------------------------------------------------------------
    records = []
    for item in open_items:
        item_id = item["id"]
        analysis = ANALYSIS[item_id]
        records.append(
            {
                "id": item_id,
                "title": item["title"],
                "area": item["area"],
                "board_state": {
                    "done": item.get("done"),
                    "round": item.get("round", ""),
                    "evidence": item.get("evidence", ""),
                },
                "missing_exactly": analysis["missing_exactly"],
                "exists_in_repo": {
                    "verdict": analysis["exists_verdict"],
                    "evidence": analysis["exists_evidence"],
                },
                "smallest_next_step": analysis["smallest_next_step"],
                "needs_owner_decision": analysis["needs_owner_decision"],
                "owner_decision": {
                    "number": analysis["decision_number"],
                    "text": analysis["decision_text"],
                    "source": analysis["decision_source"],
                },
                "external_dependency": {
                    "type": analysis["external_dependency"],
                    "detail": analysis["external_detail"],
                },
                "category": analysis["category"],
                "category_label": CATEGORY_LABEL[analysis["category"]],
                # ⭐⭐⭐ W8-4: the state of the key of the owner (the
                # ⭐⭐⭐ item stays open whatever the state is).
                "owner_signature": {
                    "key": decisions["states"][item_id]["key"],
                    "type": decisions["states"][item_id]["type"],
                    "state": (
                        STATE_SIGNED
                        if decisions["states"][item_id]["decided"]
                        else STATE_PENDING
                    ),
                    "decided": decisions["states"][item_id]["decided"],
                    "value": decisions["states"][item_id]["value"],
                },
                "unlocks_direct": sorted(direct.get(item_id, [])),
                "unlocks_transitive": transitive[item_id],
                "unlocks_transitive_count": len(transitive[item_id]),
                "ci_guard_wiring": sorted(GUARD_WIRING.get(item_id, [])),
            }
        )

    # ---------------------------------------------------------------
    # ⭐ the order by impact — the transitive closure first, then the
    # CI guard wiring, then the id so the order is stable.
    # ---------------------------------------------------------------
    impact_order = sorted(
        records,
        key=lambda record: (
            -record["unlocks_transitive_count"],
            -len(record["ci_guard_wiring"]),
            record["id"],
        ),
    )
    for rank, record in enumerate(impact_order, start=1):
        record["impact_rank"] = rank

    # ---------------------------------------------------------------
    # ⭐ the totals — every number printed comes from this block.
    # ---------------------------------------------------------------
    category_counts = Counter(record["category"] for record in records)
    verdict_counts = Counter(record["exists_in_repo"]["verdict"] for record in records)
    dependency_type_counts = Counter(
        record["external_dependency"]["type"] for record in records
    )
    decision_counts = Counter(
        record["owner_decision"]["number"] for record in records
    )

    totals = {
        "board_total_items": len(items),
        "board_done": len([item for item in items if item.get("done") is True]),
        "board_open": len(open_items),
        "board_percent": round(
            len([item for item in items if item.get("done") is True]) / len(items) * 100, 1
        ),
        "analysed": len(records),
        "needs_owner_decision": len([r for r in records if r["needs_owner_decision"]]),
        "does_not_need_owner_decision": len(
            [r for r in records if not r["needs_owner_decision"]]
        ),
        "by_category": {key: category_counts.get(key, 0) for key in CATEGORY_LABEL},
        "by_exists_verdict": {
            "yes": verdict_counts.get("yes", 0),
            "partial": verdict_counts.get("partial", 0),
            "no": verdict_counts.get("no", 0),
        },
        "by_dependency_type": dict(sorted(dependency_type_counts.items())),
        "by_decision_number": dict(sorted(decision_counts.items())),
        # ⭐⭐⭐ W8-4: the state of the keys of the owner (the counts
        # ⭐⭐⭐ come from the file of the keys, never from a hand count).
        "owner_decisions": {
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
        },
        "decision_fanout": {key: sorted(value) for key, value in DECISION_FANOUT.items()},
        "dependency_edges": [list(edge) for edge in EDGES],
        "ci_guard_wiring": {key: sorted(value) for key, value in GUARD_WIRING.items()},
        "top3_by_impact": [
            {
                "rank": record["impact_rank"],
                "id": record["id"],
                "title": record["title"],
                "unlocks_transitive": record["unlocks_transitive"],
                "unlocks_transitive_count": record["unlocks_transitive_count"],
            }
            for record in impact_order[:3]
        ],
    }

    payload = {
        "schema_version": SCHEMA_VERSION,
        "generated_by": "wave4/w4-4-open-items/build_open_items.py",
        "source_of_truth": "docs/completion-board.json (read-only, no --write)",
        "items": records,
        "totals": totals,
    }

    # ---------------------------------------------------------------
    # ⭐⭐⭐ W10-2: the two artefacts are BUILT in memory first ⇒ and
    # ⭐⭐⭐ they are written to the disk only when the run is not a
    # ⭐⭐⭐ check ⇒ so the check mode leaves no trace at all.
    # ---------------------------------------------------------------
    out = OUT_DIR / "open-items.json"
    table_out = OUT_DIR / "items-table.md"
    payload_json = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"

    # ---------------------------------------------------------------
    # ⭐ the table fragment — the same cells, one idea per line.
    # ---------------------------------------------------------------
    def primary_evidence(record: dict) -> str:
        lines = record["exists_in_repo"]["evidence"]
        if not lines:
            return "—"
        head = lines[0].split(" — ")[0].strip()
        return head

    def short(text: str, limit: int) -> str:
        text = " ".join(text.split())
        return text if len(text) <= limit else text[: limit - 1] + "…"

    table_lines = [
        "| المعرّف | العنوان | ما ينقص بالضبط | الدليل (سطر) | أصغر خطوة تالية | يحتاج قرار المالك؟ | نوع الاعتماد | المفتاح | حالة القرار |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for record in records:
        decision_cell = "نعم" if record["needs_owner_decision"] else "لا"
        if record["needs_owner_decision"]:
            decision_cell += f" — {record['owner_decision']['number']}"
        table_lines.append(
            "| `{id}` | {title} | {missing} | `{evidence}` | {step} | {decision} | {dep} | "
            "`{key}` | {state} |".format(
                id=record["id"],
                title=record["title"],
                missing=short(record["missing_exactly"], 110),
                evidence=primary_evidence(record),
                step=short(record["smallest_next_step"], 120),
                decision=decision_cell,
                dep=record["external_dependency"]["type"],
                key=record["owner_signature"]["key"],
                state=record["owner_signature"]["state"],
            )
        )
    table_text = "\n".join(table_lines) + "\n"

    # ---------------------------------------------------------------
    # ⭐⭐⭐ W10-2 — THE GATE OF THE WRITES: the two files are written
    # ⭐⭐⭐ ONLY when the run is not a check ⇒ so the check mode runs
    # ⭐⭐⭐ on every push and writes nothing ⇒ and the default
    # ⭐⭐⭐ behaviour is the one of today.
    # ---------------------------------------------------------------
    if (not check_only and payload_json and table_text):
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        out.write_text((payload_json), encoding="utf-8")
        table_out.write_text((table_text), encoding="utf-8")

    # ---------------------------------------------------------------
    # ⭐ the printed totals — the numbers the README quotes.
    # ---------------------------------------------------------------
    print("=== the board (read-only) ===")
    print(f"the board: {totals['board_done']}/{totals['board_total_items']}"
          f" = {totals['board_percent']}% ⇒ open: {totals['board_open']}")
    print(f"the analysed items: {totals['analysed']}")
    print("=== the distribution ===")
    for key, label in CATEGORY_LABEL.items():
        print(f"  {label}: {totals['by_category'][key]}")
    print("=== the verdict on «does it exist and is it unrecorded» ===")
    for key in ("yes", "partial", "no"):
        print(f"  {key}: {totals['by_exists_verdict'][key]}")
    print("=== the dependency type ===")
    for key, value in totals["by_dependency_type"].items():
        print(f"  {key}: {value}")
    print("=== the decision fan-out ===")
    for key, value in totals["decision_fanout"].items():
        print(f"  {key}: {len(value)} ⇒ {', '.join(value)}")
    print("=== the top three by impact ===")
    for entry in totals["top3_by_impact"]:
        print(f"  {entry['rank']}. {entry['id']} ⇒ {entry['unlocks_transitive_count']}"
              f" ⇒ {', '.join(entry['unlocks_transitive'])}")
    # ⭐⭐⭐ W8-4: the state of the keys of the owner.
    owner = totals["owner_decisions"]
    print("=== the decisions of the owner ===")
    print(f"  the source: {owner['source']}")
    print(f"  the keys of the registry: {owner['keys']}")
    print(f"  the signed: {owner['decided']}")
    print(f"  the awaiting a signature: {owner['undecided']}")
    if owner["source"] == "file":
        print(f"  the signed by: {owner['signed_by']}")
        print(f"  the signed at: {owner['signed_at']}")
        print(f"  the digest: {owner['digest']}")
    if check_only:
        print("=== the check mode ⇒ nothing was written ===")
        print(f"  the file that would be written: {out}")
        print(f"  the bytes of the payload: {len(payload_json.encode('utf-8'))}")
        print(f"  the lines of the table: {len(table_lines)}")
    else:
        print(f"=== written: {out}")
        print(f"=== written: {table_out}")


if __name__ == "__main__":
    main()
