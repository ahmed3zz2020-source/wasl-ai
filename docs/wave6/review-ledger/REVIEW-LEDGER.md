# ⭐ ورقة التوقيع — دفتر مراجعة الكود — البند pf-24

> ⭐ **البند**: `pf-24` · ⭐ **الغرض**: ورقة توقيع: كل سطر سطر واحد من قائمة مراجعة قائمة فعلاً، ودليله على القرص، وخانتان فارغتان للمراجع والحكم.
> ⭐ **كيف يُغلق البند**: توقيع — لا كود (docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:213)
> ⭐ **خانتا المراجع والحكم فارغتان في كل سطر** ⇒ فالحكم قرار المراجع وحده.
> ⭐ **الطريقة**: كل سطر يُفتح بدليله على القرص ⇒ ثم يُوقَّع عليه بحكم من ثلاثة.

## ⭐ ١. المصادر التي نُقل منها الدفتر

| # | الملف | الدور |
|:-:|---|---|
| 1 | `docs/quality-pilot-package/code-review-findings.md` | قائمة المراجعة الأولى |
| 2 | `docs/wave3/code-review/CODE-REVIEW-2.md` | قائمة المراجعة الثانية |
| 3 | `docs/wave3/code-review/findings.json` | قائمة المراجعة الثانية بصيغة آلة |
| 4 | `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` | المراجعة الشاملة — البوابات والتناقضات |
| 5 | `docs/wave3/open-items/OPEN-ITEMS-ANALYSIS.md` | تحليل البنود المفتوحة — بند pf-24 |
| 6 | `docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md` | لوحة المطابقة |
| 7 | `docs/CHATGPT-REVIEW-LOG.md` | سجل الردود |
| 8 | `docs/GPT-REVIEW-062-REQUEST.md` | أحدث طلب مراجعة |

## ⭐ ٢. المجموعات

| المجموعة | العنوان | ملف المصدر | السطور | منها بلا حكم |
|:-:|---|---|:-:|:-:|
| `G1` | قائمة المراجعة الأولى — الملاحظات التسع | `docs/quality-pilot-package/code-review-findings.md` | 9 | 9 |
| `G2` | قائمة المراجعة الأولى — ما لم أجد فيه مشكلة (فحص بعين ناقدة) | `docs/quality-pilot-package/code-review-findings.md` | 17 | 17 |
| `G3` | قائمة المراجعة الأولى — ما الذي يحتاج توقيع المالك | `docs/quality-pilot-package/code-review-findings.md` | 4 | 4 |
| `G4` | قائمة المراجعة الثانية — الملاحظات التسع | `docs/wave3/code-review/CODE-REVIEW-2.md` | 9 | 9 |
| `G5` | قائمة المراجعة الثانية — ما تحققت منه ووجدته نظيفاً | `docs/wave3/code-review/CODE-REVIEW-2.md` | 10 | 10 |
| `G6` | قائمة المراجعة الثانية — ملاحظات المراجعة السابقة | `docs/wave3/code-review/CODE-REVIEW-2.md` | 9 | 9 |
| `G7` | قائمة المراجعة الثانية — أسئلة لا تأكيد | `docs/wave3/code-review/CODE-REVIEW-2.md` | 4 | 4 |
| `G8` | المراجعة الشاملة — بوابات المراجعة السبع | `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` | 7 | 7 |
| `G9` | المراجعة الشاملة — التناقضات الستّة | `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` | 6 | 6 |
| `G10` | البند pf-24 نفسه — القائم والناقص ودليل الإغلاق | `docs/wave3/open-items/OPEN-ITEMS-ANALYSIS.md` | 4 | 4 |

## ⭐ ٣. جدول التوقيع

| المعرّف | البند | الدليل | المراجع | الحكم | ملاحظة |
|:-:|---|---|---|:-:|---|
| `RV-001` | ملاحظة ١ — رسالة خطأ PostgreSQL الخام تصل للعميل — (متوسطة) | `server/api/server.ts:520 · server/api/server.ts:234 · server/api/server.ts:226` |  |  |  |
| `RV-002` | ملاحظة ٢ — سجل التدقيق غير مقيَّد بنطاق الدور — (متوسطة) | `server/api/server.ts:1139 · src/core/capability.ts:87` |  |  |  |
| `RV-003` | ملاحظة ٣ — القارئ (viewer) يقرأ نص رسائل كل العملاء — (متوسطة) | `server/api/server.ts:2268 · server/crm/queries.ts:154` |  |  |  |
| `RV-004` | ملاحظة ٤ — limit و offset بلا فحص رقمي في مسارين من ثلاثة — (متوسطة) | `server/api/server.ts:1632 · server/api/server.ts:2557 · server/tickets/queries.ts:211` |  |  |  |
| `RV-005` | ملاحظة ٥ — كلمة مرور دور المالك ترجع لكلمة مرور دور التطبيق — (منخفضة) | `server/config.ts:157 · server/config.ts:150` |  |  |  |
| `RV-006` | ملاحظة ٦ — app.actor_id ثابت على system في كل معاملة — (منخفضة) | `server/db/unit-of-work.ts:89 · server/api/server.ts:485` |  |  |  |
| `RV-007` | ملاحظة ٧ — نقطة الصحة تنشر سقف حد المحاولات كاملاً بلا جلسة — (منخفضة) | `server/api/server.ts:812 · server/api/server.ts:560 · server/auth/rate-limit.ts:12` |  |  |  |
| `RV-008` | ملاحظة ٨ — كلمة المرور التجريبية مكتوبة داخل HTML الصفحة — (منخفضة) | `server/ui/index.html:34 · server/ui/inbox.html:42 · server/ui/crm.html:42 · server/ui/tickets.html:42 · server/config.ts:255` |  |  |  |
| `RV-009` | ملاحظة ٩ — سياق wasl_platform مشترك عبر دوال المنصة — (منخفضة) | `server/api/server.ts:1000 · server/auth/rate-limit.ts:204 · server/db/migrations/004_phase02_auth_hardening.sql:54` |  |  |  |
| `RV-010` | حقن SQL — لم أجد | `server/tickets/queries.ts:205 · server/crm/queries.ts:114 · server/inbox/queries.ts:111 · server/tickets/queries.ts:215 · server/crm/queries.ts:147` |  |  |  |
| `RV-011` | تسريب الأسرار في الردود — لم أجد | `server/api/server.ts:934 · server/auth/sessions.ts:71 · server/auth/sessions.ts:158 · server/log.ts:29 · server/log.ts:52` |  |  |  |
| `RV-012` | تسريب الأسرار في السجلات — لم أجد | `server/log.ts:84 · server/log.ts:76` |  |  |  |
| `RV-013` | حدود العزل بين الشركات (RLS) — لم أجد (مقيس) | `server/db/migrations/001_foundation.sql:182 · server/db/migrations/001_foundation.sql:207 · server/db/unit-of-work.ts:88` |  |  |  |
| `RV-014` | إدارة الجلسات — لم أجد (مقيس) | `server/auth/sessions.ts:75 · server/auth/sessions.ts:147 · server/auth/sessions.ts:206 · server/auth/sessions.ts:244 · server/auth/sessions.ts:220` |  |  |  |
| `RV-015` | كلمات المرور — لم أجد | `server/auth/password.ts:52 · server/auth/password.ts:29 · server/auth/password.ts:83 · server/auth/password.ts:102 · server/auth/password.ts:143` |  |  |  |
| `RV-016` | XSS في الواجهة — لم أجد | `dashboard/worker.js:75 · dashboard/worker.js:83` |  |  |  |
| `RV-017` | Path traversal — لم أجد | `server/api/server.ts:129 · server/api/server.ts:575` |  |  |  |
| `RV-018` | حجم الطلب — لم أجد | `server/api/server.ts:107 · server/api/server.ts:181` |  |  |  |
| `RV-019` | CORS — لم أجد | `server/api/server.ts:550` |  |  |  |
| `RV-020` | انتحال عنوان IP — لم أجد | `server/api/server.ts:264 · server/api/server.ts:258 · server/auth/rate-limit.ts:115` |  |  |  |
| `RV-021` | حقن الصيغ في ملف CSV — لم أجد | `server/tickets/csv.ts:28` |  |  |  |
| `RV-022` | الاستيراد من المحرك بلا سياق — لم أجد | `server/db/unit-of-work.ts:76` |  |  |  |
| `RV-023` | تنفيذ أوامر shell — لم أجد | `server/api/server.ts:1 · src/core/authorization.ts:1` |  |  |  |
| `RV-024` | طبقة التفويض — لم أجد | `src/core/authorization.ts:209 · src/core/authorization.ts:245 · src/core/authorization.ts:259` |  |  |  |
| `RV-025` | حد المحاولات — لم أجد | `server/auth/rate-limit.ts:262` |  |  |  |
| `RV-026` | إثبات الحذف — لم أجد | `server/db/migrations/005_phase02_evidence_integrity.sql:186` |  |  |  |
| `RV-027` | هل القارئ (viewer) يرى بيانات العملاء؟ | `server/crm/queries.ts:154 · server/api/server.ts:2268` |  |  |  |
| `RV-028` | هل سجل التدقيق يُقرأ بكل الشركة أم بنطاق الدور؟ | `server/api/server.ts:1139 · src/core/capability.ts:95` |  |  |  |
| `RV-029` | هل يبقى دور المنصة wasl_app أم يُفصل في الإنتاج؟ | `server/api/server.ts:1000 · server/auth/rate-limit.ts:204` |  |  |  |
| `RV-030` | هل يفصل سر دور المالك عن سر دور التطبيق؟ | `server/config.ts:157` |  |  |  |
| `RV-031` | R2-01 — نطاق دور الموظف غير مطبَّق على مسارات المحادثات وقائمة العملاء — (عالية) | `server/api/server.ts:1180 · server/api/server.ts:1196 · server/api/server.ts:1216 · server/api/server.ts:1234 · server/api/server.ts:1267 · src/core/capability.ts:87` |  |  |  |
| `RV-032` | R2-04 — إصلاح الملاحظة الثامنة السابق ناقص: سر افتراضي منشور باقٍ في ملف staging — (متوسطة) | `server/config.ts:98 · server/config.ts:299 · server/db/setup.ts:294 · server/api/server.ts:165` |  |  |  |
| `RV-033` | R2-02 — تصدير التذاكر يُقصّ عند ٢٠٠ صفّ بصمت — والحارس المعلن لا يطلق — (متوسطة) | `server/api/server.ts:122 · server/api/server.ts:1831 · server/tickets/queries.ts:211 · server/api/server.ts:1789` |  |  |  |
| `RV-034` | R2-05 — POST /api/customers يكتب فوق البيانات بصمت ويردّ دائماً ٢٠١ — (متوسطة) | `server/api/server.ts:1286 · server/db/migrations/001_foundation.sql:79` |  |  |  |
| `RV-035` | R2-06 — نطاق الحذف نص حرّ من العميل بلا مجموعة مغلقة — (متوسطة) | `server/api/server.ts:2941 · server/policy/retention.ts:357 · server/policy/retention.ts:125 · server/db/migrations/001_foundation.sql:160` |  |  |  |
| `RV-036` | R2-03 — POST /api/conversations لا يتحقق أن العميل من الشركة نفسها — (متوسطة) | `server/api/server.ts:1308 · server/api/server.ts:1315 · server/api/server.ts:1993 · server/db/migrations/001_foundation.sql:79` |  |  |  |
| `RV-037` | R2-07 — ست قراءات بلا حدّ أعلى — وثلاث قوائم بلا ترقيم — (منخفضة) | `server/api/server.ts:1268 · server/api/server.ts:1217 · server/api/server.ts:1235 · server/inbox/queries.ts:251 · server/policy/retention.ts:417` |  |  |  |
| `RV-038` | R2-08 — data_class غير معلَن يُقبَل في إنشاء العميل — (منخفضة) | `server/api/server.ts:1285 · server/policy/retention.ts:20 · server/policy/retention.ts:60 · server/db/migrations/001_foundation.sql:78` |  |  |  |
| `RV-039` | R2-09 — تاريخ انتهاء العضوية معلَن في الواجهة وغير محمَّل من القاعدة — (منخفضة) | `server/api/server.ts:490 · server/auth/registry.ts:27 · server/auth/registry.ts:64 · src/core/identity.ts:259 · server/db/migrations/001_foundation.sql:55` |  |  |  |
| `RV-040` | عزل الشركات | `server/db/migrations/001_foundation.sql:182 · server/db/setup.ts:71 · server/db/unit-of-work.ts:76 · server/api/server.ts:514 · server/auth/sessions.ts:206 · server/policy/retention.ts:292` |  |  |  |
| `RV-041` | الحقن والاستعلامات | `server/policy/retention.ts:118 · server/policy/retention.ts:106 · server/api/server.ts:301` |  |  |  |
| `RV-042` | عقد الخطأ | `server/api/server.ts:266 · server/api/server.ts:286 · server/api/server.ts:313 · server/log.ts:29 · server/log.ts:52 · server/log.ts:15 · server/api/server.ts:594` |  |  |  |
| `RV-043` | هوية الفاعل والتدقيق | `server/auth/sessions.ts:244 · server/api/server.ts:567 · server/db/unit-of-work.ts:89 · src/core/authorization.ts:216 · src/core/capability.ts:140` |  |  |  |
| `RV-044` | السباقات | `server/db/repositories/persistence.ts:171 · server/db/repositories/persistence.ts:280 · server/api/server.ts:1393 · server/tickets/queries.ts:300 · server/api/server.ts:466` |  |  |  |
| `RV-045` | وحدة المعرفة | `server/knowledge/index-builder.ts:34 · server/knowledge/index-builder.ts:56 · server/knowledge/parser.ts:56 · server/knowledge/retriever.ts:94 · server/knowledge/answer.ts:53` |  |  |  |
| `RV-046` | المتصفح | `server/ui/crm.js:540 · server/ui/inbox.js:906 · server/ui/tickets.js:961 · server/ui/inbox.js:122 · server/ui/tickets.js:840` |  |  |  |
| `RV-047` | الأسرار | `server/config.ts:168 · server/config.ts:281 · server/auth/sessions.ts:71 · server/auth/password.ts:26 · server/db/migrations/001_foundation.sql:289` |  |  |  |
| `RV-048` | المدخلات | `server/api/server.ts:216 · server/api/server.ts:198 · server/api/server.ts:2536 · server/api/server.ts:1957 · server/api/server.ts:1971 · server/tickets/states.ts:21 · server/api/server.ts:353` |  |  |  |
| `RV-049` | ما لم تتحقق منه (حدود صريحة) | `server/api/server.ts:1` |  |  |  |
| `RV-050` | ملاحظة ٢ — سجل التدقيق غير مقيَّد بنطاق الدور (ما زالت مفتوحة) | `server/api/server.ts:1252 · src/core/capability.ts:95` |  |  |  |
| `RV-051` | ملاحظة ٣ — القارئ يقرأ نص رسائل العملاء (ما زالت مفتوحة) | `server/crm/queries.ts:154` |  |  |  |
| `RV-052` | ملاحظة ٩ — سياق wasl_platform المشترك (ما زالت مفتوحة) | `server/api/server.ts:1113 · server/api/server.ts:1150 · server/auth/rate-limit.ts:204` |  |  |  |
| `RV-053` | ملاحظة تسريب نص المحرك للعميل (أُصلحت) | `server/api/server.ts:616` |  |  |  |
| `RV-054` | ملاحظة فحص limit و offset (أُصلحت) | `server/api/server.ts:301` |  |  |  |
| `RV-055` | ملاحظة سقوط سر المالك إلى سر التطبيق (أُصلحت) | `server/config.ts:168` |  |  |  |
| `RV-056` | ملاحظة كتابة app.actor_id على system (أُصلحت) | `server/db/unit-of-work.ts:88` |  |  |  |
| `RV-057` | ملاحظة نشر عتبات الحماية في نقطة الصحة (أُصلحت) | `server/api/server.ts:923` |  |  |  |
| `RV-058` | ملاحظة الكلمة التجريبية داخل HTML (أُصلحت ناقصاً — انظر R2-04) | `server/api/server.ts:165` |  |  |  |
| `RV-059` | هل GET /api/customers و GET /api/conversations* جزء من السطح العام المتعاقد عليه؟ | `server/api/server.ts:1180 · server/ui/inbox.js:1` |  |  |  |
| `RV-060` | هل يجب أن يكون scope مجموعة مغلقة في القاعدة أم في التطبيق؟ | `server/policy/retention.ts:357` |  |  |  |
| `RV-061` | هل سيُوصل مستودع المعرفة بمسار المحادثة؟ | `server/knowledge/retriever.ts:94 · server/api/server.ts:1` |  |  |  |
| `RV-062` | هل يريد المالك select * في تصدير الخصوصية؟ | `server/policy/retention.ts:417` |  |  |  |
| `RV-063` | البوابة ١ — القانون والخصوصية | `LEGAL-ACCEPTANCE.md:1 · DECISION-REGISTER.md:1` |  |  |  |
| `RV-064` | البوابة ٢ — الاستضافة والنشر | `server/api/server.ts:1 · dashboard/worker.js:1` |  |  |  |
| `RV-065` | البوابة ٣ — الدخول والصلاحيات | `server/auth/sessions.ts:1 · server/db/migrations/001_foundation.sql:182` |  |  |  |
| `RV-066` | البوابة ٤ — واتساب | `docs/DR-8-WHATSAPP-DECISION-CARD.md:1 · docs/DR-5-DR-8-SEARCH-REPORT.md:1` |  |  |  |
| `RV-067` | البوابة ٥ — الذكاء والمعرفة | `src/core/capability.ts:1 · src/core/authorization.ts:1` |  |  |  |
| `RV-068` | البوابة ٦ — النسخ الاحتياطي والتشغيل | `server/policy/retention.ts:1 · server/db/unit-of-work.ts:1` |  |  |  |
| `RV-069` | البوابة ٧ — تجربة أول عميل | `tests/acceptance-journey.test.ts:1 · server/api/server.ts:1` |  |  |  |
| `RV-070` | التناقض ١ — عرض 48% باعتبارها معتمدة | `docs/COMPLETION-BOARD.md:1 · docs/completion-board.json:1` |  |  |  |
| `RV-071` | التناقض ٢ — اختلاف بين CURRENT-STATE واللوحة | `CURRENT-STATE.md:1 · docs/COMPLETION-BOARD.md:1` |  |  |  |
| `RV-072` | التناقض ٣ — مراجع commit قديمة في حزمة الإقلاع | `docs/LAUNCH-SLICE-DECISION-PACK.md:1` |  |  |  |
| `RV-073` | التناقض ٤ — خلط اكتمال الوظائف بالجاهزية التجارية | `docs/LAUNCH-SLICE-DECISION-PACK.md:1 · CURRENT-STATE.md:1` |  |  |  |
| `RV-074` | التناقض ٥ — التناقض في مقارنة المجالات الاثني عشر | `docs/completion-board.json:1` |  |  |  |
| `RV-075` | التناقض ٦ — صف مشوّه في سجل القرارات المفتوحة | `docs/OPEN-DECISIONS.md:1` |  |  |  |
| `RV-076` | البند pf-24 ودليل إغلاقه: توقيع المالك على القائمة سطراً سطراً | `docs/wave3/open-items/OPEN-ITEMS-ANALYSIS.md:228 · docs/wave3/code-review/findings.json:1 · docs/quality-pilot-package/code-review-findings.md:14` |  |  |  |
| `RV-077` | قائمة المراجعة الأولى: تسع ملاحظات موثّقة بالأدلة | `docs/quality-pilot-package/code-review-findings.md:14 · docs/quality-pilot-package/code-review-findings.md:25` |  |  |  |
| `RV-078` | قائمة المراجعة الثانية: تسع ملاحظات موثّقة بالأدلة | `docs/wave3/code-review/CODE-REVIEW-2.md:14 · docs/wave3/code-review/CODE-REVIEW-2.md:29 · docs/wave3/code-review/findings.json:1` |  |  |  |
| `RV-079` | تعارض في عدد الملاحظات: مصدران يقولان ٩ ووثيقة واحدة تقول ١٨ | `docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md:156 · docs/quality-pilot-package/code-review-findings.md:14 · docs/wave3/code-review/findings.json:1` |  |  |  |

## ⭐ ٤. تعليمات التأشير

⭐ **ما الذي يوقّعه المراجع على كل سطر**: أن الدليل المذكور في خانة الدليل موجود فعلاً وقد فتحه بنفسه.
⭐ **ما الذي لا يوقّعه**: أن العيب أُصلح ⇒ فالدفتر يسجّل الحالة لا الإصلاح.
⭐ **قيمة الحكم واحدة من ثلاث**: `مقبول` · `مرفوض` · `مؤجَّل` — لا قيمة رابعة.
⭐ **الحكم الفارغ يعني أن المراجعة لم تحدث بعد** ⇒ فالسطر لا يُعدّ مقبولاً ولا مرفوضاً.
⭐ **الطريقة الكاملة للتحقق من كل سطر** (وخط التحقق) في `REVIEW-LEDGER.json` ⇒ نفس المعرّف.
⭐ **الفحص الآلي**: `node --experimental-strip-types tools/review-ledger.ts` ⇒ يخرج ٠ على دفتر سليم و١ على سطر بدليل ناقص.

## ⭐ ٥. ختم التوقيع

| الحقل | القيمة |
|---|---|
| اسم المراجع |  |
| التاريخ |  |
| التوقيع |  |
| عدد السطور الموقَّعة |  |

---

> ⭐ **الأرقام أعلاه** (79 سطر · 10 مجموعة · 0 دليل ناقص · 79 سطر بلا حكم) مُخرَجة من الأداة نفسها ⇒ `node --experimental-strip-types tools/review-ledger.ts --json`.
