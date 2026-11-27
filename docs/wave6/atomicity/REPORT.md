# حدّ المعاملة (ذرّية الكتابة) — تقرير w6-6

هذا التقرير يقول: كل مسار كتابة متعدّد الجمل في المستودع — هل يحدث داخل معاملة واحدة أم لا.
الحارس `tools/atomicity-guard.ts` هو مصدر الأرقام، والتقرير مبنيّ على مخرجته الحرفية.
الصيغة الآلية للنتائج نفسها: `docs/wave6/atomicity/ATOMICITY-PLAN.json`.

## الأوامر التي أنتجت كل رقم

كل الأوامر تُشغَّل من داخل مجلد التسليم `/workspace/wave6/w6-6-atomicity/`، فتكون المسارات النسبية داخل المجلد.

| الرمز | الأمر | ما أخرجه |
|---|---|---|
| `أ` | `node --experimental-strip-types tools/atomicity-guard.ts --root /workspace/wasl-ai` | جدول هذا التقرير · كود الخروج |
| `ب` | `node --experimental-strip-types tools/atomicity-plan.ts --root /workspace/wasl-ai --out docs/wave6/atomicity/ATOMICITY-PLAN.json` | عدد حالات المخطط · `ATOMICITY-PLAN.json` |
| `ج` | `node --experimental-strip-types tools/atomicity-plan.ts --root scratch/patched-tree --out scratch/patched-plan.json` | أثر الرقعة المقترحة |
| `د` | `node scratch/verify-guard-contract.mjs` | عقد كود الخروج للحارس |

## الخلاصة

الأمر `أ` أعطى: `55 files · 808 functions · 40 writes` ثم `single 12 · atomic 5 · violation 0` ثم كود خروج `0`.
يعني: الحارس لم يجد مسار كتابة متعدّد الجمل خارج وحدة عمل في شجرة المستودع.
الأمر `ب` أعطى `28 cases` موزّعة `single 12 · atomic 5 · split-transaction 11`.
يعني: تحليل الحدّ (الحدّ = `server/db/unit-of-work.ts`) كشف ١١ مسارًا يكتب الحدث في معاملةٍ منفصلة عن معاملة الكتابة التي يسجّلها.
الرقعة المقترحة تسدّها كلّها: الأمر `ج` أعطى `17 cases` و`split-transaction 0`.

## ① جدول الحارس — كل مسار كتابة في الشجرة

الأمر `أ` · كل سطر: `file:line` · الدالة · عدد جمل الكتابة · الحكم · السبب.

| `file:line` | الدالة | الكتابات | الحكم | السبب |
|---|---|---|---|---|
| `server/api/server.ts:625` | `#audit › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/api/server.ts:1426` | `row` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/api/server.ts:1453` | `created` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/api/server.ts:2135` | `created` | ٢ | `atomic` | متداخل داخل دالة تحمل وحدة عمل ⇒ الجملتان تتشاركان المعاملة نفسها |
| `server/api/server.ts:2357` | `outcome` | ٢ | `atomic` | متداخل داخل دالة تحمل وحدة عمل ⇒ الجملتان تتشاركان المعاملة نفسها |
| `server/auth/rate-limit.ts:448` | `recordLoginFailure › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/auth/rate-limit.ts:474` | `clearLoginFailures › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/auth/sessions.ts:213` | `login › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/auth/sessions.ts:403` | `rotateSessionSecret › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/auth/sessions.ts:475` | `revokeSession › <callback>` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/crm/queries.ts:293` | `updateCustomer` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/db/repositories/persistence.ts:277` | `persistBundle` | ٤ | `atomic` | يأخذ وحدة عمل كوسيط ⇒ الجمل الأربع تتشارك معاملة المستدعي |
| `server/db/setup.ts:327` | `seedDatabase › <callback>` | ٧ | `atomic` | متداخل داخل دالة تحمل وحدة عمل ⇒ الجمل السبع تتشارك المعاملة نفسها |
| `server/policy/retention.ts:194` | `upsertRetentionPolicy` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/policy/retention.ts:248` | `previewDeletion` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/policy/retention.ts:379` | `writeEvidence` | ١ | `single` | جملة واحدة ⇒ معاملة واحدة في PostgreSQL ⇒ ذرّية بمفردها |
| `server/policy/retention.ts:425` | `executeDeletion` | ١٣ | `atomic` | يأخذ وحدة عمل كوسيط ⇒ الجمل الثلاث عشرة تتشارك معاملة المستدعي |

عدد صفوف الجدول: ١٧.
عدد صفوف الحكم `single`: ١٢.
عدد صفوف الحكم `atomic`: ٥.
عدد صفوف الحكم `violation`: صفر.
مجموع جمل الكتابة في الجدول: ٤٠ — وهو نفس رقم `writes` في مخرج الأمر `أ`.

### المخرج الحرفي للأمر `أ`

والكتابة الكاملة تحت، للمقارنة المباشرة:

```
atomicity-guard · 55 files · 808 functions · 40 writes
single 12 · atomic 5 · violation 0

server/api/server.ts:625  #audit › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 627  insert  in-unit-of-work  insert into audit_events (tenant_id, actor_id, session_id, operation, result, code, detail) val…

server/api/server.ts:1426  row  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 1428  insert  in-unit-of-work  insert into customers (id, tenant_id, display_name, data_class) values ($1,$2,$3,$4) on conflic…

server/api/server.ts:1453  created  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 1455  insert  in-unit-of-work  insert into conversations (tenant_id, ref, customer_id, state, version, updated_at) values ($1,…

server/api/server.ts:2135  created  writes=2  ATOMIC
  it is nested in a function that holds a unit of work ⇒ all 2 statements share that transaction.
  line 2186  insert  in-unit-of-work  insert into support_tickets (tenant_id, ref, customer_id, conversation_ref, subject, descriptio…
  line 2209  insert  in-unit-of-work  insert into support_ticket_changes (tenant_id, ticket_ref, version, actor_id, operation, before…

server/api/server.ts:2357  outcome  writes=2  ATOMIC
  it is nested in a function that holds a unit of work ⇒ all 2 statements share that transaction.
  line 2389  update  in-unit-of-work  update support_tickets set state = coalesce($3, state), priority = coalesce($4, priority), subj…
  line 2414  insert  in-unit-of-work  insert into support_ticket_changes (tenant_id, ticket_ref, version, actor_id, operation, before…

server/auth/rate-limit.ts:448  recordLoginFailure › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 450  insert  in-unit-of-work  insert into login_attempts (tenant_id, user_id, succeeded) values ($1,$2,false)

server/auth/rate-limit.ts:474  clearLoginFailures › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 476  delete  in-unit-of-work  delete from login_attempts where tenant_id = $1 and user_id = $2 and succeeded = false

server/auth/sessions.ts:213  login › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 270  insert  in-unit-of-work  insert into sessions (id, tenant_id, user_id, membership_id, role, token_hash, issued_at, expir…

server/auth/sessions.ts:403  rotateSessionSecret › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 439  update  in-unit-of-work  update sessions set token_hash = $3 where id = $1 and tenant_id = $2 and token_hash = $4 and re…

server/auth/sessions.ts:475  revokeSession › <callback>  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 477  update  in-unit-of-work  update sessions set revoked_at = now(), revoked_reason = $3 where id = $1 and tenant_id = $2 an…

server/crm/queries.ts:293  updateCustomer  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 316  update  in-unit-of-work  update customers set ${sets.join(', ')} where tenant_id = $1 and id = $2 and version = ${add(pa…

server/db/repositories/persistence.ts:277  persistBundle  writes=4  ATOMIC
  it takes a unit of work as a parameter ⇒ all 4 statements share the transaction of the caller.
  line 293  insert  in-unit-of-work  insert into messages (message_ref, tenant_id, conversation_ref, channel, direction, sender, rec…
  line 324  insert  in-unit-of-work  insert into conversations (tenant_id, ref, state, assignee_actor_id, version, updated_at) value…
  line 359  insert  in-unit-of-work  insert into conversation_changes (tenant_id, conversation_ref, operation, from_state, to_state,…
  line 383  insert  in-unit-of-work  insert into read_audit_events (tenant_id, actor_id, operation, capability, result, target, row_…

server/db/setup.ts:327  seedDatabase › <callback>  writes=7  ATOMIC
  it is nested in a function that holds a unit of work ⇒ all 7 statements share that transaction.
  line 329  insert  in-unit-of-work  insert into tenants (id, name, status, retention_profile) values ($1,$2,'active','synthetic-def…
  line 335  insert  in-unit-of-work  insert into users (id, display_name, email, status, passcode_hash) values ($1,$2,$3,'active',$4…
  line 347  insert  in-unit-of-work  insert into memberships (id, tenant_id, user_id, role, status) values ($1,$2,$3,$4,'active') on…
  line 357  insert  in-unit-of-work  insert into customers (id, tenant_id, display_name, data_class) values ($1,$2,$3,$4) on conflic…
  line 373  insert  in-unit-of-work  insert into conversations (tenant_id, ref, customer_id, state, version, updated_at) values ($1,…
  line 381  insert  in-unit-of-work  insert into messages (message_ref, tenant_id, conversation_ref, channel, direction, sender, rec…
  line 396  insert  in-unit-of-work  insert into retention_policies (tenant_id, data_class, retention_days, on_cancel) values ($1,$2…

server/policy/retention.ts:194  upsertRetentionPolicy  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 201  insert  in-unit-of-work  insert into retention_policies (tenant_id, data_class, retention_days, on_cancel) values ($1,$2…

server/policy/retention.ts:248  previewDeletion  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 265  insert  in-unit-of-work  insert into deletion_requests (id, tenant_id, requested_by, scope, status, preview) values ($1,…

server/policy/retention.ts:379  writeEvidence  writes=1  SINGLE
  one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.
  line 382  insert  in-unit-of-work  insert into tenant_deletion_evidence (id, tenant_id, request_id, scope, requested_by, executed_…

server/policy/retention.ts:425  executeDeletion  writes=13  ATOMIC
  it takes a unit of work as a parameter ⇒ all 13 statements share the transaction of the caller.
  line 502  delete  in-unit-of-work  delete from sessions where tenant_id = $1
  line 503  delete  in-unit-of-work  delete from memberships where tenant_id = $1
  line 504  delete  in-unit-of-work  delete from messages where tenant_id = $1
  line 505  delete  in-unit-of-work  delete from conversation_changes where tenant_id = $1
  line 506  delete  in-unit-of-work  delete from read_audit_events where tenant_id = $1
  line 507  delete  in-unit-of-work  delete from conversations where tenant_id = $1
  line 508  delete  in-unit-of-work  delete from customers where tenant_id = $1
  line 530  update  in-unit-of-work  update deletion_requests set status = 'executed', executed_at = now() where id = $1
  line 542  delete  in-unit-of-work  delete from audit_events where tenant_id = $1
  line 544  delete  in-unit-of-work  delete from retention_policies where tenant_id = $1
  line 576  delete  in-unit-of-work  delete from tenants where id = $1
  line 585  update  in-unit-of-work  update tenants set status = 'deleted' where id = $1
  line 592  insert  in-unit-of-work  insert into audit_events (tenant_id, actor_id, operation, result, detail) values ($1,$2,'privac…
```

## ② المسارات التي ليست سليمة

جدول الحارس أعلاه سليم كلّه: لا صف فيه بحكم `violation`.
لكنّ الحارس يعدّ جمل SQL داخل دالة واحدة — ولا يرى معاملةَ الاستدعاء.
لذلك رسم `tools/atomicity-plan.ts` تحليلَ حدٍّ ثانٍ: كل نداء `#audit` في `server/` يقع **خارج** كل استدعاء `UnitOfWork.run` ⇒ فحدث التدقيق يُكتب في معاملة مستقلّة عن معاملة الكتابة التي يسجّلها ⇒ رميةٌ بينهما تترك الكتابة بلا أثر.
الأمر `ب` أعطى `11` حالة بهذا الاسم `split-transaction`.
الكتابة نفسها ذرّية (داخل وحدتها) — الانشقاق بين **الكتابة** و**أثرها** هو العيب.

| `file:line` | الدالة | الكتابات | الحكم | السبب |
|---|---|---|---|---|
| `server/api/server.ts:1435` | `#createCustomer` | ١ | `split-transaction` | الحدث `customer.create` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:1491` | `#createConversation` | ٥ | `split-transaction` | الحدث `conversation.create` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:1593` | `#appendMessage` | ٤ | `split-transaction` | الحدث `conversation.write` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:1697` | `#updateState` | ٤ | `split-transaction` | الحدث `conversation.state.update` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:1772` | `#assign` | ٤ | `split-transaction` | الحدث `conversation.assign` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:2223` | `#createTicket` | ٢ | `split-transaction` | الحدث `ticket.create` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:2469` | `#updateTicket` | ٢ | `split-transaction` | الحدث `(متغيّر)` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:2776` | `#updateCrmCustomer` | ١ | `split-transaction` | الحدث `crm.customer.update` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:3010` | `#sendReply` | ٤ | `split-transaction` | الحدث `inbox.reply` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:3075` | `#writeRetention` | ١ | `split-transaction` | الحدث `retention.write` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |
| `server/api/server.ts:3101` | `#previewDeletion` | ١ | `split-transaction` | الحدث `privacy.delete.preview` يُكتب في معاملة أخرى ≠ معاملة الكتابة التي يسجّلها |

عدد الصفوف: ١١.
كلّها في ملف واحد: `server/api/server.ts` — وهو ملف لا تملكه هذه المهمة ولا يجوز لمسه.

## ③ أصغر إصلاح لكل مسار

الإصلاح واحد في الجوهرة لكل المسارات الـ١١: **نقل سطر `#audit` إلى داخل استدعاء `UnitOfWork.run`، وكتابته عبر وحدة العمل نفسها**.
لا حاجة لتأخذ الدالة `UnitOfWork` كوسيط جديد — هي تملكه أصلاً داخل الاستدعاء.
ولا حاجة لدمج جمل — الحدث جملة `insert` واحدة سليمة بذاتها.
الشكل العام: سطر `#audit` ينتقل من **بعد** `});` إلى **قبل** `return` داخل الاستدعاء، ويصير `await this.#auditIn(uow, …)` بدل `await this.#audit(tenantId, …)`.

| `file:line` | الدالة | سطر `#audit` | سطر `UnitOfWork.run` | أصغر إصلاح |
|---|---|---|---|---|
| `server/api/server.ts:1435` | `#createCustomer` | ١٤٣٥ | ١٤٢٦ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:1491` | `#createConversation` | ١٤٩١ | ١٤٥٣ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:1593` | `#appendMessage` | ١٥٩٣ | ١٥٣٢ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:1697` | `#updateState` | ١٦٩٧ | ١٦٤٧ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:1772` | `#assign` | ١٧٧٢ | ١٧٣٦ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:2223` | `#createTicket` | ٢٢٢٣ | ٢١٣٥ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:2469` | `#updateTicket` | ٢٤٦٩ | ٢٣٥٧ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:2776` | `#updateCrmCustomer` | ٢٧٧٦ | ٢٧٣١ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:3010` | `#sendReply` | ٣٠١٠ | ٢٩٦٥ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:3075` | `#writeRetention` | ٣٠٧٥ | ٣٠٦٨ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |
| `server/api/server.ts:3101` | `#previewDeletion` | ٣١٠١ | ٣٠٩٨ | انقل `#audit` إلى داخل الاستدعاء ⇒ `await this.#auditIn(uow, …)` |

الرقعة تسكن في `proposed/audit-in-the-same-transaction.patch` — **هي للتطبيق اليدوي من المشرف**، والمهمة لا تلمس `server/api/server.ts`.
الرقعة تضيف `#auditIn(uow, …)` وتكتب نفس جملة `insert into audit_events` عبر `uow` (فيأخذ `tenant_id` من وحدة العمل نفسها لا من حدثٍ عابر).
`git apply --check proposed/audit-in-the-same-transaction.patch` من جذر المستودع أعطى كود خروج `0` — أي أنّ الرقعة تنطبق بلا تعارض.
`proposed/make-audit-patch.py` هو المولّد الذي أنتج الرقعة، لمن أراد إعادة توليدها بعد أي تغيير.

### ما الذي يتغيّر بعد التطبيق

الأمر `ج` على نسخة خردة داخل المجلد (لا على المستودع) أعطى: `17 cases` و`split-transaction 0` و`violation 0`.
أي أنّ Cases تنزل من ٢٨ إلى ١٧، وحالات الانشقاق تنزل من ١١ إلى صفر، والحارس يبقى خارج ١ على الشجرة بعد الرقعة.

## ④ حدود ما قِسْنا

- الحارس يعدّ **جمل SQL** داخل دالة واحدة؛ لا يعرف وحدةَ عمل بمُعامل يستقبلها عبر وسيط غير مُسمّى.
- الحدّ المعتمد هو `server/db/unit-of-work.ts` والصف `UnitOfWork` مع `run` و`runAsOwner`.
- مجلدات `migrations` مستثناة من الفحص عمدًا — المخطط لا يُعدَّل ولا يُفحص.
- ما لم يمرّ على الحارس: أي كتابة تُبنى عبر دمج نصوص خارج القالب النصّي (لا نصّ يبدأ بـ`insert` ولا `update` ولا `delete`).
- في هذه الشجرة لا وجود لمثل هذا الدمج: `grep -rnE "(sql|text|stmt|query)\s*(\+=|=)\s*['\"\`]" --include="*.ts" server src` (بلا `/migrations/`) أعطى صفر سطر.
- والاستثناء الوحيد الذي يُبنى بالدمج هو `server/crm/queries.ts:316` — قالب يبدأ بـ`update customers` ⇒ فالحارس رأه رغم الدمج.
- لم يُشغَّل أي اختبار في هذه المهمة، ولم يتّصل شيء بقاعدة بيانات.

## ⑤ يحتاج قرار المالك

- هل تُطبَّق رقعة `#auditIn` على `server/api/server.ts`؟ هي تُغيّر سلوك التدقيق: الحدث يُسجَّل الآن مع الكتابة نفسها، فإن كانت الكتابة ترتدّ فلا أثر يُكتب.
- `#updateTicket` يسجّل حدثه باسم متغيّر — يستحقّ تسمية صريحة قبل الرقعة.
- إبقاء `#audit` القائمة كما هي للحدث `denied` مقبول؟ الرفض لا كتابة، فتبقى معاملته مستقلّة.
