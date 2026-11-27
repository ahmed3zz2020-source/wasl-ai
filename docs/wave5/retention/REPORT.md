# ⭐ تقرير w5-7 — آلية الاحتفاظ وأدلة الحذف (الموجة الخامسة)

> ⭐ **المرجع**: `server/policy/retention.ts` (قبل الدمج) · `server/db/migrations/001_foundation.sql` · `server/db/migrations/005_phase02_evidence_integrity.sql` · `docs/channel-pilot-package/message-log-and-retention.md`.
> ⭐ **قاعدة القراءة**: رقم السطر قبل الدمج يدلّ على الكود القديم · والمُسلَّم يحمل الإصلاح.
> ⭐ **الأرقام**: كل رقم مُخرَج من أمر مُذكور في السطر نفسه.

---

## ⭐ ١. ما وجدته (كل سطر بدليل)

- **لا تنفيذ للمهلة**: `retention_days` يُكتب في `server/policy/retention.ts:93` ويُقرأ في السطر 74 · ولا نصّ في المستودع يحذف صفًّا بسبب انتهاء مدّة (الأمر: `grep -rn "delete from" server/policy/retention.ts` ⇒ عشرة مواضع، كلّها حذفُ مستأجرٍ لا حذفُ انتهاءِ مدّة).
- **وعد المعاينة يُكتب ولا يُقرأ**: الأمر: `grep -n "deletion_requests" server/policy/retention.ts` ⇒ ثلاثة مواضع · الكتابة (143) · والقراءة (293) · والتحديث (347) · والعمود `preview` لا يظهر إلا في الكتابة.
- **نطاق الحذف نصّ حرّ**: السطر 313 يأخذ النطاق كما هو · والافتراضي في القاعدة `tenant` (`001_foundation.sql:164`) وهو خارج النطاقين · فأي خطأ مطبعي ينزل إلى النطاق الجزئي في صمت.
- **السجلّات بلا حدّ**: النطاق الجزئي لا يحذف `audit_events` ولا `retention_policies` (حذفهما في السطرين 359 و361 داخل فرع النطاق الكامل وحده) · ويبقى صفّ الطلب (السطر 347) · و`users` تبقى (السطر 332 يحذف العضويات لا الحسابات) · و`tenant_deletion_evidence` لا تُحذف أبدًا (`005_phase02_evidence_integrity.sql:163`).
- **التصدير ناقص**: `exportTenantData` يقرأ ستّ جداول (الأسطر 417-422) ولا يقرأ `read_audit_events` ولا `deletion_requests` · مع أن المستند يسمّي سجلّ القراءات «أحد أخطر السجلات» (`message-log-and-retention.md:85`).
- **`on_cancel` بلا مُنفِّذ**: الأمر: `grep -rn "on_cancel\|onCancel" server/` ⇒ كلّ المواضع كتابةٌ للإعداد أو قراءةٌ له · ولا موضع يستهلكه قرارٌ ما.

## ⭐ ٢. ما أصلحته بلا مخطط (الملف المُسلَّم: `server/policy/retention.ts`)

| # | الإصلاح | الدليل |
|:-:|---|---|
| ١ | نطاق الحذف مجموعة مغلقة · يُرفض قبل أي كتابة · ورمزان جديدان `deletion_scope_invalid` و`deletion_preview_mismatch` | `assertDeletionScope` |
| ٢ | وعد المعاينة يُقرأ ويُقارن بما حُذف فعلًا · ويتراجع إن لم يُحترم · والطلب يبقى `previewed` | `promisedCounts` و`unkeptPromises` |
| ٣ | حدود المعاينة تُخزَّن مع الطلب | `previewDeletion` |
| ٤ | المعاينة تحسب ما يبقى لا ما يُحذف فقط | `classifyTenantData` |
| ٥ | التصدير يحمل سجلّ القراءات وسجلّ الطلبات | `exportTenantData` |
| ٦ | مالك الطلب يُقارن بمستأجر التنفيذ · وفلتر صريح لجدول السياسات | `executeDeletion` و`listRetentionPolicies` |

## ⭐ ٣. ما لم أغيّره (يحتاج مخططاً ⇒ تقرير فقط)

- تنفيذ المدّة يحتاج صنفاً على صفوف الرسائل (`001_foundation.sql:97`) ومُجدولاً غير موجود (الأمر: `grep -rn "setInterval\|cron\|schedule" server/` ⇒ لا نتيجة).
- حذف حسابات المستخدمين يحتاج صلاحية `DELETE` (`001_foundation.sql:299` · `SELECT` فقط).
- حدّ دليل الحذف يحتاج إسقاط مشغِّل الثبات (`005_phase02_evidence_integrity.sql:152-167`).
- مدّة طلبات الحذف المعلّقة · ودوران النسخ الاحتياطية · و`RPO` و`RTO` (`docs/completion-board.json:430` و`:494` و`:502`).

## ⭐ ٤. الأرقام (مع الأمر)

| الرقم | الأمر (من جذر المستودع) |
|:-:|---|
| ٧ تدريبات في ملف الاختبار | `grep -c "await t.test(" tests/server/wave5-retention.test.ts` |
| ٨ جداول تُحسب · صارت ١٠ | `sed -n '/const tables = \[/,/\] as const;/p' server/policy/retention.ts \| grep -c "^    '"` |
| ٨ حقول في حزمة التصدير · صارت ١٠ | `sed -n '/export interface ExportBundle/,/^}/p' server/policy/retention.ts \| grep -c "readonly "` |
| ٣ حدود في المعاينة · صارت ٦ | `sed -n '/const notes: string\[\] = \[/,/\];/p' server/policy/retention.ts \| grep -c "^    '"` |
| الملف ٤٣٣ سطرًا · صار ٦٤٤ | `wc -l server/policy/retention.ts` |
| رمزا رفض جديدان | `grep -o "deletion_scope_invalid\|deletion_preview_mismatch" server/policy/retention.ts \| sort -u \| wc -l` |

## ⭐ ٥. القيود الباقية على المالك

- المدد كلها قراره · ولا رقم في هذا التسليم.
- الملف الجديد لا يعمل إلا مضافًا إلى `package.json` وإلا أوقفه `tools/test_count_audit.py --docs`.
- الحزمة الجديدة تحتاج سطرين في `docs/api/openapi.yaml:3594` · وخريطة الأصول تحتاج إعادة توليد.
