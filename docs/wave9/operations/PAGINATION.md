# ⭐ w9-5 — عقد الترقيم: كل قائمةٍ محدودة ومرتّبة بثبات

> ⭐ **المهمة**: ⭐ حارس يقرأ `server/` و`src/` ⇒ ويجد كل موضع يُعيد قائمة ⇒ ويصنّفه ⇒ ويقول: هل السقف معلن؟ وهل الترتيب ثابت؟
> ⭐ **المستودع**: `/workspace/wasl-ai` (قراءة فقط) · **مجلد الكتابة الوحيد**: `/workspace/wave9/w9-5-pagination/`.
> ⭐ **الأداة**: ⭐ `tools/pagination-check.ts` · **الاختبار**: ⭐ `tests/tools/pagination-check.test.ts`.

---

## ⭐ القاعدة

- ⭐ كل قائمة لها سقفٌ معلن لا يتجاوزه العميل.
- ⭐ كل قائمة مرتّبة ببندٍ حاسم (tiebreaker) لا يتغيّر بين صفحتين.
- ⭐ السقف المقبول ثابتٌ في الأداة (`MAX_LIMIT = 200`) ⇒ ولا يأتي من نصٍّ حرّ.
- ⭐ الأداة تقرأ فقط ⇒ ولا تفتح اتصالاً بقاعدة بيانات ⇒ ولا تكتب في شجرة المستودع.
- ⭐ ما لا تستطيع الأداة تحليله يُعرض ولا يُسقَط.

---

## ⭐ الأحكام الأربعة

| الحكم | المعنى | هل هو بلاغ |
|---|---|---|
| `bounded-ordered` | السقف ≤ ٢٠٠ والترتيب ينتهي ببندٍ فريدٍ يثبته المخطط | لا |
| `bounded-unordered` | السقف ≤ ٢٠٠ والترتيب غائب أو لا يثبت ثباته | نعم |
| `unbounded` | لا سقف تقرؤه الأداة ⇒ والعميل قد يطلب كل الصف | نعم |
| `unanalysable` | النص لا يجيب ⇒ والموضع يُعرض ولا يُعدّ compliant | نعم |

> ⭐ `unanalysable` بلاغٌ لا حُكم نظيف ⇒ لأن ما لا يثبت لا يُعدّ مطابقاً.

---

## ⭐ الأوامر

| # | الأمر | النتيجة | رمز الخروج |
|---|---|---|---|
| ١ | `node --experimental-strip-types tools/pagination-check.ts --root .` | تقرير نصّي | `0` بلا بلاغ · `1` مع بلاغ |
| ٢ | `node --experimental-strip-types tools/pagination-check.ts --root . --json` | التقرير نفسه بالأرقام | كما فوق |
| ٣ | `node --experimental-strip-types tools/pagination-check.ts --root <غير موجود>` | رفض | `2` |
| ٤ | `node --experimental-strip-types tools/pagination-check.ts --root . --max-limit 1000` | رفض: لا راية للسقف | `2` |

> ⭐ **لا راية للسقف**: ⭐ السقف ثابتٌ في الأداة ⇒ والعميل لا يقرّره.

---

## ⭐ كيف تقرأ الأداة السقف

| شكل السقف في الكود | ما تقرؤه الأداة |
|---|---|
| `limit 200` | الرقم من نصّ الجملة |
| `limit $3` | لا تقرؤه ⇒ `unanalysable` |
| `limit ${limit}` ⇒ و`const limit = add(Math.max(1, Math.min(filters.limit, 200)))` | ٢٠٠ من `Math.min` |
| `Math.min(x, MAX_PAGE_SIZE)` ⇒ و`MAX_PAGE_SIZE = 100` في الملف | ١٠٠ من الثابت |
| لا سقف | `unbounded` |

> ⭐ **الرابط الشفاف**: ⭐ دالةٌ تُعيد نصّاً (placeholder) لا تُغيّر القيمة ⇒ فسقفُ النداء سقفُ مُعطاه.

---

## ⭐ كيف تقرأ الأداة ثبات الترتيب

- ⭐ تقرأ المخططات في `server/db/migrations/` ⇒ فتعرف مفتاح كل جدول.
- ⭐ تقرأ سياسة العزل (row level security) ⇒ فكل صفٍّ مرئيّ يحمل نفس المستأجر.
- ⭐ البند الأخير من `order by` يثبت فريده ⇒ إذا كان مفتاح الجدول داخله وداخل عمود المستأجر.
- ⭐ مثال: `order by c.updated_at desc, c.ref asc` على `conversations` ⇒ المفتاح `(tenant_id, ref)` ⇒ والبند `ref` داخله ⇒ فثابت.
- ⭐ مثال: `order by updated_at desc` ⇒ لا مفتاح داخل البند ⇒ فغير مثبت.

> ⭐ **حدّ الأداة**: ⭐ الأداة لا تقرأ دالّةً لا يعرّفها الملف ⇒ فسقفها `unanalysable` ⇒ والبلاغ يسمّي السبب.

---

## ⭐ نتيجة الأداة على شجرة المستودع

> ⭐ **الأمر**: ⭐ `node --experimental-strip-types tools/pagination-check.ts --root /workspace/wasl-ai`

| الرقم | القيمة | من أين |
|---|---|---|
| الملفات المقروءة | ٥٩ | `pagination-check · 59 files read` |
| الملفات التي فيها قائمة | ١١ | `11 files with a list` |
| المواضع | ٣٤ | مجموع أحكام الأربعة |
| `bounded-ordered` | ٧ | `bounded-ordered 7` |
| `bounded-unordered` | ٤ | `bounded-unordered 4` |
| `unbounded` | ٢٣ | `unbounded 23` |
| `unanalysable` | ٠ | `unanalysable 0` |
| السقف فوق المقبول | ٠ | `the ceiling above the accepted one (200): 0` |

### ⭐ الموضعان في مسار الطلب

| الموضع | الحكم | السبب |
|---|---|---|
| `server/api/server.ts:1267` | `bounded-unordered` | السقف ٢٠٠ موجود ⇒ لكن الترتيب `updated_at desc` بلا بندٍ حاسم |
| `server/api/server.ts:1343` | `unbounded` | رسائل المحادثة بلا سقف |
| `server/api/server.ts:1370` | `unbounded` | تغيّرات المحادثة بلا سقف |
| `server/api/server.ts:1426` | `unbounded` | قائمة العملاء بلا سقف |
| `server/api/server.ts:494` | `unbounded` | أعضاء الشركة بلا سقف |
| `server/crm/queries.ts:240` | `unbounded` | محادثات العميل بلا سقف |
| `server/inbox/queries.ts:251` | `unbounded` | رسائل المحادثة بلا سقف |
| `server/inbox/queries.ts:275` | `unbounded` | موظفو الصندوق بلا سقف |

### ⭐ المواضع التي تحتمل أن تكون مقصودة

| الموضع | الحكم | لماذا يحتاج قرار المالك |
|---|---|---|
| `server/db/repositories/persistence.ts:97` و`:126` | `unbounded` | الترطيب يقرأ كل صفٍّ ليصلح Core يحتاجه ⇒ وسقفُه يوقفCore |
| `server/policy/retention.ts:187` و`:504` و`:629`-`:642` و`:1181` و`:1257` و`:1266` | `unbounded` | التصدير والحذف يقرآن كل صفٍّ بحكم طبيعتهما |
| `src/core/store.ts:164` | `unbounded` | السقف من العميل بلا حدٍّ ⇒ وهو في `src/core/` ⇒ وممنوع اللمس بلا قرار |

---

## ⭐ الرقعة

> ⭐ **المولّد**: ⭐ `proposed/make-pagination-patch.ts` · **الرقعة**: ⭐ `proposed/pagination-lists.patch`.

- ⭐ المولّد يقرأ ملفات المستودع ويكتب الرقعة ⇒ والرقعة لا تُكتب باليد.
- ⭐ المولّد يبني شجرة خِردة فيها الملفات المرقّعة والمخططات ⇒ ويشغّل الحارس عليها.
- ⭐ المولّد يرفض الكتابة إن بقي موضعٌ غير مطابق ⇒ فالرقعة تثبت نفسها أو لا تكتب.
- ⭐ **النتيجة**: ⭐ `3 files · 11 sites are compliant after the patch`.

---

## ⭐ حدّ الأداة

- ⭐ الأداة تقرأ النصّ ⇒ ولا تشغّل الكود ⇒ فسقفٌ في دالّةٍ لا يعرّفها الملف يبقى `unanalysable`.
- ⭐ الأداة لا تتبع تدفّق التحكم بين الفروع ⇒ فسقفٌ شرطيّ هو اتحاد الفروع.
- ⭐ الأداة لا تفتح شبكةً ولا قاعدة بيانات ⇒ ولا تكتب في الشجرة التي تقرأها.
- ⭐ الأداة لا تغيّر عقد أيّ حارسٍ موجود ⇒ ولها عقدها ورمز خروجها.
