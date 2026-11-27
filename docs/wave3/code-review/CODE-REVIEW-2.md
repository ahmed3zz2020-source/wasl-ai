# مراجعة الكود الثانية — «واسل إيه آي» — تمرير مستقل

> **نوع الوثيقة**: مراجعة كود وأمان فعلية بأدلة — قراءة فقط — لم يُعدَّل أي سطر من كود المنتج.
> **الشجرة المراجَعة**: `/workspace/wasl-ai` — الفرع `main` — `e3b4b07` — الشجرة نظيفة.
> **المجال**: `server/` كاملاً — `src/core/` — `server/knowledge/` — `server/ui/` — `server/db/migrations/`.
> **ممنوع**: لم يُشغَّل `npm test` ولا `npm run test:*` ولا e2e — ولم تُمسّ المنفذ ٨٧٨٧ ولا PostgreSQL.
> **العلاقة بالمراجعة السابقة**: `docs/REVIEW-060-COMPREHENSIVE-REVIEW.md` و`docs/quality-pilot-package/code-review-findings.md`.
> كل ملاحظة هنا إما جديدة أو تُظهر أن إصلاحاً سابقاً لم يكتمل — ولم يُعَدّ أي ملاحظة سليمة.

---

## ٠. الخلاصة في ٣٠ ثانية

- **٩ ملاحظات** — **١ عالية** · **٥ متوسطة** · **٣ منخفضة**.
- التسع كلها مؤكَّدة بقراءة السطر، وأربع منها بمسار تنفيذ أو استعلام مذكور بالحرف.
- **أسوأ ملاحظة**: نطاق دور الموظف غير مطبَّق على عائلة مسارات `/api/conversations` — فيقرأ الموظف نصّ رسائل كل عملاء شركته بتجاوز قاعدة M-76 المعلَنة في الكود نفسه.
- لم أجد حقن SQL في `server/` ولا في `src/core/` — كل قيمة عميل تصل كمعامل مربوط.
- عزل الشركات سليم على مستوى الجداول: `ENABLE` ثم `FORCE ROW LEVEL SECURITY` على كل جدول مستأجر، ودور الطلب `nobypassrls`.
- عقد الخطأ نظيف بعد إصلاح الموجة الثانية: العميل لا يستقبل نصّ المحرك ولا أثر المكدس ولا رسالة داخلية.
- **ثلاث ملاحظات من التسع تُكمل إصلاحاً سابقاً غير مكتمل**: R2-04 وR2-05 وR2-08.
- ثلاث ملاحظات من ملاحظات المراجعة السابقة ما زالت مفتوحة (وهي قرارات مالك) — وستٌّ أُصلحت في الموجة الثانية وتأكّد أن إصلاحها سار، وأحداها (رقم ٨) أُصلح جزئياً ⇒ انظر R2-04.

---

## ١. جدول الملاحظات (مرتَّب بالخطورة، ثم بالأثر داخل الدرجة الواحدة)

| # | الملاحظة | الموضع | الخطورة |
|:-:|---|---|:-:|
| R2-01 | نطاق دور الموظف غير مطبَّق على مسارات المحادثات وقائمة العملاء | `server/api/server.ts:1180` · `:1196` · `:1216` · `:1234` · `:1267` | **عالية** |
| R2-04 | إصلاح الملاحظة الثامنة السابق ناقص: سرّ افتراضي منشور باقٍ في ملف `staging` | `server/config.ts:98` · `:299` · `server/db/setup.ts:294` | متوسطة |
| R2-02 | تصدير التذاكر يُقصّ عند ٢٠٠ صفّ بصمت — والحارس المعلن لا يطلق | `server/api/server.ts:122` · `:1831` · `server/tickets/queries.ts:211` | متوسطة |
| R2-05 | `POST /api/customers` يكتب فوق البيانات بصمت ويردّ دائماً ٢٠١ | `server/api/server.ts:1286` | متوسطة |
| R2-06 | نطاق الحذف نصٌّ حرّ من العميل بلا مجموعة مغلقة | `server/api/server.ts:2941` · `server/policy/retention.ts:357` | متوسطة |
| R2-03 | `POST /api/conversations` لا يتحقق أن العميل من الشركة نفسها | `server/api/server.ts:1308` · `:1315` | متوسطة |
| R2-07 | ستّ قراءات بلا حدّ أعلى — وثلاث قوائم بلا ترقيم | `server/api/server.ts:1268` · `:1217` · `:1235` · `server/inbox/queries.ts:251` · `server/policy/retention.ts:417` | منخفضة |
| R2-08 | `data_class` غير معلَن يُقبَل في إنشاء العميل | `server/api/server.ts:1285` | منخفضة |
| R2-09 | تاريخ انتهاء العضوية معلَن في الواجهة وغير محمَّل من القاعدة | `server/api/server.ts:490` · `server/auth/registry.ts:27` | منخفضة |

---

## ٢. الملاحظات بالتفصيل

التفاصيل أدناه بترتيب المعرّف `R2-01` إلى `R2-09` — والترتيب في الجدول أعلاه هو ترتيب الأثر.

### R2-01 — نطاق دور الموظف غير مطبَّق على مسارات المحادثات وقائمة العملاء — **عالية**

**الموضع** — `server/api/server.ts:1174-1188` — `#listConversations`:

```ts
    const rows = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const result = await uow.query(
        `select ref, state, assignee_actor_id, version, updated_at from conversations order by updated_at desc limit 200`,
      );
      return result.rows;
    });
```

`server/api/server.ts:1210-1226` — `#readMessages`:

```ts
    const rows = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const result = await uow.query(
        `select message_ref, conversation_ref, channel, direction, sender, recipient, body, occurred_at, stored_at
           from messages where conversation_ref = $1 order by occurred_at asc`,
        [ref],
      );
      return result.rows;
    });
```

`server/api/server.ts:1262-1272` — `#listCustomers`:

```ts
    const rows = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const result = await uow.query(`select id, display_name, data_class, created_at from customers order by id asc`);
      return result.rows;
    });
```

**المقابل المطبَّق فعلاً** — `server/api/server.ts:562-565` — القاعدة نفسها موجودة في الخادم:

```ts
  #withinRoleScope(context: RequestContext, assigneeActorId: string | null): boolean {
    if (context.session.role !== 'agent') return true;
    return assigneeActorId === context.session.actorId;
  }
```

`server/inbox/queries.ts:117` — نفس القاعدة داخل SQL:

```ts
  const scopeClause = roleScopeClause(filters.role, filters.actorId, 'c.assignee_actor_id', add);
```

`src/core/agent-queue.ts:246` — القاعدة في النواة:

```ts
    if (ownOnly && assignee !== context.actorId) continue;
```

**لماذا هي مشكلة** — استدعاء `#withinRoleScope` يحدث في أربعة مواضع فقط: `server/api/server.ts:1402` و`:1518` و`:1603` و`:2822` — وكلها مسارات **كتابة**. لا استدعاء واحد في أي مسار **قراءة** من عائلة `conversations` ولا في `#listCustomers`. والشروط في `#readConversation` (`:1196`) و`#readChanges` (`:1234`) مطابقة تماماً: `where ref = $1` بلا شرط النطاق.

والقاعدة مقصودة ومعلَنة في الكود نفسه — `server/api/server.ts:1397-1401`:

> It is applied to EVERY path (the detail and every write) — a path can never be wider than the list.

وهذا التعليق يصف `#appendMessage` فقط، بينما `#readConversation` و`#readMessages` في نفس الملف يخالفان ما يقوله.

**الأثر** — دور `agent` يحمل `conversation.list` و`conversation.read` (`src/core/capability.ts:87-92`). فيستطيع الموظف:

- `GET /api/conversations` — كل محادثات الشركة، ومع كل صفّ `assignee_actor_id` (أي: من يعمل على ماذا).
- `GET /api/conversations/{ref}` — تفاصيل محادثة ليست مُسندة إليه.
- `GET /api/conversations/{ref}/messages` — **نصّ رسائل العميل** (العمود `body`).
- `GET /api/conversations/{ref}/changes` — سجلّ تغييرات المحادثة.
- `GET /api/customers` — كل عملاء الشركة (الاسم والتصنيف والوقت).

كل ذلك **داخل الشركة** — فالعزل بين الشركات سليم — لكن قاعدة «الموظف يرى ما أُسند إليه فقط» (M-76) تنكسر على هذه العائلة وحدها. والنتيجة بيانات شخصية: نصّ رسالة العميل.

**الدليل على أن الاختبار لا يغطّي** — `tests/server/foundation-access-scope.test.ts:106-133`: كل فحوص النطاق على `/api/inbox/...` (SC-01 وSC-02 وSC-03). لا فحص واحد على `/api/conversations`. و`tests/server/foundation-inbox.test.ts` يغطّي عائلة الوارد فقط. — العيب لا يستطيع الاختبار أن يوقفه.

**أصغر إصلاح آمن** — طبّق النطاق **داخل الاستعلام** لا بعده (فالفحص بعد القراءة يمنع الردّ ولا يمنع تحميل الصفّ في الذاكرة):

- `#listConversations` و`#readConversation` و`#readChanges`: أضف `and assignee_actor_id = $2` عندما يكون الدور `agent` — بنفس نمط `roleScopeClause` في `server/inbox/queries.ts:89`.
- `#readMessages`: لا بدّ من الانضمام على `conversations` للحصول على المُسنَد إليه، أو استدعِ `#readConversation` أولاً — لأن `#readMessages` يقرأ الرسائل بمُعامل `conversation_ref` وحده.
- `#listCustomers`: أضف `exists (select 1 from conversations c where c.tenant_id = customers.tenant_id and c.customer_id = customers.id and c.assignee_actor_id = $2)` — وهو نفس البند في `server/crm/queries.ts:90-95`.

**كيف يثبت الاختبار الإصلاح** — أضف بعد SC-02 في `tests/server/foundation-access-scope.test.ts` فحصاً جديداً:

- `GET /api/conversations` بجلسة الوكيل — لا تحوي `refs` مرجع المحادثة غير المسندة إليه.
- `GET /api/conversations/{refOther}` — الحالة ٤٠٤.
- `GET /api/conversations/{refOther}/messages` — الحالة ٤٠٤ ولا حقل `body` في الردّ.
- `GET /api/customers` بجلسة الوكيل — لا تحوي صفوف عملاء محادثات غير مسندة إليه.

---

### R2-02 — تصدير التذاكر يُقصّ عند ٢٠٠ صفّ بصمت — **متوسطة**

**الموضع** — `server/api/server.ts:122`:

```ts
const EXPORT_LIMIT = 5000;
```

`server/api/server.ts:1822`:

```ts
      limit: EXPORT_LIMIT,
```

`server/api/server.ts:1831`:

```ts
    if (page.total > EXPORT_LIMIT) {
```

`server/tickets/queries.ts:211`:

```ts
  const limit = add(Math.max(1, Math.min(filters.limit, 200)));
```

**لماذا هي مشكلة** — طبقة الاستعلام تقصّ **كل** طلب عند ٢٠٠ صفّ مهما طُلب منها. التصدير يطلب ٥٠٠٠ — يأخذ ٢٠٠. والحارس يقارن `page.total` (العدد الحقيقي، بلا قصّ) بـ ٥٠٠٠ — فشركة فيها ٣٠٠ تذكرة **تمرّ الحارس** ويُرسل ملفها مقصوصاً عند ٢٠٠ صفّ.

**الأثر** — الملف يُقصّ في منتصفه بلا تنبيه، وهو عكس ما يعده التعليق في `server/api/server.ts:1789-1791`: أن يُبلَّغ الموظف بأنه يضيّق البحث بدل أن يستلم ملفاً مقصوصاً في المنتصف. الحدّان (٢٠٠ و٥٠٠٠) لا يلتقيان أبداً: إما يقصّ الملف صامتاً، أو يرفض الحارس. كما أن التدقيق يسجّل `{ target: 'export', count: page.rows.length }` (`server/api/server.ts:1853-1861`) — يسجّل ٢٠٠، فلا أثر للصفوف الساقطة في السجلّ.

**ملاحظة عن الدليل** — مسار التصدير **مغطّى** في `tests/ui/tickets-capabilities.test.ts:421-483` (عزل الشركة · حماية الخلايا · نطاق الموظف) — لكن **لا واحد من هذه الفحوص يتحقق من عدد الصفوف**، وهيكل الاختبار أصغر بكثير من ٢٠٠ تذكرة — ⇒ ⇒ فالقصّ يمرّ أمامها صامتاً.

**أصغر إصلاح آمن** — اجعل الحدّين واحداً. الأصغر حجماً: عدّل `EXPORT_LIMIT` في `server/api/server.ts:122` إلى ٢٠٠ — عندها يطلق الحارس `export_too_large` كما هو معلن (`server/api/server.ts:1846`). وهو أفضل من تمرير سقف منفصل إلى `listTickets` لأن تغيير عدد واحد أقلّ خطراً من تغيير دالة.

**كيف يثبت الاختبار الإصلاح** — زرع ٢٠١ تذكرة في شركة، ثم `GET /api/tickets/export` — إمّا الحالة ٤٠٠ مع الرمز `export_too_large`، أو ملف فيه ٢٠١ صفّ. والحاضر: ملف فيه ٢٠٠ صفّ وصمت. ويلزم فحص ثانٍ بـ ٢٥٠ تذكرة ليُثبت أن الحدّ الجديد هو ٢٠٠ لا ٥٠٠٠.

---

### R2-03 — إنشاء محادثة لا يتحقق أن العميل من الشركة نفسها — **متوسطة**

**الموضع** — `server/api/server.ts:1308`:

```ts
    const customerId = asString(body['customer_id']);
```

`server/api/server.ts:1315-1321`:

```ts
        const inserted = await uow.query(
          `insert into conversations (tenant_id, ref, customer_id, state, version, updated_at)
           values ($1,$2,$3,'new',1, now())
           on conflict (tenant_id, ref) do nothing
           returning ref, customer_id, state, assignee_actor_id, version, updated_at`,
          [context.session.tenantId, ref, customerId],
        );
```

**المقابل الصحيح** — مسار التذاكر يفحص — `server/api/server.ts:1993-1999`:

```ts
        const customer = await uow.query<{ id: string }>(
          `select id from customers where tenant_id = $1 and id = $2`,
          [context.session.tenantId, customerId],
        );
        if (customer.rowCount === 0) {
          throw new Error('customer_not_found');
        }
```

**المخطط** — `server/db/migrations/001_foundation.sql:79`:

```sql
  id            text PRIMARY KEY,
```

`server/db/migrations/001_foundation.sql:89`:

```sql
  customer_id        text REFERENCES customers(id) ON DELETE SET NULL,
```

**لماذا هي مشكلة** — `customers.id` مفتاح أساسي **عالمي** لا مقيَّد بالشركة. والقيد الأجنبي في `conversations` عالمي أيضاً.— فممرّر شركة-ب ينشئ محادثة تشير إلى عميل شركة-أ، والقيد الأجنبي يُشبع لأن العميل موجود في الجدول — فينجح الإدراج.

**الأثر**

1. **كاشف وجود عبر الحدود**: معرّف غير موجود — انتهاك القيد `23503` — `databaseStatus` في `server/api/server.ts:241` يحوّله إلى ٤٠٩. ومعرّف موجود في شركة أخرى — ٢٠١. ومعرّفات البذرة ثابتة ومعلومة: `cus_alpha_1` و`cus_alpha_2` (`server/db/setup.ts:210-211`) — فشركة-ب تقدر تتحقق من وجود عميل في شركة-أ (ردّ واحد يميّز ٢٠١ عن ٤٠٩).
2. **أثر عابر للحدود**: `ON DELETE SET NULL` يعني أن حذف العميل في شركة-أ **يفرّغ `customer_id` في صفّ محادثة يتبع شركة-ب** — أي تعديل فرضته شركة-أ على بيانات شركة-ب.

**الحدّ — وهو مهم** — لا تسرّب قراءة. `readCustomer` (`server/crm/queries.ts:221-227`) يربط `cu.tenant_id = $1`، و`listInboxConversations` (`server/inbox/queries.ts:164-165`) يربط `cu.tenant_id = c.tenant_id` — اسم العميل من شركة أخرى لا يظهر. عزل الصفوف سليم؛ العيب في تكامل المرجع.

**أصغر إصلاح آمن** — نفس فحص مسار التذاكر، داخل نفس المعاملة وقبل الإدراج: استعلام `select id from customers where tenant_id = $1 and id = $2`، وإن لم يوجد صفّ فرجّع ٤٠٤ بالرمز `customer_not_found`. لا مساس بالمخطط ولا بـ`src/core/`.

**كيف يثبت الاختبار الإصلاح** — بجلسة شركة-ب: `POST /api/conversations` بـ `customer_id` يخصّ شركة-أ — الحالة ٤٠٤ بالرمز `customer_not_found`، لا ٢٠١. وبمعرّف غير موجود إطلاقاً — ٤٠٤ أيضاً (لا ٤٠٩). والفرق بين الحالتين هو ما يثبت انعدام الكاشف.

---

### R2-04 — إصلاح الملاحظة الثامنة السابق ناقص: السرّ الافتراضي باقٍ في ملف `staging` — **متوسطة**

**الموضع** — `server/config.ts:98`:

```ts
const DEFAULT_TEST_PASSCODE = 'wasl-local-test';
```

`server/config.ts:299-303`:

```ts
    testPasscode: requireString(
      env['WASL_TEST_PASSCODE'] ?? DEFAULT_TEST_PASSCODE,
      'test_passcode_missing',
      'WASL_TEST_PASSCODE is required',
    ),
```

`server/db/setup.ts:294-302`:

```ts
          `insert into users (id, display_name, email, status, passcode_hash)
```

و`hashPasscode(testPasscode),`

**الحارس الوحيد الموجود** — `server/api/server.ts:165-171`:

```ts
function withoutLocalPasscode(text: string, contentType: string, profile: ServerProfile): string {
  if (profile !== 'staging') return text;
  if (!contentType.includes('text/html') && !contentType.includes('javascript')) return text;
  return text
    .replace(/ value="wasl-local-test"/g, '')
    .replace(/passcode: 'wasl-local-test'/g, "passcode: ''");
}
```

**لماذا هي مشكلة** — إصلاح الموجة الثانية أزال **القيمة المعروضة** من الصفحة في ملف `staging` — ولم يمسّ **السرّ نفسه**. القيمة الافتراضية بقيت ثابتة ومعروفة في المستودع، وكل حساب مبذور يحملها في كل الملفات بما فيها `staging` (لأن `loadConfig` لا يشترط `WASL_TEST_PASSCODE`). والصفحات ما زالت تُشحن فيها قائمة الشركات والمستخدمين: `server/ui/crm.html:24` و`:32`، `server/ui/inbox.html:24` و`:32`، `server/ui/tickets.html:24` و`:32`، `server/ui/app.js:18-22`.

**الأثر** — في الملف الذي يصفه المشروع بأنه المواجه للخارج: من يفتح الصفحة يجد الشركة والمستخدم مكتوبين، والسرّ نفسه هو (`wasl-local-test`) وهو منشور في المستودع — فكل حساب مبذور في ذلك المضيف قابل للدخول بمعرّف معروف. تغيير ما يُعرض على الصفحة لا يغيّر ما يقبله الخادم.

**الحدّ** — الملف `staging` ليس نشراً في ذاته (`server/config.ts:12-15`) — فالخطر هو الاستعداد لا التشغيل الفعلي. — لكنّه بالضبط هو البند الذي يفتح الباب، وإصلاح الموجة الثانية لمسه.

**أصغر إصلاح آمن** — في ملف `staging` لا يُقبَل سرّ افتراضي: اقبل `WASL_TEST_PASSCODE` أو ارفض الإقلاع برمز معلن (`ConfigError`). أما قيمة `testPasscode` نفسها فيبقى لها ما كانت عليه في الملفين المحليين — فهي بيانات تجريبية معلنة ومقصودة هناك. التصحيح في `server/config.ts` وحده.

**كيف يثبت الاختبار الإصلاح** — فحص إعداد: `loadConfig` في ملف `staging` برفع `WASL_TEST_PASSCODE` يرمي `ConfigError` بالرمز `test_passcode_missing` — والحاضر يقبل القيمة الافتراضية بصمت. وفحص إقلاع: خادم `staging` مبذور بحساب وكلمة `wasl-local-test` يرفض تسجيل الدخول.

---

### R2-05 — إنشاء العميل يكتب فوق البيانات بصمت ويردّ دائماً ٢٠١ — **متوسطة**

**الموضع** — `server/api/server.ts:1286-1297`:

```ts
    const id = asString(body['id']) ?? `cus_${crypto.randomBytes(6).toString('hex')}`;
    const row = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const result = await uow.query(
        `insert into customers (id, tenant_id, display_name, data_class) values ($1,$2,$3,$4)
         on conflict (id) do update set display_name = excluded.display_name, data_class = excluded.data_class
         returning id, display_name, data_class, created_at`,
        [id, context.session.tenantId, displayName, dataClass],
      );
      return result.rows[0] ?? null;
    });
```

**لماذا هي مشكلة** — `on conflict (id) do update` يجعل المسار **كتابة فوق** (`upsert`) لا إنشاءً. ومعرّف العميل في الجدول مفتاح أساسي عالمي (`server/db/migrations/001_foundation.sql:79`) — فالمفتاح في `on conflict` عامّ لا مقيَّد بالشركة.

**الأثر**

1. **داخل الشركة**: تكرار `POST` بالمعرّف نفسه يكتب فوق `display_name` و`data_class` للعميل القائم — والاستجواب ٢٠١ «تمّ». وتغيير `data_class` يغيّر تصنيف الاحتفاظ المطبَّق على العميل (مفتاح سياسات الاحتفاظ هو `(tenant_id, data_class)` — `server/db/migrations/001_foundation.sql:152-159`) — فيمكن لطلب عادي أن يخفض تصنيف عميل من `regulated` إلى `standard` بصمت. ولا يوجد مسار آخر يغيّر `data_class` بعد الإنشاء: مسار التحديث `server/api/server.ts:2536-2578` يسمح بـ `display_name` و`email` و`phone` فقط.
2. **عبر الشركات**: لو كان المعرّف محجوزاً في شركة أخرى، لا يكتب التحديث صفّ الشركة الأخرى (سياسة العزل تمنع) — الجملة لا تُحدّث صفّاً — `returning` لا يعيد شيئاً — `result.rows[0] ?? null` يعيد `null` — والاستجواب **٢٠١ بجسم `customer: null`**. أي أن الكود **لا يفحص `rowCount` أبداً** — الفشل صامت.

**ملاحظة عن الدليل** — سلوك `ON CONFLICT DO UPDATE` تحت سياسة العزل في PostgreSQL لم يُقَس هنا (ممنوع لمس القاعدة) — الجملة المتعلّقة به تُوصف كسلوكٍ محتمل لا كمرصود. والمرصود من قراءة الكود قاطع: **غياب فحص `rowCount`**.

**أصغر إصلاح آمن** — افحص `rowCount`: إن كان صفراً فرجّع ٤٠٩ بالرمز `customer_exists` بدل ٢٠١ بجسم فارغ. وافصل الإنشاء عن التحديث: `on conflict (id) do nothing` ثم إنشاءً صريحاً، والتحديث يمرّ بمسار التحديث الموجود (`server/crm/queries.ts:288-337`) الذي يحمل قفل `version`.

**كيف يثبت الاختبار الإصلاح** — `POST /api/customers` مرتين بنفس المعرّف — الثانية ٤٠٩ لا ٢٠١، و`display_name` لم يتغيّر، و`data_class` لم يتغيّر. ومعرّف محجوز في شركة أخرى — ٤٠٩ لا ٢٠١ بجسم `customer: null`.

### R2-06 — نطاق الحذف نصٌّ حرّ من العميل بلا مجموعة مغلقة — **متوسطة**

**الموضع** — `server/api/server.ts:2940-2944`:

```ts
    const body = asRecord(parseJson(await readBody(req)));
    const scope = asString(body['scope']) ?? 'tenant_data';
    const preview = await UnitOfWork.run(this.#pool, context.session.tenantId, (uow) =>
      previewDeletion(uow, context.session.tenantId, context.session.actorId, scope),
    );
```

`server/policy/retention.ts:125-134` — `previewDeletion` يقبل `scope` بلا أي فحص.

`server/policy/retention.ts:357`:

```ts
  if (scope === 'tenant_full') {
```

**المخطط** — `server/db/migrations/001_foundation.sql:160-169` — جدول `deletion_requests`: عمود `scope` نصّي **بلا `CHECK`**، على خلاف عمود `status` الذي له `CHECK (status IN ('previewed', 'executed'))`.

**لماذا هي مشكلة** — النطاق الذي يفرّق بين الحذف الكامل والحذف الجزئي **نصٌّ حرّ** من العميل. والقاعدة صريحة: `tenant_full` وحدها تختار المسار الكامل، وكل ما عداها يسلك المسار الجزئي بصمت. خطأ إملائي واحد أو مسافة زائدة أو `Tenant_Full` — حذف جزئي بدل كامل.

**الأثر** — الخطر هنا مادي لا نظري: المسار الجزئي يحذف المحتوى ويبقي صفّ الشركة وشراء الجوار (`.local`) — `server/policy/retention.ts:389-401`. والاستجواب يعيد النطاق كما استُعمل (`server/api/server.ts:2973`) — فيبدو للعميل أن ما طلبه هو ما نُفّذ، بينما النطاق المحفوظ في قاعدة البيانات مختلف. ولا فحص في أي طبقة: لا التطبيق، ولا `assertDataClass`، ولا القاعدة.

**الحدّ** — الوصول محميّ: `privacy.delete` للمالك وحده (`src/core/capability.ts:60`)، و`executeDeletion` يتحقق من عضوية المنفِّذ (`server/policy/retention.ts:318-327`). — فلا يُستغلّ الخلل ليرفع أحد الصلاحيات.

**أصغر إصلاح آمن** — في `#previewDeletion` تحقّق من النطاق مقابل مجموعة مغلقة (`tenant_data` و`tenant_full`) قبل النداء، وأعد ٤٠٠ بالرمز `scope_invalid`. ومثله في `#executeDeletion`: يقرأ النطاق من صفّ الطلب لا من العميل، لكن الفحص عند التنفيذ يحوّل أي صفّ قديم (أو أي صفّ أُدخل من مسار آخر) إلى رفض صريح بدل حذف جزئي صامت.

**كيف يثبت الاختبار الإصلاح** — `POST /api/privacy/deletion/preview` بـ `scope: "tenant_full "` (مسافة زائدة) — الحالة ٤٠٠ بالرمز `scope_invalid`، ولا صفّ في `deletion_requests`. ومع `scope: "tenant_full"` — الحالة ٢٠٠.

---

### R2-07 — ستّ قراءات بلا حدّ أعلى — **منخفضة**

**المواضع**

| الملف · السطر | الاستعلام | الملاحظة |
|---|---|---|
| `server/api/server.ts:1268` | `select id, display_name, data_class, created_at from customers order by id asc` | لا `limit` ولا معامل ترقيم في الطلب — كل عملاء الشركة في ردّ واحد |
| `server/api/server.ts:1217-1219` | كل رسائل محادثة | بلا حدّ |
| `server/api/server.ts:1235-1237` | كل تغييرات محادثة | بلا حدّ |
| `server/inbox/queries.ts:251-256` | رسائل المحادثة في الوارد | بلا حدّ |
| `server/crm/queries.ts:240-260` | محادثات العميل في صفحة العميل | بلا حدّ |
| `server/tickets/queries.ts:360-366` | سجلّ تغييرات التذكرة | بلا حدّ |
| `server/policy/retention.ts:417-421` | خمسة `select *` | بلا حدّ، في ردّ واحد |

**لماذا هي مشكلة** — المسارات التي لها حدّ متّسق: `server/api/server.ts:1182` (٢٠٠) · `server/tickets/queries.ts:211` (٢٠٠) · `server/crm/queries.ts:142` (٢٠٠) · `server/inbox/queries.ts:148` (٢٠٠). — الفجوة في عائلة `conversations` وعائلة العملاء لا في باقي المشروع.

**الأثر** — شركة فيها عدد كبير من السجلات تُرجع ردّاً بحجم قاعدة البيانات، يُبنى كاملاً في الذاكرة قبل الإرسال. وأشدّها `GET /api/customers` لأنه **لا يقبل ترقيماً أصلاً** — فليس للعميل وسيلة يطلب بها صفحة، وليس للحارس `queryNumber` ما يحميه.

وحالة التصدير (`server/policy/retention.ts:417-421`) أشدّ من ناحية شكل الردّ: `select *` يجعل **شكل التصدير هو شكل الجدول** — أي عمود يُضاف لاحقاً (ملاحظة داخلية أو بريد أو رقم) يدخل ملف التصدير تلقائياً بلا مراجعة.

**أصغر إصلاح آمن**

- `GET /api/customers`: يقبل `limit` و`offset` بنفس حارس `queryNumber` في `server/api/server.ts:301`، وحدّ ٢٠٠ كسائر القوائم.
- قراءات الرسائل والتغييرات: حدّ أعلى معلن (٢٠٠) مع ترتيب حتمي موجود أصلاً.
- التصدير: `select` بأعمدة مسمّاة لا `select *`، وحدّ معلن يُرفض عند تجاوزه — كما يفعل مسار التذاكر في R2-02.

**كيف يثبت الاختبار الإصلاح** — زرع ٥٠٠ رسالة في محادثة، ثم `GET /api/conversations/{ref}/messages` ترجع ٢٠٠ صفّاً لا ٥٠٠ (أو ترجع ٤٠٩ معلنة). و`GET /api/customers?limit=abc` ترجع ٤٠٠ بدل خطأ قاعدة بيانات — وهو حارس `queryNumber` نفسه المستعمل في R2-02 وR2-03.

---

### R2-08 — `data_class` غير معلَن يُقبَل في إنشاء العميل — **منخفضة**

**الموضع** — `server/api/server.ts:1285`:

```ts
    const dataClass = asString(body['data_class']) ?? 'standard';
```

**المجموعة المغلقة موجودة في نفس المشروع** — `server/policy/retention.ts:20`:

```ts
export const DATA_CLASSES = ['standard', 'sensitive', 'regulated'] as const;
```

والمتحقّق منها في `server/policy/retention.ts:60-65` (`assertDataClass`) — وهو مستعمَل في مسار سياسة الاحتفاظ (`server/policy/retention.ts:87`) وغير مستعمَل في مسار إنشاء العميل.

**المخطط** — `server/db/migrations/001_foundation.sql:78-84` — عمود `data_class` نصّي بلا `CHECK`.

**لماذا هي مشكلة** — مسار الإنشاء لا يستعمل المتحقق، بينما مسار السياسة يستعمله — فأي نصّ يمرّ ويُخزَّن في العميل.

**الأثر** — عميل يُصنَّف خارج كل تصنيف معلَن، فلا سياسة احتفاظ معلنة تغطّيه (سياسات الاحتفاظ مربوطة بـ `data_class`) — يبقي خارج كل نافذة احتفاظ معروفة. والتصنيف يدخل أيضاً ملف التصدير وصفحة الـCRM.

**أصغر إصلاح آمن** — مرّر `data_class` عبر `assertDataClass` قبل الإدراج (أو استعمل `DATA_CLASSES` مباشرة)، وأعد ٤٠٠ بالرمز `data_class_invalid` عند النصّ غير المعلَن. التصحيح في `server/` وحده.

**كيف يثبت الاختبار الإصلاح** — `POST /api/customers` بـ `data_class: "sensitive_v2"` — الحالة ٤٠٠ بالرمز `data_class_invalid`، ولا صفّ في `customers`. ومع `data_class: "sensitive"` — ٢٠١.

---

### R2-09 — تاريخ انتهاء العضوية معلَن في الواجهة وغير محمَّل من القاعدة — **منخفضة**

**الموضع** — `server/api/server.ts:484-491`:

```ts
      const result = await uow.query<{
        membership_id: string;
        user_id: string;
        role: string;
        status: string;
      }>(
        `select id as membership_id, user_id, role, status from memberships where tenant_id = $1`,
        [tenantId],
      );
```

`server/auth/registry.ts:22-28`:

```ts
export interface MembershipRow {
  readonly membership_id: string;
  readonly user_id: string;
  readonly role: TrustedRole;
  readonly status: string;
  readonly expires_at?: string | null;
}
```

**المخطط** — `server/db/migrations/001_foundation.sql:55-63` — جدول `memberships` **لا عمود `expires_at` فيه** (الأعمدة: `id` · `tenant_id` · `user_id` · `role` · `status` · `created_at`).

**لماذا هي مشكلة** — الحقل معلَن في الواجهة لكن **لا استعلام واحد يملؤه** — يبقى `undefined` دائماً — و`buildMirror` يمرّر `expires_at: row.expires_at ?? null` أي `null` (`server/auth/registry.ts:64` و`:87`) — و`registry.isExpired` في `src/core/identity.ts:259-263` يُرجع دائماً `false` على مسار الخادم.

**الأثر** — **لا أثر اليوم**: لا يوجد تاريخ انتهاء في القاعدة أصلاً. لكن الفخّ موجود: من يقرأ `MembershipRow.expires_at` سيظن أن انتهاء العضوية مُطبَّق على مسار الخادم، وهو ليس. وهذا نمط نفس الفخّ الذي أنتجت فيه الملاحظة السادسة السابقة (`app.actor_id` المكتوب بلا معنى) — متغيّر يقرأه أحد ويفهمه على غير حقيقته.

**أصغر إصلاح آمن** — إمّا تُحذف الخاصية من `MembershipRow` في `server/auth/registry.ts:27` (تصريح الحقيقة، بلا مساس بالمخطط)، أو يُضاف العمود والاستعلام معاً في شريحة واحدة — وهذا **يحتاج مخططاً وموافقة المالك**، فلا يُنفَّذ هنا.

**كيف يثبت الاختبار الإصلاح** — لا يوجد اختبار ممكن بلا مخطط، وهذا بالضبط سبب بقاء الخطورة منخفضة. الاختبار المقترح **بعد** موافقة المالك: أضف العمود، ثم فحص ينشئ عضوية بتاريخ انتهاء ماضٍ ويطلب مساراً يتطلب `conversation.read` — الحالة ٤٠٣ أو ٤٠٤. وقبل ذلك: فحص ثابت يقرّر أن كل حقل في `MembershipRow` يُملأ من استعلام واحد (وإلا فالحقل زائد).

---

## ٣. ما تحققت منه ووجدته نظيفاً

هذا القسم مهم: كل سطر فيه مقروء من الكود بالسطر.

### ٣.١ عزل الشركات

- `server/db/migrations/001_foundation.sql:182-204` — كل جدول مستأجر عليه `ENABLE` ثم `FORCE ROW LEVEL SECURITY`.
- `server/db/migrations/001_foundation.sql:211-263` — سياسة واحدة لكل جدول: `tenant_id = current_setting('app.tenant_id', true)` — و`current_setting` برفع `true` ترجع `NULL` حين يغيب السياق — النتيجة `NULL` — لا صفوف — **منع افتراضي**.
- `server/db/setup.ts:71-80` — دورا `wasl_owner` و`wasl_app` بـ `nobypassrls` — دور الطلب لا يتجاوز السياسة.
- `server/db/unit-of-work.ts:76-88` — معرّف الشركة يُفحص بنمط صارم قبل أن يصل إلى `set_config`، والقيمة `true` (محلية للمعاملة) فلا تسرّب إلى الاتصال التالي.
- `server/api/server.ts:514-525` — `#requestContext`: المستأجر يأتي من صفّ الجلسة في القاعدة. **لا يوجد مسار في الخادم يقرأ معرّف شركة من ترويسة العميل** — والوحيد الذي يستقبل `tenant_id` هو `POST /api/session` وهو الدخول نفسه.
- `server/auth/sessions.ts:206-214` — حلّ الرمز يقرأ `s.id = $1 and s.token_hash = $2` تحت سياق المستأجر المشتق من الرمز — رمز شركة-أ لا يفتح صفّ شركة-ب.
- `server/auth/sessions.ts:158` — لا يُخزَّن إلا تجزئة الرمز.
- `server/policy/retention.ts:292-295` — `executeDeletion` يقرأ طلب الحذف بمعرّفه فقط، والجدول عليه عزل مُجبَّر — طلب شركة أخرى غير مرئي.
- `server/api/server.ts:1993-1999` و`:2227-2232` — إنشاء التذكرة وتحديثها يتحققان أن العميل والمُسنَد إليه من الشركة نفسها.
- `server/api/server.ts:1402` و`:1518` و`:1603` و`:2822` — كل مسار كتابة للمحادثة يطبّق نطاق الدور.
- `server/inbox/queries.ts:117` و`:224` · `server/crm/queries.ts:119` و`:217` · `server/tickets/queries.ts:134` — نطاق الدور مطبَّق داخل SQL في عائلات الوارد والـCRM والتذاكر.

### ٣.٢ الحقن والاستعلامات

- بحث على كل `server/` و`src/core/`: **لا يوجد** استعلام يبني نصّه من قيمة عميل. كل قيمة تصل كمعامل `$n`.
- الاستثناء الوحيد الذي يركّب نصاً: `server/policy/retention.ts:118` — `select count(*)::text as count from ${table}` — والجدول من قائمة ثابتة مغلقة في نفس الدالة (`server/policy/retention.ts:106-115`) — لا مدخل من عميل.
- `server/crm/queries.ts:114-117` · `server/inbox/queries.ts:111-114` · `server/tickets/queries.ts:205-208` — باني المعاملات يرفع القيمة ويعيد رقمها — ترتيب المعاملات آلي ولا يخطئ.
- الفرز كله قائمة مغلقة: `server/api/server.ts:1742` و`:2402` · `server/tickets/queries.ts:217-222` · `server/crm/queries.ts:147-152`.
- `server/api/server.ts:301-308` — `queryNumber` حارس واحد لكل `limit` و`offset`: يتأكد أن القيمة منتهية (وليس `NaN` ولا `Infinity`) ثم أنها عدد صحيح غير سالب.

### ٣.٣ عقد الخطأ

- `server/api/server.ts:266-274` — جدول الرسائل المعلن بالحالة.
- `server/api/server.ts:286-288` — `isDeclaredToken`يقبل `[a-z][a-z0-9_]{2,63}` فقط — نصّ المحرك (مسافات وعلامات ترقيم) لا يمرّ.
- `server/api/server.ts:313-329` — `clientMessageOf` و`clientCodeOf` لا يبدوان إلا رمزاً معلناً.
- `server/log.ts:29-49` — قائمة حقول مسموحة تُسقِط أي حقل ليس فيها — أي حقل جديد يسقط تلقائياً.
- `server/log.ts:52` و`:79` — القيمة التي تشبه رمز جلسة تُستبدل بـ `[redacted]`.
- `server/log.ts:15` · `server/api/server.ts:594-600` — السجل يحمل المسار **بلا** سلسلة الاستعلام، ولا جسم الطلب.

### ٣.٤ هوية الفاعل والتدقيق

- `server/auth/sessions.ts:244` — الدور الحيّ من صفّ `memberships` لا من لقطة الجلسة — تغيير الدور يسري في الطلب التالي.
- `server/api/server.ts:567-583` — `#audit` يكتب `actor_id` الحقيقي و`session_id` و`operation` و`result` و`code`.
- `server/db/unit-of-work.ts:89-98` — متغيّر `app.actor_id` **محذوف فعلاً**، والتعليق يشرح لماذا؛ وبحثي في `server/db/migrations/` وجد **ولا** سياسة ولا دالة تقرأه.
- `src/core/authorization.ts:216-251` — الفشل مغلق: الحقل الناقص أو غير المعلَن يُرفض قبل أي وصول للبيانات، ومقارنة المستأجر المعلن تتم قبل بناء السياق.
- `src/core/capability.ts:140-155` — `resolveGrantedCapabilities` = تقاطع الدور والسقف المسجَّل، والمدخل من العميل لا يدخل.

### ٣.٥ السباقات

- `server/db/repositories/persistence.ts:171-184` — قفل الصف (`for update`) قبل القراءة.
- `server/api/server.ts:1393` و`:1509` و`:1594` و`:2813` — القفل أول خطوة في كل كتابة محادثة.
- `server/db/repositories/persistence.ts:280-307` — القفل المتفائل على `version` عند الكتابة، ورفض صريح عند عدم التطابق.
- `server/api/server.ts:2218` و`:2252` — تحديث التذكرة يحمل `version` التي قُرئت ويطلب `version = $8` — لا ضياع تحديث.
- `server/tickets/queries.ts:300-316` — صفحة التذاكر في `repeatable read` — الصفوف والعدّاد والمجموع من لقطة واحدة.
- `server/api/server.ts:466-480` — قفل لكل شركة داخل العملية، وشركتان تعملان على التوازي.

### ٣.٦ وحدة المعرفة

- `server/knowledge/index-builder.ts:34-52` — قائمة الملفات: ملفات `.md` في المجلد مباشرةً، بترتيب أبجدي ثابت — الفهرس لا يعتمد على ترتيب القرص.
- `server/knowledge/index-builder.ts:56-117` — أي ملف مكسور يُرفض إجمالاً مع كل المشاكل دفعة واحدة — لا فهرس ناقص.
- `server/knowledge/parser.ts:56-192` — الترويسة مطلوبة ومغلقة، والعنوان والوسوم مطلوبان، وقائمة مفاتيح الترويسة مغلقة (`server/knowledge/parser.ts:35`).
- `server/knowledge/retriever.ts:94-103` — كسر التعادل معلن: الدرجة، ثم الملف، ثم السطر، ثم المعرّف — نفس السؤال على نفس الفهرس يعطي نفس الترتيب.
- `server/knowledge/retriever.ts:115` — `topK` مقصوص بين ١ و١٠.
- `server/knowledge/retriever.ts:122-166` و`:200-211` — ثلاثة مسارات رفض معلنة، ونصّ الرفض ثابت (`server/knowledge/retriever.ts:59`).
- `server/knowledge/answer.ts:39-49` — الرفض لا يحمل مصدراً (لا نصّ — لا اقتباس).
- `server/knowledge/answer.ts:53-56` — كل مقطع في الردّ يجلب مصدره — **لا إجابة بلا مصدر**.
- **ملاحظة**: وحدة المعرفة اليوم **غير موصولة بالواجهة** — البحث في `server/api/` و`tools/` لا يجد مستهلكاً لها خارج `tests/knowledge/`. فهي مُختبَرة لكن غير مربوطة بمسار محادثة.

### ٣.٧ المتصفح

- البحث في `server/ui/*.js`: **لا يوجد** `innerHTML` ولا `outerHTML` ولا `insertAdjacentHTML` ولا `document.write` ولا `eval` ولا `new Function`. كل قيمة تُكتب بـ `textContent` (٤٤ سطراً في `inbox.js` · ٦٤ في `tickets.js` · ٤٢ في `crm.js` · ٢ في `app.js`).
- `server/ui/crm.js:540` و`:564` · `server/ui/inbox.js:906` و`:924` · `server/ui/tickets.js:961` — كل `href` مسار داخلي مع `encodeURIComponent` على القيمة — لا `javascript:` ولا عنوان خارجي.
- البحث في `server/ui/`: لا يوجد أي `fetch` بعنوان مطلق — الأربعة كلها مسارات نسبية.
- البحث في `server/ui/`: لا يوجد أي `console.log` ولا `console.error`.
- `server/ui/inbox.js:122` · `server/ui/crm.js:64` · `server/ui/tickets.js:64` — الرمز في `sessionStorage` (يموت مع التبويب) لا في `localStorage`.
- `server/ui/tickets.js:840` و`:862` — التذكيرات في `localStorage` وهي ملاحظات محلية مربوطة بالشركة.

### ٣.٨ الأسرار

- `server/config.ts:168` و`:281` — سرّ المالك لا يعود إلى سرّ التطبيق، ورابط المالك `null` حين يغيب السرّ — إصلاح الملاحظة الخامسة السابق **سار**.
- `server/auth/sessions.ts:71-73` — لا يُخزَّن إلا تجزئة `sha256` للرمز.
- `server/auth/password.ts:26` و`:57` — الاشتقاق `scrypt` بملح عشوائي لكل نداء، والطول ثابت والمقارنة ثابتة الزمن.
- `server/db/migrations/001_foundation.sql:289-300` — منح دور الطلب: لا تجاوز لسياسة العزل ولا ملكية الجداول.

### ٣.٩ المدخلات

- `server/api/server.ts:216-223` — تحليل JSON داخل `try/catch` — `json_invalid` معلن.
- `server/api/server.ts:198-214` — حدّ حجم الجسم ٦٤ كيلوبايت و`413`.
- `server/api/server.ts:2536-2578` — تحديث العميل: `display_name` بطول محدود، وبريد بنمط، وهاتف بنمط، و`version` لازم عدد صحيح.
- `server/api/server.ts:1957` — `subject` مطلوب وطوله ≤ ٢٠٠.
- `server/api/server.ts:1971` و`:1978` — الحالة والأولوية من مجموعة مغلقة (`server/tickets/states.ts:21` و`:25`).
- `server/api/server.ts:353` — خدمة النصوص: `asString` ترفض غير النصوص والقوائم.

### ٣.١٠ ما لم أتحقق منه

- **لم أشغّل الخادم ولا اختباراً ولا e2e** (ممنوع) — كل ما سبق قراءة سطر أو استعلام، **لا قياس حيّ**.
- سلوك `ON CONFLICT DO UPDATE` تحت سياسة العزل في PostgreSQL **لم يُقَس** — في R2-05 صيغت الجملة المتعلّقة به كسلوكٍ محتمل، والمرصود القاطع هو غياب فحص `rowCount`.
- **لم أفتح المتصفح** — فحص المتصفح قراءة سطر لا قياس.
- لم أفحص `dashboard/worker.js` ولا `wasl-standalone.html` ولا `src/local/journey/` — خارج النطاق المطلوب في هذه المهمة.

---

## ٤. ملاحظات المراجعة السابقة التي ما زالت مفتوحة

هذه **ليست** ملاحظات جديدة — بل تحقّق من بقاء ما سبق.

- **#2 — سجلّ التدقيق غير مقيَّد بنطاق الدور** (قرار مالك): `server/api/server.ts:1252-1257` — ما زال يقرأ كلّ سجلّ الشركة لمن يملك `conversation.audit`، ودور `viewer` يملكه (`src/core/capability.ts:95`).
- **#3 — القارئ يقرأ نصّ رسائل العملاء** (قرار مالك): `server/crm/queries.ts:154-184` — `last_message_body` يعود في كل صفّ، ودور `viewer` غير مقيَّد بنطاق الموظف.
- **#9 — سياق `wasl_platform` المشترك** (قرار مالك): `server/api/server.ts:1113` و`:1150` · `server/auth/rate-limit.ts:204` — لم يتغيّر.

وستٌّ من ملاحظات #060 **أُصلحت فعلاً** وتأكّد أن الإصلاح سار في الشجرة الحالية (كلّها في `fc2e525`):

- تسريب نصّ المحرك للعميل (`server/api/server.ts:616-621`).
- فحص `limit` و`offset` (`server/api/server.ts:301-308`).
- سقوط سرّ المالك إلى سرّ التطبيق (`server/config.ts:168`).
- كتابة `app.actor_id` على `system` (`server/db/unit-of-work.ts:88-98`).
- نشر عتبات الحماية في نقطة الصحة (`server/api/server.ts:923-939`).
- الكلمة التجريبية داخل HTML (`server/api/server.ts:165-171`) — **وأصلحها ناقص** ⇒ انظر R2-04.

---

## ٥. أسئلة (لا تأكيد)

- **هل `GET /api/customers` و`GET /api/conversations*` جزء من السطح العام المتعاقد عليه؟** إن كانا سطحاً داخلياً للمختبر فقط — ينزل R2-01 إلى متوسط. قرأتُ أن واجهة العرض (`server/ui/`) **لا تستدعيهما** — يرجّح أنها سطح عام بقايا من مرحلة أقدم — يرجّح بقاء الخطورة عالية.
- **هل يجب أن يكون `scope` مجموعة مغلقة في القاعدة أم في التطبيق؟** (R2-06)
- **هل سيُوصَل مستودع المعرفة بمسار المحادثة؟** (§3.6)
- **هل تريد المالك `select *` في تصدير الخصوصية؟** (R2-07)

---

## ٦. حدود هذه المراجعة

- ⛔ **لم يُعدَّل** أي سطر في `/workspace/wasl-ai` — الشجرة ما زالت نظيفة على `e3b4b07`.
- ⛔ **لم يُشغَّل** `npm test` ولا `npm run test:*` ولا e2e — ولم تُمسّ المنفذ ٨٧٨٧ ولا PostgreSQL.
- ⛔ **لم ألمس** `src/core/` ولا `ROLE_CAPABILITIES` ولا مخطط القاعدة ولا مرحلة `PHASE 05`.
- ⛔ **لم اقترح** نشراً في الإنتاج ولا شراءً ولا بيانات عميل حقيقية ولا قناة واتساب ولا ذكاء خارجي.
- ⛔ **لم أنفّذ أي إصلاح** — كل إصلاح موصوف بالوصف فقط.
- ⛔ **لم أذكر** أي أداة ذكاء اصطناعي في هذه الوثيقة.
- ✅ كل ملاحظة فيها اقتباس كود وموضع `file:line` — والاشتباه بلا دليل سُمّي سؤالاً في §٥ لا ملاحظة.
