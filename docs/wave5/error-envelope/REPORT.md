# الموجة الخامسة · w5-5 · تقرير توحيد شكل الخطأ في الـAPI

⭐ **الملف يقيس شيئاً واحداً**: هل يرجع كل مسار في `server/api/server.ts` الخطأ بالشكل نفسه أم لا.
⭐ **الجواب قصير**: لا — الشكل المعلَن متبع في 85 من 85 موقع خطأ، و5 شذوذ مسجَّل.

## 1) كيف قُرِب كل رقم

- كل رقم في هذا التقرير مُخرَج من أداة ومكتوب بجانبه الأمر الذي أنتجه.
- `node --experimental-strip-types tools/api-spec-drift.ts` ⇒ 52 مسار في الكود و52 في الوثيقة و0 انحراف (أداة المستودع نفسها).
- `python3 tools/extract_envelope.py --repo <repo> --summary` ⇒ استخراج 52 مسار و85 موقع خطأ من الكود.
- `python3 tools/build_report.py --repo <repo> --out docs/wave5/error-envelope/error-envelope.json` ⇒ الجدول والقائمة.
- `python3 tools/render_report.py --table docs/wave5/error-envelope/error-envelope.json --out docs/wave5/error-envelope/REPORT.md` ⇒ هذا التقرير (وهو عرض للجدول لا مصدر آخر).
- البصمة `003729b369112c5a` من `server/api/server.ts` والوثيقة `docs/api/openapi.yaml`.

## 2) الشكل المعياري

- الشكل المعياري (معلَن في `docs/api/openapi.yaml:2735 (components.schemas.Error)`):

  ```json
  { "ok": false, "error": { "code": "<declared code>", "message": "<declared message>" } }
  ```

- المفتاحان في الأعلى: ok, error — والمفتاحان داخل الخطأ: code, message.
- رمز الخطأ المعلَن: `/^[a-z][a-z0-9_]{2,63}$/` (نفس قاعدة `isDeclaredToken` في `server/api/server.ts:287`).
- الرسائل المعلنة لكل حالة: 400 ⇒ `invalid_request`, 401 ⇒ `unauthorized`, 403 ⇒ `forbidden`, 404 ⇒ `not_found`, 409 ⇒ `conflict`, 413 ⇒ `body_too_large`, 429 ⇒ `too_many_requests`.

### قواعد الاختيار (أربع قواعد، كل واحدة من الكود أو من الوثيقة)

- **R1** — الجواب يحمل مفتاحين فقط في الأعلى (ok وerror) وداخل الخطأ مفتاحين فقط (code وmessage) (المصدر: `docs/api/openapi.yaml:2735 (components.schemas.Error)`).
- **R2** — رمز الخطأ رمز معلَن يطابق /^[a-z][a-z0-9_]{2,63}$/ (نفس قاعدة isDeclaredToken) (المصدر: `server/api/server.ts:287`).
- **R3** — رسالة الخطأ رمز معلَن أو الرسالة المعلنة للحالة (نفس قاعدة clientMessageOf) (المصدر: `server/api/server.ts:313`).
- **R4** — رفض المنتج يُجاب بحالة 4xx ولا يُجاب أبداً بحالة 5xx (المصدر: `docs/api/openapi.yaml:63`).

## 3) الجدول الكامل لكل مسار

| # | الطريقة | المسار | السطر | المعالج | رمز الحالة عند النجاح | شكل استجابة الخطأ | رمز الخطأ | الشذوذ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | GET | `/` | 710 | #health | — | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 2 | GET | `/api/audit` | 821 | #readAudit | 200 | مطابق | رمز رفض النواة | A-03 |
| 3 | GET | `/api/conversations` | 809 | #listConversations | 200 | مطابق | رمز رفض النواة | A-03 |
| 4 | POST | `/api/conversations` | 812 | #createConversation | 201 | مطابق | رمز رفض النواة · clientCodeOf (رمز معلن) | A-03, A-05 |
| 5 | GET | `/api/conversations/{ref}` | 917 | #readConversation | 200 | مطابق | رمز رفض النواة · conversation_not_found | A-03, A-04 |
| 6 | POST | `/api/conversations/{ref}/assign` | 932 | #assign | 200 | مطابق | رمز رفض النواة · actor_id_required · clientCodeOf (رمز معلن) | A-01, A-03 |
| 7 | GET | `/api/conversations/{ref}/changes` | 926 | #readChanges | 200 | مطابق | رمز رفض النواة · conversation_not_found | A-03, A-04 |
| 8 | GET | `/api/conversations/{ref}/messages` | 920 | #readMessages | 200 | مطابق | رمز رفض النواة · conversation_not_found | A-03, A-04 |
| 9 | POST | `/api/conversations/{ref}/messages` | 923 | #appendMessage | 201 | مطابق | رمز رفض النواة · body_required · clientCodeOf (رمز معلن) | A-01, A-03, A-05 |
| 10 | POST | `/api/conversations/{ref}/state` | 929 | #updateState | 200 | مطابق | رمز رفض النواة · target_state_required · clientCodeOf (رمز معلن) | A-01, A-03 |
| 11 | GET | `/api/crm/customers` | 871 | #listCrmCustomers | 200 | مطابق | رمز رفض النواة | A-03 |
| 12 | GET | `/api/crm/customers/{customerId}` | 876 | #readCrmCustomer | 200 | مطابق | رمز رفض النواة · customer_not_found | A-03, A-04 |
| 13 | PATCH | `/api/crm/customers/{customerId}` | 879 | #updateCrmCustomer | 200 | مطابق | رمز رفض النواة · version_required · name_invalid · email_invalid · phone_invalid · nothing_to_change · customer_not_found · customer_version_conflict | A-01, A-03, A-04 |
| 14 | GET | `/api/customers` | 815 | #listCustomers | 200 | مطابق | رمز رفض النواة | A-03 |
| 15 | POST | `/api/customers` | 818 | #createCustomer | 201 | مطابق | رمز رفض النواة · display_name_required | A-01, A-03 |
| 16 | GET | `/api/health` | 710 | #health | — | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 17 | GET | `/api/inbox/agents` | 844 | #listInboxAgents | 200 | مطابق | رمز رفض النواة | A-03 |
| 18 | GET | `/api/inbox/conversations` | 841 | #listInbox | 200 | مطابق | رمز رفض النواة · state_unknown | A-01, A-03 |
| 19 | GET | `/api/inbox/conversations/{ref}` | 849 | #readInboxConversation | 200 | مطابق | رمز رفض النواة · conversation_not_found | A-03, A-04 |
| 20 | POST | `/api/inbox/conversations/{ref}/assign` | 857 | #assign | 200 | مطابق | رمز رفض النواة · actor_id_required · clientCodeOf (رمز معلن) | A-01, A-03 |
| 21 | POST | `/api/inbox/conversations/{ref}/replies` | 852 | #sendReply | 201 | مطابق | رمز رفض النواة · body_required · clientCodeOf (رمز معلن) | A-01, A-03, A-05 |
| 22 | POST | `/api/inbox/conversations/{ref}/state` | 860 | #updateState | 200 | مطابق | رمز رفض النواة · target_state_required · clientCodeOf (رمز معلن) | A-01, A-03 |
| 23 | POST | `/api/privacy/deletion/execute` | 762 | #executeDeletion | 200 | مطابق | رمز رفض النواة · request_id_required | A-01, A-03 |
| 24 | POST | `/api/privacy/deletion/preview` | 833 | #previewDeletion | 200 | مطابق | رمز رفض النواة | A-03 |
| 25 | POST | `/api/privacy/deletion/status` | 745 | #deletionStatus | 200 | مطابق | request_id_required | A-01 |
| 26 | POST | `/api/privacy/export` | 830 | #exportData | 200 | مطابق | رمز رفض النواة | A-03 |
| 27 | GET | `/api/ready` | 719 | #ready | — | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 28 | GET | `/api/retention` | 824 | #readRetention | 200 | مطابق | رمز رفض النواة | A-03 |
| 29 | POST | `/api/retention` | 827 | #writeRetention | 200 | مطابق | رمز رفض النواة | A-03 |
| 30 | DELETE | `/api/session` | 800 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 31 | GET | `/api/session` | 785 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 32 | POST | `/api/session` | 734 | #login | 200 | مطابق | login_input_invalid · login_platform_saturated · login_rate_limited | A-01 |
| 33 | GET | `/api/tickets` | 891 | #listTickets | 200 | مطابق | رمز رفض النواة | A-03 |
| 34 | POST | `/api/tickets` | 901 | #createTicket | — | مطابق | رمز رفض النواة · subject_invalid · customer_required · state_invalid · priority_invalid · customer_not_found · conversation_not_found · conversation_customer_mismatch · assignee_not_in_tenant | A-01, A-03, A-04 |
| 35 | GET | `/api/tickets/export` | 898 | #exportTickets | 200 | مطابق | رمز رفض النواة · export_too_large | A-02, A-03 |
| 36 | GET | `/api/tickets/{ref}` | 906 | #readTicketHandler | 200 | مطابق | رمز رفض النواة · ticket_not_found | A-03, A-04 |
| 37 | PATCH | `/api/tickets/{ref}` | 909 | #updateTicket | 200 | مطابق | رمز رفض النواة · version_required · state_invalid · priority_invalid · ticket_not_found · ticket_conflict · assignee_not_in_tenant · subject_invalid · رمز خطأ التذاكر | A-01, A-03, A-04 |
| 38 | GET | `/health` | 710 | #health | — | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 39 | GET | `/ready` | 719 | #ready | — | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 40 | GET | `/ui` | 722 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 41 | GET | `/ui/app.js` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 42 | GET | `/ui/crm.css` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 43 | GET | `/ui/crm.html` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 44 | GET | `/ui/crm.js` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 45 | GET | `/ui/inbox.css` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 46 | GET | `/ui/inbox.html` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 47 | GET | `/ui/inbox.js` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 48 | GET | `/ui/index.html` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 49 | GET | `/ui/style.css` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 50 | GET | `/ui/tickets.css` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 51 | GET | `/ui/tickets.html` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |
| 52 | GET | `/ui/tickets.js` | 725 | — | 200 | بلا مسار خطأ (ملف ثابت أو مقياس) | — | — |

### الجوابان الاحتياطيان (يصلان إلى كل مسار)

- السطر 668 (catch الخاص بـ`#dispatch`) ⇒ كل مسار: `canonical` — every route of the server (the catch of the dispatch).
- السطر 751 (fallback الخاص بالموجّه) ⇒ every path under /api that matches no route: `canonical` — route_not_found.
- السطر 937 (fallback الخاص بالموجّه) ⇒ every path under /api that matches no route: `canonical` — route_not_found.

## 4) قائمة الشذوذ

⭐ **5 مجموعات شذوذ** (و80 مخالفة موزّعة على 78 موقع خطأ).

| المعرّف | النوع | القاعدة | الخطورة | النمط | عدد المواقع | الإصلاح |
| --- | --- | --- | --- | --- | --- | --- |
| A-01 | شذوذ الرسالة | R3 | متوسط | الرسالة نص حر (ليست رمزاً معلناً) | 31 | الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً |
| A-02 | شذوذ الرسالة | R3 | متوسط | الرسالة نص عربي (ليست رمزاً معلناً) | 1 | الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً |
| A-03 | شذوذ الرسالة | R3 | متوسط | الرسالة هي سبب الرفض الذي كتبته النواة (نص حر) | 33 | الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً |
| A-04 | شذوذ الرسالة | R3 | متوسط | الرسالة هي قيمة من الطلب (تُعاد كما هي) | 10 | الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً |
| A-05 | شذوذ رمز الحالة | R4 | عالٍ | رفض من المنتج يُجاب بحالة 500 | 5 | خريطة الحالة تتعلّم رمز الرفض (409 للتكرار و400 للرسالة المرفوضة) |

### تفصيل كل شذوذ (المسار · السطر · الشكل الفعلي · الشكل المنتظر)

#### A-01 — الرسالة نص حر (ليست رمزاً معلناً)

- القاعدة: R3 — الخطورة: متوسط — المواقع: 31.
- السبب: الرسالة ليست من الرسائل المعلنة — العميل يرى ثلاث رسائل مختلفة في وقت واحد.
- الإصلاح: الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً.

| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |
| --- | --- | --- | --- | --- |
| POST | `/api/conversations/{ref}/assign` | 1725 | the message of the answer is "actor_id is required" | a declared token or the declared message of the status |
| POST | `/api/conversations/{ref}/messages` | 1512 | the message of the answer is "body is required" | a declared token or the declared message of the status |
| POST | `/api/conversations/{ref}/state` | 1635 | the message of the answer is "to is required" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2677 | the message of the answer is "the version is required" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2689 | the message of the answer is "the name is not valid" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2700 | the message of the answer is "the email is not valid" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2711 | the message of the answer is "the phone is not valid" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2720 | the message of the answer is "no field to change" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2754 | the message of the answer is "the customer was changed by another employee" | a declared token or the declared message of the status |
| POST | `/api/customers` | 1421 | the message of the answer is "display_name is required" | a declared token or the declared message of the status |
| GET | `/api/inbox/conversations` | 2810 | the message of the answer is "the state is not known" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/assign` | 1725 | the message of the answer is "actor_id is required" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/replies` | 2950 | the message of the answer is "body is required" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/state` | 1635 | the message of the answer is "to is required" | a declared token or the declared message of the status |
| POST | `/api/privacy/deletion/execute` | 3113 | the message of the answer is "request_id is required" | a declared token or the declared message of the status |
| POST | `/api/privacy/deletion/status` | 1153 | the message of the answer is "request_id is required" | a declared token or the declared message of the status |
| POST | `/api/session` | 1034 | the message of the answer is "tenant_id, user_id and passcode are required" | a declared token or the declared message of the status |
| POST | `/api/session` | 1070 | the message of the answer is "the login service is saturated, retry in a moment" | a declared token or the declared message of the status |
| POST | `/api/session` | 1128 | the message of the answer is "too many failed login attempts" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2102 | the message of the answer is "the subject is required" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2109 | the message of the answer is "customer_id is required" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2116 | the message of the answer is "the state is not declared" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2123 | the message of the answer is "the priority is not declared" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2253 | the message of the answer is "the conversation belongs to another customer" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2268 | the message of the answer is "the assignee is not an active member of this company" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2305 | the message of the answer is "the version is required" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2336 | the message of the answer is "the state is not declared" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2343 | the message of the answer is "the priority is not declared" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2434 | the message of the answer is "the ticket changed in the meantime" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2450 | the message of the answer is "the assignee is not in this company" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2459 | the message of the answer is "the subject is not valid" | a declared token or the declared message of the status |

#### A-02 — الرسالة نص عربي (ليست رمزاً معلناً)

- القاعدة: R3 — الخطورة: متوسط — المواقع: 1.
- السبب: الرسالة ليست من الرسائل المعلنة — العميل يرى ثلاث رسائل مختلفة في وقت واحد.
- الإصلاح: الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً.

| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |
| --- | --- | --- | --- | --- |
| GET | `/api/tickets/export` | 1985 | the message of the answer is "التصدير محدود بـ ${EXPORT_LIMIT} تذكرة — ضيّق البحث أو الفلتر." | a declared token or the declared message of the status |

#### A-03 — الرسالة هي سبب الرفض الذي كتبته النواة (نص حر)

- القاعدة: R3 — الخطورة: متوسط — المواقع: 33.
- السبب: الرسالة ليست من الرسائل المعلنة — العميل يرى ثلاث رسائل مختلفة في وقت واحد.
- الإصلاح: الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً.

| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |
| --- | --- | --- | --- | --- |
| GET | `/api/audit` | 1362 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/conversations` | 1226 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/conversations` | 1442 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/conversations/{ref}` | 1290 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/conversations/{ref}/assign` | 1720 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/conversations/{ref}/changes` | 1335 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/conversations/{ref}/messages` | 1307 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/conversations/{ref}/messages` | 1507 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/conversations/{ref}/state` | 1630 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/crm/customers` | 2542 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/crm/customers/{customerId}` | 2600 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2672 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/customers` | 1377 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/customers` | 1416 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/inbox/agents` | 3040 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/inbox/conversations` | 2806 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/inbox/conversations/{ref}` | 2862 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/assign` | 1720 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/replies` | 2945 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/inbox/conversations/{ref}/state` | 1630 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/privacy/deletion/execute` | 3108 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/privacy/deletion/preview` | 3093 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/privacy/export` | 3082 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/retention` | 3052 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/retention` | 3064 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/tickets` | 1860 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2076 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2097 | the message of the answer is "assign.reason" | a declared token or the declared message of the status |
| GET | `/api/tickets/export` | 1949 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| GET | `/api/tickets/{ref}` | 2022 | the message of the answer is "decision.reason" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2300 | the message of the answer is "base.reason" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2326 | the message of the answer is "assign.reason" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2477 | the message of the answer is "error.message" | a declared token or the declared message of the status |

#### A-04 — الرسالة هي قيمة من الطلب (تُعاد كما هي)

- القاعدة: R3 — الخطورة: متوسط — المواقع: 10.
- السبب: الرسالة ليست من الرسائل المعلنة — العميل يرى ثلاث رسائل مختلفة في وقت واحد.
- الإصلاح: الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً.

| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |
| --- | --- | --- | --- | --- |
| GET | `/api/conversations/{ref}` | 1297 | the message of the answer is "ref" | a declared token or the declared message of the status |
| GET | `/api/conversations/{ref}/changes` | 1343 | the message of the answer is "ref" | a declared token or the declared message of the status |
| GET | `/api/conversations/{ref}/messages` | 1316 | the message of the answer is "ref" | a declared token or the declared message of the status |
| GET | `/api/crm/customers/{customerId}` | 2624 | the message of the answer is "customerId" | a declared token or the declared message of the status |
| PATCH | `/api/crm/customers/{customerId}` | 2739 | the message of the answer is "customerId" | a declared token or the declared message of the status |
| GET | `/api/inbox/conversations/{ref}` | 2879 | the message of the answer is "ref" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2238 | the message of the answer is "customerId" | a declared token or the declared message of the status |
| POST | `/api/tickets` | 2244 | the message of the answer is "conversationRef" | a declared token or the declared message of the status |
| GET | `/api/tickets/{ref}` | 2031 | the message of the answer is "ref" | a declared token or the declared message of the status |
| PATCH | `/api/tickets/{ref}` | 2428 | the message of the answer is "ref" | a declared token or the declared message of the status |

#### A-05 — رفض من المنتج يُجاب بحالة 500

- القاعدة: R4 — الخطورة: عالٍ — المواقع: 5.
- السبب: رفض المنتج يقع في الفرع الافتراضي للثلاثي (code === 'conversation_exists' ? 409 : 500) — والخريطة تعرف فقط الرموز المكتوبة فيها.
- الإصلاح: خريطة الحالة تتعلّم رمز الرفض (409 للتكرار و400 للرسالة المرفوضة).

| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |
| --- | --- | --- | --- | --- |
| POST | `/api/conversations` | 1499 | the code "message_duplicate" is answered with 500 | the same code is answered with 4xx |
| POST | `/api/conversations` | 1499 | the code "message_rejected" is answered with 500 | the same code is answered with 4xx |
| POST | `/api/conversations` | 1499 | the code "message_conflict" is answered with 500 | the same code is answered with 4xx |
| POST | `/api/conversations/{ref}/messages` | 1618 | the code "message_rejected" is answered with 500 | the same code is answered with 4xx |
| POST | `/api/inbox/conversations/{ref}/replies` | 3024 | the code "message_rejected" is answered with 500 | the same code is answered with 4xx |

## 5) الفحوص الحية (probes)

⭐ 34 فحصاً حياً في `tests/server/wave5-error-envelope.test.ts` — المشرف هو من يشغّلها (تحتاج خادماً وقاعدة).

| المعرّف | الفحص | الطريقة | المسار | الحالة المنتظرة | الرمز المنتظر | السطر |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | طلب بلا رمز دخول | GET | `/api/conversations` | 401 | `token_missing` | 653 |
| P02 | طلب برمز دخول غير موجود | GET | `/api/conversations` | 401 | `token_invalid` | 653 |
| P03 | مسار تحت /api لا يطابق أي مسار | GET | `/api/does-not-exist` | 404 | `route_not_found` | 922 |
| P04 | مسار خارج /api | GET | `/not-the-api` | 404 | `route_not_found` | 736 |
| P05 | مشاهد يحاول إنشاء محادثة | POST | `/api/conversations` | 403 | `capability_missing` | 1427 |
| P06 | محادثة رسالتها فارغة | POST | `/api/conversations` | 500 | `message_rejected` | 1484 |
| P07 | نفس مرجع المحادثة مرتين | POST | `/api/conversations` | 409 | `conversation_exists` | 1484 |
| P08 | رسالة بلا نص | POST | `/api/conversations/{ref}/messages` | 400 | `body_required` | 1497 |
| P09 | محادثة غير موجودة | GET | `/api/conversations/{ref}` | 404 | `conversation_not_found` | 1282 |
| P10 | تغيير حالة بلا هدف | POST | `/api/conversations/{ref}/state` | 400 | `target_state_required` | 1614 |
| P11 | تغيير حالة بإصدار تحرّك | POST | `/api/conversations/{ref}/state` | 409 | `state_conflict` | 1687 |
| P12 | إسناد بلا موظف | POST | `/api/conversations/{ref}/assign` | 400 | `actor_id_required` | 1704 |
| P13 | عميل بلا اسم | POST | `/api/customers` | 400 | `display_name_required` | 1406 |
| P14 | دخول بلا كلمة سر | POST | `/api/session` | 400 | `login_input_invalid` | 1019 |
| P15 | دخول بكلمة سر خاطئة | POST | `/api/session` | 401 | `credentials_invalid` | 653 |
| P16 | إيصال الحذف بلا معرّف الطلب | POST | `/api/privacy/deletion/status` | 400 | `request_id_required` | 1138 |
| P17 | تذكرة بلا عنوان | POST | `/api/tickets` | 400 | `subject_invalid` | 2081 |
| P18 | تذكرة غير موجودة | GET | `/api/tickets/{ref}` | 404 | `ticket_not_found` | 2010 |
| P19 | تعديل تذكرة بلا إصدار | PATCH | `/api/tickets/{ref}` | 400 | `version_required` | 2284 |
| P20 | تعديل تذكرة بإصدار تحرّك | PATCH | `/api/tickets/{ref}` | 409 | `ticket_conflict` | 2413 |
| P21 | عميل غير موجود | GET | `/api/crm/customers/{customerId}` | 404 | `customer_not_found` | 2597 |
| P22 | تعديل عميل بإصدار تحرّك | PATCH | `/api/crm/customers/{customerId}` | 409 | `customer_version_conflict` | 2727 |
| P23 | تعديل عميل ببريد غير صالح | PATCH | `/api/crm/customers/{customerId}` | 400 | `email_invalid` | 2673 |
| P24 | فلتر الصندوق بحالة غير معلنة | GET | `/api/inbox/conversations` | 400 | `state_unknown` | 2778 |
| P25 | مشاهد يسرد الموظفين | GET | `/api/inbox/agents` | 403 | `capability_missing` | 3008 |
| P26 | رد بلا نص | POST | `/api/inbox/conversations/{ref}/replies` | 400 | `body_required` | 2918 |
| P27 | مشاهد يقرأ مدة الاحتفاظ | GET | `/api/retention` | 403 | `capability_missing` | 3020 |
| P28 | مشاهد يصدّر بيانات الشركة | POST | `/api/privacy/export` | 403 | `capability_missing` | 3050 |
| P29 | مشاهد يغيّر عميلاً | PATCH | `/api/crm/customers/{customerId}` | 403 | `capability_missing` | 2645 |
| P30 | مشاهد ينشئ تذكرة | POST | `/api/tickets` | 403 | `capability_missing` | 2055 |
| P31 | محادثة الصندوق غير موجودة | GET | `/api/inbox/conversations/{ref}` | 404 | `conversation_not_found` | 2847 |
| P32 | مشاهد يعاين حذفاً | POST | `/api/privacy/deletion/preview` | 403 | `capability_missing` | 3061 |
| P33 | محادثة رسالتها تحمل مرجعاً موجوداً | POST | `/api/conversations` | 500 | `message_conflict` | 1484 |
| P34 | محادثة عميلها غير موجود (رمز المحرك لا يصل إلى العميل) | POST | `/api/conversations` | 500 | `database_error` | 1484 |

## 6) العدّاد الصريح

- المسارات في الكود: **52** (36 منها تحت `/api` و13 ملفات Console).
- مواقع إجابات الخطأ التي يبنيها الكود: **85**.
- الفحوص الحية: **34**.
- مجموعات الشذوذ: **5** (0 شكل · 0 رمز · 4 رسالة · 1 حالة).

## 7) ما بقي على المالك

- `server/api/server.ts` **لم يُمسّ** — كل شذوذ موثّق لا مُصلَح (ملكية ملف آخر).
- الشكل المعياري نفسه معرّف في الوثيقة المنشورة ⇒ تعديل الشذوذ لا يحتاج قراراً جديداً.
- ترتيب الرسائل (نص حر · نص النواة · قيمة من الطلب) قرار منتَج لا قرار تقني ⇒ يحتاج قرار المالك.
- الحالات الفارغة (هل يُجاب عن رفض المنتج بـ409 أم بـ400) تحتاج قرار المالك.
- الاختبار `tests/server/wave5-error-envelope.test.ts` **أحمر اليوم عمداً** ⇒ يسمّي الشذوذ بالاسم.

