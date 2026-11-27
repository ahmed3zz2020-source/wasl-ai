# W4-6 — تدقيق عزلة مجموعة الاختبارات

> المهمة: تدقيق عزلة الاختبارات في `/workspace/wasl-ai` وجعلها قابلة للتكرار بلا أخطاء متقطّعة.
> النطاق: كل ملفات الاختبار (٩٤ ملفاً) + أداة `tools/test_count_audit.py`.
> القيود: **لا قاعدة بيانات** · **لا `npm test`** · **قراءة فقط من المستودع**.

---

## ٠) المنهجية

- فحص ساكن لكل ملف اختبار: القراءة فقط، بلا تنفيذ.
- أدوات الفحص: `analysis/scan.py` (الأسماء، الأدوات، مجمّعات `package.json`) · `analysis/scan2.py` (المعرّفات المشتركة، المنافذ، دورات حياة المجمّعات، نقاط الاستدعاء).
- التحقق من `tools/test_count_audit.py` بتشغيله قراءةً فقط: `python3 tools/test_count_audit.py --docs`.
- التحقق من الملف الاختبار الجديد: تشغيله على الشجرة الحقيقية وعلى نسخة مرآة تحاكي ما بعد الدمج (بلا خادم وبلا قاعدة بيانات).
- الأداة الجديدة: `tests/tools/test-suite-invariants.test.ts` (٧ حالات اختبار، بلا خادم وبلا قاعدة بيانات).

### الأرقام (كل رقم مع الأمر الذي أنتجه)

| الرقم | المعنى | الأمر |
|---|---|---|
| ٩٤ | ملف اختبار على القرص | `find /workspace/wasl-ai/tests -name "*.test.ts" \| wc -l` |
| ٩٤ | ملف مذكور في `npm test` | `python3 tools/test_count_audit.py --docs` |
| ٤٦ / ٣٢ / ١٣ / ٣ | ملفات المجموعات: unit / integration / security / recovery | `python3 tools/test_count_audit.py --docs` |
| ٩٤ | مجموع المجموعات (قسم تام) | `python3 tools/test_count_audit.py --docs` |
| ٢١ | ملفاً يستدعي `startHarness()` بلا نطاق | `python3 analysis/scan.py` |
| ١ | تصادم نطاق (‏`sec`) | `grep -rn "^const NS = " tests/ --include=*.test.ts` |
| ٣ | مجمّعات اتصال لا تُغلق | `grep -rn "new WaslApiServer(\|createPool(\|\.end()" tests/` |
| ١ | مسار في `npm test` غير موجود على القرص | `python3 analysis/scan.py` |
| ٠ | ملف اختبار مسجَّل مرتين | `python3 analysis/scan.py` |
| ٢٨ | أداة في `tools/` يستدعيها اختبار، كلها موجودة | `python3 analysis/scan.py` |
| ٧ | حالات الاختبار في الملف الجديد | `node --experimental-strip-types --test tests/tools/test-suite-invariants.test.ts` |

نتيجة التدقيق الحالي: `TEST COUNT AUDIT OK` (بلا مسار ناقص وبلا ملف مكرر).

---

## ١) جدول المشاكل

| # | الملف | السطر | النوع | الأثر | الإصلاح المقترح | القرار |
|---|---|---|---|---|---|---|
| W4-6-01 | `tests/server/foundation-security.test.ts` + `tests/server/foundation-security-independent.test.ts` | ٣٢ / ٣٦ / ٧٩ | حالة مشتركة | فشل كاذب | نطاقان مختلفان | تلقائي |
| W4-6-02 | `server/db/setup.ts` | ٣٢٢–٣٣١ | حالة مشتركة | فشل كاذب | `on conflict (tenant_id, ref) do nothing` | تلقائي بموافقة المالك |
| W4-6-03 | ٢١ ملف اختبار (انظر §٢) | `harness.ts:102` | حالة مشتركة | بطء + توسيع نافذة W4-6-02 | نطاق لكل ملف | تلقائي |
| W4-6-04 | `tests/server/foundation-backup.test.ts` | ٤٨ و ٧٠–٧٢ | حالة مشتركة | فشل كاذب | نسخة قاعدة بيانات خاصة بالتدريب | يحتاج قرار المالك |
| W4-6-05 | `tests/server/foundation-backup.test.ts` | ٢٩ | حالة مشتركة | فشل كاذب | اسم قاعدة خردة لكل تشغيل | تلقائي |
| W4-6-06 | `tests/server/foundation-security.test.ts` + `foundation-auth-protection.test.ts` + `foundation-auth-grading.test.ts` | ٨٢–٩١ / ٥٣ / ١٠١ | حالة مشتركة (مورد عام) | قياس غير موثوق | قفل الميزانية لمن يتجاوزها | يحتاج قرار المالك |
| W4-6-07 | `tests/server/foundation-security.test.ts` | ٣٩–٥١ | اعتماد على الترتيب | بطء (منخفض) | عكس ترتيب `t.after` | تلقائي |
| W4-6-08 | `tests/server/foundation-security.test.ts` | ٧٤–١٤٦ | اعتماد على الترتيب | فشل كاذب | مرتبط بـ W4-6-06 | يحتاج قرار المالك |
| W4-6-09 | `tests/server/foundation-concurrency.test.ts` | ٢٩٧ | تسريب اتصال | تسريب | `pool.end()` في `finally` | تلقائي |
| W4-6-10 | `tests/server/foundation-api.test.ts` | ١٠٤ | تسريب اتصال | تسريب | `pool.end()` في `finally` | تلقائي |
| W4-6-11 | `tests/server/foundation-identity.test.ts` | ١٧٦ | تسريب اتصال | تسريب | `pool.end()` في `finally` | تلقائي |
| W4-6-12 | `tests/server/foundation-evidence-guard.test.ts` | ٢٢٨ | اعتماد على الوقت | فشل كاذب | انتظار `pg_stat_activity` بدل `setTimeout` | تلقائي |
| W4-6-13 | `tests/server/foundation-identity.test.ts` | ١٨٦ | اعتماد على الوقت | فشل كاذب | استطلاع الجلسة بدل نوم ثابت | تلقائي |
| W4-6-14 | `tests/server/foundation-sync.test.ts` | ٧٣–٧٤ | تعارض منفذ | فشل كاذب (`EADDRINUSE`) | إزاحات داخل الكتلة المحجوزة | تلقائي |
| W4-6-15 | `tests/server/foundation-evidence-guard.test.ts` | ٩٧ و ١١١ و ١٣٤ و ٢٠٧ و ٢٤١ | تراكم بيانات | انحراف بين التشغيلات | حذف مستأجري `m100-*` بعد التشغيل | تلقائي |
| W4-6-16 | `tools/test_count_audit.py` | ١٩٦–٢١٥ | ثغرة في الحارس | ملف مذكور وغير موجود يمرّ | فحص المسار العكسي | تلقائي |
| W4-6-17 | `tools/test_count_audit.py` | ١٩٢–٢٠١ | ثغرة في الحارس | ملف يعمل مرتين يمرّ | فحص التكرار داخل `npm test` | تلقائي |
| W4-6-18 | `tools/test_count_audit.py` | كامل الملف | ثغرة في الحارس | أداة مفقودة تفشل الاختبار خطأً | الملف الجديد يغطّيها | تلقائي (منجز) |

**التوزيع:** حالة مشتركة ٦ · اعتماد على الترتيب ٢ · تسريب اتصال ٣ · اعتماد على الوقت ٢ · تعارض منفذ ١ · تراكم بيانات ١ · ثغرة في الحارس ٣ = **١٨ مشكلة**.
**تلقائي:** ١٥ · **يحتاج قرار المالك:** ٣ (‏W4-6-04 و W4-6-06 و W4-6-08).

---

## ٢) ⭐ أخطر ثلاث

### ⭐ W4-6-01 — نطاق واحد لملفّين في المجموعة نفسها

`tests/server/foundation-security.test.ts:32` و `tests/server/foundation-security-independent.test.ts:36` يُعلنان `const NS = 'sec'`، والملفّان كلاهما في مجموعة `test:security` (أي يعملان في وقت واحد).

`foundation-security-independent.test.ts:79` ينادي `resetSyntheticData(harness.ownerPool, PASSCODE, ['tnt_alpha','tnt_beta','tnt_gamma'], NS)`، وهذه الدالة (`tests/server/harness.ts:143-170`) تحذف من `sec_tnt_alpha` و `sec_tnt_beta` و `sec_tnt_gamma` صفوف `messages` و `conversation_changes` و `read_audit_events` و `audit_events` و `conversations` و `support_ticket_changes` و `support_tickets` و `customers` و `sessions` و `deletion_requests` ثم تعيد البذر.

النتيجة: الملفّ المستقل يمسح بيانات الملفّ الأمني أثناء تشغيله: جلسة `sec_tnt_alpha` المفتوحة في `foundation-security.test.ts:52` تُبطَل، ومحادثاته تُحذف ⇒ فشل كاذب في `foundation-security.test.ts:130` و `:144`.

الإصلاح: منح أحد الملفين نطاقاً فريداً (`sec` تصبح `sec2`). الملفّ معامل بالكامل بـ `${NS}_` فالتغيير آلي ولا يمسّ منطق الاختبار.

### ⭐ W4-6-02 — سباق «افحص ثم أدخل» في بذر قاعدة البيانات

`server/db/setup.ts:322-331` يفحص وجود المحادثة ثم يُدخلها **بلا `on conflict`**، بينما إدخال الرسالة في السطر التالي (`:336-339`) يحمل `on conflict (tenant_id, message_ref) do nothing`.

المفتاح الأساسي للمحادثات `(tenant_id, ref)` (`server/db/migrations/001_foundation.sql:95`). Twenty-one ملفاً تستدعي `startHarness()` بلا نطاق، وكلٌّ منها ينادي `seedDatabase` على المستأجرين الخام `tnt_alpha` و `tnt_beta` (`tests/server/harness.ts:102`). على قاعدة بيانات جديدة: ملفان يبذران في اللحظة نفسها ⇒ كلاهما يرى «لا صف» ⇒ كلاهما يُدخل ⇒ أحدهما يصطدم بـ `23505 duplicate key value violates unique constraint "conversations_pkey"` ⇒ `startHarness()` يرفض والملفّ يموت كله.

النافذة مفتوحة على قاعدة البيانات الجديدة فقط — أي في اللحظة التي تبدأ فيها الجولة الرسمية بعد `db:setup`.

الإصلاح: سطر واحد في `server/db/setup.ts:328` يضيف `on conflict (tenant_id, ref) do nothing`. الملفّ من `server/db/` فالتغيير في شجرة المنتج وليس في شجرة الاختبار ⇒ يحتاج موافقة المالك.

### ⭐ W4-6-06 — ميزانية الدخول العامة تتغير من خارج القفل

`login_attempts_global` و `login_admission_global` موردان عامّان غير مرتبطين بمستأجر (`tests/server/harness.ts:264-281` يقرّ بذلك صراحةً). القفل `withPlatformBudgetLock` (`harness.ts:725`) يربط **الملفات المهذّبة فقط**:
- `tests/server/foundation-auth-protection.test.ts:53` تحذف `login_attempts_global` داخل القفل.
- `tests/server/foundation-auth-grading.test.ts:101` تحذفها وتصفّر `login_admission_global` (`:114`) داخل القفل.
- `tests/server/foundation-security.test.ts:82-91` يطلق `max_account_attempts` محاولات فاشلة **خارج القفل**، وكل محاولة تزيح العدّاد العامّ وتستهلك من دلو Admission العامّ.

النتيجة: القياس الذي يظنّ أنه وحده على الميزانية يرى عدّاداً لوثّته ملفات أخرى ⇒ رقم غير قابل للتكرار. القفل هنا يوهم بالعزل ولا يوفّره.

الإصلاح: إمّا أن كل ملف يطلق محاولات دخول يأخذ القفل نفسه، أو أن ميزانية الدخول تُفصل في قاعدة بيانات مستقلة. المورد عامّ بطبيعته ⇒ **يحتاج قرار المالك**.

---

## ٣) تفاصيل بقية المشاكل

### W4-6-03 — ٢١ ملفاً بلا نطاق

`tests/server/foundation-access-scope.test.ts` · `foundation-crm-isolation.test.ts` · `foundation-crm.test.ts` · `foundation-deletion-evidence-limits.test.ts` · `foundation-deletion-evidence.test.ts` · `foundation-deletion-receipt.test.ts` · `foundation-deletion.test.ts` · `foundation-evidence-guard.test.ts` · `foundation-permission-matrix.test.ts` · `foundation-recovery.test.ts` · `foundation-sync.test.ts` · `tests/tools/admin-timeout.test.ts` · `tests/ui/crm-ui.test.ts` · `inbox-draft-offline.test.ts` · `inbox-draft-safety.test.ts` · `inbox-mobile-ux.test.ts` · `inbox-quick-replies.test.ts` · `inbox-session-isolation.test.ts` · `inbox-ui.test.ts` · `tickets-capabilities.test.ts` · `tickets-ui.test.ts`.

كلٌّ منها ينادي `startHarness()` بلا `{ namespace }` ⇒ `harness.ts:102` يبذر المستأجرين الخام `tnt_alpha` و `tnt_beta` و `tnt_gamma` من جديد في كل تشغيل. الملفات لا تحتاج هذه البذرة (كلٌّ منها يبني شركته الخاصة بـ `createSyntheticCompany`) ⇒ البذرة كتابة مشتركة بلا فائدة. الإصلاح: نطاق لكل ملف، وهو يزيل مساهمتهم في سباق W4-6-02 ويخفّف التقفال على الصفوف نفسها.

### W4-6-04 — تدريب النسخ الاحتياطي يقرأ القاعدة الحيّة

`tests/server/foundation-backup.test.ts:48` ينادي `runBackup()` بلا جذر ⇒ `tools/wasl-db-backup.ts:165` ينسخ **قاعدة التطبيق الحيّة** (`withDatabase(superuserUrl, config.databaseName)`) بينما كل الملفات الأخرى تكتب فيها في وقت واحد. التحققات في `:70-72` (`report.tenants.includes('tnt_alpha')` و `report.users >= 7`) تقرأ لقطة من قاعدة تتغيّر أثناء القياس. كما أن الأداة تكتب في `<repo>/.local/backups/` بمسار ثابت مشترك مع `npm run db:backup` اليدوي، وتكتب `<repo>/.local/backup.key` إن لم يكن موجوداً ⇒ أثر جانبي داخل شجرة المستودع من داخل اختبار.

الإصلاح: ينسخ التدريب **قاعدة خردة خاصة به** يبنيها بنفسه بدل القاعدة الحيّة. لكن هذا يغيّر ما يقيسه التدريب (هل المقصود «نسخ القاعدة الحيّة»؟) ⇒ **يحتاج قرار المالك**.

### W4-6-05 — اسم قاعدة خردة ثابت

`tests/server/foundation-backup.test.ts:29` يستخدم `wasl_restore_drill` اسماً ثابتاً، و`tools/wasl-db-restore.ts:93` يسقطها بـ `drop database if exists ... with (force)`. تشغيلان متداخلان (قياس رسمي + `npm run e2e` + جولتان) ⇒ أحدهما يسقط قاعدة الآخر ⇒ فشل كاذب. الإصلاح: اسم يحمل معرّف التشغيل.

### W4-6-07 — ترتيب `t.after` هو FIFO

`node:test` ينفّذ خطافات `t.after` **بترتيب تسجيلها** (تحقّق محلي: `node --test` على ملف خردة ⇒ `after-1 -> after-2 -> after-3`). في `tests/server/foundation-security.test.ts:39-51` يُسجَّل `harness.stop()` أولاً ثم `secondApi.close()` ⇒ يُغلَق المجموع الرئيسي ويُحرَّر **كتلة المنافذ** (`harness.ts:132`) قبل أن يُغلق الخادم الثاني منفذ `base+1`. أثره محدود لأن كاشف المنافذ (`harness.ts:680-685`) يرفض الكتلة المزدحمة، لكنه يفتح باب كاشف منافذ معطوب. الإصلاح: عكس ترتيب التسجيل.

### W4-6-08 — الاعتماد على حالة مقيسة

`tests/server/foundation-security.test.ts:74-146` (المجموعة M-02b) يعتمد على: (أ) عدّاد `login_attempts` الذي بنته الطلبات نفسها، (ب) أن **ميزانية المنصة غير مستنفدة** لأن التوقع `:89` هو `401` لا `429`، (ج) أن صف `sec_tnt_alpha` ما زال موجوداً في `:130` و `:144`. (ب) و (ج) تعتمد على موارد يشترك فيها ⇒ صلة مباشرة بـ W4-6-01 و W4-6-06.

### W4-6-09 / W4-6-10 / W4-6-11 — مجمّعات اتصال لا تُغلق

`server/api/server.ts:429-434` يقرّ إغلاق الخادم HTTP فقط ولا يُغلق المجمّع. المواضع الثلاثة تمرّر `createPool(...)` داخل `new WaslApiServer(...)` وتُغلق `close()` فقط:
- `tests/server/foundation-concurrency.test.ts:297` (المجمّع مضمّن في السطر ولا اسم له ⇒ لا يمكن حتى إغلاقه).
- `tests/server/foundation-api.test.ts:104`.
- `tests/server/foundation-identity.test.ts:176`.

بقية المواضع الثلاثة عشرة في المستودع تُغلق المجمّع فعلاً (`foundation-multi-instance.test.ts:50` و `foundation-security.test.ts:49` و `foundation-consistency.test.ts:66` و `foundation-crm.test.ts:423` و `foundation-inbox.test.ts:437` و `foundation-sync.test.ts:213-214` و `foundation-wave2-hardening.test.ts:262` و `:295` و `foundation-auth-grading.test.ts:85` و `foundation-auth-protection.test.ts` و `foundation-security-independent.test.ts`). الأثر الحالي منخفض لأن `pg` يُخرج عدّاد الخمول (`node_modules/pg-pool/index.js:227`) فيغلق النواة بمجرد انتهاء العملية، لكن الإغلاق غير حتمي والاتصال يبقى مفتوحاً حتى موت العملية.

### W4-6-12 — نوم ثابت بعد قتل backend

`tests/server/foundation-evidence-guard.test.ts:228` ينام ٥٠٠ مللي ثانية بعد `pg_terminate_backend` ثم يفحص حالة الحارس. الإيقاف غير متزامن، فعلى جهاز محمّل قد لا يكون الـbackend ميتاً بعد، فيكون الفحص مبكراً ويصير فشلاً كاذباً. الإصلاح: استطلاع `pg_stat_activity` حتى يختفي المعرّف.

### W4-6-13 — نوم ثابت لانتهاء صلاحية الجلسة

`tests/server/foundation-identity.test.ts:186` ينام ٢٥٠٠ مللي ثانية بانتظار صلاحية جلسة مدتها ثانيتان (`sessionTtlSeconds: 2` في `:176`). الهامش ٥٠٠ مللي ثانية غير كافٍ على جهاز محمّل. الإصلاح: استطلاع حالة الجلسة أو رفع الصلاحية في الاختبار.

### W4-6-14 — منافذ خارج الكتلة المحجوزة

`tests/server/harness.ts:89` يحجز كتلة من ٣٠ منفذاً، و`:680-685` يفحص `base+0 .. base+29` فقط. الكتلة التالية تبدأ عند `base+30` وهي ملك ملف آخر. `tests/server/foundation-sync.test.ts:73-74` يطلب `harness.port + 31` و `+ 32` ⇒ يربط منفذين لا يغطّهما أي حجز ⇒ `EADDRINUSE` كاذب. باقي الملفات ضمن المدى: `foundation-inbox.test.ts` (+21..+23) و `foundation-auth-grading.test.ts` (+11..+16). الإصلاح: إزاحات لا تتجاوز ٢٩.

### W4-6-15 — مستأجرون باسم الساعة لا يُحذفون

`tests/server/foundation-evidence-guard.test.ts:97` و `:111` و `:134` و `:207` و `:241` ينشئون مستأجرين بأسماء `m100-*-${Date.now()}`، ولا يحذفهم خطاف `t.after` (`:83-93` يوقف المجمّعات فقط). الصفوف تتراكم في جداول `tenants` و `users` و `deletion_requests` و `tenant_deletion_evidence` مع كل تشغيل ⇒ السلوك يختلف بين التشغيل الأول والثاني ⇒ القياس غير متكرر. كما أن `tenant_deletion_evidence` **غير قابل للتعديل** (`harness.ts:771-778`) فلا تُمحى الصفوف إلا بـ `purgeEvidence` ⇒ التراكم دائم.

### W4-6-16 / W4-6-17 / W4-6-18 — ما لا يفحصه `tools/test_count_audit.py`

**ما يفحصه الأداة (وهو ممتاز):** أن الملفّات على القرح كلّها داخل `npm test` (`:206-215`، وهو فخ M-81) · أن المجموعات قسم تام لـ `npm test` (`:192-228`) · أن لا ملف مذكور مرتين داخل مجموعة أو في مجموعتين (`:169-187`) · أن الأرقام المنشورة حسابية صحيحة وأن القسم الحالي معلَن بعلامة صريحة (`:286-354`) · أن الـcommit المعلَن يطابق الشجرة (`:380-417`).

**ما لا يفحصه (الثغرات):**
- **لا يفحص العكس**: أن كل مسار في `npm test` **موجود على القرح**. `:196-201` تفحص فقط «كل ملف من `npm test` داخل مجموعة» و«كل ملف من مجموعة داخل `npm test`» — ولا وجودَ للمسار نفسه. ⇒ ملف مذكور وغير موجود يمرّ بالحارس (وهو بالضبط الحالة (٤) في `tests/tools/asset-map.test.ts:311`).
- **لا يفحص تكرار `npm test` نفسه**: `:192` يبني قائمة من الرموز بلا فحص تكرار، والتكرار يُفحص داخل المجموعات فقط (`:174-179`) ⇒ ملف مذكور مرتين في `npm test` يعمل مرتين ويمرّ.
- **لا يفحص أدوات الاختبارات**: لا وجودَ لفحص أن الأداة التي يناديها اختبار موجودة على القرح ⇒ اختبار يفشل بسبب أداة مفقودة.
- **لا يفحص العزل بين الملفات**: لا يعرف النطاقات ولا الجداول المشتركة ولا المجمّعات ⇒ كل ما في §١ فوقه خارج نطاقه.

**ما يستحق الثناء:** الأداة تفصل بوضوح بين «الملفات» و«الاختبارات»؛ فهي تفحص وجود الملف لا عدد الحالات. وحارس الملفّات في `tools/asset-map.ts` يغطّي الحالة (٤) من زاوية أخرى.

---

## ٤) ما يحتاج قرار المالك

1. **W4-6-04** — هل يبقى تدريب النسخ الاحتياطي ينسخ القاعدة الحيّة أم ينسخ قاعدة خردة يبنيها بنفسه؟ القرار يغيّر معنى الاختبار.
2. **W4-6-06** — ميزانية الدخول مورد عامّ: هل نُدخل كل ملفات محاولات الدخول في القفل، أم نفصل المورد في قاعدة بيانات مستقلة؟ الفصل في شجرة المنتج.
3. **W4-6-08** — مربوط بـ ٦: بعد تثبيت العزل، هل يبقى توقّع `401` (لا `429`) في `foundation-security.test.ts:89`؟
4. **W4-6-02** — تعديل `server/db/setup.ts` سطر واحد لكنه في شجرة المنتج ⇒ موافقة صريحة قبل التنفيذ.
5. **تسجيل الملف الجديد** — `tests/tools/test-suite-invariants.test.ts` يجب أن يُضاف إلى `npm test` و `test:unit` في `package.json` وإلا لم يعمل أبداً (فخ M-81). الملف يضيف ٧ حالات اختبار ⇒ الرقم المنشور يجب أن يُعاد قياسه بعد الدمج.
