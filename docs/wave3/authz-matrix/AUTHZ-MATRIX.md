# AUTHZ-MATRIX — مصفوفة الصلاحيات الكاملة (المسار × الدور × القدرة)

> **المستودع:** `wasl-ai` · **الالتزام:** `2e3878a52e3d5bfa6eb09cbb814d116acb60f649` (قصير: `2e3878a`)
> **المصدر الأساسي:** `server/api/server.ts` (٢٩٨١ سطراً) — دالة `#route` هي المرجع الوحيد لكل مسار.
> **مولّد الجدول:** `extract-matrix.mjs` في هذا المجلد — يقرأ المستودع قراءةً فقط، ويشتق خريطة الأدوار من `src/core/capability.ts` وخريطة العمليات من `src/core/authorization.ts`، **ويتحقّق نصاً من كل سطر مذكور في الجدول**. آخر تشغيل: `verification_failures=0`.

## ١ · القاعدة الحاكمة

- **مصدر الصلاحيات الوحيد** هو `src/core/capability.ts:55` — جدول `ROLE_CAPABILITIES`.
- **العملية ⇒ القدرة** تُشتق من `src/core/authorization.ts:51` — جدول `LOCAL_AUTHORIZATION_OPERATIONS`.
- **عمليات التذاكر** تُترجَم إلى عمليات النواة عبر `server/tickets/policy.ts:51` — جسر معلَن ومغلق (عملية غير معلنة ⇒ رفض).
- **الدور لا يأتي من العميل**: comes من سجل العضويات في `server/auth/registry.ts:51`، والقدرة تُشتق في النواة من (دور · سقف) في `src/core/capability.ts:140`.
- **نطاق الدور** (قاعدة طابور العمل في `src/core/agent-queue.ts:151`): الوكيل يرى ما أُسنِد إليه فقط، والمالك والمشرف يرون الشركة كلها، والمشاهد يقرأ.

## ٢ · معيار المقارنة — النمط المطبَّق داخل SQL

الوحدات الثلاث لطبقة الاستعلام في المستودع تطبّق النطاق **داخل الاستعلام** لا بعده:

| الوحدة | دالة البناء | موضع التطبيق | الملاحظة |
|---|---|---|---|
| `server/inbox/queries.ts` | `roleScopeClause` (`:89`) | `:117` (القائمة) و`:224` (التفصيل) | الوكيل لا يرى إلا مُسنَدَه. |
| `server/crm/queries.ts` | `scopeClause` (`:83`) | `:119` (القائمة) و`:217` (التفصيل) | نفس المعامَل يُعاد استعماله في البيانات المشتقّة (`:129`). |
| `server/tickets/queries.ts` | `scopeClause` (`:134`) | `:158` (الشروط) و`:326` (التفصيل) | العدّاد يستعمل نفس الشروط (`:276`). |

**الخلاصة المعيارية:** الفحص داخل الاستعلام = لا يُقرأ أصلاً ما هو خارج النطاق.
الفحص بعد الاستعلام = الصف يُقرأ ثم يُرفض (يقبل في مسارات الكتابة حيث لا يُعاد شيء للعميل).
غياب الفحص = لا سور ثانٍ (وهذا هو العيب `R2-01`).

## ٣ · الجدول الكامل (٤١ مساراً)

| # | الطريقة | المسار | الدالة | سطر التوجيه | سطر التفويض | القدرة | الأدوار المسموحة | النطاق مطبَّق؟ · موضعه | الحكم |
|---|---|---|---|---|---|---|---|---|---|
| 1 | GET | / | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 2 | GET | /health | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 3 | GET | /ready | #ready | 670 | — | بلا قدرة | — | بلا جلسة | سليم |
| 4 | GET | /ui | inline | 673 | — | بلا قدرة | — | بلا جلسة | سليم |
| 5 | GET | /ui/:file | UI_FILES | 676 | — | بلا قدرة | — | بلا جلسة | سليم |
| 6 | POST | /api/session | #login | 685 | — | بلا قدرة | — | بلا جلسة | سليم |
| 7 | GET | /api/session | inline | 736 | — | بلا قدرة | — | ذاتي | سليم |
| 8 | DELETE | /api/session | inline | 751 | — | بلا قدرة | — | ذاتي | مشكوك |
| 9 | GET | /api/health | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 10 | GET | /api/ready | #ready | 670 | — | بلا قدرة | — | بلا جلسة | سليم |
| 11 | GET | /api/conversations | #listConversations | 760 | 1175 | conversation.list | owner · supervisor · agent · viewer | لا | ناقص |
| 12 | POST | /api/conversations | #createConversation | 763 | 1301 | conversation.create | owner · supervisor | لا يسري | سليم |
| 13 | GET | /api/conversations/:ref | #readConversation | 868 | 1191 | conversation.read | owner · supervisor · agent · viewer | لا | ناقص |
| 14 | GET | /api/conversations/:ref/messages | #readMessages | 871 | 1211 | conversation.read | owner · supervisor · agent · viewer | لا | ناقص |
| 15 | POST | /api/conversations/:ref/messages | #appendMessage | 874 | 1370 | conversation.write | owner · supervisor · agent | نعم (بعد الاستعلام) · server/api/server.ts:1402 | سليم |
| 16 | GET | /api/conversations/:ref/changes | #readChanges | 877 | 1229 | conversation.state.read | owner · supervisor · agent | لا | ناقص |
| 17 | POST | /api/conversations/:ref/state | #updateState | 880 | 1487 | conversation.state.update | owner · supervisor | نعم (بعد الاستعلام) · server/api/server.ts:1518 | سليم |
| 18 | POST | /api/conversations/:ref/assign | #assign | 883 | 1577 | conversation.assign | owner | نعم (بعد الاستعلام) · server/api/server.ts:1603 | سليم |
| 19 | GET | /api/customers | #listCustomers | 766 | 1263 | conversation.list | owner · supervisor · agent · viewer | لا | ناقص |
| 20 | POST | /api/customers | #createCustomer | 769 | 1275 | customer.manage | owner · supervisor | لا يسري | سليم |
| 21 | GET | /api/audit | #readAudit | 772 | 1247 | conversation.audit | owner · supervisor · agent · viewer | لا | مشكوك |
| 22 | GET | /api/retention | #readRetention | 775 | 2894 | retention.read | owner · supervisor | لا يسري | سليم |
| 23 | POST | /api/retention | #writeRetention | 778 | 2906 | privacy.delete | owner | لا يسري | مشكوك |
| 24 | POST | /api/privacy/export | #exportData | 781 | 2924 | privacy.export | owner · supervisor | لا يسري | سليم |
| 25 | POST | /api/privacy/deletion/preview | #previewDeletion | 784 | 2935 | privacy.delete | owner | لا يسري | سليم |
| 26 | POST | /api/privacy/deletion/status | #deletionStatus | 696 | — | بلا قدرة | — | بلا جلسة | مشكوك |
| 27 | POST | /api/privacy/deletion/execute | #executeDeletion | 713 | 2950 | privacy.delete | owner | لا يسري | سليم |
| 28 | GET | /api/inbox/conversations | #listInbox | 792 | 2640 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/inbox/queries.ts:117 | سليم |
| 29 | GET | /api/inbox/agents | #listInboxAgents | 795 | 2883 | conversation.assign | owner | لا يسري | سليم |
| 30 | GET | /api/inbox/conversations/:ref | #readInboxConversation | 800 | 2700 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/inbox/queries.ts:224 | سليم |
| 31 | POST | /api/inbox/conversations/:ref/replies | #sendReply | 803 | 2783 | conversation.write | owner · supervisor · agent | نعم (بعد الاستعلام) · server/api/server.ts:2822 | سليم |
| 32 | POST | /api/inbox/conversations/:ref/assign | #assign | 808 | 1577 | conversation.assign | owner | نعم (بعد الاستعلام) · server/api/server.ts:1603 | سليم |
| 33 | POST | /api/inbox/conversations/:ref/state | #updateState | 811 | 1487 | conversation.state.update | owner · supervisor | نعم (بعد الاستعلام) · server/api/server.ts:1518 | سليم |
| 34 | GET | /api/crm/customers | #listCrmCustomers | 822 | 2381 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/crm/queries.ts:119 | سليم |
| 35 | GET | /api/crm/customers/:id | #readCrmCustomer | 827 | 2439 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/crm/queries.ts:217 | سليم |
| 36 | PATCH | /api/crm/customers/:id | #updateCrmCustomer | 830 | 2515 | customer.manage | owner · supervisor | لا يسري | سليم |
| 37 | GET | /api/tickets | #listTickets | 842 | 1705 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:158 | سليم |
| 38 | GET | /api/tickets/export | #exportTickets | 849 | 1794 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:158 | سليم |
| 39 | POST | /api/tickets | #createTicket | 852 | 1921 | customer.manage | owner · supervisor | لا يسري | سليم |
| 40 | GET | /api/tickets/:ref | #readTicketHandler | 857 | 1867 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:326 | سليم |
| 41 | PATCH | /api/tickets/:ref | #updateTicket | 860 | 2149 | customer.manage | owner · supervisor | لا يسري | سليم |

### مفاتيح القراءة

- **سطر التوجيه** = السطر في `server/api/server.ts` الذي يقرّر المسار (شرط الطريقة والمقطع).
- **سطر التفويض** = السطر الذي يستدعي `#authorize` أو `#authorizeTicket` داخل الدالة.
- **القدرة** = مُشتقّة آلياً من خريطة العمليات، لا مكتوبة يدوياً.
- **الأدوار المسموحة** = الأدوار التي تمنح `ROLE_CAPABILITIES` تلك القدرة.
- **«لا يسري»** = لا بُعد إسناد في العملية (إنشاء، تعديل سجل عميل، سياسة احتفاظ) فالقاعدة لا معنى لها.
- **«بلا جلسة»** = المسار يجيب قبل `#requestContext` (السطر 727).
- **«ذاتي»** = المسار يمسّ بيانات الطالب وحده.

### المجاميع (مُخرَجة من `extract-matrix.mjs`)

| المؤشر | القيمة |
|---|---|
| المسارات المفحوصة (صفوف الجدول) | ٤١ |
| مسارات `/api/*` | ٣٦ |
| مسارات غير API | ٥ (منها ١ صف يمثّل ١٢ ملف واجهة) |
| المسارات HTTP الفعلية (بعد فكّ صف الواجهة) | ٥٢ |
| النطاق مطبَّق داخل الاستعلام | ٧ |
| النطاق مطبَّق بعد الاستعلام | ٦ |
| النطاق غائب | ٦ |
| النطاق لا يسري | ١١ |
| النطاق بلا جلسة أو ذاتي | ١١ |
| مواضع `#withinRoleScope` في الخادم | ٤ (١٤٠٢ · ١٥١٨ · ١٦٠٣ · ٢٨٢٢) |
| الحكم: سليم / مشكوك / ناقص | ٣٢ / ٤ / ٥ |
| الحكم داخل `/api/*` فقط | ٢٧ / ٤ / ٥ |
| قدرات النواة المعلنة بلا مسار HTTP | ٣ (`conversation.queue.read` · `conversation.metrics.read` · `session.manage`) |

## ٤ · الحالات غير السليمة — تسع حالات

### ٤·١ · `GET /api/conversations` — ناقص

- **السبب:** `#listConversations` يقرأ محادثات الشركة كلها دون شرط الإسناد، فمسارٌ أعرض من القائمة المطبَّقة.
- **السطر:** `server/api/server.ts:1182` — `select ref, state, assignee_actor_id, version, updated_at from conversations order by updated_at desc limit 200` بلا شرط `assignee_actor_id`.
- **الأثر:** دور `agent` يحمل `conversation.list` (`src/core/capability.ts:88`) فيرى كل محادثات الشركة.
- **المقارنة:** `/api/inbox/conversations` يحمل **القدرة نفسها** ويفرض النطاق داخل SQL (`server/inbox/queries.ts:117`).
- **الإصلاح المقترح:** أضف شرط النطاق إلى الاستعلام في `#listConversations` بنفس نمط `roleScopeClause` (`server/inbox/queries.ts:89`).

### ٤·٢ · `GET /api/conversations/:ref` — ناقص

- **السبب:** `#readConversation` يستعلم بالمعرّف وحده، فمعرّف محادثة غير مُسندة يكفي لقراءتها.
- **السطر:** `server/api/server.ts:1198` — `from conversations where ref = $1` بلا شرط الإسناد.
- **الأثر:** دور `agent` يقرأ تفصيل أي محادثة في الشركة بمعرّفها.
- **الإصلاح المقترح:** أضف شرط الإسناد على `conversations` في الاستعلام، أو استدعِ `#withinRoleScope` (`:562`) بعد جلب الصف كما في مسارات الكتابة.

### ٤·٣ · `GET /api/conversations/:ref/messages` — ناقص (أعلى أثر)

- **السبب:** `#readMessages` يعيد **نصّ رسالة العميل** لكل محادثة في الشركة دون فحص نطاق الدور.
- **السطر:** `server/api/server.ts:1218-1219` — التحديد فيه العمود `body` (`:1218`) والاستعلام `from messages where conversation_ref = $1 order by occurred_at asc` (`:1219`).
- **الأثر:** بيانات شخصية: نصّ رسالة العميل (`server/inbox/queries.ts:239-242` يمنع تحميله خارج النطاق، وهذا المسار لا يفعل).
- **الإصلاح المقترح:** اقرأ صف المحادثة داخل النطاق أولاً ثم اقرأ رسائلها، كما في `server/inbox/queries.ts:230-257`.

### ٤·٤ · `GET /api/conversations/:ref/changes` — ناقص

- **السبب:** `#readChanges` يقرأ سجل تغييرات كل محادثات الشركة بلا شرط الإسناد.
- **السطر:** `server/api/server.ts:1236-1237` — الاستعلام `from conversation_changes where conversation_ref = $1` في `:1237`.
- **الأثر:** دور `agent` يقرأ تاريخ تغييرات محادثات زملائه (المشاهد محروم لأن `conversation.state.read` ليست له).
- **الإصلاح المقترح:** طبّق شرط الإسناد على جدول `conversations` قبل قراءة `conversation_changes`، بنفس نمط `server/inbox/queries.ts:230-237`.

### ٤·٥ · `GET /api/customers` — ناقص (سببان)

- **السبب (١):** لا فحص نطاق الدور — قائمة عملاء الشركة كلها تُقرأ بلا شرط.
- **السبب (٢):** لا يُكتب أي حدث تدقيق: لا في الرفض ولا في النجاح (الدالة ١٢٦٢-١٢٧٢ بلا `this.#audit`، بخلاف `#listConversations` في `server/api/server.ts:1186`).
- **السطر:** `server/api/server.ts:1268` — `select id, display_name, data_class, created_at from customers order by id asc` بلا شرط.
- **الأثر:** دور `agent` يقرأ كل عملاء الشركة عبر هذا المسار، بينما `/api/crm/customers` يحمل **القدرة نفسها** (`conversation.list`) ويقوّده (`server/crm/queries.ts:119`).
- **الإصلاح المقترح:** مرّر `role` و`actorId` إلى `#listCustomers` واستعمل `scopeClause`، وأضف `this.#audit` للرفض والنجاح.

### ٤·٦ · `DELETE /api/session` — مشكوك

- **السبب:** النواة تعلن عملية `session.revoke` وقدرة `session.manage`، ولا مسار في الخادم يستعملهما.
- **السطر:** `server/api/server.ts:751-759` يستدعي `revokeSession` مباشرة بلا `#authorize`؛ والإعلان في `src/core/authorization.ts:67` و`src/core/capability.ts:53`.
- **التقييم:** ليست ثغرة — الإبطال ذاتي (جلسة الطالب نفسها)؛ الفجوة هي **قدرة معلنة بلا مسار**.
- **الإصلاح المقترح:** إمّا استعمل `session.revoke` في المسار، أو احذف الإعلان من النواة ⇒ قرار المالك.

### ٤·٧ · `GET /api/audit` — مشكوك

- **السبب:** سجل التدقيق على مستوى الشركة يقرأه كل دور يحمل `conversation.audit` (المالك · المشرف · الوكيل · المشاهد).
- **السطر:** `server/api/server.ts:1254-1255` — الاستعلام `from audit_events order by id desc limit 200` في `:1255` بلا شرط.
- **أثر ثانٍ:** قراءة سجل التدقيق نفسها لا تُدوَّن (الدالة ١٢٤٦-١٢٦٠ بلا `this.#audit`).
- **تعقيد:** جدول `audit_events` لا بُعد إسناد فيه، فالقاعدة المطبَّقة على المحادثات لا تُطبَّق عليه مباشرة.
- **الإصلاح المقترح:** يحتاج قرار المالك — اقتراح: قصر القراءة على `owner · supervisor`، أو تقييدها بـ`actor_id` عند الدور `agent`.

### ٤·٨ · `POST /api/retention` — مشكوك

- **السبب:** كتابة سياسة الاحتفاظ تستعمل قدرة `privacy.delete` (المالك وحده) بدل قدرة مخصّصة للكتابة.
- **السطر:** `server/api/server.ts:2906` — `this.#authorize(context, 'privacy.delete', SCOPE_REF)`، والتعليق الصريح في `:2904-2905`.
- **الأثر:** دور `supervisor` يحمل `retention.read` (`src/core/capability.ts:85`) فيقرأ السياسات ولا يكتبها — تفاوت غير معلن.
- **الإصلاح المقترح:** يحتاج قرار المالك — أضف `retention.write` إلى النواة، أو علن الجسر كما في `server/tickets/policy.ts:18-41`.

### ٤·٩ · `POST /api/privacy/deletion/status` — مشكوك

- **السبب:** مسار بلا جلسة وبلا فحص قدرة؛ الاعتماد كله على سرّية معرّف الطلب.
- **السطر:** `server/api/server.ts:696-698` (التوجيه قبل `#requestContext` في `:727`)، والدالة `:1101` تقرأ الإيصال على مستأجر `wasl_platform` (`:1113`).
- **التقييم:** التصميم معلن — معرّف الطلب (١٢٨ بت عشوائية) هو القدرة نفسها (`:692-694`).
- **الإصلاح المقترح:** يحتاج قرار المالك — إمّا إبقاء القاعدة وإعلانها في وثيقة المسارات، أو اشتراط جلسة.

## ٥ · ملخّص العيب `R2-01`

- **العيب:** `#withinRoleScope` (`server/api/server.ts:562`) تُستدعى في **أربعة** مواضع فقط: `:1402` · `:1518` · `:1603` · `:2822` — وكلها **مسارات كتابة**.
- **الغياب:** **خمسة** مسارات قراءة في عائلة `conversations` وعائلة `customers` بلا أي فحص: `:1182` · `:1198` · `:1218` · `:1236` · `:1268`.
- **الدليل المقارن:** نفس القاعدة مطبَّقة داخل SQL في ثلاث وحدات (`server/inbox/queries.ts:117` · `server/crm/queries.ts:119` · `server/tickets/queries.ts:158`).
- **أثر قاعدة البيانات لا يعوّض:** سياسات RLS كلّها على مستوى المستأجر فقط (`tenant_id = current_setting('app.tenant_id', true)` — `server/db/migrations/001_foundation.sql:230-253`)، ولا واحدة منها على الإسناد ⇒ **عزل الشركات سليم، ونطاق الدور داخل الشركة مكسور**.
- **التناقض المُقاس:** المساران `/api/inbox/conversations` و`/api/conversations` يحملان **القدرة نفسها** (`conversation.list`) ويعطيان **إجابتين مختلفتين** لدور `agent`.
- **عدم الحماية بالاختبارات:** لا فحص واحد يقيس **نطاق الدور داخل الشركة** على `/api/conversations` أو `/api/customers` — `tests/server/foundation-access-scope.test.ts:109-247` يلمس `/api/inbox/*` وحدها، و`tests/server/foundation-boundaries.test.ts:156-190` يلمس `/api/conversations/*` لكنه يقيس **عزل الشركات** لا نطاق الدور.

## ٦ · حدود هذا المستند

- **قراءة فقط:** لم يُلمس `wasl-ai` ولا `src/core/` ولا `ROLE_CAPABILITIES` ولا مخطط قاعدة البيانات.
- **بلا قاعدة بيانات وبلا اختبار:** كل حكم مبني على قراءة الكود لا على تشغيل.
- **الأرقام:** كل رقم في هذا المستند مُخرَج من `extract-matrix.mjs` (شغّل: `node extract-matrix.mjs` ⇒ `verification_failures=0`).
- **خطوط المواضع:** كل سطر مُذكور مُتحقَّق منه نصاً آلياً؛ أي سطر لا يطابق يُوقف المولّد.
- **السلوك وقت التشغيل:** لم يُقَس (المراقب هو من يقيس).
