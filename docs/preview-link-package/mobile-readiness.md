# تدقيق جاهزية الشاشات على الموبايل والتابلت

التاريخ: 2026-12-07
صورة الشجرة وقت التدقيق: `d46b2f8`
النطاق: الشاشات الموجودة فعلاً في الريبو، يعني صندوق الوارد وملف العميل والتذاكر.
الهدف: يعرف المالك بالظبط إيه اللي خلص وإيه الناقص على الموبايل.
الخلاصة في سطر: الشاشات التلاتة شغالة وشكلها مظبوط على الموبايل، والمعاينة نفسها بقت بتفتح شاشاتها على الموبايل من غير مشكلة، وفيها تسع فجوات قائمة، وأخطرهم إن تدوير التابلت بيسيب الشاشة من غير قائمة ومن غير زرار رجوع، وإن التابلت مالهوش تخطيط خالص فبياخد تخطيط الموبايل.

---

## صفر. إزاي اتعمل التدقيق

### 0.1 إيه اللي اتقري

الشاشات:
- `server/ui/inbox.html` و`server/ui/inbox.js` و`server/ui/inbox.css`
- `server/ui/crm.html` و`server/ui/crm.js` و`server/ui/crm.css`
- `server/ui/tickets.html` و`server/ui/tickets.js` و`server/ui/tickets.css`

الاختبارات:
- `tests/ui/inbox-mobile-ux.test.ts` و`tests/ui/inbox-ui.test.ts` و`tests/ui/inbox-draft-offline.test.ts`
- `tests/ui/tickets-ui.test.ts` و`tests/ui/tickets-capabilities.test.ts`
- `tests/ui/crm-ui.test.ts` و`tests/ui/wave7-a11y.test.ts`

لوحة الإنجاز:
- `docs/completion-board.json` والبنود `ui-08` (سطر 84) و`ui-17` (سطر 156) و`ui-19` (سطر 172) و`ui-20` (سطر 180) و`tk-15` (سطر 301) و`tk-20` (سطر 341)

أدوات الإصدار:
- `tools/wasl-round-screenshots.ts` و`tools/wasl-ui-browser-check.ts` و`tools/wasl-workbench-browser-check.ts`

المعاينة:
- `deploy/preview-worker/shell.js` و`deploy/preview-worker/shell-style.js` و`deploy/preview-worker/worker.js`

### 0.2 إزاي اتقاس

- الملفات نفسها اللي في الريبو اتفتحت في متصفح Chromium حقيقي، والـAPI اللي وراها هو واجهة المعاينة الوهمية `deploy/preview-worker/mock-api.js` عشان البيانات تكون متاحة من غير PostgreSQL.
- ثلاثة عروض اتقاسوا: 390 بكسل (موبايل) و820 بكسل (تابلت عمودي) و1440 بكسل (لاب توب).
- كل رقم قياس في التقرير ده اتقاس في هذه الجلسة. مفيش رقم متخمين.
- كل assertion مذكور في التقرير ده متسجل في الكود نفسه، ومعاه سطره.
- أسطر كل الملفات اتقفلت تاني قبل التسليم، و150 سطر مرجع اتراجعوا آلياً (كلهم طابقوا).

### 0.3 إيه اللي مقدرتش عليه

- مفيش جهاز موبايل حقيقي ولا متصفح سفاري. القياس كله Chromium. سلوك اللمس الحقيقي (النقر المزدوج، التكبير، ظهور لوحة المفاتيح) مش مقيس.
- مفيش PostgreSQL في البيئة دي، فالاختبارات اللي محتاجة قاعدة بيانات ما اشتغلتش هنا. استُخدمت الواجهة الوهمية اللي شكل الردود فيها مطابق للوحدة الحقيقية.
- الأداء على موبايل ضعيف (سرعة تحميل، ذاكرة، شبكة) مش مقيس، ومفيش قياس أداء في الريبو أصلاً.
- كل القياس بالعربي ومن اليمين لليسار، زي ما الشاشات مكتوبة. النسخة الإنجليزية غير موجودة أصلاً.

### 0.4 تحذير على أرقام السطور

- `deploy/preview-worker/shell.js` و`deploy/preview-worker/shell-style.js` اتغيّروا أثناء التدقيق من جلسة شغالة تانية، واتسلموا في `d46b2f8`. القياس في التقرير ده على النسخة دي. لو السطر مش مطابق، ابحث عن الفلتر مش عن رقم السطر.
- ملفات `server/ui/` و`tests/ui/` ما اتغيّرتش أثناء التدقيق، فأسطرها ثابتة.

---

## واحد. الحكم على كل شاشة

### 1.1 صندوق الوارد

الحكم على الموبايل (390 بكسل): جاهز للاستعمال اليومي، وفيه ست نقاط مغلقة باختبارات حقيقية. مش جاهز في: هدف اللمس، ومكان مربع الرد، والتدوير.

الحكم على التابلت (820 بكسل): بيلعب دور الموبايل. الشاشتين مش مع بعض. القياس: `window.matchMedia('(max-width: 860px)')` بيتقيّم true عند 820.

الحكم على اللاب توب (1440 بكسل): جاهز. الشاشتين مع بعض، مفيش زرار رجوع (ده مقصود)، مفيش تمدد أفقي.

اللي متعمل فعلاً:
- القواعد المتجاوبة: `server/ui/inbox.css` فيها أربع نقاط توقف: `@media (max-width: 860px)` في السطر 576 (الردود السريعة) و679 (اللوحات) و771 (رأس المحادثة)، و`@media (min-width: 861px)` في السطر 721. مفيش غيرها.
- التنقل بين القائمة والمحادثة: `server/ui/inbox.css:688` فيه `body.view-thread .pane.list` بيخفي القائمة، و`server/ui/inbox.css:692` فيه `body.view-thread .pane.thread` بيظهر المحادثة. الكلاس ده بيتقلب في `server/ui/inbox.js:500` وفيه شرط `const small = isSmallScreen()` (سطر 486) فبيشتغل على الشاشة الصغيرة بس.
- زرار الرجوع: بيظهر على 860 وأقل (`server/ui/inbox.css:708` فيه `button.back { display: inline-flex; }`) وبيختفي من 861 فوق (`server/ui/inbox.css:722` فيه `button.back { display: none; }`).
- انقطاع الاتصال: `server/ui/inbox.html:58` فيه شريط `#offline-banner` فيه زرار `#btn-retry-offline`، و`server/ui/inbox.js:479` فيه `setOffline`، و`server/ui/inbox.js:1646` فيه مستمع لحدث `offline` من المتصفح نفسه.
- طابور الكتابة: `server/ui/inbox.html:188` فيه شريط `#draft-retry`، و`server/ui/inbox.js:242` فيه حفظ المسودات في تخزين التبويب.
- مفيش تمدد أفقي: القياس صفر بكسل على العروض التلاتة.

اللي مش متعمل:
- هدف اللمس: القياس على 390 بكسل: زرار «تحديث» 38 بكسل، وزرار «إرسال» 38، وزرار «رجوع» 38، والردود السريعة 33، ولينك «العملاء» في الهيدر 24. مفيش أي قاعدة `min-height` لزرار في `server/ui/inbox.css` (البحث رجع سطر 54 و185 و388 بس، ومفيش منهم لزرار).
- مربع الرد: `server/ui/inbox.css:461` فيه `.composer { display: flex; ... }` عادي من غير تثبيت. القياس: بعد فتح محادثة على 390، مربع الرد عند y=1120 والشاشة 780، يعني الموظف لازم يسحب 1120 بكسل عشان يرد.
- شريط الأدوات: ارتفاعه 204 بكسل على الموبايل (87 على اللاب توب)، وموضعه `static` فبيختفي مع التمرير. التذاكر عاملة نفس الحاجة بشكل مختلف (شريط لاصق).
- التدوير: `server/ui/inbox.js:503` فيه `if (listPane) listPane.hidden = small && on;`. لما تفتح محادثة على 390 وبعدين تكبر النافذة، مفيش حاجة ترجّع الحالة، فالقائمة تفضل مخفية وزرار الرجوع يختفي لأن عرض الصفحة بقى فوق 861. القياس: `hidden` موجود و`display: none` للقائمة، وزرار الرجوع `display: none`، و`body` لسه عليه `view-thread`.
- الوقت والتاريخ العربي: `server/ui/inbox.js:566` فيه `formatTime` بـ`Intl.RelativeTimeFormat('ar', { numeric: 'auto' })` و`server/ui/inbox.js:585` فيه `formatAbsolute` بـ`Intl.DateTimeFormat('ar-EG', ...)`. مفيش أي assertion في كل الاختبارات بassert على النص اللي بيطلع من الدالتين دول.

### 1.2 ملف العميل

الحكم على الموبايل (390 بكسل): جاهز للاستعمال، وفيه خمس نقاط مغلقة باختبارات حقيقية. مش جاهز في: هدف اللمس، والتدوير.

الحكم على التابلت (820 بكسل): بيلعب دور الموبايل، نفس صندوق الوارد.

الحكم على اللاب توب (1440 بكسل): جاهز.

اللي متعمل فعلاً:
- القواعد المتجاوبة: `server/ui/crm.css` فيها `@media (max-width: 860px)` في السطر 526 و611 و691 و872، و`@media (min-width: 861px)` في السطر 641.
- التنقل بين القائمة والملف: `server/ui/crm.css:527` فيه `body.view-profile .pane.list` بيخفي القائمة، و`server/ui/crm.css:531` فيه `body.view-profile .pane.profile` بيظهر الملف. الكلاس بيتقلب في `server/ui/crm.js:430` وفيه شرط `isSmallScreen()` (سطر 265).
- مفيش سكرول جوّه سكرول على الموبايل: `server/ui/crm.css:557` فيه `.customers { max-height: none; }` و`server/ui/crm.css:558` فيه `overflow-y: visible;`.
- زرار الرجوع: `server/ui/crm.css:628` بيظهره و`server/ui/crm.css:642` بيخفيه من 861 فوق.
- انقطاع الاتصال: `server/ui/crm.html:58` فيه الشريط، و`server/ui/crm.js` فيه `setOffline` لما الطلب يفشل.
- العزل وحقوق الأدوار: `tests/ui/crm-ui.test.ts:830` (اختبار `M-122`) بيمشي على أربعة أدوار، و`tests/ui/crm-ui.test.ts:789` (اختبار `M-120-7`) بيتأكد إن عملاء شركة تانية مش في القائمة.

اللي مش متعمل:
- هدف اللمس: القياس على 390: زرار «حفظ التعديل» 38، ومربع الاسم 32، ومربع الإيميل 32، ولينك «افتح المحادثة» 31، ولينك «أنشئ تذكرة لهذا العميل» 31، ولينك «صندوق الوارد» في الهيدر 24. عدد العناصر اللي أقل من 44: 5 في صفحة القائمة و13 في صفحة الملف.
- التدوير: نفس العلة. `server/ui/crm.js:433` فيه `if (list) list.hidden = on;` من غير شرط الشاشة، فحتى بعد ما الشاشة تكبر القائمة تفضل مخفية. القياس اتأكد.
- صفحة الملف الشخصي: مفيش assertion على عدم التمدد الأفقي فيها. `tests/ui/crm-ui.test.ts:703` بياخد صورة بس. القياس بيقول صفر بكسل، يعني الشغلانة، لكن مفيش حد حاميها.

### 1.3 التذاكر

الحكم على الموبايل (390 بكسل): أحسن شاشات التلاتة. جاهز، وفيه ست نقاط مغلقة، وفيه أول واحد في المنتج بياخد هدف لمس 44 بكسل.

الحكم على التابلت (820 بكسل): بيلعب دور الموبايل.

الحكم على اللاب توب (1440 بكسل): جاهز.

اللي متعمل فعلاً:
- القواعد المتجاوبة: `server/ui/tickets.css` فيها `@media (max-width: 860px)` في السطر 579 و659 و840 و1000 و1053 و1077، و`@media (min-width: 861px)` في السطر 609.
- التنقل بين القائمة والتفاصيل: `server/ui/tickets.css:1078` فيه `body.view-detail .pane.list` و`server/ui/tickets.css:1082` فيه `body.view-detail .pane.detail`. الكلاس بيتقلب في `server/ui/tickets.js:548` والشرط `isSmallScreen()` (سطر 282).
- هدف اللمس: `server/ui/tickets.css:1053` فيه كتلة الموبايل، و`server/ui/tickets.css:1063` فيه `min-height: 44px` على `.toolbar input, .toolbar select, .toolbar button`. القياس: 44 بكسل فعلاً. دي أول مرة في المنتج حد هدف اللمس مكتوب في الكود.
- شريط الأدوات لاصق على الموبايل: `server/ui/tickets.css:1055` فيه `position: sticky;`. مش موجود في `server/ui/inbox.css` ولا `server/ui/crm.css`.
- زرار الرجوع لاصق: `server/ui/tickets.css:1071`.
- انقطاع الاتصال: `server/ui/tickets.html:59` فيه الشريط.
- طابور التذاكر غير المسندة: `server/ui/tickets.html:101` فيه زرار `#btn-unassigned`.
- تذكيرات المتابعة على الجهاز: `server/ui/tickets.js:869` فيه `const REMINDERS_KEY = 'wasl_ticket_reminders_v1';` و`server/ui/tickets.js:873` بيقرأ من `localStorage`. مفيش حاجة بتتبعت بره.

اللي مش متعمل:
- هدف اللمس ماشي جزئياً: زرار «رجوع» 38، وزرار «تذكير متابعة لهذه التذكرة» 38، ولينك «افتح المحادثة» 31، وزرار «خروج» 38. يعني 4 عناصر أقل من 44 من كل العناصر.
- التدوير: نفس العلة. `server/ui/tickets.js:551` فيه `if (list) list.hidden = on;` من غير شرط الشاشة. القياس اتأكد.
- الأرقام العربية في القياسات: `server/ui/tickets.js:669` فيه `new Intl.NumberFormat('ar-EG')`، ومفيش اختبار بassert على النص العربي اللي بيطلع.

### 1.4 الخلاصة في سطر لكل مقاس

| المقاس | الحكم | الخلاصة |
|---|---|---|
| موبايل 390 | جاهز مع فجوات | التنقل والقائمة والاتصال وطابور الكتابة مثبتة باختبارات. الناقص: هدف اللمس (الوارد والـCRM)، مربع الرد تحت الشاشة، والتدوير. |
| تابلت 820 | مش جاهز | مفيش تخطيط تابلت في أي ملف من الملفات التلاتة. النتيجة إن التابلت بياخد تخطيط الموبايل. |
| لاب توب 1440 | جاهز | الشاشتين مع بعض، مفيش تمدد أفقي، القياس بيقول صفر على التلاتة. |

---

## اتنين. المثبت باختبار · والادعاء بلا اختبار

### 2.1 مثبت باختبار حقيقي

| النقطة | الاختبار والسطر | ما هو الـassert بالظبط |
|---|---|---|
| مفيش تمدد أفقي على الموبايل | `tests/ui/inbox-ui.test.ts:421` (اختبار `UI-08`) | `assert.ok(Number(overflow) <= 2)` على `scrollWidth - clientWidth` عند 390 |
| نفس الكلام للتذاكر | `tests/ui/tickets-ui.test.ts:588` | نفس الـassert على 390 |
| نفس الكلام للـCRM | `tests/ui/crm-ui.test.ts:575` (اختبار `UI-19`) | `assert.equal(overflow, true)` على 390 |
| الموبايل بيوريك القائمة أو المحادثة | `tests/ui/inbox-ui.test.ts:447` (اختبار `M-125-1`) | `assert.equal(await page.isVisible('.pane.list'), false)` بعد الفتح، و`assert.equal(await page.isVisible('#thread'), true)` |
| نفس الكلام للتذاكر | `tests/ui/tickets-ui.test.ts:689` (اختبار `M-114-4`) | `assert.equal(onDetail, true)` على كلاس `view-detail`، و`assert.equal(listHidden, false)` |
| نفس الكلام للـCRM | `tests/ui/crm-ui.test.ts:680` (اختبار `M-120-3`) | `assert.equal(onProfile, true)`، و`assert.equal(listHidden, false)` |
| زرار الرجوع بيرجّع القائمة ومعها البحث | `tests/ui/inbox-ui.test.ts:485` جوه `M-125-1` | `assert.equal(searchAfter, 'عميل')` و`assert.equal(rowsAfter, rows)` |
| زرار الرجوع بيحفظ حالة القائمة | `tests/ui/inbox-mobile-ux.test.ts:387` (اختبار `M-127-4`) | البحث والفلتر والصفحة بيفضلوا زي ما هم بعد الرجوع وبعد إعادة التحميل |
| زرار الرجوع في التذاكر | `tests/ui/tickets-ui.test.ts:662` (اختبار `M-114-3`) | `assert.equal(query, 'الموظف')` بعد الرجوع |
| زرار الرجوع في الـCRM | `tests/ui/crm-ui.test.ts:705` جوه `M-120-3` | `assert.equal(await page.inputValue('#filter-query'), 'عميل 1')` ورقم الصفحة زي ما هو |
| زرار المتصفح بيرجّع للقائمة | `tests/ui/inbox-mobile-ux.test.ts:273` (اختبار `M-127-1`) | `assert.match(after, /inbox\.html/)` و`assert.equal(await page.isVisible('.pane.list'), true)` |
| زرار المتصفح في التذاكر | `tests/ui/tickets-ui.test.ts:993` (اختبار `M-117-2`) | `assert.equal(await page.isVisible('.pane.list'), true)` |
| زرار المتصفح في الـCRM | `tests/ui/crm-ui.test.ts:721` (اختبار `M-120-4`) | `assert.equal(await page.isVisible('#profile'), false)` |
| انقطاع الاتصال بيتقال والرجوع يشتغل | `tests/ui/inbox-ui.test.ts:540` (اختبار `M-125-3`) | `assert.equal(await page.isVisible('#offline-banner'), true)` وبعد `#btn-retry-offline` بيختفي الشريط والقائمة بترجع |
| نفس الكلام للتذاكر | `tests/ui/tickets-ui.test.ts:713` (اختبار `M-114-5`) | `assert.equal(offline, true)` ثم `assert.equal(offlineAfter, false)` |
| نفس الكلام للـCRM | `tests/ui/crm-ui.test.ts:762` (اختبار `M-120-6`) | `assert.equal(await page.isVisible('#offline-banner'), true)` ثم `assert.ok(rows > 0)` |
| طابور الكتابة (ui-19) | `tests/ui/inbox-draft-offline.test.ts:251` و267 و296 و332 | الصفحة بتتعمل على 390 (سطر 181). `ui-19-3` بيعمل `assert.equal((await outbound()).length, 0)` بعد المحاولة اللي اتقطعت، وassert على إن الرد اتخزن مرة واحدة بس |
| البحث بيتأخر وما يتبعتش حرف ورا حرف | `tests/ui/tickets-ui.test.ts:774` (اختبار `M-116-1`) | `assert.equal(fresh.length, 1)` على طلب واحد فيه الكلمة كاملة |
| نفس الكلام للـCRM | `tests/ui/crm-ui.test.ts:593` (اختبار `M-120-1`) | `assert.equal(fresh.length, 1)` و`assert.equal(params.get('q'), word)` |
| الرد القديم ما يكتبش فوق الجديد | `tests/ui/tickets-ui.test.ts:632` (اختبار `M-114-2`) | `assert.equal(rows, 0)` بعد ما يوصل الرد القديم متأخر |
| طابور التذاكر غير المسندة على الموبايل | `tests/ui/tickets-ui.test.ts:1099` (اختبار `M-119-1`) | الرحلة كلها على 390: إنشاء، إسناد، واختفاء التذكرة من الطابور |
| تذكيرات المتابعة على الجهاز (tk-20) | `tests/ui/tickets-capabilities.test.ts:487` (اختبار `tk-20-1`) | الصفحة على 390 (سطر 270). `assert.equal(rows, 0)` يعني مفيش كتابة على الخادم، و`assert.match(after, /متابعة الطلب/)` يعني التذكرة فضلت بعد إعادة التحميل |
| حقوق الأدوار وعزل الشركة على الموبايل | `tests/ui/inbox-ui.test.ts:628` (اختبار `M-125-5`) و`tests/ui/crm-ui.test.ts:789` (اختبار `M-120-7`) | الـasserts دي بتشتغل على 390 لأن `tests/ui/inbox-ui.test.ts:546` ظبط العرض على 390 ومفيش رجوع لـ1280 بعدها، ونفس الكلام في `tests/ui/crm-ui.test.ts:594` |
| تدقيق الوصول (accessibility) | `tests/ui/wave7-a11y.test.ts:93` و109 و277 | `assert.equal(report.findings.length, 0)` على صفحات المنتج، و`assert.match(code, /item\.tabIndex = 0;/)` لكل سكربت |
| مفيش خطأ في الكونسول على الموبايل | `tools/wasl-workbench-browser-check.ts:229` | `if (mobileErrors.length > 0) fail(...)` على 390، بس دي صفحة مركز العمل مش شاشات المنتج |
| تنسيق الغلاف فيه مقاسات الموبايل والتابلت واللاب توب | `tests/tools/preview-worker.test.ts:101` | `assert.match(queries, /min-width:\s*720px/)` و`/min-width:\s*1180px/` و`assert.ok(SHELL_CSS.includes('.nav-toggle'))` |

### 2.2 ادعاء بلا اختبار

| الادعاء | مكان الادعاء | ليه مش مثبت |
|---|---|---|
| الوقت والتاريخ بالعربي | `server/ui/inbox.js:566` و585 · `server/ui/crm.js:196` و215 · `server/ui/tickets.js:201` و220 | مفيش أي assertion في `tests/` على النص العربي اللي بيطلع من `Intl.RelativeTimeFormat('ar')` ولا `Intl.DateTimeFormat('ar-EG')` |
| الأرقام العربية في قياسات التذكرة | `server/ui/tickets.js:669` | `Intl.NumberFormat('ar-EG')` مفيش له assertion |
| هدف اللمس 44 بكسل | `server/ui/tickets.css:1063` | مستخدم في التذاكر بس. مفيش assertion على ارتفاع أي زرار في أي ملف اختبار |
| هدف اللمس 44 في الوارد والـCRM | مفيش سطر في الكود | القاعدة أصلاً مش موجودة في `server/ui/inbox.css` ولا `server/ui/crm.css` |
| مفيش تمدد على التابلت واللاب توب | `docs/completion-board.json:86` (عنوان `ui-08`) | كل اختبارات التمدد على 390 بس، ومفيش ولا اختبار بيقيس 820 أو 1440 |
| صفحة الملف الشخصي في الـCRM مش بتتمدد | `tests/ui/crm-ui.test.ts:703` | فيه صورة، مفيش `assert` على التمدد |
| درج المعاينة بيفتح ويقفل على الموبايل | `docs/preview-link-package/preview-link.md:45` | السلوك شغال فعلاً (القياس: بعد الضغط على «القائمة» القائمة بقت `visibility: visible` و`opacity: 1`)، لكن الحارس في `tests/tools/preview-worker.test.ts:104` و105 بيفحص نص CSS بس (`SHELL_CSS.includes('.nav-toggle')` و`/body\.nav-open/`)، فأي خلل في السلوك مش هيتبان |
| أرقام البنود في اللوحة بتتقرا من الريبو وقت الطلب | `deploy/preview-worker/shell.js` أول الفاكر | الفكرة صح والواجهة الوهمية بتشتغل، و`tests/tools/preview-worker.test.ts:59` بيتأكد إن مفيش عنصر محطوط بيدي، بس مفيش اختبار بيقارن الرقم اللي ظهر على الشاشة بالرقم في `docs/completion-board.json` |

---

## تلاتة. الناقص على الموبايل

الناقص اللي مالوش سبب واضح في الكود (المشكلة الحقيقية):

1. تدوير التابلت بيسيب الشاشة من غير قائمة ومن غير زرار رجوع. التلاتة بتتأثر، والسبب إن سطر `list.hidden = on` بيتكتب من غير شرط الشاشة في `server/ui/crm.js:433` و`server/ui/tickets.js:551`، وفي `server/ui/inbox.js:503` بيتكتب `small && on` بس مفيش حاجة ترجّعه لما العرض يتغير.
2. هدف اللمس في الوارد والـCRM. القياس بيقول 38 بكسل للأزرار و24 للينكات. التذاكر لوحدها عندها القاعدة.
3. مربع الرد في الوارد تحت الشاشة بـ1120 بكسل على موبايل 390، والشريط فوقه 204 بكسل وبيختفي مع التمرير.
4. مفيش تخطيط تابلت. نقطة التوقف الوحيدة في الملفات التلاتة هي 860، فالتابلت العمودي (820) بيلعب دور الموبايل. ولو التابلت اتحول عرضي (1024 أو أكتر) بيرجع لتخطيط اللاب توب، وده كمان مش مظبوط.
5. مفيش قياس ولا اختبار على 820 ولا على 1440. أدوات الإصدار كلها شغالة على 390 أو على سطح المكتب.

الناقص اللي اللوحة بتقوله خلص وانتهى وان الكود مش بيوافق:

- `ui-08` (سطر 84): العنوان «القائمة على الشاشة الصغيرة (بلا تمدّد أفقي)» والدليل `tests/ui/tickets-ui.test.ts (390px)`. الكود بيقول أيوا في 390، بس الدليل واحد من تلاتة، ومفيش تغطية للتابلت ولا للاب توب. والعنوان بيقصد الشاشات التلاتة وهو مذكور في اختبار التذاكر بس.
- `ui-17` (سطر 156): العنوان «تنقّل الموبايل (القائمة أو التفاصيل)» والدليل `tests/ui/tickets-ui.test.ts (M-114-4)`. المبدّل شغال في التلاتة فعلاً، بس مفيش أي تغطية للرجوع بعد تغيير العرض، وده بالظبط العلة اللي في الفجوة رقم 1.
- `ui-19` (سطر 172): العنوان «طابور الكتابة عند انقطاع الاتصال» والدليل `tests/ui/inbox-draft-offline.test.ts (ui-19-1..4)`. الدليل موجود فعلاً والشريط موجود في `server/ui/inbox.html:188`. البند أمين. الفرق الوحيد إن أزرار شريط إعادة المحاولة أصغر من 44، وفي `server/ui/inbox.css:501` فيه `.draft-retry-actions .ghost { font-size: 12px; padding: 5px 10px; }`.
- `ui-20` (سطر 180): العنوان «تدقيق الوارد وCRM على الموبايل» والدليل `tests/ui/inbox-ui.test.ts (M-125-1..5) + tests/ui/crm-ui.test.ts (M-122)`. الاختبارات الخمسة موجودة فعلاً (M-125-1 في سطر 447 وM-125-5 في سطر 628)، وM-122 في `tests/ui/crm-ui.test.ts:830` موجود. البند أمين في الكود. الناقص فيه إن مفيش قياس للوقت العربي ولا لهدف اللمس.
- `tk-15` (سطر 301): العنوان «تجربة التذاكر على الموبايل» والدليل `tests/ui/tickets-ui.test.ts (حزمة M-114)`. الحزمة موجودة (M-114-1 في سطر 607 وM-114-6 في سطر 739). البند أمين.
- `tk-20` (سطر 341): العنوان «تذكيرات المتابعة» والدليل `tests/ui/tickets-capabilities.test.ts (tk-20-1..2)`. الاختباران موجودان (سطر 487 و515) وعلى 390. البند أمين.

اللي الكود بيعمله واللوحة مفيهوش بند ليه:

- التبديل بين الشاشتين على التابلت (820) مالهوش بند في اللوحة، وهو نفس السلوك اللي `ui-17` بيقوله خلص.
- تثبيت شريط الأدوات على الموبايل في التذاكر (`server/ui/tickets.css:1055`) مالهوش بند في اللوحة.
- استرجاع القائمة بالبحث والفلتر والصفحة بعد الرجوع (M-127-4 في `tests/ui/inbox-mobile-ux.test.ts:387`) مالهوش بند صريح في اللوحة.
- درج المعاينة على الموبايل (`deploy/preview-worker/shell-style.js:203`) مالهوش بند في اللوحة، مع إنه شغال.

---

## أربعة. قائمة الفجوات مرتبة

الترتيب ده بترتيب اللي المالك هيشوفه: أول حاجة بيلمسها وهو بيقلب التابلت، بعدين أول حاجة بيلمسها وهو بيحاول يرد، بعدين أول ضغطة بإيده.

### الفجوة 1: تدوير التابلت بيسيب الشاشة من غير قائمة ومن غير زرار رجوع

- السبب: `server/ui/crm.js:433` فيه `if (list) list.hidden = on;` و`server/ui/tickets.js:551` فيه نفس السطر، من غير شرط الشاشة. و`server/ui/inbox.js:503` فيه `if (listPane) listPane.hidden = small && on;` بس مفيش مستمع لحدث تغيير العرض في أي ملف من التلاتة (البحث عن `addEventListener('resize'` رجع صفر).
- القياس: فتح محادثة أو ملف أو تذكرة على 390، بعدين تكبر النافذة لـ1440: القائمة `hidden` موجودة و`display: none`، وزرار الرجوع `display: none` (لأن `server/ui/inbox.css:722` و`server/ui/crm.css:642` و`server/ui/tickets.css:610` بيخفوه من 861 فوق)، و`body` لسه عليه `view-thread` أو `view-profile` أو `view-detail`. النتيجة: الموظف بيفضل لوحده في صفحة التفاصيل، والقائمة مش موجودة، ومفيش زرار يرجعه.
- الملف اللي هيتغير: `server/ui/crm.js` و`server/ui/tickets.js` و`server/ui/inbox.js` (مستمع لـ`resize` أو لـ`matchMedia` يغيّر حالة القائمة)، وممكن `server/ui/*.css`.
- البند: `ui-17` (تنقّل الموبايل) في `docs/completion-board.json:156`.
- التحقق: اختبار جديد في `tests/ui/inbox-ui.test.ts` و`tests/ui/crm-ui.test.ts` و`tests/ui/tickets-ui.test.ts`: يفتح التفاصيل على 390، بعدين `page.setViewportSize({ width: 1440, height: 900 })`، ويفترض `await page.isVisible('.pane.list')` تبقى true و`await page.isVisible('#btn-back')` تبقى false (على الشاشة الكبيرة مفيش زرار رجوع). هيفشل دلوقتي لأن `hidden` مش بتتشال.

### الفجوة 2: مفيش تخطيط تابلت، فالتابلت العمودي بيلعب دور الموبايل

- السبب: نقطة التوقف الوحيدة في الملفات التلاتة هي 860. `server/ui/inbox.css:679` و`server/ui/crm.css:611` و`server/ui/tickets.css:579` بيحوّلوا الشبكة لعمود واحد، و`server/ui/inbox.css:721` و`server/ui/crm.css:641` و`server/ui/tickets.css:609` بيرجّعوا زرار الرجوع من 861 فوق. مفيش نقطة توقف عند 720 ولا 1024 ولا 1180 زي ما في تنسيق الغلاف (`deploy/preview-worker/shell-style.js:483` عند 720 و`deploy/preview-worker/shell-style.js:504` عند 1180).
- القياس: على 820، `matchMedia('(max-width: 860px)')` بقى true، والقائمة وصفحة التفاصيل متبادلين زي الموبايل بالظبط.
- الملف اللي هيتغير: `server/ui/inbox.css` و`server/ui/crm.css` و`server/ui/tickets.css`.
- البند: `ui-17` في `docs/completion-board.json:156`.
- التحقق: اختبار يعرض الصفحة على 820 ويفترض إن `.pane.list` وصفحة التفاصيل يبانوا مع بعض (مفيش مبدّل). هيفشل دلوقتي.

### الفجوة 3: مربع الرد تحت الشاشة على الموبايل، وشريط الأدوات بيختفي مع التمرير

- السبب: `server/ui/inbox.css:461` فيه `.composer { display: flex; ... }` من غير تثبيت، و`server/ui/inbox.css:246` فيه `.toolbar { ... }` من غير تثبيت. التذاكر عاملة الاتنين: `server/ui/tickets.css:1055` فيه `position: sticky;` للشريط.
- القياس: على 390 وبعد فتح محادثة: مربع الرد من y=1120 إلى y=1220 والشاشة 780، يعني لازم سحب 1120 بكسل عشان توصل لمربع الكتابة. ارتفاع شريط الأدوات 204 بكسل على الموبايل مقابل 87 على اللاب توب، وموضعه `static` فبيختفي.
- الملف اللي هيتغير: `server/ui/inbox.css` (تثبيت `.composer` و`.toolbar`)، و`server/ui/crm.css` (تثبيت `.toolbar`).
- البند: `ui-08` و`ui-20` في `docs/completion-board.json:84` و180.
- التحقق: اختبار على 390 يفتح محادثة ويفترض إن `getBoundingClientRect().bottom` لمربع `#composer` يكون جوه ارتفاع النافذة من غير سحب. هيفشل دلوقتي.

### الفجوة 4: هدف اللمس في الوارد والـCRM أصغر من 44 بكسل

- السبب: `server/ui/inbox.css` و`server/ui/crm.css` مفيهومش أي `min-height` لزرار. النموذج موجود في `server/ui/tickets.css:1063`.
- القياس على 390: الوارد فيه 6 عناصر أقل من 44 في صفحة القائمة و17 في صفحة المحادثة (زرار «إرسال» 38، «رجوع» 38، الردود السريعة 33، لينك «العملاء» 24). الـCRM فيه 5 في صفحة القائمة و13 في صفحة الملف («حفظ التعديل» 38، مربعات الحقول 32، لينك «افتح المحادثة» 31، لينك «صندوق الوارد» 24). التذاكر فيها 4 بس لأن شريط الأدوات بياخد 44.
- الملف اللي هيتغير: `server/ui/inbox.css` و`server/ui/crm.css` (وكمان `a.ghost.link` اللي ارتفاعه 24 في التلاتة).
- البند: `ui-08` في `docs/completion-board.json:84`.
- التحقق: اختبار على 390 يجمع كل `button` و`a.ghost` و`input` و`select` الظاهرين ويفترض إن ارتفاع كل واحد 44 بكسل أو أكتر. هيفشل دلوقتي على الوارد والـCRM ويمشي بعد التعديل.

### الفجوة 5: الوقت والتاريخ العربي مفيش له اختبار

- السبب: الدوال موجودة في `server/ui/inbox.js:566` و585 و`server/ui/crm.js:196` و215 و`server/ui/tickets.js:201` و220، بس مفيش assertion واحد على النص العربي.
- ليه مهم: التاريخ المطلق بيتحط في خاصية `title` بس (`server/ui/inbox.js:709` و`server/ui/tickets.js:448`)، يعني على الموبايل مفيش طريقة تشوف التاريخ الكامل غير ضغطة طويلة، والنص اللي باين هو وقت نسبي بيعتمد على ساعة الجهاز.
- الملف اللي هيتغير: `tests/ui/inbox-ui.test.ts` و`tests/ui/tickets-ui.test.ts` و`tests/ui/crm-ui.test.ts`.
- البند: `ui-20` في `docs/completion-board.json:180`.
- التحقق: اختبار يقرا نص الوقت في القائمة ويفترض إنه يحوي نص عربي (مثلا «قبل» أو «أمس» أو «الآن»)، ويفترض إن `title` فيه تاريخ كامل. هيفشل دلوقتي لأن مفيش assertion أصلاً.

### الفجوة 6: مفيش ولا اختبار ولا قياس على 820 ولا على 1440

- السبب: كل `setViewportSize` في ملفات الاختبار التلاتة بيفضل على 390 أو 1280. `tests/ui/inbox-ui.test.ts:422` و448 و546 على 390، و436 و501 بيرجعوا 1280. `tests/ui/crm-ui.test.ts:576` و594 و681 على 390 و585 بيرجع 1280. `tests/ui/tickets-ui.test.ts:589` و608 و690 و775 و1100 و1237 كلهم على 390. مفيش 820 ولا 1440 في أي ملف.
- الملف اللي هيتغير: `tests/ui/inbox-ui.test.ts` و`tests/ui/crm-ui.test.ts` و`tests/ui/tickets-ui.test.ts`.
- البند: `ui-08` في `docs/completion-board.json:84`.
- التحقق: اختبار على 820 و1440 يفترض مفيش تمدد أفقي (أقل من 3 بكسل) في القوائم وفي صفحات التفاصيل. هيفشل دلوقتي لأن الاختبار نفسه مش موجود.

### الفجوة 7: صفحة الملف الشخصي في الـCRM مفيش حد حاميها من التمدد

- السبب: `tests/ui/crm-ui.test.ts:703` بياخد صورة للملف على 390 من غير أي `assert` على التمدد. صفحة القائمة محمية (`tests/ui/crm-ui.test.ts:690`).
- القياس: التمدد صفر دلوقتي، يعني الشغلانة، بس مفيش حاجة هتمنعها من البري.
- الملف اللي هيتغير: `tests/ui/crm-ui.test.ts`.
- البند: `ui-20` في `docs/completion-board.json:180`.
- التحقق: نفس الـassert على التمدد بعد فتح ملف عميل على 390. هيمشي دلوقتي (المشكلة في الحماية مش في السلوك).

### الفجوة 8: أدوات الإصدار مفيش فيها قياس للموبايل غير اللقطات، وفيها حاجة للتابلت خالص

- `tools/wasl-round-screenshots.ts:178` بيعمل الصفحة على 390 وبيصوّر التذاكر والـCRM والوارد قبل وبعد (السطور 248 و254 و265 و269 و282 و289). مايقيسش حاجة، مفيش ولا assert.
- `tools/wasl-ui-browser-check.ts:132` بيفحص `/ui/index.html` بس، وده كونسول المطور مش شاشات المنتج، وبعرض الشاشة الافتراضي من غير `setViewportSize`.
- `tools/wasl-workbench-browser-check.ts:220` بيقيس صفحة مركز العمل على 390 وبيفحص التجاوز الأفقي في السطر 233، بس دي صفحة `docs/wasl-workbench-preview.html` مش شاشات المنتج.
- النتيجة: مفيش أداة في الريبو تقيس شاشات المنتج على التابلت، ومفيش أداة بتحمي هدف اللمس.
- الملف اللي هيتغير: `tools/wasl-round-screenshots.ts` (يضيف قياس 820 و1440 ويصوّر) أو أداة جديدة.
- البند: `ui-08` في `docs/completion-board.json:84`.
- التحقق: تشغيل الأداة على 820 و1440، ولازم يطلع تقرير فيه تجاوز أفقي أقل من 3 بكسل.

### الفجوة 9: حارس درج المعاينة يفحص النص مش السلوك

- السبب: `tests/tools/preview-worker.test.ts:104` فيه `assert.ok(SHELL_CSS.includes('.nav-toggle'))` و`tests/tools/preview-worker.test.ts:105` فيه `assert.match(SHELL_CSS, /body\.nav-open/)`. دي مطابقة على نص CSS، مش سلوك في متصفح.
- ليه مهم: القواعد اللي بتخفي القائمة (`deploy/preview-worker/shell-style.js:204` و205) والقواعد اللي بتبيّنها (`deploy/preview-worker/shell-style.js:222` و223 و226 و227) تقدر تتعارض في الأولوية من غير ما يتغير أي نص في الملف، والحارس ميفتحلش.
- القياس: السلوك دلوقتي سليم. على 390، قبل الضغط: القائمة `visibility: hidden` و`opacity: 0` و`transform: translateX(320px)`. بعد الضغط على زرار «القائمة»: `body` بقى فيه `nav-open` و`aria-expanded` بقى `true`، والقائمة بقت `visibility: visible` و`opacity: 1` و`transform` رجع لصفر. الزرار ارتفاعه 44 بكسل (`deploy/preview-worker/shell-style.js:255`) وعنده 20 عنصر شاشة.
- الملف اللي هيتغير: `tests/tools/preview-worker.test.ts`.
- البند: مفيش بند في اللوحة. أنسب بند جديد تحت مساحة `ui`.
- التحقق: اختبار يفتح صفحة الغلاف في متصفح على 390، يضغط `#nav-toggle`، ويفترض `getComputedStyle(nav).visibility === 'visible'` و`opacity === '1'`. هيمشي دلوقتي، ومهمته إنه يحمي السلوك من البري.

---

## خمسة. الشاشات في المعاينة اليوم

- الشاشات الحقيقية بتتخدم من الريبو نفسه، مش من نسخة متنسوخة: `deploy/preview-worker/worker.js:40` فيه `const UI_FILES = Object.freeze({` و جواه `'/ui/inbox.html': { path: 'server/ui/inbox.html', ... }` واللي بعده لملفات الـCRM والتذاكر. و`deploy/preview-worker/worker.js:203` فيه `async function fetchFromRepo(sha, path, live)` بتقرأ من `raw.githubusercontent.com` عند SHA معيّن.
- الـSHA مش في الشجرة: `deploy/preview-worker/worker.js:348` فيه `if (!env.UI_SHA) { ... }` و`deploy/preview-worker/worker.js:354` فيه `const body = await fetchFromRepo(env.UI_SHA, uiFile.path);`. يعني رقم النسخة بيتحدد وقت النشر من سرّ في حساب الاستضافة، والنسخة المقفولة ما بتتغيرش.
- الـAPI اللي ورا الشاشات في المعاينة وهمي: `deploy/preview-worker/mock-api.js`، وشكل الردود فيه متنسوخ من الخادم الحقيقي. وده اللي سمح بالقياس في هذا التدقيق من غير PostgreSQL.
- الشاشات جوه `iframe` واحد: `deploy/preview-worker/shell.js:136` فيه `'<iframe class="screen" id="the-screen" src="about:blank" ...>'`، و`deploy/preview-worker/shell.js:137` فيه `seedSession(currentUser)` عشان كل شاشة تفتح جاهزة من غير شاشة دخول تانية.
- تخطيط الموبايل بتاع الغلاف شغل منفصل في `deploy/preview-worker/shell-style.js`، بمقاسين: موبايل أقل من 720، وتابلت من 720 لغاية 1180، ولاب توب 1180 فأكتر (`deploy/preview-worker/shell-style.js:203` و483 و504). و`deploy/preview-worker/shell-style.js:339` فيه `.screen { width: 100%; height: 100%; }`.
- قياس إطار الشاشة جوه الغلاف: على موبايل 390 الـ`iframe` طلع 390 عرض و612 ارتفاع، يعني الشاشة اللي جوه بتشوف عرض 390 بالظبط، فلو قواعد 860 بتاعت الشاشات بيشتغلوا عادي جوه الغلاف. على تابلت 820 الـ`iframe` طلع 548 عرض (820 ناقص شريط الشاشات الجانبي اللي 240)، يعني على التابلت الشاشة جوه المعاينة أصغر من 820 وبتاخد تخطيط الموبايل برضه. على لاب توب 1440 الـ`iframe` طلع 1084 عرض، وده أكبر من 861، فالشاشتين بيبانوا مع بعض.
- يعني: قواعد الموبايل بتاعت الشاشات التلاتة شغالة جوه المعاينة على الموبايل، والمالك يقدر يوصل لكل الشاشات من زرار «القائمة». الناقص هو التخطيطات نفسها اللي في الفجوات من 1 لـ8.

---

## سادس. ملخص الفجوات

| رقم | الفجوة | الملف | البند |
|---|---|---|---|
| 1 | تدوير التابلت بيسيب الشاشة من غير قائمة ولا رجوع | `server/ui/crm.js` · `server/ui/tickets.js` · `server/ui/inbox.js` | `ui-17` |
| 2 | مفيش تخطيط تابلت | `server/ui/inbox.css` · `server/ui/crm.css` · `server/ui/tickets.css` | `ui-17` |
| 3 | مربع الرد تحت الشاشة والشريط بيختفي | `server/ui/inbox.css` · `server/ui/crm.css` | `ui-08` · `ui-20` |
| 4 | هدف اللمس 38 و24 و33 | `server/ui/inbox.css` · `server/ui/crm.css` | `ui-08` |
| 5 | الوقت العربي مفيش له assertion | `tests/ui/inbox-ui.test.ts` · `tests/ui/tickets-ui.test.ts` · `tests/ui/crm-ui.test.ts` | `ui-20` |
| 6 | مفيش قياس على 820 ولا 1440 | `tests/ui/*-ui.test.ts` | `ui-08` |
| 7 | صفحة الملف في الـCRM مفيش حماية من التمدد | `tests/ui/crm-ui.test.ts` | `ui-20` |
| 8 | أدوات الإصدار مفيش فيها تابلت ولا قياس | `tools/wasl-round-screenshots.ts` | `ui-08` |
| 9 | حارس درج المعاينة يفحص النص مش السلوك | `tests/tools/preview-worker.test.ts` | بند جديد |
