# ⭐ تقرير w8-2 — حزمة التصدير في مواصفة الـOpenAPI (الموجة الثامنة)

> ⭐ **المرجع**: `server/policy/retention.ts` (بناء الحزمة) · `docs/api/openapi.yaml` (المواصفة) · `tools/api-spec-drift.ts` (حارس الانحراف) · `tests/tools/api-spec-drift.test.ts` (عقده الحالي) · `/workspace/wave5/w5-7-retention/proposed/OPENAPI-EXPORT-BUNDLE.patch` (الرقعة التي لم تُطبَّق).
> ⭐ **قاعدة القراءة**: كل رقم في هذه الوثيقة مُخرَج من أمر مُذكور بجواره · وكل ادّعاء بدليل (ملف وسطر).
> ⭐ **أرقام الأسطر**: أرقامُ الخادم ما زالت صحيحة بعد الدمج (الخادم لم يُمَسّ) · وأرقامُ المواصفة في §٢ تصف الملف قبل التعديل.
> ⭐ **الحدّ**: لا خادم ولا قاعدة بيانات ولا شبكة — كل قراءة من ملفات المستودع فقط.

---

## ⭐ ١. ما الذي يرسله التصدير فعلاً اليوم

- الحزمة تُبنى في `exportTenantData` (`server/policy/retention.ts:628`).
- الحزمة تحمل عشرة حقول (الأمر في §٥).
- سبعة حقول تأتي من جداول: `customers` و`conversations` و`messages` و`changes` و`auditEvents` و`readAuditEvents` و`deletionRequests`.
- ثلاثة حقول يبنيها الخادم نفسه: `tenantId` و`exportedAt` و`retentionPolicies`.
- سجلّ القراءات يُقرأ من جدول `read_audit_events` (`server/policy/retention.ts:638`) ويوضع في الحزمة (`:655`).
- تاريخ طلبات الحذف يُقرأ من جدول `deletion_requests` (`server/policy/retention.ts:642`) ويوضع في الحزمة (`:656`).
- السياسات تُقرأ بـ`listRetentionPolicies` (`server/policy/retention.ts:646`) وتوضع في الحزمة (`:657`).
- حقول `deletionRequests` الستّة (المُختارة في الاستعلام) هي `id` و`requested_by` و`scope` و`status` و`created_at` و`executed_at` (`server/policy/retention.ts:643`).
- الواجهة نفسها تعلن الحقول العشرة (`server/policy/retention.ts:96`) ⇒ نوعُ الحزمة ومحمولُها متّفقان.

---

## ⭐ ٢. ما الذي كانت المواصفة تكذب فيه

- **حقلان ناقصان**: المواصفة كانت تعلن ثمانية حقول في `required` وتعرّف ثمانية في `properties` — والحزمة ترسل عشرة ⇒ مَن يقرأ المواصفة يظنّ الحزمة أنقصَ ممّا هي. وهذا هو ما قالته رقعة الموجة الخامسة التي لم تُطبَّق.
- **مفاتيح على شكل آخر**: `retentionPolicies` كان `$ref` إلى مخطط `RetentionPolicy` بمفاتيح على شكل العمود: `data_class` و`retention_days` و`on_cancel` — والخادم يرسل `dataClass` و`retentionDays` و`onCancel` (`server/policy/retention.ts:199` و`:200` و`:201`) ⇒ القارئ كان يبحث عن مفتاحٍ لا وجود له في الجواب.
- **الانحراف الثالث كان في مخططات أخرى**: مخطط `RetentionPolicy` نفسه هو المرجع في أربعة مواضع (`docs/api/openapi.yaml:3563` و`:3576` و`:3629` و`:3658` قبل التعديل) — وهي كلّها استجابات: `RetentionList` و`RetentionResult` و`ExportBundle` و`DeletionPreview`.
- **وصف المسار**: وصف `POST /api/privacy/export` كان يذكر ستّة حقول من عشرة (`docs/api/openapi.yaml:2437` قبل التعديل).

---

## ⭐ ٣. ما الذي غيّرته في المواصفة

| # | الموضع | قبل | بعد | الدليل |
|:-:|---|---|---|---|
| ١ | `ExportBundle.required` | ثمانية حقول | عشرة حقول | `server/policy/retention.ts:96-110` |
| ٢ | `ExportBundle.properties` | ثمانية حقول | عشرة حقول | `server/policy/retention.ts:647-658` |
| ٣ | مخطط `RetentionPolicy` | مفاتيح على شكل العمود | `dataClass` و`retentionDays` و`onCancel` | `server/policy/retention.ts:198-202` |
| ٤ | وصف `POST /api/privacy/export` | ستّة حقول | عشرة حقول | `server/policy/retention.ts:628-658` |

> ⭐ الرقعة المقترحة في الموجة الخامسة غطّت البندين ١ و٢ فقط — والبندان ٣ و٤ لم يكونا فيها.

---

## ⭐ ٤. المطابقة صارت آلية

- الملف الجديد: `tests/tools/openapi-export-bundle.test.ts` (سبعة تدريبات · الأمر في §٥).
- يقرأ الملفُ المصدرَين من القرص فقط: `server/policy/retention.ts` و`docs/api/openapi.yaml`.
- حقول الخادم تُقرأ من موضعين فيه: واجهة `ExportBundle` والكائن الحرفي الذي يُعيده `exportTenantData` — والاختبار يطلب أن يتّفقا.
- حقول المواصفة تُقرأ من مخطط `ExportBundle`: قائمة `required` وقائمة `properties`.
- المقارنة تفحص أربع نقاط: لا حقل ناقص ولا حقل زائد · وكل حقل يرسله الخادم `required` · ولا `required` لحقل لا يرسله الخادم.
- مخطط `RetentionPolicy` يُقارن بواجهة `RetentionPolicy` في الخادم بالطريقة نفسها.
- الحالة السالبة: حذف حقل واحد من المواصفة يجب أن يفشل · وحقل لا يرسله الخادم يجب أن يُبلَّغ عنه.
- الحلقة السابعة: اختبار يشغّل `tools/api-spec-drift.ts` على المواصفة المُسلَّمة ويطلب رمز خروج صفرًا.
- بلا خادم وبلا قاعدة بيانات وبلا شبكة — والاختبار لا يستورد أداةً من `tools/`، والأداة الوحيدة التي يشغّلها هي حارس الانحراف في الحلقة السابعة.

> ⭐ **الدليل على أن الاختبار ليس فارغًا**: تشغيله على المواصفة القديمة (قبل التعديل) يُسقط التدريبين الأول والثالث والرابع — والرسالة تسمّي الحقلين الناقصين بالاسم: `deletionRequests` و`readAuditEvents`.

---

## ⭐ ٥. الأرقام (كل رقم مع أمره)

| الرقم | الأمر |
|:-:|---|
| حقول الحزمة في الخادم: عشرة | `sed -n '/export interface ExportBundle/,/^}/p' server/policy/retention.ts \| grep -c "readonly "` |
| حقول الكائن المُعاد في الخادم: عشرة | `sed -n '/export async function exportTenantData/,/^}/p' server/policy/retention.ts \| sed -n '/return {/,/^  };/p' \| grep -cE "^    [A-Za-z_][A-Za-z0-9_]*[,:]"` |
| حقول `ExportBundle` في المواصفة: ثمانية قبل · عشرة بعد | `sed -n '/^    ExportBundle:/,/^    ExportResult:/p' docs/api/openapi.yaml \| grep -cE "^        [A-Za-z_][A-Za-z0-9_]*:$"` |
| حقل `required` في المواصفة: ثمانية قبل · عشرة بعد | `sed -n '/^    ExportBundle:/,/^    ExportResult:/p' docs/api/openapi.yaml \| grep -E "^      required:" \| tr -d '[]' \| tr ',' '\n' \| grep -c .` |
| حقول مخطط `RetentionPolicy`: ثلاثة قبل · ثلاثة بعد (بأسماء أخرى) | `sed -n '/^    RetentionPolicy:/,/^    RetentionList:/p' docs/api/openapi.yaml \| grep -cE "^        [A-Za-z_][A-Za-z0-9_]*:$"` |
| حقول واجهة `RetentionPolicy` في الخادم: ثلاثة | `sed -n '/^export interface RetentionPolicy {/,/^}/p' server/policy/retention.ts \| grep -c "readonly "` |
| تدريبات ملف الاختبار: سبعة | `grep -c "await t.test(" tests/tools/openapi-export-bundle.test.ts` |
| أسطر المواصفة المتغيّرة: سبعة محذوفة وعشرون مضافة | `diff -u docs/api/openapi.yaml <المسار-المُسلَّم> \| grep -cE "^-[^-]"` و`… \| grep -cE "^\+[^+]"` |
| نتيجة حارس الانحراف على المواصفة المُسلَّمة: صفر انحراف | `node --experimental-strip-types tools/api-spec-drift.ts --root <المستودع> --spec <المسار-المُسلَّم> --server server/api/server.ts` ⇒ `52 routes in the code · 52 in the spec · 0 drift` ورمز الخروج صفر |

---

## ⭐ ٦. حدود التسليم وما يحتاج قرار المالك

- **لم أغيّر الخادم**: `server/policy/retention.ts` و`server/api/server.ts` كما هما — الحزمة كانت تُرسل الحقلين منذ الموجة الخامسة والمواصفة هي التي كانت متأخرة.
- **لم أعدّل `package.json`**: ملف الاختبار الجديد يحتاج تسجيله في `npm test` و`test:unit` — قرار المشرف.
- **لم أنشر أرقاماً جديدة**: `CURRENT-STATE.md` و`DECISIONS.md` و`docs/TEST-MATRIX.md` و`docs/completion-board.json` و`docs/COMPLETION-BOARD.md` كما هي.
- **خريطة الأصول لا تحتاج إعادة توليد**: `docs/asset-map/ASSET-MAP.md` لا يذكر `docs/api/openapi.yaml` (الأمر: `grep -rn "openapi" docs/asset-map/*.md` ⇒ لا نتيجة).
- **صفحة `docs/api/README.md` لم تُعدَّل**: هي تشرح الفحص والحارس وتستحق أن تذكر الاختبار الجديد — وهي خارج جدول التسليم.
- **ما يحتاج قرار المالك**: تغيير أسماء مفاتيح `RetentionPolicy` إلى `dataClass` و`retentionDays` و`onCancel` يُصلح أربعة مواضع في المواصفة دفعةً واحدة (استجابات `RetentionList` و`RetentionResult` و`ExportBundle` و`DeletionPreview`) — وهو إصلاحُ توصيفٍ لا تغييرُ عقد، لكن صاحب المالك هو من يثبّت التسمية.
- **ما يحتاج قرار المالك**: هل يبقى اسم العملية `exportTenantData` كما هو؟ فالمستند والعمليةُ ينقلان عن هذا الاسم نفسه.
