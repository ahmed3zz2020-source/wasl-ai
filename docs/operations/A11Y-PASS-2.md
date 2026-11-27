# ⭐ تدقيق الوصولية — التمريرة الثانية

> ⭐ **نوع الوثيقة**: ⭐ **تدقيق وصولية آلي مقيس** على الشيفرة الحالية — ⭐ **قراءة فقط**: ⭐ **لم يُعدَّل أي سطر من كود المنتج**.
> ⭐ **الأداة**: ⭐ `tools/wasl-a11y-audit-v2.ts` (فحص ثابت على HTML و CSS و JS — ⭐ **يحسب التباين من القيم الحقيقية**).
> ⭐ **المجال**: ⭐ `server/ui/` (index · inbox · crm · tickets + CSS + JS) · ⭐ `dashboard/worker.js`.
> ⭐ **الشجرة المراجَعة**: ⭐ `e3b4b07` (الفرع `main`).
> ⭐ **المقاييس**: ⭐ WCAG 2.1 AA — ⭐ `1.4.3` (تباين النص) · ⭐ `2.1.1` (لوحة المفاتيح) · ⭐ `4.1.3` (رسائل الحالة) · ⭐ `1.3.1` (دلالة اللغة) · ⭐ `2.4.6` (العناوين والعلامات).
> ⭐ **تقرير الموجة الأولى**: ⭐ `docs/quality-pilot-package/a11y-audit.md` (البند `pf-26`).

---

## ⭐ ٠. الخلاصة في ٣٠ ثانية

- ⭐ **٤٧ ملاحظة**: ⭐ **٤ عالية** · ⭐ **٣٧ متوسطة** · ⭐ **٦ منخفضة** — ⭐ **كلها بملف وسطر وقاعدة**.
- ⭐ **٢٦ زوج ألوان** ⭐ **لم تحسبه الأداة** — ⭐ ومعها **السبب** في كل سطر.
- ⭐ **الأداة الأولى** (`tools/wasl-a11y-audit.ts`) على الشيفرة الحالية: ⭐ **٣ ملاحظات عالية · ١٣ ملفاً** ⇒ ⭐ **نفس ملاحظات الموجة الأولى بالظبط** ⇒ ⭐ **وملاحظاتها الثلاثة ما زالت مفتوحة**.
- ⭐ **أكبر أثر على المستخدم**: ⭐ **القوائم لا تُفتح بلوحة المفاتيح** — ⭐ فهي ثلاثة مواقع ما زالت كما هي.
- ⭐ **الجديد في هذه التمريرة**: ⭐ **٤ ملاحظات لم ترها الموجة الأولى** ⇒ ⭐ صفحة بلا `main` · ⭐ أربعة متغيّرات CSS غير معرّفة · ⭐ ستّ مناطق صامتة · ⭐ جدول اللوحة بلا `caption`.
- ⭐ **قاعدة جديدة**: ⭐ كل زوج لا تستطيع الأداة حسابه يُكتب في جدول **«لم يُحسب»** — ⭐ **ولا يُخمَّن أبداً**.

---

## ⭐ ١. جدول الملاحظات (٤٧ ملاحظة)

| 1 | `table-missing-caption` | `dashboard/worker.js:105` | الجدول بلا `caption` ولا `aria-label` | **متوسطة** |
| 2 | `th-missing-scope` | `dashboard/worker.js:105` | خلية الرأس بلا `scope` فالقارئ لا يعرف عمود أم سطر | **متوسطة** |
| 3 | `no-focus-style` | `dashboard/worker.js:255` | لا قاعدة `:focus` فالعلامة على التركيز هي افتراضية المتصفح فقط | **منخفضة** |
| 4 | `contrast-below-aa` | `dashboard/worker.js:277` | النص `var(--acc2)` على `#f6f8fd` = **4.25:1** والحد 4.5:1 | **متوسطة** |
| 5 | `contrast-below-aa` | `dashboard/worker.js:294` | النص `var(--fg3)` على `#f6f8fd` = **3.38:1** والحد 4.5:1 | **متوسطة** |
| 6 | `contrast-below-aa` | `dashboard/worker.js:324` | النص `var(--fg3)` على `#f6f8fd` = **3.38:1** والحد 4.5:1 | **متوسطة** |
| 7 | `contrast-below-aa` | `dashboard/worker.js:328` | النص `var(--ok)` على `#f6f8fd` = **3.28:1** والحد 4.5:1 | **متوسطة** |
| 8 | `contrast-below-aa` | `dashboard/worker.js:344` | النص `var(--ok)` على `#eef2fb` = **3.11:1** والحد 4.5:1 | **متوسطة** |
| 9 | `contrast-below-aa` | `dashboard/worker.js:346` | النص `var(--acc2)` على `#eef2fb` = **4.03:1** والحد 4.5:1 | **متوسطة** |
| 10 | `contrast-below-aa` | `dashboard/worker.js:364` | النص `var(--fg3)` على `#ffffff` = **3.59:1** والحد 4.5:1 | **متوسطة** |
| 11 | `contrast-below-aa` | `server/ui/crm.css:331` | النص `var(--text-muted)` على `#d6f2ee` = **4.02:1** والحد 4.5:1 | **متوسطة** |
| 12 | `contrast-below-aa` | `server/ui/crm.css:341` | النص `var(--text-muted)` على `#d6f2ee` = **4.02:1** والحد 4.5:1 | **متوسطة** |
| 13 | `contrast-below-aa` | `server/ui/crm.css:373` | النص `var(--warn)` على `#fdf0d5` = **4.45:1** والحد 4.5:1 | **متوسطة** |
| 14 | `contrast-below-aa` | `server/ui/crm.css:475` | النص `var(--text-muted)` على `#fde4e2` = **3.92:1** والحد 4.5:1 | **متوسطة** |
| 15 | `contrast-below-aa` | `server/ui/crm.css:604` | النص `var(--text-muted)` على `#f4f6f9` = **4.38:1** والحد 4.5:1 | **متوسطة** |
| 16 | `undefined-css-variable` | `server/ui/crm.css:931` | القاعدة تستعمل متغيّراً لا يعرّفه الملف فيسقط التصريح | **منخفضة** |
| 17 | `live-region-missing` | `server/ui/crm.html:55` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 18 | `error-box-not-live` | `server/ui/crm.html:90` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 19 | `error-box-not-live` | `server/ui/crm.html:123` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 20 | `click-only-element` | `server/ui/crm.js:326` | العنصر يُفتح بالنقر فقط ولا يصله `Tab` ولا يفتحه `Enter` | **عالية** |
| 21 | `contrast-below-aa` | `server/ui/inbox.css:331` | النص `var(--text-muted)` على `#d6f2ee` = **4.02:1** والحد 4.5:1 | **متوسطة** |
| 22 | `contrast-below-aa` | `server/ui/inbox.css:341` | النص `var(--text-muted)` على `#d6f2ee` = **4.02:1** والحد 4.5:1 | **متوسطة** |
| 23 | `contrast-below-aa` | `server/ui/inbox.css:373` | النص `var(--warn)` على `#fdf0d5` = **4.45:1** والحد 4.5:1 | **متوسطة** |
| 24 | `contrast-below-aa` | `server/ui/inbox.css:588` | النص `var(--text-muted)` على `#fde4e2` = **3.92:1** والحد 4.5:1 | **متوسطة** |
| 25 | `contrast-below-aa` | `server/ui/inbox.css:655` | النص `var(--text-muted)` على `#f4f6f9` = **4.38:1** والحد 4.5:1 | **متوسطة** |
| 26 | `live-region-missing` | `server/ui/inbox.html:55` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 27 | `error-box-not-live` | `server/ui/inbox.html:102` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 28 | `error-box-not-live` | `server/ui/inbox.html:152` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 29 | `click-only-element` | `server/ui/inbox.js:666` | العنصر يُفتح بالنقر فقط ولا يصله `Tab` ولا يفتحه `Enter` | **عالية** |
| 30 | `html-lang-content-mismatch` | `server/ui/index.html:2` | الصفحة تعلن `lang="ar"` ونصّها الظاهر لاتيني | **متوسطة** |
| 31 | `missing-main` | `server/ui/index.html:9` | الصفحة بلا `main` ولا landmark للمحتوى | **عالية** |
| 32 | `live-region-missing` | `server/ui/index.html:38` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 33 | `live-region-missing` | `server/ui/index.html:53` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 34 | `live-region-missing` | `server/ui/index.html:66` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 35 | `no-focus-style` | `server/ui/style.css:1` | لا قاعدة `:focus` فالعلامة على التركيز هي افتراضية المتصفح فقط | **منخفضة** |
| 36 | `contrast-below-aa` | `server/ui/tickets.css:403` | النص `var(--warn)` على `#fdf0d5` = **4.45:1** والحد 4.5:1 | **متوسطة** |
| 37 | `contrast-below-aa` | `server/ui/tickets.css:505` | النص `var(--text-muted)` على `#fde4e2` = **3.92:1** والحد 4.5:1 | **متوسطة** |
| 38 | `contrast-below-aa` | `server/ui/tickets.css:572` | النص `var(--text-muted)` على `#f4f6f9` = **4.38:1** والحد 4.5:1 | **متوسطة** |
| 39 | `undefined-css-variable` | `server/ui/tickets.css:904` | القاعدة تستعمل متغيّراً لا يعرّفه الملف فيسقط التصريح | **منخفضة** |
| 40 | `undefined-css-variable` | `server/ui/tickets.css:916` | القاعدة تستعمل متغيّراً لا يعرّفه الملف فيسقط التصريح | **منخفضة** |
| 41 | `undefined-css-variable` | `server/ui/tickets.css:973` | القاعدة تستعمل متغيّراً لا يعرّفه الملف فيسقط التصريح | **منخفضة** |
| 42 | `contrast-below-aa` | `server/ui/tickets.css:1150` | النص `var(--warn)` على `#fdf0d5` = **4.45:1** والحد 4.5:1 | **متوسطة** |
| 43 | `contrast-below-aa` | `server/ui/tickets.css:1291` | النص `var(--text-muted)` على `#d6f2ee` = **4.02:1** والحد 4.5:1 | **متوسطة** |
| 44 | `live-region-missing` | `server/ui/tickets.html:56` | منطقة يكتب فيها الشيفرة بلا `role="status"` ولا `aria-live` | **متوسطة** |
| 45 | `error-box-not-live` | `server/ui/tickets.html:125` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 46 | `error-box-not-live` | `server/ui/tickets.html:157` | صندوق الخطأ بلا `role="alert"` فيظهر صامتاً | **متوسطة** |
| 47 | `click-only-element` | `server/ui/tickets.js:401` | العنصر يُفتح بالنقر فقط ولا يصله `Tab` ولا يفتحه `Enter` | **عالية** |

---

## ⭐ ٢. ⭐ ما الجديد في التمريرة الثانية

| # | الملاحظة | لماذا هي جديدة | الشدة |
|:-:|---|---|:-:|
| ١ | `server/ui/index.html:9` — `missing-main` | الموجة الأولى فحصت اللغة والاتجاه فقط — ⭐ ولم تسأل عن `main` | **عالية** |
| ٢ | `server/ui/tickets.css:904` و `:916` و `:973` · `server/ui/crm.css:931` — `undefined-css-variable` | المتغيّر `--muted` **غير معرّف في هذه الملفات** ⇒ ⭐ المتصفّح **يُسقط التصريح** ⇒ النصّ يأخذ لون أبيه | **منخفضة** |
| ٣ | `server/ui/inbox.html:55` · `crm.html:55` · `tickets.html:56` — `live-region-missing` | `#login-notice` يكتب فيه الشيفرة (وهي مُعلَنة) ⇒ بلا `role="status"` | **متوسطة** |
| ٤ | `server/ui/index.html:38` و `:53` و `:66` — `live-region-missing` | نفس المبدأ في `#out-session` و `#out-journey` و `#out-evidence` | **متوسطة** |
| ٥ | `server/ui/inbox.css:331` و `:341` · `crm.css:331` و `:341` · `tickets.css:1291` — `contrast-below-aa` | نصّ القائمة المختارة على خلفية `--accent-soft` = **4.02:1** — ⭐ الموجة الأولى لم تحسب هذه الأزواج | **متوسطة** |
| ٦ | `server/ui/inbox.css:588` · `crm.css:475` · `tickets.css:505` — `contrast-below-aa` | نصّ صندوق الخطأ على `--danger-soft` = **3.92:1** — ⭐ أغمق زوج في الواجهة | **متوسطة** |
| ٧ | `dashboard/worker.js:105` — `table-missing-caption` و `th-missing-scope` | جدول اللوحة بلا عنوان وخلية الرأس بلا `scope` | **متوسطة** |
| ٨ | `server/ui/style.css:1` — `no-focus-style` | الموجة الأولى نبّهت على لوحة المشروع فقط — ⭐ وهذه صفحة الفتح reto | **منخفضة** |

---

## ⭐ ٣. ⭐ ما كان في الموجة الأولى وما زال

| # | ملاحظة الموجة الأولى | حالة اليوم | الدليل |
|:-:|---|---|---|
| ١ | القوائم تفتح بالنقر فقط | ⭐ **ما زالت مفتوحة** | ⭐ `server/ui/inbox.js:666` · `server/ui/crm.js:326` · `server/ui/tickets.js:401` — ⭐ الأداة الأولى تبلّغ عنها في نفس السطور |
| ٢ | نَمط الفاتح في لوحة المشروع يفشل AA | ⭐ **مؤكَّد بالقياس** | ⭐ `dashboard/worker.js:277` (4.25:1) · `:294` (3.38:1) · `:324` (3.38:1) · `:328` (3.28:1) · `:344` (3.11:1) · `:346` (4.03:1) · `:364` (3.59:1) |
| ٣ | نصّ التذييل 4.38:1 | ⭐ **مؤكَّد بالقياس** | ⭐ `server/ui/inbox.css:655` · `server/ui/crm.css:604` · `server/ui/tickets.css:572` |
| ٤ | شارة «قيد الانتظار» 4.45:1 | ⭐ **مؤكَّد بالقياس** | ⭐ `server/ui/inbox.css:373` · `server/ui/crm.css:373` · `server/ui/tickets.css:403` · `server/ui/tickets.css:1150` |
| ٥ | صناديق الخطأ بلا `role="alert"` | ⭐ **مؤكَّد بالقياس** | ⭐ `server/ui/inbox.html:102` و `:152` · `crm.html:90` و `:123` · `tickets.html:125` و `:157` |
| ٦ | لوحة المشروع بلا قاعدة `:focus` | ⭐ **مؤكَّد** | ⭐ `dashboard/worker.js:255` |
| ٧ | `index.html` يعلن `lang="ar"` ونصّه إنجليزي | ⭐ **مؤكَّد** | ⭐ `server/ui/index.html:2` |
| ٨ | `inline()` لا يعالج الصور | ⭐ **ما زالت خارج نطاق الأداة** | ⭐ عيب في عارض Markdown — ⭐ لا علاقة له بقاعدة وصولية — ⭐ لم تغيّره هذه التمريرة |
| ٩ | `toast` و `#live` و `.mark` في لوحة المشروع | ⭐ **لم تغطّها الأداة** | ⭐ الـ`toast` يُبنى من الشيفرة بلا `id` ⇒ ⭐ فلن تصله القاعدة التي تربط الصفحة بالشيفرة — ⭐ والـ`#live` لا يكتب فيه الشيفرة أصلاً |

---

## ⭐ ٤. ⭐ الأزواج التي لم تحسبها الأداة (٢٦)

> ⭐ **القاعدة**: ⭐ إذا لم تعرف الأداة الخلفية التي خلف النصّ ⇒ ⭐ **لا تخمّن** ⇒ ⭐ تكتب الزوج هنا مع السبب.

| # | المكان | القاعدة | سبب عدم الحساب |
|:-:|---|---|---|
| 1 | `dashboard/worker.js:287` | `.mark { color: #fff }` | خلفية القاعدة متدرّج أو صورة فلا تُقرأ |
| 2 | `dashboard/worker.js:296` | `.nav a { color: var(--fg2) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 3 | `dashboard/worker.js:338` | `.hero p { color: var(--fg2) }` | لا قاعدة تعطي العناصر المطابقة خلفية فالخلفية خلف النص غير معروفة |
| 4 | `dashboard/worker.js:345` | `.badge.warn { color: var(--warn) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 5 | `dashboard/worker.js:365` | `.copybtn { color: #fff }` | خلفية القاعدة متدرّج أو صورة فلا تُقرأ |
| 6 | `server/ui/crm.css:77` | `button, input, select, textarea { color: inherit }` | اللون `inherit` فيعتمد على تتابع القواعد |
| 7 | `server/ui/crm.css:448` | `.message .who-line { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 8 | `server/ui/crm.css:668` | `.refresh-note { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 9 | `server/ui/crm.css:746` | `.customers .meta { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 10 | `server/ui/crm.css:842` | `.conversation-list .meta { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 11 | `server/ui/crm.css:850` | `.conversation-list .preview { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 12 | `server/ui/crm.css:925` | `li.ticket-item .meta { color: var(--muted) }` | المتغيّر `--muted` غير معرّف في هذا الملف |
| 13 | `server/ui/inbox.css:77` | `button, input, select, textarea { color: inherit }` | اللون `inherit` فيعتمد على تتابع القواعد |
| 14 | `server/ui/inbox.css:448` | `.message .who-line { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 15 | `server/ui/tickets.css:77` | `button, input, select, textarea { color: inherit }` | اللون `inherit` فيعتمد على تتابع القواعد |
| 16 | `server/ui/tickets.css:361` | `.conversation .preview { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 17 | `server/ui/tickets.css:371` | `.conversation .meta { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 18 | `server/ui/tickets.css:478` | `.message .who-line { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 19 | `server/ui/tickets.css:636` | `.refresh-note { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 20 | `server/ui/tickets.css:714` | `.customers .meta { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 21 | `server/ui/tickets.css:810` | `.conversation-list .meta { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 22 | `server/ui/tickets.css:818` | `.conversation-list .preview { color: var(--text-muted) }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 23 | `server/ui/tickets.css:898` | `li.ticket .meta { color: var(--muted) }` | المتغيّر `--muted` غير معرّف في هذا الملف |
| 24 | `server/ui/tickets.css:908` | `.priority-badge { color: var(--muted) }` | المتغيّر `--muted` غير معرّف في هذا الملف |
| 25 | `server/ui/tickets.css:919` | `.priority-badge[data-priority="high"] { color: #a06a12 }` | القاعدة لا تطابق أي عنصر في الصفحة فالخلفية خلف النص غير معروفة |
| 26 | `server/ui/tickets.css:967` | `li.activity .meta { color: var(--muted) }` | المتغيّر `--muted` غير معرّف في هذا الملف |

---

## ⭐ ٥. ⭐ ترتيب الإصلاح بأثر المستخدم

> ⭐ **الترتيب هنا بأثر المستخدم على الموظف** — ⭐ **لا بالشدة التقنية** — ⭐ لأن شدة الأداة تقنية والأثر على الموظف هو المعيار.

### ⭐ ١ — ⭐ الموظف لا يستطيع فتح القائمة أصلاً (أثر: يوقف العمل)

- ⭐ **الموضوع**: ⭐ `server/ui/inbox.js:666` · `server/ui/crm.js:326` · `server/ui/tickets.js:401` — ⭐ القاعدة `click-only-element`.
- ⭐ **الأثر**: ⭐ الموظف الذي يتصفّح بالكيبورد أو بالقارئ الشاشة **لا يستطيع فتح أي محادثة ولا عميل ولا تذكرة** — ⭐ وهي الوظيفة الأساسية للتطبيق.
- ⭐ **الإصلاح**: ⭐ اجعل `<li>` قابلاً للتركيز (`tabindex="0"` + `role="option"`) ⭐ وأضف معالج `keydown` لـ`Enter` و`Space` — ⭐ أو بدّل العنصر بـ`<button>` داخل `<li>` وهو الأنظف دلالياً.

### ⭐ ٢ — ⭐ الخطأ يمرّ صامتاً (أثر: الموظف يظنّ أن العمل تم)

- ⭐ **الموضوع**: ⭐ `server/ui/inbox.html:102` و `:152` · `crm.html:90` و `:123` · `tickets.html:125` و `:157` — ⭐ القاعدة `error-box-not-live`.
- ⭐ **الأثر**: ⭐ الطلب يفشل ⭐ والموظف **لا يسمع ولا يرى** الفشل ⇒ ⭐ يكرّر العمل على بيانات قد تكون محفوظة فعلاً.
- ⭐ **الإصلاح**: ⭐ أضف `role="alert"` ⭐ للستّة صناديق.

### ⭐ ٣ — ⭐ الإشعار يكتب ولا يُعلَن (أثر: نفس أثر العلبة السابقة)

- ⭐ **الموضوع**: ⭐ `server/ui/inbox.html:55` · `crm.html:55` · `tickets.html:56` (وهي `#login-notice`) ⭐ و `server/ui/index.html:38` و `:53` و `:66`.
- ⭐ **الأثر**: ⭐ نفس المشكلة ⭐ لكن في رسالة الدخول وفي مخرجات صفحة الفتح.
- ⭐ **الإصلاح**: ⭐ `role="status" aria-live="polite"` ⭐ على الستّة مواضع.

### ⭐ ٤ — ⭐ نصّ الخطأ باهت على خلفية الخطأ (أثر: يُخطئ الموظف في قراءة الخطأ)

- ⭐ **الموضوع**: ⭐ `server/ui/inbox.css:588` · `crm.css:475` · `tickets.css:505` — ⭐ `--text-muted` على `--danger-soft` = **3.92:1**.
- ⭐ **الأثر**: ⭐ أغمق زوج في الواجهة — ⭐ وهو بالضبط **نصّ الخطأ** ⭐ ⇒ يقرأه الموظف بصعوبة.
- ⭐ **الإصلاح**: ⭐ غمّق `--text-muted` ⭐ في ملفات `:root` الثلاثة ⇒ الإصلاح الواحد يرفع هذا الزوج وزوج التذييل معاً.

### ⭐ ٥ — ⭐ نصّ الصفوف باهت (أثر: قراءة بطيئة للقوائم)

- ⭐ **الموضوع**: ⭐ `server/ui/inbox.css:331` و `:341` · `crm.css:331` و `:341` · `tickets.css:1291` — ⭐ **4.02:1** على `--accent-soft`.
- ⭐ **الأثر**: ⭐ النصّ الثاني والثالث في الصف المختار ⭐ (المعاينة والتاريخ) ⭐ هما أول ما يقرؤه الموظف.
- ⭐ **الإصلاح**: ⭐ نفس الإصلاح — ⭐ `--text-muted` أغمق ⭐ أو `--accent-soft` أفتح.

### ⭐ ٦ — ⭐ شارة الحالة وتذييل الصفحة (أثر: هامشي لكنه ظاهر)

- ⭐ **الموضوع**: ⭐ شارة «قيد الانتظار» (**4.45:1**) في `inbox.css:373` · `crm.css:373` · `tickets.css:403` · `tickets.css:1150` — ⭐ وتذييل الصفحة (**4.38:1**) في `inbox.css:655` · `crm.css:604` · `tickets.css:572`.
- ⭐ **الإصلاح**: ⭐ `--warn` أغمق ⭐ و `--text-muted` أغمق — ⭐ كلٌّ منهما سطر واحد في `:root`.

### ⭐ ٧ — ⭐ القارئ الشاشة يفقد بنية اللوحة (أثر: التنقّل بالمُعلمات)

- ⭐ **الموضوع**: ⭐ `dashboard/worker.js:105` — ⭐ `table-missing-caption` و `th-missing-scope`.
- ⭐ **الأثر**: ⭐ كل جدول في لوحة المشروع يُعلَن «table» ⭐ بلا عنوان ⭐ وبلا عمود ولا سطر.
- ⭐ **الإصلاح**: ⭐ `scope="col"` على خلايا الرأس ⭐ و `aria-label` على الجدول.

### ⭐ ٨ — ⭐ نَمط الفاتح في لوحة المشروع (أثر: الموظف على جهاز فاتح)

- ⭐ **الموضوع**: ⭐ `dashboard/worker.js:277` · `:294` · `:324` · `:328` · `:344` · `:346` · `:364`.
- ⭐ **الأثر**: ⭐ النمط الداكن سليم ⭐ والفاتح يقرأ روابط اللوحة وشارة الحالة بنصّ باهت.
- ⭐ **الإصلاح**: ⭐ غمّق متغيّرات النمط الفاتح فقط ⭐ (`:262-267`).

### ⭐ ٩ — ⭐ الصفحة بلا `main` (أثر: التنقّل بالمُعلمات)

- ⭐ **الموضوع**: ⭐ `server/ui/index.html:9` — ⭐ القاعدة `missing-main`.
- ⭐ **الأثر**: ⭐ صفحة الفتح المحلي ⭐ بلا `main` ⇒ ⭐ لا يمكن القفز إلى المحتوى بالكيبورد.
- ⭐ **ملاحظة**: ⭐ صفحة داخلية ⭐ ⇒ أثرها أقل من باقي الصفحات.

### ⭐ ١٠ — ⭐ المتغيّرات غير المعرّفة (أثر: لون خطأ في الواجهة)

- ⭐ **الموضوع**: ⭐ `server/ui/tickets.css:904` و `:916` و `:973` · `server/ui/crm.css:931` — ⭐ `--muted`.
- ⭐ **الأثر**: ⭐ المتصفّح يُسقط التصريح ⇒ ⭐ النصوص الخافتة تظهر بلون النصّ العادي ⭐ لا بلون الخافت.
- ⭐ **الإصلاح**: ⭐ `--muted` ⭐ بدل `--text-muted` ⭐ في الأربعة مواضع.

### ⭐ ١١ — ⭐ علامة التركيز و لغة الصفحة (أثر: أدنى)

- ⭐ **الموضوع**: ⭐ `server/ui/style.css:1` و `dashboard/worker.js:255` — ⭐ `no-focus-style` — ⭐ و `server/ui/index.html:2` — ⭐ `html-lang-content-mismatch`.
- ⭐ **الأثر**: ⭐ علامة التركيز هي افتراضية المتصفح ⭐ و `index.html` لاتيني ⭐⇒ يُنطق عربيةً خطأ.
- ⭐ **ملاحظة**: ⭐ `index.html` صفحة داخلية ⭐ ⇒ إمّا تُترجم ⭐ وإمّا `lang="en"`.

---

## ⭐ ٦. حدود التمريرة (بصراحة)

1. ⭐ **الترتيب الفعلي للتركيز لم يُقَس** — ⭐ الفحص على الشيفرة ⭐ ⇒ **مفتاح `Tab` الحقيقي يحتاج متصفّحاً**.
2. ⭐ **الألوان المحسوبة هي ألوان الشيفرة** — ⭐ لا يوجد في الواجهة ألوان من صورة أو من JS ⇒ **الحدود موثوقة**.
3. ⭐ **الخلفية خلف النصّ تُحلّ من شجرة الصفحة** — ⭐ وهي الشجرة التي في `HTML` ⭐ مضافاً إليها **العناصر التي يبنيها الشيفرة** — ⭐ وقد لا يكتمل التحليل في القوائم الطويلة.
4. ⭐ **٢٦ زوجاً لم يُحسب** — ⭐ سبب كل واحد مكتوب في §٤.
5. ⭐ **الأداة لا تفحص لوحة المفاتيح في المتصفّح** — ⭐ والملاحظة ٣ في §٥ مبنية على قراءة الشيفرة ⭐ ومؤكَّدة بالأداة الأولى.
6. ⭐ **لم يُشغَّل `axe` ولا `Lighthouse`** — ⭐ ⇒ لم يُفحص تعارض `aria-*` ولا حجم منطقة الاسم ولا ترتيب القراءة بعين القارئ.
7. ⭐ **الزخرفة بلا `aria-hidden` ليست قاعدة في الأداة** — ⭐ فملاحظة الموجة الأولى عن `.mark` في لوحة المشروع ما زالت **يدوية** — ⭐ وقاعدة الأداة تغطّي العكس فقط (عنصر مخفي يأخذ التركيز).

---

## ⭐ ٧. ⭐ الأوامر (كما شُغِّلت)

```bash
# ⭐ الأداة الأولى على الشيفرة الحالية (٣ ملاحظات عالية · الخروج ١)
cd /workspace/wasl-ai
node --experimental-strip-types tools/wasl-a11y-audit.ts server/ui dashboard

# ⭐ الأداة الجديدة على الشيفرة الحالية (٤٧ ملاحظة · الخروج ١)
node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root /workspace/wasl-ai server/ui dashboard

# ⭐ نفس الأداة على نسخة الشجرة (بدون لمس الشجرة الأصلية)
cd /workspace/wave3/b4-a11y-pass2
node --experimental-strip-types tools/wasl-a11y-audit-v2.ts --root repo-copy repo-copy/server/ui repo-copy/dashboard

# ⭐ الحارس (اختبار الأداة الجديدة) — بلا قاعدة بيانات وبلا شبكة
cd /workspace/wave3/b4-a11y-pass2/repo-copy
node --experimental-strip-types --test tests/tools/a11y-audit-v2.test.ts
```

> ⭐ **رمز الخروج**: ⭐ `1` إذا كانت هناك ملاحظة ⭐ `0` إذا كان النطاق نظيفاً ⭐ `2` إذا كان المسار غير قابل للقراءة.
