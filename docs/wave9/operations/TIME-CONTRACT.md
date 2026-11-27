# ⭐ w9-4 — عقد الساعة: كل لحظة تُكتب بوحدتها وبمنطقتها

> ⭐ **المهمة**: ⭐ حارس جديد يقرأ شجرة الخادم ويجد كل موضع يكتب وقتاً، ويبلّغ عن الوحدة الناقصة والمنطقة الزمنية غير الصريحة والعمود الذي ليس `timestamptz`.
> ⭐ **المستودع**: `/workspace/wasl-ai` (قراءة فقط) · **مجلد الكتابة الوحيد**: `/workspace/wave9/w9-4-time-contract/`.
> ⭐ **الأداة**: ⭐ `tools/time-contract-check.ts` · **الاختبار**: ⭐ `tests/tools/time-contract-check.test.ts` · **الرقعة المقترحة**: ⭐ `proposed/time-contract-inbox-clock.patch`.

---

## ⭐ القاعدة

- ⭐ كل عمود يحمل لحظة في المخطط هو `timestamptz` (الساعة تُحفظ بنقطة واحدة في الزمن).
- ⭐ كل مدّة مكتوبة تحمل وحدتها بالاسم (`interval '1 day'` · `age_days` · `duration_ms`).
- ⭐ كل لحظة تُحوَّل إلى نصّ تُرسم في UTC صريح (`at time zone 'UTC'`).
- ⭐ كل ساعة تُقرأ من الجهاز (`getHours` · `localtimestamp` · `new Date('…')` بلا إزاحة) ممنوعة.
- ⭐ الحارس يقرأ الملفات فقط: لا قاعدة بيانات ولا شبكة ولا كتابة داخل الشجرة.

---

## ⭐ الأدوات الأربعة التي بلّغ عنها الحارس

| الاسم | المعنى | المثال |
|---|---|---|
| `unit-missing` | مدّة بلا وحدة | `interval '1'` · `make_interval()` بلا اسم وحدة |
| `zone-implicit` | لحظة تُرسم بنصّ يفقد المنطق | `now()::text` · `to_char(now(), …)` بلا `at time zone` |
| `column-not-timestamptz` | عمود يحمل لحظة وهو ليس `timestamptz` | `read_at timestamp not null` |
| `local-clock` | ساعة من منطقة الجهاز | `localtimestamp` · `current_date` · `getHours()` |

---

## ⭐ القاعدة في الاتجاهين

> ⭐ كل سطر يثبت ما يجب أن يُبلَّغ عنه **وما يجب ألا يُبلَّغ عنه** ⇒ والحارس الذي يخطئ في أي اتجاه يفشل الاختبار.

| الموضع | الحكم | السبب |
|---|---|---|
| `interval '1 day'` | لا بلاغ | المدّة تحمل وحدتها |
| `interval '1'` | بلاغ `unit-missing` | لا وحدة في المدّة |
| `interval $1` | لا بلاغ | الوحدة داخل الوسيط المربوط لا داخل النصّ |
| `make_interval(secs => $3::int)` | لا بلاغ | اسم الوحدة داخل الوسيط |
| `make_interval()` | بلاغ `unit-missing` | لا اسم وحدة |
| `extract(epoch from x) / 86400 … as age_days` | لا بلاغ | الاسم يحمل `days` |
| `extract(epoch from x) * 1000.0` | بلاغ `unit-missing` | الاسم لا يحمل وحدة |
| `extract(year from x)` | لا بلاغ | الحقل `year` من القائمة المغلقة |
| `extract(bogus from x)` | بلاغ `unit-missing` | الحقل ليس حقلاً في `extract` |
| `date_trunc('day', now())` | لا بلاغ | الوحدة أول وسيط |
| `date_trunc($1, now())` | بلاغ `unit-missing` | الوحدة مجهولة |
| `now()` في مقارنة بعمود `timestamptz` | لا بلاغ | النوع يحمل المنطق |
| `now()::text` | بلاغ `zone-implicit` | النصّ يتبع منطق الجلسة |
| `to_char(now() at time zone 'UTC', …)` | لا بلاغ | المنطق مكتوب |
| `localtimestamp` بلا `at time zone` | بلاغ `local-clock` | الساعة تتبع منطق الجلسة |
| `duration_ms: Date.now() - startedAt` | لا بلاغ | الاسم يحمل `ms` |
| `age: Date.now() - startedAt` | بلاغ `unit-missing` | الاسم لا يحمل وحدة |
| `new Date('2026-11-27 10:00:00')` | بلاغ `local-clock` | النصّ بلا إزاحة |
| `new Date('2026-11-27T10:00:00Z')` | لا بلاغ | النصّ يحمل إزاحة |

---

## ⭐ أوامر المالك

| # | الأمر | النتيجة | رمز الخروج |
|---|---|---|---|
| ١ | `node --experimental-strip-types tools/time-contract-check.ts --root .` | تقرير العيوب | `1` عند وجود عيب |
| ٢ | `node --experimental-strip-types tools/time-contract-check.ts --root . --json` | التقرير بالأرقام | `1` عند وجود عيب |
| ٣ | `node --experimental-strip-types tools/time-contract-check.ts --root . --sites` | التقرير بكل المواضع | `1` عند وجود عيب |
| ٤ | `node --experimental-strip-types tools/time-contract-check.ts --root . --folders server,src` | النطاق موسَّع | `1` عند وجود عيب |
| ٥ | `node --experimental-strip-types tools/time-contract-check.ts --root /nope` | خطأ في الاستدعاء | `2` |
| ⑥ | `node --experimental-strip-types tools/time-contract-check.ts --help` | صفحة الاستعمال | `0` |

> ⭐ الأداة لا تحتاج خادماً ولا قاعدة بيانات: كل أوامرها تقرأ ملفات.
> ⭐ ⭐ و`--root` يشير إلى جذر الشجرة التي تُقرأ، و`--folders` يختار ما يُقرأ داخلها.

---

## ⭐ رموز الخروج

| الرمز | المعنى |
|---|---|
| `0` | لا عيب واحد في الشجرة |
| `1` | عيب واحد على الأقل (كل عيب يحمل الملف والسطر والسطر المبسوط) |
| `2` | استدعاء خاطئ (مسار غير موجود أو راية غير معروفة) |

---

## ⭐ ما الذي يقرأه الحارس

- ⭐ المخطط: كل ملف `.sql` داخل الشجرة ⇒ يُقرأ منه نوع كل عمود.
- ⭐ الكود: كل ملف `.ts` داخل الشجرة ⇒ تُقرأ منه نصوص SQL ودوال JavaScript.
- ⭐ المواضع التي تبحث عنها الأداة: `now()` · `current_timestamp` · `clock_timestamp()` · `date_trunc` · `interval` · `make_interval` · `extract` · `localtimestamp` · `localtime` · `current_date` · كل عمود زمني.

---

## ⭐ الحدود الصريحة

- ⛔ الحارس يثبت أن الوحدة **مسمّاة** ⇒ ولا يثبت أن الرقم يطابق الاسم (`age_days` بمقسوم ٣٦٠٠ يمرّ).
- ⛔ الحارس لا يتبع مسار التنفيذ ⇒ كل جزء من الجملة يُحاكم على نصّه وحده.
- ⛔ الحارس لا يقرأ `src/` افتراضياً ⇒ والنواة تكتب `toISOString()` وحدها.
- ⛔ الحارس لا يفتح اتصالاً ولا يكتب ملفاً داخل الشجرة (يثبت ذلك اختبار «الأداة تقرأ ولا تكتب»).

---

## ⭐ ما وجده الحارس في الشجرة اليوم

| # | الموضع | العيب | القرار |
|---|---|---|---|
| ١ | `server/inbox/queries.ts:258` | `zone-implicit` | مُصلَح في `proposed/` |
| ٢ | `server/db/migrations/006_phase03_login_admission.sql:167` | `unit-missing` | يحتاج قرار المالك |
| ٣ | `server/db/migrations/006_phase03_login_admission.sql:182` | `unit-missing` | يحتاج قرار المالك |

> ⭐ العيبان ٢ و٣ في مخطط القاعدة ⇒ وتعديل المخطط ممنوع بلا قرار المالك ⇒ فالمطلوب ترحيل جديد يعيد تعريف الدالة بأسماء تحمل وحدات (`g_elapsed_ms`).

---

## ⭐ الرقعة المقترحة

> ⭐ الرقعة يولّدها `proposed/make-time-contract-patch.ts` من الملف نفسه ⇒ فهي لا تنحرف عن الملف الذي تُصلحه.

- ⭐ الأمر: `node --experimental-strip-types proposed/make-time-contract-patch.ts --root . --out proposed/time-contract-inbox-clock.patch`.
- ⭐ المولّد يمسح الشجرة قبل الإصلاح وبعده ⇒ ولا يكتب رقعة لا تُثبت أنها تُزيل العيب.
- ⭐ ما يفعله الإصلاح: `select now()::text as now` تصير `select to_char(now() at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || '+00' as now`.
- ⭐ الناتج واحد: نفس شكل النصّ، ونفس الدقة، ونفس الرحلة ذهاباً وإياباً، والمنطق مكتوب في الجملة.

---

## ⭐ الاختبار

- ⭐ `tests/tools/time-contract-check.test.ts` يبني شجرة خِردة في `os.tmpdir()` فيها ملف يحفظ العقد وملف يخالفه ⇒ والحارس يفرّق بينهما.
- ⭐ كل قاعدة تُختبر في الاتجاهين: الموضع السليم لا يُبلَّغ عنه، والموضع المعيب يُبلَّغ عنه بملفه وسطره.
- ⭐ الاختبار يبني `node:test` و`node:assert/strict` فقط: لا `vitest` ولا قاعدة بيانات.
- ⭐ الاختبار يتحقق أن الشجرة نفسها قبل التشغيل وبعده ⇒ فالأداة لا تكتب.
