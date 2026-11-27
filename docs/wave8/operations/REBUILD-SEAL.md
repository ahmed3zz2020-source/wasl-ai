# ⭐ w8-6 — ختم إعادة البناء: الموافقة الثانية صريحة

> ⭐ **المهمة**: ⭐ `npm run db:rebuild` يحذف قاعدة بيانات التطبيق ⇒ والحذف لا ينزل إلا بموافقة ثانية صريحة.
> ⭐ **المستودع**: `/workspace/wasl-ai` (قراءة فقط) · **مجلد الكتابة الوحيد**: `/workspace/wave8/w8-6-rebuild-seal/`.
> ⭐ **الأداة**: ⭐ `tools/wasl-db-rebuild.ts` · **الاختبار**: ⭐ `tests/tools/db-rebuild-seal.test.ts`.

---

## ⭐ القاعدة

- ⭐ الموافقة الأولى: `--yes` ⇒ يقبل المشغّل الحذف.
- ⭐ الموافقة الثانية: `--allow-live` ⇒ يقبل المشغّل الحذف **على قاعدة التطبيق**.
- ⭐ موافقة واحدة ترفض ⇒ ورمز الخروج يسمّي الموافقة الناقصة بالاسم.
- ⭐ الفحص داخل الدالة التي تحذف ⇒ فلا اتصال ولا ملف قبل الموافقة الثانية.
- ⭐ اسم القاعدة مقفل بقائمة مغلقة ⇒ وقيمة حرة من البيئة ترفض قبل أي اتصال.
- ⭐ راية لا يعرفها الأداة تُبلَّغ ⇒ فخطأ مطبعي في `--allow-live` لا يمرّ صامتاً.

---

## ⭐ أوامر المالك

| # | الأمر | النتيجة | رمز الخروج |
|---|---|---|---|
| ١ | `npm run db:rebuild -- --yes --allow-live` | إعادة البناء كاملة | `0` |
| ٢ | `npm run db:rebuild -- --yes` | رفض: الموافقة الثانية ناقصة | `3` |
| ٣ | `npm run db:rebuild --` | رفض: الموافقة الأولى ناقصة | `2` |
| ٤ | `npm run db:rebuild -- --yes --allow-lve` | رفض: راية غير معروفة | `4` |
| ٥ | `npm run db:rebuild -- --help` | صفحة الاستعمال | `0` |

> ⭐ الأوامر الثلاثة الأولى **لا تفتح قاعدة بيانات**: الرفض يقع قبل أول اتصال.
> ⭐ ⭐ والأمر ١ وحده هو الذي يحذف ⇒ وهو يحتاج الموافقتين معاً.

---

## ⭐ رموز الخروج ورسائلها

| الرمز | الاسم في الأداة | الرسالة على الشاشة |
|---|---|---|
| `0` | `ok` | — (نجاح) |
| `1` | `failed` | `rebuild failed: …` (فشل غير مرفوض) |
| `2` | `missingFirstConsent` | `rebuild_needs_the_flag_yes` + `the rebuild deletes the local database - it needs --yes` |
| `3` | `missingSecondConsent` | `rebuild_needs_the_flag_allow_live` + `the rebuild drops the live database - it needs --allow-live` |
| `4` | `unknownFlag` | `rebuild_unknown_flag` + `the flags of the rebuild are --yes and --allow-live` |
| `5` | `databaseNameNotAllowed` | `rebuild_database_name_not_allowed` + `the name of the database must be in the closed list (…)` |

> ⭐ كل رمز refusal له رمزه ⇒ والاختبار لا يكتب رقماً واحداً بل يقرأ أرقام الأداة.

---

## ⭐ القائمة المغلقة لاسم القاعدة

- ⭐ `REBUILD_ALLOWED_DATABASES` في `tools/wasl-db-rebuild.ts` ⇒ قائمة **مغلقة** كتبنها الشيفرة.
- ⭐ الاسمان اليوم: `wasl_local` (الافتراضي في `server/config.ts`) و`wasl_backup_scratch` (اسم التدريبات في `server/backup/safety.ts`).
- ⭐ `WASL_PG_DATABASE` قيمة حرة ⇒ فإذا لم يكن الاسم في القائمة تُرفض الإعادة ببناء كامل (رمز `5`).
- ⭐ **إضافة اسم قرار للمالك**: ⭐ يُضاف الاسم في `REBUILD_ALLOWED_DATABASES` (قائمة واحدة، حقيقة واحدة).
- ⭐ الاختبار `tests/tools/db-rebuild-seal.test.ts` يثبت أن القائمة تحمل الاسمين المعلنَين ⇒ فلا تتفرّق الحقيقة.

---

## ⭐ ما الذي كان ناقصاً قبل هذا العمل

- ⭐ راية `--allow-live` كانت موجودة من الموجة الخامسة، لكن الرفض كان يخرج دائماً بالرمز `1`، فلا يُعرف أيّ موافقة ناقصة.
- ⭐ الفحص كان في كتلة الأمر وحدها ⇒ فمستدعٍ يقرأ الدالة `rebuildDatabase()` مباشرة كان يحذف بلا موافقة.
- ⭐ `quoteIdent` كان يفحص **شكل** الاسم فقط ⇒ فأي اسم صالح من البيئة كان يصل إلى نص العبارة.
- ⭐ الدليل: ⭐ `git show HEAD:tools/wasl-db-rebuild.ts` ⇒ السطر `168: process.exitCode = 1;` و`quoteIdent` بلا قائمة.

---

## ⭐ الأدلة (كلها بلا خادم وبلا قاعدة بيانات)

| # | الأمر | النتيجة |
|---|---|---|
| ١ | `node --experimental-strip-types --test tests/tools/db-rebuild-seal.test.ts` | `11` اختبار · `11` نجاح · `0` فشل · `EXIT=0` |
| ٢ | `node --experimental-strip-types tools/sql-safety-guard.ts --root /workspace/wave8/w8-6-rebuild-seal` | `1` ملف · `2` موضع · `locked-identifier 1` · `UNSAFE 0` · `EXIT=0` |
| ٣ | `node --experimental-strip-types tools/sql-safety-guard.ts --root <شجرة المشروع + الأداة الجديدة>` | `88` ملف · `188` موضع · `UNSAFE 0` · `EXIT=0` |
| ٤ | `node --experimental-strip-types tools/atomicity-guard.ts --root <…>` | `violation 0` · `EXIT=0` |
| ٥ | `node --experimental-strip-types tools/role-scope-guard.ts --root <…>` | `EXIT=0` |
| ٦ | `node --experimental-strip-types tools/response-exposure-guard.ts --root <…>` | `0 unjustified` · `EXIT=0` |
| ٧ | `node --experimental-strip-types tools/i18n-js-guard.ts --repo <…>` | `EXIT=0` |
| ٨ | `node --experimental-strip-types tools/error-language-audit.ts --repo <…>` | `EXIT=0` |
| ٩ | `node --experimental-strip-types tools/review-ledger.ts --root <…>` | `EXIT=0` |
| ١٠ | `node --experimental-strip-types tools/guard-registry.ts --repo <…> --check` | `the ledger is sound — 71 guards are on the disk` · `EXIT=0` |

> ⭐ الشجرة المستعملة في الأوامر ٣ إلى ١٠ هي صورة مؤقتة من المشروع فيها أداتنا الجديدة ⇒ والحُرّاس قُرئت على الشجرة كاملة.
> ⭐ ⭐ وحارس SQL alone على مجلدنا: `UNSAFE 0` ⇒ والاسم الذي يصل إلى نص العبارة ما زال `locked-identifier`.

---

## ⭐ ما الذي يحتاج قرار المالك

- ⭐ **قائمة الأسماء**: ⭐ لو كان اسم قاعدة التطبيق في النشر غير `wasl_local` ⇒ فيُضاف بقرار المالك إلى `REBUILD_ALLOWED_DATABASES`.
- ⭐ **تغيير تشغيلي**: ⭐ الموافقة الثانية تبقى قراراً تشغيلياً للمالك، والأداة جاهزة وترفض، والتشغيل يُبقي الموافقة الثانية.
- ⭐ **توثيق قديم**: ⭐ سبعة أسطر في أربعة ملفات ما زالت تعرض الأمر بموافقة واحدة، وملفاتها ليست لمالك هذه المهمة، والمشرف أو صاحبها يحدّثها.

| الملف | السطر |
|---|---|
| `CURRENT-STATE.md` | `443` |
| `docs/TEST-MATRIX.md` | `105` · `201` |
| `docs/hosting-pilot-package/deploy-runbook.md` | `91` · `165` |
| `docs/operations/ON-CALL-RUNBOOK-v2.md` | `192` · `264` |

> ⭐ الأمر الذي يجمعها: ⭐ `grep -rn "db:rebuild -- --yes" CURRENT-STATE.md docs/TEST-MATRIX.md docs/hosting-pilot-package/deploy-runbook.md docs/operations/ON-CALL-RUNBOOK-v2.md | grep -v allow-live | wc -l` ⇒ `7`.

---

## ⭐ ملاحظة على الأداتين الشقيقتين

- ⭐ `db:backup` و`db:restore` تحملان راية `--allow-live` ⇒ فهما تحرسان القاعدة الحيّة.
- ⭐ ⭐ لكنهما لا تحملان **موافقة ثانية** بمعنى هذا الختم ⇒ فالسقوط في `db:restore` (الهدف غير الحيّة) لا يطلب موافقة ثانية.
- ⭐ تغييرهما **خارج** حدود هذه المهمة، وهو بند مفتوح للمالك، ولم يُمسّ أيٌّ منهما هنا.

---

## ⭐ حدود ما فعلته

- ⭐ لم يُمَسّ `src/core/` ولا مخطط قاعدة البيانات ولا `package.json` ولا `server/api/server.ts`.
- ⭐ لم يعمل commit ولا push ولا `git add` ⇒ المستودع كما كان.
- ⭐ لم يُشغَّل `npm test` ولا vitest ولا أي اتصال بقاعدة بيانات.
- ⭐ اسم النماذج: لم يُسمَّ أي أداة ذكاء اصطناعي ⇒ «المساعد» و«النموذج اللغوي» فقط.
