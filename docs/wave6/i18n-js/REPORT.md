# ترحيل تعريب الجافاسكربت — التقرير النهائي للموجة السادسة (w6-4)

> المهمة: النص العربي في `server/ui/*.js` ينتقل إلى جدول النصوص (`src/i18n/strings.ts`) **بلا تغيير في المخرج الظاهر**.
> كل رقم في التقرير أخرجه أمر مكتوب جنبه، وكل ملاحظة تذكر الملف والسطر.
> الاستودع (المستودع) اتقارن من داخل مجلد المهمة فقط: الأصل في `scratch/` و`/workspace/wasl-ai/server/ui/*.js`.

## أولًا: ماذا بُني

- `server/ui/i18n-runtime.js` جديد: دالة `t(key, fallback, vars)` للمتصفح، بلا اعتماديات، **لا ترمي استثناءً أبدًا**.
- ترتيب مصادر الجدول: `globalThis.WASL_I18N_TABLE` ثم وسم الصفحة `<script id="wasl-i18n-table" type="application/json">` ثم لا شيء.
- لو الجدول مش محمَّل ⇒ `t` ترجع الـ`fallback` ⇒ المخرج الظاهر ما يتغيّرش.
- كل نصّ عربي في الملفات التلاتة بقى `t(key, 'النصّ الحالي')`، والقوالب بقت `t(key, 'نصّ {name}', { name: … })`.
- الحارس `tools/i18n-js-guard.ts` جديد: أربع نقاط (نصّ عارٍ · عربي في تعليق · مفتاح ناقص · `default` مختلف عن `ar`).
- رمز الخروج: صفر على الشجرة النظيفة، وواحد عند خرق، واتنين عند وسائط غلط.

## ثانيًا: أرقام الجدول

| الرقم | الأمر |
|---|---|
| 177 مفتاحًا قبل المهمة | `node --experimental-strip-types -e "import('/workspace/wasl-ai/src/i18n/strings.ts').then(m=>{const t=m.STRINGS;console.log(Object.keys(t).map(g=>g+':'+Object.keys(t[g]).length).join(' '))})"` |
| 177 مفتاحًا في جدول الصفحات (بلا تغيير) | نفس الأمر على `/workspace/wasl-ai/src/i18n/strings.ts` |
| **159 مفتاحًا في جدول السكربتات (جديد)** | `node --experimental-strip-types -e "import('/workspace/wasl-ai/src/i18n/scripts.ts').then(m=>console.log(m.SCRIPT_KEY_COUNT))"` |
| جدول الصفحات: shared 26 · inbox 41 · tickets 60 · crm 26 · dashboard 24 | نفس الأمر على `src/i18n/strings.ts` |
| جدول السكربتات: shared 26 · inbox 43 · tickets 62 · crm 28 | نفس الأمر على `src/i18n/scripts.ts` |
| 219 استدعاء `t(...)` في الملفات التلاتة | `node --experimental-strip-types tools/i18n-js-guard.ts --repo /workspace/wave6/w6-4-i18n-js` (سطر `TOTAL`) |

- كل مفتاح جديد الـ`ar` فيه **النصّ الحالي بالبايت**، والـ`en` فيه ترجمة إنجليزية.
- المفتاح `inbox.draft.retryText` كان موجودًا في الجدول من قبل بنفس البايت ⇒ أُعيد استعماله ولم يُكرَّر.

## ثالثًا: أرقام النصّ العربي (قبل وبعد)

| الرقم | الأمر |
|---|---|
| **219** نصًّا عربيًّا عاريًّا **قبل** | `node --experimental-strip-types tools/i18n-js-guard.ts --repo /workspace/wasl-ai` (سطر `TOTAL`) |
| crm 61 · inbox 62 · tickets 96 | نفس الأمر (سطر كل ملف) |
| 223 مخالفة قبل (219 نصّ عارٍ + 4 تعليق فيه عربي) | نفس الأمر، وتوزيعها: `bare-arabic` 219 و`arabic-in-comment` 4 |
| **0** نصّ عربي عارٍ **بعد** | `node --experimental-strip-types tools/i18n-js-guard.ts --repo /workspace/wave6/w6-4-i18n-js` |
| 219 موقع عربي · 219 استدعاء `t(...)` · 0 مخالفة · رمز الخروج 0 | نفس الأمر، سطر `TOTAL` |
| 216 سطرًا فيه نصّ عربي قبل (61 · 95 · 60) | `python3 -c` على `scratch/*.js` مقابل `/workspace/wasl-ai/server/ui/*.js` بعدد الأسطر المطابقة للنمط `[؀-ۿ]` |
| 212 سطرًا كود + 4 سطور تعليق | نفس الأمر مع مُقسِّم مُعرِّف `tools/i18n-js-guard.ts` (`tokenize`) |

- التقدير الأولي للمهمة (61 · 95 · 60 = 216 سطرًا) **طابق** إعادة العدّ بالبايت.
- الأصل محفوظ في `scratch/inbox.js` و`scratch/tickets.js` و`scratch/crm.js` وهو **مطابق** لـ`/workspace/wasl-ai/server/ui/*.js` (تحقّق: `diff` بلا فرق).

## رابعًا: إثبات عدم التغيّر (المخرج الظاهر)

| الدليل | الأمر | النتيجة |
|---|---|---|
| فكّ كل `t(...)` يرجع النصّ الأصلي | `python3 scratch/prove-no-change.py` | `TOTAL: 219 call(s) unwrapped · 0 file(s) with a difference` · رمز الخروج 0 |
| `default` لكل نداء = الـ`ar` لمفتاحه بالبايت | `node --experimental-strip-types tools/i18n-js-guard.ts --repo /workspace/wave6/w6-4-i18n-js` | 0 مخالفة `default-mismatch` |
| النصّ الظاهر للصفحات التلاتة ما يتغيّرش | `node --experimental-strip-types scratch/verify-wiring.ts /workspace/wasl-ai` | `the visible text is the same: true` (inbox 1022 · tickets 1364 · crm 823 حرفًا) |
| الحارس بيفشل فعلًا على شجرة فيها خرق | الاختبار رقم ③ في `tests/tools/i18n-js-guard.test.ts` | خردة فيها نصّ عارٍ ⇒ رمز الخروج 1 |

- الفكرة: كل نصّ عربي كان `'مفتوحة'` صار `t('shared.state.open', 'مفتوحة')` ⇒ `t` ترجع `fallback` ما دام الجدول مش محمَّل ⇒ نفس البايت للمستخدم.
- **ملاحظة أمانة**: الملف المُسلَّم مش مطابق بايتاً للملف الأصلي كملف: 4 تعليقات كانت فيها كلمة عربية واتحوّلت إنجليزي (هي كود مصدر مش مخرج ظاهر)، واتضاف سطر `const t = …` في كل ملف.
- الدليل القاطع: بعد فكّ كل `t(...)` واسترجاع السطور الأربعة، **الملف التلاتة يرجعوا مطابقين بالبايت للأصل** (0 فرق).

## خامسًا: قياس فجوة الربط

| الدليل | الأمر | النتيجة |
|---|---|---|
| الخادم يقدّم الملف كما هو | `node --experimental-strip-types scratch/measure-gap.ts /workspace/wasl-ai` | `server/api/server.ts:725` إلى `server/api/server.ts:733` |
| `renderPage` مش في الخادم | نفس الأمر | `renderPage in the server: NO` · `the i18n loader in the server: NO` |
| البايت المقدَّم = بايت القرص | نفس الأمر (القسم ②) | inbox/tickets/crm: `identical: true` في الثلاثة |
| الصفحة عبر `renderPage` ≠ بايت القرص | نفس الأمر (القسم ③) | `identical: false` في الثلاثة (45 سطر، كلها removal للمفتاح `data-i18n` فقط) |
| المتصفح مش بيجيب Runtime أصلاً | `grep -n "i18n-runtime" server/ui/*.html` | صفر نتيجة: ولا صفحة بتحمّل `<script src="/ui/i18n-runtime.js">` |
| والخادم مش بيقدّمه | `grep -n "UI_FILES" server/api/server.ts` | `server/api/server.ts:139` — القائمة ما فيها `/ui/i18n-runtime.js` |

- ⭐⭐⭐ الخلاصة: **الجدول اليوم بيانات مش سلوك**. النصّ الظاهر بييجي من العربي المكتوب جوّه الـHTML، والـ`t()` في الجافاسكربت بترجع الـ`fallback` دايمًا ⇒ ترحيل الجافاسكربت **آمن لكن غير مُفعَّل** لحد ما يوصّل المالك.
- الفجوة مستويين: (أ) الخادم ما بيعدّيش على `renderPage`، (ب) الـruntime مش في قائمة الملفات المسموح بها ومش محمَّل في الصفحات.
- `tools/i18n-audit.ts` بيفحص **HTML فقط** ⇒ سبب الفجوة زي ما المهمة نفسها تقول.

## سادسًا: الاقتراح (مش مُطبَّق)

- `proposed/wire-i18n-into-ui.py`: رقعة على **ملف واحد** (`server/api/server.ts`) — استيراد `renderPage` و`STRINGS` · إضافة `/ui/i18n-runtime.js` لقائمة `UI_FILES` · تمرير جسم الـHTML على `renderPage` وحقن JSON الجدول في الصفحة المقدَّمة.
- الرقعة **ما بتلمسش** ملفات الـHTML على القرص (دي ملك الموجة الرابعة) ⇒ الحقن بيحصل على الجسم المقدَّم وقت الرد.
- الرقعة **idempotent**: بتترفض لو الملف فيها الرقعة من قبل (رمز الخروج 1)، وبتاخد نسخة `.bak` قبل ما تكتب.
- الأرقام: `python3 proposed/wire-i18n-into-ui.py --check` بيطبع الفرق (٣ مواضع).
- التحقق: `node --experimental-strip-types scratch/verify-wiring.ts /workspace/wasl-ai` ⇒ `⭐ VERDICT: the proposal closes the gap with no change of the visible text` (النصّ الظاهر للصفحات التلاتة متطابق، والـruntime لقى الجدول في الصفحة، و`en` بيرجّع `Open`).

## سابعًا: ما اتعملوش

- ما لمستش `server/api/server.ts` ولا صفحات الـHTML (ممنوعين).
- ما لمستش `tools/i18n-audit.ts` ولا `tools/i18n-regression-guard.ts`.
- ما عملتش commit ولا push ولا `git add`، وما كتبتش حرف واحد في `/workspace/wasl-ai`.
- ما شغّلتش `npm test` ولا `npm run test:*` ولا `vitest`، وما فتحتش اتصال بقاعدة بيانات.
- الاختبار الوحيد اللي اتشغّل هو ملف الاختبار بتاعي في نسختي الخردة بـ`node --test` (٧ فحص نجحوا، صفر فشل) — من غير خادم ولا قاعدة بيانات.

## ثامنًا: يحتاج قرار المشرف

- **`package.json` لازم يسجّل `tests/tools/i18n-js-guard.test.ts`** في سكربت `test` ومجموعة `test:unit` (مرة واحدة، بعد `tests/tools/i18n-regression-guard.test.ts` بالظبط).
- السبب: `tests/tools/test-suite-invariants.test.ts` بيفرض إن كل ملف اختبار على القرص يكون مسجّل، وإن المجموعات تغطّي `npm test` بالظبط ⇒ من غير التسجيل الاختبار ده مش هيشتغل، والاختبار رقم ١ في الثوابت هيفشل.
- **قرار المالك (الأهم)**: هل يوصّل المشرف الرقعة (تعديل `server/api/server.ts`)؟ من غيرها الجدول يفضل بيانات، وترحيل الجافاسكربت يفضل آمن بس بلا أثر.
- **قرار المالك**: هل تُعتمد الترجمة الإنجليزية للمفاتيح الجديدة (159 مفتاح)؟ الـ`en` مكمّلة دلوقتي والجدول ما بيعرضش غير العربي.
- الأرقام المنشورة (عدد الاختبارات) مش بتاعتي، والمشرف هو اللي ينشرها بعد القياس.

## تاسعًا: حدود القياس

- الحارس مُقسِّم (lexer) مش مُحلِّل (parser): سلسلة غير مكتملة أو قوس ناقص في الملف بيدّي موقع غلط — الملفات التلاتة سليمة و`node --check` عدّى عليها.
- `prove-no-change.py` بيفكّ `t(...)` بالمسح النصّي: لو استُعمل `t` كمُعرِّف تاني في نفس الملف كان الغلط هيتكتشف، بس الملفات التلاتة مفيهاش غير استعمالات الجدول.
- عدّ «الأسطر» = عدد أسطر الأصل اللي نصّها ما عادش موجود في الملف الجديد ⇒ 216 سطرًا (الأسطر اللي فيها نصّ عربي)، وهي نفس الأرقام اللي طلع بها العدّ المباشر.
- مقياس «النصّ الظاهر» بيشيل الوسوم والسكربتات ⇒ بيساوي النصّ اللي بيقراه الموظف، مش البايت الخام للصفحة.
