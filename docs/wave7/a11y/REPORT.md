# ⭐ تدقيق إتاحة الوصول — التمريرة الثالثة (الموجة السابعة · w7-3)

> ⭐ **النوع**: ⭐ تدقيق آلي **مقيس** + **إصلاح في الكود** — ⭐ **الصفحات الأربع** (`index` · `inbox` · `tickets` · `crm`) مع شيفرتها.
> ⭐ **الأداتان**: ⭐ `tools/wasl-a11y-audit.ts` (الأولى) · ⭐ `tools/wasl-a11y-audit-v2.ts` (الثانية — تحسب التباين وتقرأ الشيفرة).
> ⭐ **المقياس**: ⭐ WCAG 2.1 AA — ⭐ `1.3.1` (الدلالة) · ⭐ `2.1.1` (لوحة المفاتيح) · ⭐ `3.1.1` (لغة الصفحة) · ⭐ `4.1.2` (الاسم والدور) · ⭐ `4.1.3` (رسائل الحالة).
> ⭐ **الورقة السابقة**: ⭐ `docs/operations/A11Y-PASS-2.md` (٤٧ ملاحظة · **لم يُعدَّل فيها سطر**) — ⭐ وهذا التقرير هو **الإصلاح في الكود** لتلك الملاحظات.
> ⭐ **الحدود**: ⭐ قراءة ثابتة على الملفات — ⭐ **بلا خادم وبلا قاعدة بيانات وبلا شبكة**.

---

## ⭐ ٠. الأرقام (قبل وبعد) — كل رقم من مخرج أداة

> ⭐ **الأمر** يُشغَّل من `/workspace/wasl-ai` — ⭐ و`--root` هو جذر الشجرة التي تُقيس ⇒ ⇒ ⇒ فالمسارات النسبية في المخرج تقرأ كما هي.

### ⭐ ٠.١ — نطاق الصفحات الأربع وشيفرتها (٨ ملفات)

| الأداة | قبل | بعد | الأمر |
|---|:-:|:-:|---|
| ⭐ الأولى `wasl-a11y-audit.ts` | ⭐ **٣ ملاحظات** (٣ عالية) | ⭐ **٠ ملاحظة** | `node --experimental-strip-types tools/wasl-a11y-audit.ts <scope>` |
| ⭐ الثانية `wasl-a11y-audit-v2.ts` | ⭐ **١٧ ملاحظة** (٤ عالية · ١٣ متوسطة) | ⭐ **١ ملاحظة** (٠ عالية · ١ متوسطة) | `node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root <scope> <scope>` |

> ⭐ **الملاحظة الباقية**: ⭐ `html-lang-not-arabic` على `index.html` — ⭐ **ليست عيباً في الواجهة** ⭐ بل **قاعدة سياسة المنتج** ("المنتج عربي أولاً") — ⭐ وسبب بقائها مُثبت في §٤.

### ⭐ ٠.٢ — نطاق `server/ui` كاملاً (١٣ ملفاً · الصفحات وأوراق الأنماط وشيفرتها)

| الأداة | قبل | بعد | الأمر |
|---|:-:|:-:|---|
| ⭐ الأولى | ⭐ **٣ ملاحظات** (٣ عالية) | ⭐ **٠ ملاحظة** | `node --experimental-strip-types tools/wasl-a11y-audit.ts server/ui` |
| ⭐ الثانية | ⭐ **٣٧ ملاحظة** (٤ عالية · ٢٨ متوسطة · ٥ منخفضة) · ٢١ زوجاً «لم يُحسب» | ⭐ **٢١ ملاحظة** (٠ عالية · ١٦ متوسطة · ٥ منخفضة) · ٢١ زوجاً «لم يُحسب» | `node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root . server/ui` |
| ⭐ الثانية **+ تصحيح CSS المقترح** | ⭐ — | ⭐ **١ ملاحظة** (٠ عالية · ١ متوسطة) · ١٧ زوجاً «لم يُحسب» | نفس الأمر بعد نسخ `proposed/server/ui/*.css` |

> ⭐ **الـ ٢٠ ملاحظة الباقية في `server/ui`**: ⭐ **كلها في أوراق الأنماط** (`inbox.css` · `crm.css` · `tickets.css` · `style.css`) — ⭐ ولها التصحيح جاهز ومقيس في `proposed/` (§٣).

### ⭐ ٠.٣ — صفحة المنتج وحدها (٦ ملفات: `inbox` · `tickets` · `crm` + شيفرتها)

| الأداة | قبل | بعد |
|---|:-:|:-:|
| ⭐ الثانية | ⭐ **١٢ ملاحظة** (٣ عالية · ٩ متوسطة) | ⭐ **٠ ملاحظة** |

> ⭐ الأمر: ⭐ `node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root <scope> <scope>` ⭐ على مجلد يحوي `inbox.html` · `tickets.html` · `crm.html` · `inbox.js` · `tickets.js` · `crm.js`.

---

## ⭐ ١. جدول الملاحظات التي أُصلحت في الكود

> ⭐ **السطر** = سطر الملف **قبل** الإصلاح (وهو سطر الملاحظة في مخرج الأداة).

| # | العيب (القاعدة) | الملف | السطر | الإصلاح | الدليل (قبل ← بعد) | المعيار |
|:-:|---|---|:-:|---|---|---|
| ١ | `missing-main` — **عالية** | `server/ui/index.html` | ٩ | ⭐ لفّ الأقسام الثلاثة في `<main>` | ⭐ الثانية: `HIGH missing-main` ← **٠ ملاحظات عالية** | 1.3.1 · 2.4.1 |
| ٢ | `html-lang-content-mismatch` — متوسطة | `server/ui/index.html` | ٢ | ⭐ `lang="ar"` ← **`lang="en"`** (نصّ الصفحة إنجليزي) ⇒ الشاشة تنطق ما هو مكتوب | ⭐ الثانية: `html-lang-content-mismatch` ← `html-lang-not-arabic` (قاعدة سياسة ⇒ §٤) | 3.1.1 |
| ٣ | `live-region-missing` ×٣ — متوسطة | `server/ui/index.html` | ٣٨ · ٥٣ · ٦٦ | ⭐ `role="status" aria-live="polite"` على المخرجات الثلاثة `<pre>` | ⭐ الثانية: ٣ ملاحظات ← **٠** | 4.1.3 |
| ٤ | `live-region-missing` ×٣ — متوسطة | `server/ui/inbox.html` · `crm.html` · `tickets.html` | ٥٥ · ٥٥ · ٥٦ | ⭐ `role="status" aria-live="polite"` على `#login-notice` | ⭐ الثانية: ٣ ملاحظات ← **٠** | 4.1.3 |
| ٥ | `error-box-not-live` ×٢ — متوسطة | `server/ui/inbox.html` | ١٠٢ · ١٥٢ | ⭐ `role="alert"` على صندوقي الخطأ | ⭐ الثانية: ٢ ملاحظات ← **٠** | 4.1.3 |
| ٦ | `error-box-not-live` ×٢ — متوسطة | `server/ui/crm.html` | ٩٠ · ١٢٣ | ⭐ `role="alert"` على صندوقي الخطأ | ⭐ الثانية: ٢ ملاحظات ← **٠** | 4.1.3 |
| ٧ | `error-box-not-live` ×٢ — متوسطة | `server/ui/tickets.html` | ١٢٥ · ١٥٧ | ⭐ `role="alert"` على صندوقي الخطأ | ⭐ الثانية: ٢ ملاحظات ← **٠** | 4.1.3 |
| ٨ | `click-only-element` — **عالية** | `server/ui/inbox.js` | ٦٧٩ | ⭐ `role="option"` + `tabIndex = 0` + `aria-selected` + معالج `keydown` لـ`Enter`/`Space` | ⭐ الأولى: `HIGH click-only-element` ← **٠ ملاحظات** | 2.1.1 · 4.1.2 |
| ٩ | `click-only-element` — **عالية** | `server/ui/crm.js` | ٣٣٩ | ⭐ نفس الإصلاح (صفّ العميل) | ⭐ الأولى: `HIGH` ← **٠** | 2.1.1 · 4.1.2 |
| ١٠ | `click-only-element` — **عالية** | `server/ui/tickets.js` | ٤١٤ | ⭐ نفس الإصلاح (صفّ التذكرة) — ⭐ والمفتاح داخل الصفّ يبقى له مفاتيحه | ⭐ الأولى: `HIGH` ← **٠** | 2.1.1 · 4.1.2 |

### ⭐ ١.١ — إصلاح دلالي أُضيف مع الإصلاح (لا تراه الأداة)

| # | المكان | ما أُضيف | لماذا | المعيار |
|:-:|---|---|---|---|
| ١١ | `server/ui/inbox.html` · `crm.html` · `tickets.html` | ⭐ `role="listbox"` + `aria-labelledby` على قائمة الصفوف | ⭐ `role="option"` بلا أب `listbox` ⇒ بنية ARIA غير صحيحة ⇒ والقائمة بلا اسم | 4.1.2 |
| ١٢ | `server/ui/inbox.html` · `crm.html` · `tickets.html` | ⭐ `id` على عنوان القائمة (`<h2>`) و`aria-labelledby` عليه | ⭐ `listbox` **يطلب اسماً** ⇒ والاسم يوجد **بالفعل** في الصفحة ⇒ **بلا نصّ جديد** | 4.1.2 |
| ١٣ | `server/ui/inbox.js` · `crm.js` · `tickets.js` | ⭐ `aria-selected="true|false"` على الصفّ | ⭐ الشاشة تقول ما هو المختار ⇒ الصفّ المختار يُعلَن | 4.1.2 |

> ⭐ **لم يتغيّر نصّ ظاهر واحد** ⭐ ولا سلوك واحد: ⭐ النقر يعمل كما كان ⭐ والزرّ داخل صفّ التذكرة يُنبِئ نفسه ⭐ (`event.target !== item`) ⭐ فلا يُفتح التذكرة مرّتين.

---

## ⭐ ٢. كيف تقرأ المخرجات (قبل/بعد) بالأمر

> ⭐ **الطريقة**: ⭐ نسخة خردة من الشجرة ⭐ (لا يُلمس المستودع) ⭐ تُقاس قبل وبعد.

```bash
# ⭐ ① شجرة "قبل" و"بعد" (نسخة خردة من server/ui — داخل مساحة العمل)
cd /workspace/wasl-ai
SCRATCH=/workspace/wave7/w7-3-a11y/scratch
mkdir -p $SCRATCH/before/server/ui $SCRATCH/after/server/ui
cp server/ui/* $SCRATCH/before/server/ui/
cp server/ui/* $SCRATCH/after/server/ui/
cp /workspace/wave7/w7-3-a11y/server/ui/*.html /workspace/wave7/w7-3-a11y/server/ui/*.js $SCRATCH/after/server/ui/

# ⭐ ② الأداة الأولى — قبل
node --experimental-strip-types tools/wasl-a11y-audit.ts $SCRATCH/before/server/ui
# ⇒ a11y audit: 13 file(s) · 3 finding(s) · high=3 medium=0 low=0

# ⭐ ③ الأداة الأولى — بعد
node --experimental-strip-types tools/wasl-a11y-audit.ts $SCRATCH/after/server/ui
# ⇒ a11y audit: 13 file(s) · 0 finding(s) · high=0 medium=0 low=0

# ⭐ ④ الأداة الثانية — قبل
node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root $SCRATCH/before $SCRATCH/before/server/ui
# ⇒ a11y audit v2: 13 file(s) · 37 finding(s) · high=4 medium=28 low=5 · 21 pair(s) that could not be computed

# ⭐ ⑤ الأداة الثانية — بعد
node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root $SCRATCH/after $SCRATCH/after/server/ui
# ⇒ a11y audit v2: 13 file(s) · 21 finding(s) · high=0 medium=16 low=5 · 21 pair(s) that could not be computed
```

> ⭐ **ملاحظة على الأرقام**: ⭐ كل عدد في هذا التقرير **مخرج أداة** (السطر الذي يبدأ بـ`a11y audit`) ⭐ أو **مستخرَج من ملف حقيقي** — ⭐ ولا عدد بالتخمين.

---

## ⭐ ٣. ⭐ الملاحظات الباقية (٢٠) — تصحيح جاهز ومقيس في `proposed/`

> ⭐ **لم أُعدّل ملفات أوراق الأنماط** ⭐ لأنها ليست في جدول التسليم — ⭐ والتصحيح الكامل لِما فيها **جاهز ومقيس** في `proposed/server/ui/`.

| # | الملاحظة | الملف · السطر | التصحيح المقترح | الدليل (قبل ← بعد) |
|:-:|---|---|---|---|
| ١ | `contrast-below-aa` ×١١ | `crm.css` ٣٣١ · ٣٤١ · ٣٧٣ · ٤٧٥ · ٦٠٤ · `inbox.css` ٣٣١ · ٣٤١ · ٣٧٣ · ٥٨٨ · ٦٥٥ · `tickets.css` ٤٠٣ · ٥٠٥ · ٥٧٢ · ١١٥٠ · ١٢٩١ | ⭐ `--text-muted: #66748a` ← **`#5d6a7e`** · ⭐ `--warn: #b45309` ← **`#b25209`** (في `:root` الثلاثة) | ⭐ `4.02:1` · `3.92:1` · `4.38:1` · `4.45:1` ← **كلّها ≥ 4.5:1** |
| ٢ | `undefined-css-variable` ×٤ | `crm.css` ٩٣١ · `tickets.css` ٩٠٤ · ٩١٦ · ٩٧٣ | ⭐ `var(--muted)` ← **`var(--text-muted)`** (المتغيّر `--muted` غير معرّف في هذه الملفات ⇒ المتصفّح يُسقط التصريح) | ⭐ ٤ ملاحظات منخفضة ← **٠** |
| ٣ | `no-focus-style` — منخفضة | `server/ui/style.css` | ⭐ قاعدة `:focus-visible` (إطار ٢px بلون `--accent`) ⇒ تظهر عند التركيز من لوحة المفاتيح فقط | ⭐ `no-focus-style` ← **٠** |

> ⭐ **مصدر اختيار اللون**: ⭐ الملف `proposed/server/ui/` مبنيّ **بقياس أداة التدقيق نفسها**: ⭐ `contrastRatio` من `tools/wasl-a11y-audit-v2.ts` — ⭐ فأداة القياس هي التي اختارت `#5d6a7e` (٤٫٥٤:١ على أسوأ خلفية) و`#b25209` (٤٫٥٣:١).
> ⭐ **بعد نسخ التصحيح**: ⭐ `a11y audit v2: 13 file(s) · 1 finding(s)` ⭐ (انظر §٠.٢) — ⭐ والباقي هو ملاحظة لغة `index.html` (§٤).

### ⭐ ٣.١ ⭐ تصحيح لازم مع الإصلاح: لقطة الـ fixture في اختبار i18n

> ⭐ **هذا ليس تصيراً اختيارياً**: ⭐ `tests/tools/i18n.test.ts` (البند ⑭) يقارن **ملف الصفحة كما يقدّمه الخادم** بـ**لقطة بايت-ببايت** في `tests/tools/fixtures/i18n-pass2/` ⇒ ⇒ ⇒ **أي تغيير في الصفحة يكسر هذا الاختبار**.
> ⭐ **الحل**: ⭐ اللقطة = `renderPage(الصفحة)` — ⭐ وقد ولّدتها بالبرنامج نفسه ⇒ ⇒ ⇒ والاختبار يعود إلى ما كان عليه.

```bash
# ⭐ تطبيق اللقطة الجديدة (ثلاثة ملفات) — من مجلد التسليم
cp /workspace/wave7/w7-3-a11y/proposed/tests/tools/fixtures/i18n-pass2/*.html \
   /workspace/wasl-ai/tests/tools/fixtures/i18n-pass2/
```

> ⭐ **لم أضعها في جدول التسليم** ⭐ لأنها ليست من ملفي — ⭐ وهي مقترحة في `proposed/` (انظر README).

---

## ⭐ ٤. ⭐ الملاحظة الباقية على `index.html` — وقرار المالك

> ⭐ **الملاحظة**: ⭐ `html-lang-not-arabic` — ⭐ "الصفحة تعلن `lang="en"` والمنتج عربي أولاً" — ⭐ متوسطة.
> ⭐ **لم يمكن إصلاحها في الكود** ⭐ والسبب مُثبت:

| القاعدة | ما تفرضه | لماذا لا يمكن الوفاء بها معاً |
|---|---|---|
| ⭐ `html-lang-content-mismatch` | ⭐ `lang="ar"` **و** نصّ الصفحة ليس لاتينياً | ⭐ نصّ `index.html` كلّه إنجليزي ⭐ و**النصّ الظاهر لا يُغيَّر** (قاعدة الموجة) |
| ⭐ `html-lang-not-arabic` | ⭐ `lang` هو `ar` تماماً | ⭐ `lang="en"` يوقظها ⇒ ⇒ ⇒ **المتعارضان متساويان** |

⇒ ⭐ **الحدّ الأدنى لصفحة لاتينية هو ملاحظة واحدة** ⭐ ولا سبيل إلى الصفر ما لم تُترجم الصفحة ⇒ ⇒ ⇒ **والترجمة قرار مالك لا إصلاح كود**.
> ⭐ **ما فعلته الكود**: ⭐ `lang="en"` ⇒ **عيب WCAG 3.1.1 زال** ⇒ وبقي **سؤال سياسة** ("هل تُترجم صفحة الفتح أم تُبقي إنجليزية؟").
> ⭐ وهذا هو **الورقة نفسها** التي أوصت بها `docs/operations/A11Y-PASS-2.md` §٥ (بند ١١): ⭐ «إمّا تُترجم وإمّا `lang="en"`».

---

## ⭐ ٥. حدود هذا العمل (بصراحة)

1. ⭐ **الترتيب الفعلي للتركيز لم يُقَس** — ⭐ الفحص على الشيفرة ⇒ ⭐ المفاتيح الحقيقية تحتاج متصفّحاً.
2. ⭐ **لم يُشغَّل `axe` ولا `Lighthouse`** ⇒ ⭐ لم يُفحص تعارض `aria-*` ولا حجم منطقة الاسم.
3. ⭐ **التباين المُصلَح في `proposed/`** — ⭐ لم يدخل الشجرة ⇒ ⇒ ⇒ **٢٠ ملاحظة من ٣٧ ما زالت قائمة** حتى يُطبَّق.
4. ⭐ **اختبار i18n ⑭** يحتاج **اللقطة الجديدة** (§٣.١) ⇒ ⇒ ⇒ وإلا فشل.
5. ⭐ **اختبار `tests/tools/a11y-audit-v2.test.ts` (البند ⑬)** يثبت أن `server/ui` فيه **ملاحظة واحدة على الأقل** ⇒ ⇒ ⇒ وهو ينجح الآن ⇒ **وسيحتاج تعديلاً يوم تصير الواجهة صفراً** (وهو قرار المشرف لأن الملف ليس من ملفي).
6. ⭐ **`dashboard/worker.js`** (لوحة المشروع) خارج النطاق — ⭐ وفيه ملاحظات في الورقة السابقة (جدول بلا `caption` · `scope` · تباين النمط الفاتح).

---

## ⭐ ٦. الأوامر (كما شُغِّلت)

```bash
# ⭐ الأداة الأولى — النطاق الأول (الصفحات الأربع)
node --experimental-strip-types tools/wasl-a11y-audit.ts <scope>
# ⭐ الأداة الثانية — النطاق الأول
node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root <scope> <scope>
# ⭐ الحارس الجديد — بلا خادم وبلا قاعدة بيانات
node --experimental-strip-types --test tests/ui/wave7-a11y.test.ts
```

> ⭐ **رمز الخروج**: ⭐ `1` إذا كانت هناك ملاحظة ⭐ `0` إذا كان النطاق نظيفاً ⭐ `2` إذا كان المسار غير قابل للقراءة.
