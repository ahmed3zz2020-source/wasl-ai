# الموجة السادسة · w6-3 · مقترح لغة رسالة الخطأ

⭐ **هذا المستند يجيب عن سؤال واحد**: هل تبقى رسالة الخطأ بالإنجليزية أم تصير بالعربية.
⭐ **الجواب القصير**: ٣١ موقعاً من ٩٢ موقع خطأ يصل نصّه إلى المستخدم، و٢٥ نصّاً إنجليزياً فريداً يقترح لها هذا المستند نصّاً عربياً.
⭐ **القاعدة الافتراضي**: المقترح **لا يغيّر المنتج** — النصّ المُطبَّق يبقى إنجليزياً ما لم يوقّع المالك.

---

## 1) ما الذي يقيسه هذا المستند

- الملف المقروء: `server/api/server.ts` (بصمته `003729b369112c5a63b7746877d19e828505617d313384eb0cfb20237c9957a6`).
- البصمة هذه هي نفسها بصمة `docs/wave5/error-envelope/error-envelope.json` ⇒ **الملفان يقرآن الملف نفسه بحالة واحدة**.
- كل موقع خطأ في الملف هو واحد من اثنين: جواب يحمل `ok: false` (يصل إلى المتصفّح)، أو نصّ يبقى داخل العملية (سجلّ أو رمز المحرك).
- الأداة `tools/error-language-audit.ts` هي التي تقيس وتستخرج وتصنّف، وهي التي تولّد هذا المستند وجدول الآلة.

## 2) كيف قُرِب كل رقم

كل رقم في هذا المستند مُخرَج من أداة ومكتوب بجانبه الأمر الذي أنتجه.

| الرقم | القيمة | الأمر الذي أنتجه |
| --- | --- | --- |
| مواقع الخطأ | ٩٢ | `node --experimental-strip-types tools/error-language-audit.ts --repo /workspace/wasl-ai --json` |
| مواضع الجواب (تصل إلى المتصفّح) | ٨٠ | الأمر نفسه (الحقل `reach`) |
| مواضع الداخل (سجلّ أو رمز المحرك) | ١٢ | الأمر نفسه (الحقل `reach`) |
| `user_facing` | ٦٢ | الأمر نفسه (الحقل `counts`) |
| `internal_only` | ١٢ | الأمر نفسه (الحقل `counts`) |
| `technical` | ١٨ | الأمر نفسه (الحقل `counts`) |
| `unclassified` | ٠ | الأمر نفسه (الحقل `counts`) |
| نصّ عربي اليوم | ٣١ | الأمر نفسه (الحقل `is_arabic`) |
| نصّ إنجليزي اليوم | ٣٧ | الأمر نفسه (الحقل `is_arabic`) |
| لغة غير قابلة للتحديد | ٢٤ | الأمر نفسه (الحقل `is_arabic`) |
| مقترح عربي (`translate`) | ٣١ | الأمر نفسه (الحقل `action`) |
| بلا تغيير (`keep`) | ٣١ | الأمر نفسه (الحقل `action`) |
| بلا مقترح (`exclude`) | ٣٠ | الأمر نفسه (الحقل `action`) |
| نصّ إنجليزي فريد يُقترح له عربي | ٢٥ | جدول §٥ (تجميع `current` لكل مواقع `translate`) |

## 3) التصنيفات الثلاثة وقواعدها

التصنيف يُشتقّ من شكل النصّ من أين يذهب، بالترتيب:

- `internal_only` — النصّ **لا يصل إلى المتصفّح** أبداً: نصّ سجلّ، أو رمز المحرك (SQLSTATE) الذي يقرأه `errorCodeOf` ويبقى داخل العملية.
- `technical` — النصّ يصل إلى المتصفّح **وليس جملة**: رمز معلَن (`invalid_request` وأخواتها)، أو مُعرّف من الطلب يُعاد كما هو (`ref` · `path` · `customerId` · `conversationRef`).
- `user_facing` — النصّ يصل إلى المتصفّح **وهو جملة** يقرؤها إنسان.

قاعدة إضافية: الرمز المعلَن **لا يُترجَم أبداً** — ترجمته تكسر عقد الرمز (R2) وتكسر ما يعتمد عليه العميل.

## 4) الأرقام كما خرجت من الأداة

- ٨٠ موقع جواب = عدد `ok: false` في الملف بالضبط (تحقّق: `grep -c "ok: *false" server/api/server.ts` ⇒ ٨٠).
- ١٢ موقع داخل العملية = ٥ نصوص سجلّ (`pool_error` · `http_request` ×٢ · `login_platform_saturated` · `login_failed`) + ٧ قراءات لرمز المحرك (`errorCodeOf`).
- من الـ٨٠ موقع جواب: ٦٢ `user_facing` و١٨ `technical`.
- من الـ٦٢ `user_facing`: ٣١ نصّه عربي اليوم (٣٠ منها من `decision.reason`/`assign.reason`/`base.reason` في `src/core/authorization.ts` + نصّ التصدير) و٣١ نصّه إنجليزي.
- **الرقمان ٨٥ (الموجة الخامسة) و٩٢ (هنا) ليسا نفس الشيء**: رقم الموجة الخامسة عدّsites لكل مسار (المعالج المشترك يُعدّ مرتين)، وهنا عدّ sites فعلية في الملف (كل سطر مرّة واحدة).

## 5) النصوص الإنجليزية التي تصل إلى المستخدم (٢٥ نصّاً فريداً)

| # | النصّ الإنجليزي اليوم | عدد المواقع | النصّ العربي المقترح |
| --- | --- | --- | --- |
| 1 | tenant_id, user_id and passcode are required | 1 | معرّف الشركة ومعرّف الموظف وكلمة السر مطلوبة |
| 2 | the login service is saturated, retry in a moment | 1 | خدمة الدخول مشغولة — أعد المحاولة بعد لحظات |
| 3 | too many failed login attempts | 1 | محاولات الدخول الفاشلة كثيرة — انتظر قليلاً |
| 4 | request_id is required | 3 | معرّف الطلب مطلوب |
| 5 | display_name is required | 1 | اسم العميل مطلوب |
| 6 | body is required | 2 | نصّ الرسالة مطلوب |
| 7 | to is required | 1 | الحالة الهدف مطلوبة |
| 8 | actor_id is required | 1 | معرّف الموظف مطلوب |
| 9 | the subject is required | 1 | عنوان التذكرة مطلوب |
| 10 | customer_id is required | 1 | معرّف العميل مطلوب |
| 11 | the state is not declared | 2 | الحالة غير معلنة |
| 12 | the priority is not declared | 2 | الأولوية غير معلنة |
| 13 | the conversation belongs to another customer | 1 | المحادثة تخصّ عميلاً آخر |
| 14 | the assignee is not an active member of this company | 1 | المُكلَّف ليس موظفاً نشطاً في هذه الشركة |
| 15 | the version is required | 2 | رقم النسخة مطلوب |
| 16 | the ticket changed in the meantime | 1 | التذكرة تغيّرت في هذه الأثناء |
| 17 | the assignee is not in this company | 1 | المُكلَّف ليس في هذه الشركة |
| 18 | the subject is not valid | 1 | عنوان التذكرة غير صالح |
| 19 | error.message | 1 | الحالة غير معلنة: ${to} |
| 20 | the name is not valid | 1 | الاسم غير صالح |
| 21 | the email is not valid | 1 | البريد الإلكتروني غير صالح |
| 22 | the phone is not valid | 1 | رقم الهاتف غير صالح |
| 23 | no field to change | 1 | لا يوجد حقل واحد لتغييره |
| 24 | the customer was changed by another employee | 1 | العميل عُدّل من موظف آخر |
| 25 | the state is not known | 1 | الحالة غير معروفة |

- النصّ رقم ١٩ (`error.message`) لا يعيش في `server/api/server.ts` — هو تعبير، ونصوصّه في `server/tickets/states.ts` و`server/tickets/policy.ts`.
- كل ما عدا ذلك حرفٌ حرّ داخل `server/api/server.ts` ⇒ أداة التطبيق تستطيع استبداله بالبايت.

## 6) الجدول الكامل للمواقع (٩٢)

- العمود «الموقع» هو `file:line` — سطر النصّ نفسه.
- العمود «عربي الآن» يجيب عن سؤال هل نصّ الموقع عربي اليوم.

| # | الموقع | المسار | التصنيف | الرسالة الحالية | عربي الآن | النصّ العربي المقترح | سبب التصنيف | الإجراء |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | server/api/server.ts:335 | — | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 2 | server/api/server.ts:417 | — | internal_only | pool_error | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 3 | server/api/server.ts:661 | — | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 4 | server/api/server.ts:668 | — | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 5 | server/api/server.ts:683 | — | internal_only | http_request | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 6 | server/api/server.ts:684 | — | internal_only | http_request | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 7 | server/api/server.ts:751 | — | technical | path | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 8 | server/api/server.ts:937 | — | technical | path | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 9 | server/api/server.ts:1037 | POST /api/session | user_facing | tenant_id, user_id and passcode are required | لا | معرّف الشركة ومعرّف الموظف وكلمة السر مطلوبة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 10 | server/api/server.ts:1066 | POST /api/session | internal_only | login_platform_saturated | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 11 | server/api/server.ts:1074 | POST /api/session | user_facing | the login service is saturated, retry in a moment | لا | خدمة الدخول مشغولة — أعد المحاولة بعد لحظات | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 12 | server/api/server.ts:1115 | POST /api/session | internal_only | login_failed | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 13 | server/api/server.ts:1132 | POST /api/session | user_facing | too many failed login attempts | لا | محاولات الدخول الفاشلة كثيرة — انتظر قليلاً | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 14 | server/api/server.ts:1156 | POST /api/privacy/deletion/status | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 15 | server/api/server.ts:1196 | POST /api/privacy/deletion/execute | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 16 | server/api/server.ts:1227 | GET /api/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 17 | server/api/server.ts:1291 | GET /api/conversations/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 18 | server/api/server.ts:1298 | GET /api/conversations/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 19 | server/api/server.ts:1308 | GET /api/conversations/{ref}/messages | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 20 | server/api/server.ts:1317 | GET /api/conversations/{ref}/messages | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 21 | server/api/server.ts:1336 | GET /api/conversations/{ref}/changes | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 22 | server/api/server.ts:1344 | GET /api/conversations/{ref}/changes | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 23 | server/api/server.ts:1363 | GET /api/audit | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 24 | server/api/server.ts:1378 | GET /api/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 25 | server/api/server.ts:1417 | POST /api/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 26 | server/api/server.ts:1422 | POST /api/customers | user_facing | display_name is required | لا | اسم العميل مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 27 | server/api/server.ts:1443 | POST /api/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 28 | server/api/server.ts:1498 | POST /api/conversations | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 29 | server/api/server.ts:1500 | POST /api/conversations | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 30 | server/api/server.ts:1512 | POST /api/conversations/{ref}/messages | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 31 | server/api/server.ts:1517 | POST /api/conversations/{ref}/messages | user_facing | body is required | لا | نصّ الرسالة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 32 | server/api/server.ts:1613 | POST /api/conversations/{ref}/messages | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 33 | server/api/server.ts:1623 | POST /api/conversations/{ref}/messages | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 34 | server/api/server.ts:1635 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 35 | server/api/server.ts:1640 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | user_facing | to is required | لا | الحالة الهدف مطلوبة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 36 | server/api/server.ts:1704 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 37 | server/api/server.ts:1713 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 38 | server/api/server.ts:1725 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 39 | server/api/server.ts:1730 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | user_facing | actor_id is required | لا | معرّف الموظف مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 40 | server/api/server.ts:1779 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 41 | server/api/server.ts:1786 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 42 | server/api/server.ts:1861 | GET /api/tickets | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 43 | server/api/server.ts:1952 | GET /api/tickets/export | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 44 | server/api/server.ts:1989 | GET /api/tickets/export | user_facing | التصدير محدود بـ ${EXPORT_LIMIT} تذكرة — ضيّق البحث أو الفلتر. | نعم | التصدير محدود بـ ${EXPORT_LIMIT} تذكرة — ضيّق البحث أو الفلتر. | النصّ عربي بالفعل — لا تغيير | keep |
| 45 | server/api/server.ts:2023 | GET /api/tickets/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 46 | server/api/server.ts:2034 | GET /api/tickets/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 47 | server/api/server.ts:2077 | POST /api/tickets | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 48 | server/api/server.ts:2098 | POST /api/tickets | user_facing | assign.reason | نعم | assign.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 49 | server/api/server.ts:2105 | POST /api/tickets | user_facing | the subject is required | لا | عنوان التذكرة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 50 | server/api/server.ts:2112 | POST /api/tickets | user_facing | customer_id is required | لا | معرّف العميل مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 51 | server/api/server.ts:2119 | POST /api/tickets | user_facing | the state is not declared | لا | الحالة غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 52 | server/api/server.ts:2126 | POST /api/tickets | user_facing | the priority is not declared | لا | الأولوية غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 53 | server/api/server.ts:2241 | POST /api/tickets | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 54 | server/api/server.ts:2247 | POST /api/tickets | technical | conversationRef | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 55 | server/api/server.ts:2257 | POST /api/tickets | user_facing | the conversation belongs to another customer | لا | المحادثة تخصّ عميلاً آخر | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 56 | server/api/server.ts:2271 | POST /api/tickets | user_facing | the assignee is not an active member of this company | لا | المُكلَّف ليس موظفاً نشطاً في هذه الشركة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 57 | server/api/server.ts:2305 | PATCH /api/tickets/{ref} | user_facing | base.reason | نعم | base.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 58 | server/api/server.ts:2312 | PATCH /api/tickets/{ref} | user_facing | the version is required | لا | رقم النسخة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 59 | server/api/server.ts:2333 | PATCH /api/tickets/{ref} | user_facing | assign.reason | نعم | assign.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 60 | server/api/server.ts:2343 | PATCH /api/tickets/{ref} | user_facing | the state is not declared | لا | الحالة غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 61 | server/api/server.ts:2350 | PATCH /api/tickets/{ref} | user_facing | the priority is not declared | لا | الأولوية غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 62 | server/api/server.ts:2435 | PATCH /api/tickets/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 63 | server/api/server.ts:2442 | PATCH /api/tickets/{ref} | user_facing | the ticket changed in the meantime | لا | التذكرة تغيّرت في هذه الأثناء | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 64 | server/api/server.ts:2458 | PATCH /api/tickets/{ref} | user_facing | the assignee is not in this company | لا | المُكلَّف ليس في هذه الشركة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 65 | server/api/server.ts:2466 | PATCH /api/tickets/{ref} | user_facing | the subject is not valid | لا | عنوان التذكرة غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 66 | server/api/server.ts:2482 | PATCH /api/tickets/{ref} | user_facing | error.message | لا | الحالة غير معلنة: ${to} | نصّ إنجليزي يصل إلى المستخدم — النصّ يعيش في server/tickets/states.ts (يحتاج موافقة على ملف آخر) | translate |
| 67 | server/api/server.ts:2543 | GET /api/crm/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 68 | server/api/server.ts:2601 | GET /api/crm/customers/{customerId} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 69 | server/api/server.ts:2627 | GET /api/crm/customers/{customerId} | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 70 | server/api/server.ts:2677 | PATCH /api/crm/customers/{customerId} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 71 | server/api/server.ts:2684 | PATCH /api/crm/customers/{customerId} | user_facing | the version is required | لا | رقم النسخة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 72 | server/api/server.ts:2696 | PATCH /api/crm/customers/{customerId} | user_facing | the name is not valid | لا | الاسم غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 73 | server/api/server.ts:2707 | PATCH /api/crm/customers/{customerId} | user_facing | the email is not valid | لا | البريد الإلكتروني غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 74 | server/api/server.ts:2718 | PATCH /api/crm/customers/{customerId} | user_facing | the phone is not valid | لا | رقم الهاتف غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 75 | server/api/server.ts:2727 | PATCH /api/crm/customers/{customerId} | user_facing | no field to change | لا | لا يوجد حقل واحد لتغييره | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 76 | server/api/server.ts:2746 | PATCH /api/crm/customers/{customerId} | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 77 | server/api/server.ts:2762 | PATCH /api/crm/customers/{customerId} | user_facing | the customer was changed by another employee | لا | العميل عُدّل من موظف آخر | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 78 | server/api/server.ts:2807 | GET /api/inbox/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 79 | server/api/server.ts:2813 | GET /api/inbox/conversations | user_facing | the state is not known | لا | الحالة غير معروفة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 80 | server/api/server.ts:2867 | GET /api/inbox/conversations/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 81 | server/api/server.ts:2886 | GET /api/inbox/conversations/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 82 | server/api/server.ts:2950 | POST /api/inbox/conversations/{ref}/replies | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 83 | server/api/server.ts:2957 | POST /api/inbox/conversations/{ref}/replies | user_facing | body is required | لا | نصّ الرسالة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 84 | server/api/server.ts:3022 | POST /api/inbox/conversations/{ref}/replies | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 85 | server/api/server.ts:3029 | POST /api/inbox/conversations/{ref}/replies | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 86 | server/api/server.ts:3041 | GET /api/inbox/agents | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 87 | server/api/server.ts:3053 | GET /api/retention | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 88 | server/api/server.ts:3065 | POST /api/retention | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 89 | server/api/server.ts:3083 | POST /api/privacy/export | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 90 | server/api/server.ts:3094 | POST /api/privacy/deletion/preview | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 91 | server/api/server.ts:3109 | — | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 92 | server/api/server.ts:3114 | — | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |

## 7) قاعدة الافتراضي وآلية التطبيق

- **الافتراضي**: لا شيء يتغيّر. الأداة بلا `--apply` تعرض ما سيتغيّر فقط، ولا تكتب أي ملف.
- مع `--apply` تكتب الأداة النصّ العربي في `server/api/server.ts` وحده، ولا تكتب أي ملف آخر.
- ⛔ **بلا توقيع المالك ترفض الأداة الكتابة** وتخرج ١ (المفتاح `--signature`).
- ⛔ **إذا اختلفت بصمة الملف عن البصمة المثبَّتة في الجدول ترفض الأدوة الكتابة** وتخرج ١ (الملف تغيّر ⇒ الجدول لم يعد يصفّه).
- ⛔ **لم يوقّع أحد ⇒ لم يُكتب أي حرف** — هذا هو المعنى كله.

الأوامر (بعد التوقيع فقط):

```
node --experimental-strip-types tools/apply-error-language.ts --repo <repo>          # عرض فقط
node --experimental-strip-types tools/apply-error-language.ts --repo <repo> --apply --signature <اسم المالك>
```

## 8) ما لا يغيّره هذا المقترح

- **لا يغيّر الشكل (R1)**: الجواب يبقى `{"ok": false, "error": {"code", "message"}}`.
- **لا يغيّر الرمز (R2)**: رمز الخطأ يبقى كما هو في كل موقع.
- **لا يمسّ المسار API الجديد** ولا قاعدة البيانات ولا `src/core/`.
- **لا ينشر رقماً جديداً** في أي ملف مستند من المستودع.

## 9) يحتاج قرار المالك

1. **التصادم مع عقد الموجة الخامسة**: الموجة الخامسة اشترطت أن تكون الرسالة رمزاً معلَناً أو الرسالة المعلنة للحالة، وسجّلت ٥ مجموعات شذوذ (٨٠ مخالفة على ٧٨ موقعاً) لم تُغلق بعد. ترجمة النصوص الحرّة **لا تُغلق** هذا الشذوذ — تبقى نصّاً حرّاً بالعربية. إن أراد المالك إغلاقه فالرسالة يجب أن تصير رمزاً، والعربية مكانها حقل ثانٍ ⇒ تغيير في `docs/api/openapi.yaml` وفي العميل.
2. **الرسائل المعلنة السبع** (`invalid_request` · `unauthorized` · `forbidden` · `not_found` · `conflict` · `body_too_large` · `too_many_requests`) تصل إلى المتصفّح في ٦ مواقع عبر `clientMessageOf`. هي الجزء الذي يقرأه البرنامج ⇒ ترجمتها تكسر عقد الرمز. إن أراد المالك عربية للمستخدم فالخيار الوحيد المتوافق هو حقل ثانٍ مثل `message_ar`.
3. **نصّ واحد خارج الملف المسموح**: نصوص أخطاء حالة التذكرة تعيش في `server/tickets/states.ts` و`server/tickets/policy.ts` — تطبيقها يحتاج موافقة على ملف آخر (وصاحب آخر).
4. **المُعرّفات المُعادة (١٢ موقعاً)**: `ref` و`path` و`customerId` و`conversationRef` تصل كما هي. استبدالها بنصّ عربي + حقل للمُعرّف يغيّر الشكل (R1) ⇒ ممنوع هنا.
5. **لغة الواجهة**: نصوص الواجهة في `src/i18n/strings.ts` (مهمة w6-4 تملكها). يلزم اتفاق على أن رسالة الـAPI ونصّ الواجهة يتكلّمان العربية نفسها.
6. **لهجة النصّ**: هذا المقترح بالفصحى المبسّطة لتتّسق مع أسباب النواة في `src/core/authorization.ts`. إن أراد المالك لهجة Egyptian فعلياً فكل سطر في §٥ يُراجَع.
7. **التوقيع**: لا يُطبَّق شيء قبل توقيع المالك، وأداة التطبيق ترفض بلا توقيع.
