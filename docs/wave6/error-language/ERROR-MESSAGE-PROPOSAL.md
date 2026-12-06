| # | الموقع | المسار | التصنيف | الرسالة الحالية | عربي الآن | النصّ العربي المقترح | سبب التصنيف | الإجراء |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | server/api/server.ts:376 | — | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 2 | server/api/server.ts:458 | — | internal_only | pool_error | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 3 | server/api/server.ts:733 | — | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 4 | server/api/server.ts:740 | — | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 5 | server/api/server.ts:755 | — | internal_only | http_request | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 6 | server/api/server.ts:756 | — | internal_only | http_request | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 7 | server/api/server.ts:823 | — | technical | path | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 8 | server/api/server.ts:1009 | — | technical | path | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 9 | server/api/server.ts:1109 | POST /api/session | user_facing | tenant_id, user_id and passcode are required | لا | معرّف الشركة ومعرّف الموظف وكلمة السر مطلوبة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 10 | server/api/server.ts:1138 | POST /api/session | internal_only | login_platform_saturated | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 11 | server/api/server.ts:1146 | POST /api/session | user_facing | the login service is saturated, retry in a moment | لا | خدمة الدخول مشغولة — أعد المحاولة بعد لحظات | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 12 | server/api/server.ts:1187 | POST /api/session | internal_only | login_failed | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 13 | server/api/server.ts:1204 | POST /api/session | user_facing | too many failed login attempts | لا | محاولات الدخول الفاشلة كثيرة — انتظر قليلاً | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 14 | server/api/server.ts:1228 | POST /api/privacy/deletion/status | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 15 | server/api/server.ts:1268 | POST /api/privacy/deletion/execute | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 16 | server/api/server.ts:1299 | GET /api/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 17 | server/api/server.ts:1363 | GET /api/conversations/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 18 | server/api/server.ts:1370 | GET /api/conversations/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 19 | server/api/server.ts:1380 | GET /api/conversations/{ref}/messages | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 20 | server/api/server.ts:1389 | GET /api/conversations/{ref}/messages | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 21 | server/api/server.ts:1408 | GET /api/conversations/{ref}/changes | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 22 | server/api/server.ts:1416 | GET /api/conversations/{ref}/changes | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 23 | server/api/server.ts:1435 | GET /api/audit | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 24 | server/api/server.ts:1450 | GET /api/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 25 | server/api/server.ts:1462 | GET /api/customers | user_facing | الحدّ المطلوب ليس عدداً صالحاً | نعم | الحدّ المطلوب ليس عدداً صالحاً | النصّ عربي بالفعل — لا تغيير | keep |
| 26 | server/api/server.ts:1507 | POST /api/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 27 | server/api/server.ts:1512 | POST /api/customers | user_facing | display_name is required | لا | اسم العميل مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 28 | server/api/server.ts:1521 | POST /api/customers | user_facing | تصنيف البيانات خارج المجموعة المعلنة | نعم | تصنيف البيانات خارج المجموعة المعلنة | النصّ عربي بالفعل — لا تغيير | keep |
| 29 | server/api/server.ts:1545 | POST /api/customers | user_facing | العميل موجود مسبقاً | نعم | العميل موجود مسبقاً | النصّ عربي بالفعل — لا تغيير | keep |
| 30 | server/api/server.ts:1554 | POST /api/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 31 | server/api/server.ts:1628 | POST /api/conversations | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 32 | server/api/server.ts:1639 | POST /api/conversations | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 33 | server/api/server.ts:1642 | POST /api/conversations | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 34 | server/api/server.ts:1654 | POST /api/conversations/{ref}/messages | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 35 | server/api/server.ts:1659 | POST /api/conversations/{ref}/messages | user_facing | body is required | لا | نصّ الرسالة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 36 | server/api/server.ts:1755 | POST /api/conversations/{ref}/messages | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 37 | server/api/server.ts:1765 | POST /api/conversations/{ref}/messages | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 38 | server/api/server.ts:1777 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 39 | server/api/server.ts:1782 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | user_facing | to is required | لا | الحالة الهدف مطلوبة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 40 | server/api/server.ts:1846 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 41 | server/api/server.ts:1855 | POST /api/conversations/{ref}/state · POST /api/inbox/conversations/{ref}/state | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 42 | server/api/server.ts:1867 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 43 | server/api/server.ts:1872 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | user_facing | actor_id is required | لا | معرّف الموظف مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 44 | server/api/server.ts:1921 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 45 | server/api/server.ts:1928 | POST /api/conversations/{ref}/assign · POST /api/inbox/conversations/{ref}/assign | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 46 | server/api/server.ts:2003 | GET /api/tickets | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 47 | server/api/server.ts:2094 | GET /api/tickets/export | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 48 | server/api/server.ts:2131 | GET /api/tickets/export | user_facing | التصدير محدود بـ ${EXPORT_LIMIT} تذكرة — ضيّق البحث أو الفلتر. | نعم | التصدير محدود بـ ${EXPORT_LIMIT} تذكرة — ضيّق البحث أو الفلتر. | النصّ عربي بالفعل — لا تغيير | keep |
| 49 | server/api/server.ts:2165 | GET /api/tickets/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 50 | server/api/server.ts:2176 | GET /api/tickets/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 51 | server/api/server.ts:2219 | POST /api/tickets | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 52 | server/api/server.ts:2240 | POST /api/tickets | user_facing | assign.reason | نعم | assign.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 53 | server/api/server.ts:2247 | POST /api/tickets | user_facing | the subject is required | لا | عنوان التذكرة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 54 | server/api/server.ts:2254 | POST /api/tickets | user_facing | customer_id is required | لا | معرّف العميل مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 55 | server/api/server.ts:2261 | POST /api/tickets | user_facing | the state is not declared | لا | الحالة غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 56 | server/api/server.ts:2268 | POST /api/tickets | user_facing | the priority is not declared | لا | الأولوية غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 57 | server/api/server.ts:2375 | POST /api/tickets | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 58 | server/api/server.ts:2381 | POST /api/tickets | technical | conversationRef | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 59 | server/api/server.ts:2391 | POST /api/tickets | user_facing | the conversation belongs to another customer | لا | المحادثة تخصّ عميلاً آخر | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 60 | server/api/server.ts:2405 | POST /api/tickets | user_facing | the assignee is not an active member of this company | لا | المُكلَّف ليس موظفاً نشطاً في هذه الشركة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 61 | server/api/server.ts:2439 | PATCH /api/tickets/{ref} | user_facing | base.reason | نعم | base.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 62 | server/api/server.ts:2446 | PATCH /api/tickets/{ref} | user_facing | the version is required | لا | رقم النسخة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 63 | server/api/server.ts:2467 | PATCH /api/tickets/{ref} | user_facing | assign.reason | نعم | assign.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 64 | server/api/server.ts:2477 | PATCH /api/tickets/{ref} | user_facing | the state is not declared | لا | الحالة غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 65 | server/api/server.ts:2484 | PATCH /api/tickets/{ref} | user_facing | the priority is not declared | لا | الأولوية غير معلنة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 66 | server/api/server.ts:2570 | PATCH /api/tickets/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 67 | server/api/server.ts:2577 | PATCH /api/tickets/{ref} | user_facing | the ticket changed in the meantime | لا | التذكرة تغيّرت في هذه الأثناء | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 68 | server/api/server.ts:2593 | PATCH /api/tickets/{ref} | user_facing | the assignee is not in this company | لا | المُكلَّف ليس في هذه الشركة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 69 | server/api/server.ts:2601 | PATCH /api/tickets/{ref} | user_facing | the subject is not valid | لا | عنوان التذكرة غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 70 | server/api/server.ts:2608 | PATCH /api/tickets/{ref} | user_facing | error.message | لا | الحالة غير معلنة: ${to} | نصّ إنجليزي يصل إلى المستخدم — النصّ يعيش في server/tickets/states.ts (يحتاج موافقة على ملف آخر) | translate |
| 71 | server/api/server.ts:2669 | GET /api/crm/customers | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 72 | server/api/server.ts:2727 | GET /api/crm/customers/{customerId} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 73 | server/api/server.ts:2753 | GET /api/crm/customers/{customerId} | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 74 | server/api/server.ts:2803 | PATCH /api/crm/customers/{customerId} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 75 | server/api/server.ts:2810 | PATCH /api/crm/customers/{customerId} | user_facing | the version is required | لا | رقم النسخة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 76 | server/api/server.ts:2822 | PATCH /api/crm/customers/{customerId} | user_facing | the name is not valid | لا | الاسم غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 77 | server/api/server.ts:2833 | PATCH /api/crm/customers/{customerId} | user_facing | the email is not valid | لا | البريد الإلكتروني غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 78 | server/api/server.ts:2844 | PATCH /api/crm/customers/{customerId} | user_facing | the phone is not valid | لا | رقم الهاتف غير صالح | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 79 | server/api/server.ts:2853 | PATCH /api/crm/customers/{customerId} | user_facing | no field to change | لا | لا يوجد حقل واحد لتغييره | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 80 | server/api/server.ts:2876 | PATCH /api/crm/customers/{customerId} | technical | customerId | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 81 | server/api/server.ts:2892 | PATCH /api/crm/customers/{customerId} | user_facing | the customer was changed by another employee | لا | العميل عُدّل من موظف آخر | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 82 | server/api/server.ts:2928 | GET /api/inbox/conversations | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 83 | server/api/server.ts:2934 | GET /api/inbox/conversations | user_facing | the state is not known | لا | الحالة غير معروفة | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 84 | server/api/server.ts:2988 | GET /api/inbox/conversations/{ref} | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 85 | server/api/server.ts:3007 | GET /api/inbox/conversations/{ref} | technical | ref | غير محدد | — | النصّ مُعرّف من الطلب يُعاد كما هو — لا يُترجَم | exclude |
| 86 | server/api/server.ts:3071 | POST /api/inbox/conversations/{ref}/replies | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 87 | server/api/server.ts:3078 | POST /api/inbox/conversations/{ref}/replies | user_facing | body is required | لا | نصّ الرسالة مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
| 88 | server/api/server.ts:3135 | POST /api/inbox/conversations/{ref}/replies | internal_only | errorCodeOf(error) | غير محدد | — | النصّ يبقى داخل العملية (سجلّ أو رمز المحرك) — لا يصل إلى المستخدم | exclude |
| 89 | server/api/server.ts:3142 | POST /api/inbox/conversations/{ref}/replies | technical | clientMessageOf(error, status) | لا | — | النصّ رمز معلَن (رمز خطأ أو رمز حالة) — لا يُترجَم (قاعدة الرمز R2) | exclude |
| 90 | server/api/server.ts:3154 | GET /api/inbox/agents | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 91 | server/api/server.ts:3166 | GET /api/retention | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 92 | server/api/server.ts:3178 | POST /api/retention | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 93 | server/api/server.ts:3197 | POST /api/privacy/export | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 94 | server/api/server.ts:3208 | POST /api/privacy/deletion/preview | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 95 | server/api/server.ts:3224 | — | user_facing | decision.reason | نعم | decision.reason | النصّ عربي بالفعل — لا تغيير | keep |
| 96 | server/api/server.ts:3229 | — | user_facing | request_id is required | لا | معرّف الطلب مطلوب | نصّ إنجليزي يصل إلى المستخدم — يُقترح نصّ عربي | translate |
