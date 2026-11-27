# حدث التدقيق في المعاملة نفسها — تقرير w8-8

هذا التقرير يقول: كل موضع يكتب حدث تدقيق في شجرة المستودع — هل يُكتب في المعاملة نفسها التي تكتب السجلّ الذي يوثّقه أم في معاملة أخرى.

الحارس الجديد `tools/audit-transaction-check.ts` هو مصدر الأرقام، والتقرير مبنيّ على مخرجته الحرفية.

## ما الذي يفحصه الحارس

الحارس يقرأ ملفات `.ts` في `server/` و `src/` (قراءة نصّ فقط: بلا خادم وبلا قاعدة بيانات) ويبحث عن كل موضع يكتب حدث تدقيق.

مواضع البحث نوعان:

- **نداء كاتبٍ** — مثل `this.#audit(...)`: الحدث يكتبه كاتبٌ، والسؤال: هل يفتح الكاتب معاملةً له؟
- **كتابةٌ مباشرة** — جملة `insert into audit_events` داخل دالة: السؤال: هل تحمل تلك الدالة وحدة العمل؟

### الأحكام الأربعة

| الحكم | معناه |
|---|---|
| `same-transaction` | الحدث والكتابة التي يوثّقها يُرسَمان معًا (الحدث يكتبه كاتبٌ يأخذ وحدة عمل المستدعي) |
| `split-transaction` | الحدث في معاملةٍ أخرى ⇒ فإن فشلت معاملة الكتابة ونجحت معاملة الحدث، يقول السجلّ إنّ ما لم يحدث حدث |
| `no-write` | الحدث لا يوثّق كتابة (رفضٌ أو قراءة) ⇒ فلا شيء يُرسَم معه |
| `unanalysed` | النصّ لا يسمح بالحكم ⇒ الموضع يُعرَض ولا يُحذف من التقرير |

## الأوامر التي أنتجت كل رقم

كل الأوامر تُشغَّل من داخل مجلد التسليم `/workspace/wave8/w8-8-audit-transaction/`، فتكون المسارات النسبية داخل المجلد.

| الرمز | الأمر | ما أخرجه |
|---|---|---|
| `أ` | `node --experimental-strip-types tools/audit-transaction-check.ts --root /workspace/wasl-ai` | جدول المواضع · كود الخروج |
| `ب` | `python3 proposed/make-audit-patch.py /workspace/wasl-ai` | عدد التعديلات · أسطر مضافة · أسطر محذوفة · بصمة SHA-256 |
| `ج` | `patch -p1 --dry-run < proposed/audit-in-the-same-transaction.patch` (داخل نسخة) | ثبوت أن الرقعة تنطبق على الملف القائم |
| `د` | `node --experimental-strip-types tools/audit-transaction-check.ts --root <نسخة مُرقَّعة>` | أثر الرقعة على الحارس · كود الخروج |
| `هـ` | `node --experimental-strip-types tools/atomicity-guard.ts --root /workspace/wasl-ai` | حارس الذرّية (يجب أن يبقى أخضر) |
| `و` | `node --experimental-strip-types --test tests/tools/audit-transaction-check.test.ts` | عدد الاختبارات · عدد الناجح · عدد الفاشل |

## الخلاصة

الأمر `أ` أعطى:

```
audit-transaction-check · 59 files · 2 tables of the trail · 4 writers
same-transaction 11 · split-transaction 11 · no-write 44 · unanalysed 1 · held as data 2
```

يعني: الحارس وجد 11 موضعًا يكتب حدث التدقيق في معاملةٍ أخرى عن معاملة الكتابة التي يوثّقها.
وهذه المواضع كلها في `server/api/server.ts`، وكلها من كاتبٍ واحد (`#audit`) يفتح معاملةً له.

الأمر `هـ` أعطى:

```
atomicity-guard · 59 files · 902 functions · 41 writes (+7 held as data)
single 13 · atomic 5 · violation 0
```

يعني: حارس الذرّية ما زال أخضر (صفر `violation`) ولم يتغيّر نطاقه — الحارس الجديد لا يقرأ من `tools/atomicity-guard.ts` ولا يستورد منه شيئًا (وهذا مُثبَت في الاختبار رقم 9).

الأمر `ب` أعطى: `the edits: 14 · the lines added: 53 · the lines removed: 58`.
وبصمة SHA-256 للملف الذي قُرئ: `003729b369112c5a63b7746877d19e828505617d313384eb0cfb20237c9957a6`.
وبصمة SHA-256 للرقعة: `fdf0b18ba24b01bebfca849d0a5183b53b9e39f21f66767cb0d3697838219afe`.
والأمر `ج` أعطى `checking file server/api/server.ts` بلا خطأ ⇒ الرقعة تنطبق على الملف القائم.
والأمر `د` (على نسخة مُرقَّعة) أعطى `same-transaction 23 · split-transaction 0` وكود خروج `0` ⇒ الرقعة المقترحة تُسقط المواضع الـ 11 كلها.

الأمر `و` أعطى: `# tests 12 · # pass 12 · # fail 0`.

## ① جدول المواضع — كل موضع يكتب حدث تدقيق

الأمر `أ` · كل سطر: `file:line` · الدالة · العملية · الحكم.

| `file:line` | الدالة | العملية | الحكم |
|---|---|---|---|
| `server/api/server.ts:627` | `#audit` | (جملة السجلّ) | `no-write` |
| `server/api/server.ts:1226` | `#listConversations` | `conversation.list` | `no-write` |
| `server/api/server.ts:1251` | `#listConversations` | `conversation.list` | `no-write` |
| `server/api/server.ts:1290` | `#readConversation` | `conversation.read` | `no-write` |
| `server/api/server.ts:1300` | `#readConversation` | `conversation.read` | `no-write` |
| `server/api/server.ts:1307` | `#readMessages` | `conversation.read` | `no-write` |
| `server/api/server.ts:1328` | `#readMessages` | `conversation.read` | `no-write` |
| `server/api/server.ts:1335` | `#readChanges` | `conversation.changes` | `no-write` |
| `server/api/server.ts:1355` | `#readChanges` | `conversation.changes` | `no-write` |
| `server/api/server.ts:1362` | `#readAudit` | `conversation.audit` | `no-write` |
| `server/api/server.ts:1416` | `#createCustomer` | `customer.create` | `no-write` |
| `server/api/server.ts:1435` | `#createCustomer` | `customer.create` | `split-transaction` |
| `server/api/server.ts:1442` | `#createConversation` | `conversation.create` | `no-write` |
| `server/api/server.ts:1487` | `#createConversation` | (نداء `persistBundle`) | `same-transaction` |
| `server/api/server.ts:1491` | `#createConversation` | `conversation.create` | `split-transaction` |
| `server/api/server.ts:1511` | `#appendMessage` | `conversation.write` | `no-write` |
| `server/api/server.ts:1590` | `#appendMessage` | (نداء `persistBundle`) | `same-transaction` |
| `server/api/server.ts:1593` | `#appendMessage` | `conversation.write` | `split-transaction` |
| `server/api/server.ts:1634` | `#updateState` | `conversation.state.update` | `no-write` |
| `server/api/server.ts:1694` | `#updateState` | (نداء `persistBundle`) | `same-transaction` |
| `server/api/server.ts:1697` | `#updateState` | `conversation.state.update` | `split-transaction` |
| `server/api/server.ts:1724` | `#assign` | `conversation.assign` | `no-write` |
| `server/api/server.ts:1769` | `#assign` | (نداء `persistBundle`) | `same-transaction` |
| `server/api/server.ts:1772` | `#assign` | `conversation.assign` | `split-transaction` |
| `server/api/server.ts:1852` | `#listTickets` | `ticket.list` | `no-write` |
| `server/api/server.ts:1899` | `#listTickets` | `ticket.list` | `no-write` |
| `server/api/server.ts:1941` | `#exportTickets` | `ticket.list` | `no-write` |
| `server/api/server.ts:1977` | `#exportTickets` | `ticket.list` | `no-write` |
| `server/api/server.ts:1998` | `#exportTickets` | `ticket.list` | `no-write` |
| `server/api/server.ts:2014` | `#readTicketHandler` | `ticket.read` | `no-write` |
| `server/api/server.ts:2037` | `#readTicketHandler` | `ticket.read` | `no-write` |
| `server/api/server.ts:2068` | `#createTicket` | `ticket.create` | `no-write` |
| `server/api/server.ts:2089` | `#createTicket` | `ticket.assign` | `no-write` |
| `server/api/server.ts:2223` | `#createTicket` | `ticket.create` | `split-transaction` |
| `server/api/server.ts:2296` | `#updateTicket` | `ticket.update` | `no-write` |
| `server/api/server.ts:2322` | `#updateTicket` | `ticket.assign` | `no-write` |
| `server/api/server.ts:2469` | `#updateTicket` | (متغيّر) | `split-transaction` |
| `server/api/server.ts:2534` | `#listCrmCustomers` | `crm.customers.list` | `no-write` |
| `server/api/server.ts:2562` | `#listCrmCustomers` | `crm.customers.list` | `no-write` |
| `server/api/server.ts:2592` | `#readCrmCustomer` | `crm.customer.read` | `no-write` |
| `server/api/server.ts:2630` | `#readCrmCustomer` | `crm.customer.read` | `no-write` |
| `server/api/server.ts:2668` | `#updateCrmCustomer` | `crm.customer.update` | `no-write` |
| `server/api/server.ts:2735` | `#updateCrmCustomer` | `crm.customer.update` | `no-write` |
| `server/api/server.ts:2750` | `#updateCrmCustomer` | `crm.customer.update` | `no-write` |
| `server/api/server.ts:2776` | `#updateCrmCustomer` | `crm.customer.update` | `split-transaction` |
| `server/api/server.ts:2798` | `#listInbox` | `inbox.list` | `no-write` |
| `server/api/server.ts:2830` | `#listInbox` | `inbox.list` | `no-write` |
| `server/api/server.ts:2858` | `#readInboxConversation` | `inbox.read` | `no-write` |
| `server/api/server.ts:2889` | `#readInboxConversation` | `inbox.read` | `no-write` |
| `server/api/server.ts:2941` | `#sendReply` | `inbox.reply` | `no-write` |
| `server/api/server.ts:3007` | `#sendReply` | (نداء `persistBundle`) | `same-transaction` |
| `server/api/server.ts:3010` | `#sendReply` | `inbox.reply` | `split-transaction` |
| `server/api/server.ts:3052` | `#readRetention` | `retention.read` | `no-write` |
| `server/api/server.ts:3064` | `#writeRetention` | `retention.write` | `no-write` |
| `server/api/server.ts:3075` | `#writeRetention` | `retention.write` | `split-transaction` |
| `server/api/server.ts:3082` | `#exportData` | `privacy.export` | `no-write` |
| `server/api/server.ts:3086` | `#exportData` | `privacy.export` | `no-write` |
| `server/api/server.ts:3093` | `#previewDeletion` | `privacy.delete.preview` | `no-write` |
| `server/api/server.ts:3101` | `#previewDeletion` | `privacy.delete.preview` | `split-transaction` |
| `server/api/server.ts:3108` | `#executeDeletion` | `privacy.delete.execute` | `no-write` |
| `server/api/server.ts:3117` | `#executeDeletion` | (نداء `executeDeletion`) | `same-transaction` |
| `server/db/repositories/persistence.ts:383` | `persistBundle` | (جملة السجلّ) | `same-transaction` |
| `server/policy/retention.ts:521` | `executeDeletion` | (جملة السجلّ) | `same-transaction` |
| `server/policy/retention.ts:557` | `executeDeletion` | (جملة السجلّ) | `same-transaction` |
| `server/policy/retention.ts:607` | `executeDeletion` | (جملة السجلّ) | `same-transaction` |
| `server/policy/retention.ts:1287` | `executeRetentionExpiry` | (جملة السجلّ) | `same-transaction` |
| `server/policy/retention.ts:1330` | `runRetention` | (نداء `executeRetentionExpiry`) | `unanalysed` |

عدد صفوف الجدول: 67.
عدد الصفوف بحكم `same-transaction`: 11.
عدد الصفوف بحكم `split-transaction`: 11.
عدد الصفوف بحكم `no-write`: 44.
عدد الصفوف بحكم `unanalysed`: 1.

## ② المواضع التي تُكتب في معاملةٍ أخرى

هذه مواضع الخلل الحقيقية — 11 موضعًا، كلها في `server/api/server.ts`، وكلّها من `#audit` (السطر 624) الذي يفتح `UnitOfWork.run` لنفسه:

| `file:line` | الدالة | العملية | الكتابة الموثّقة |
|---|---|---|---|
| `server/api/server.ts:1435` | `#createCustomer` | `customer.create` | 1 |
| `server/api/server.ts:1491` | `#createConversation` | `conversation.create` | 1 |
| `server/api/server.ts:1593` | `#appendMessage` | `conversation.write` | 1 |
| `server/api/server.ts:1697` | `#updateState` | `conversation.state.update` | 1 |
| `server/api/server.ts:1772` | `#assign` | `conversation.assign` | 1 |
| `server/api/server.ts:2223` | `#createTicket` | `ticket.create` | 1 |
| `server/api/server.ts:2469` | `#updateTicket` | (متغيّر) | 1 |
| `server/api/server.ts:2776` | `#updateCrmCustomer` | `crm.customer.update` | 1 |
| `server/api/server.ts:3010` | `#sendReply` | `inbox.reply` | 5 |
| `server/api/server.ts:3075` | `#writeRetention` | `retention.write` | 1 |
| `server/api/server.ts:3101` | `#previewDeletion` | `privacy.delete.preview` | 1 |

السبب في كل واحد منها واحد: الكاتب `#audit` يفتح معاملةً له، فلا يمكن أن يُرسَم الحدث مع الكتابة التي يوثّقها.

## ③ ما الذي لا يستطيع الحارس تحليله

الحارس يعرض ما لا يستطيع تحليله ولا يحذفه:

- **محفوظ كبيانات** — جملتا SQL في `server/policy/retention.ts` (السطور 817 و 834) تُحفظان كقيم داخل خطةِ الحذف، ولا تشغّلهما دالةٌ حيث هما ⇒ لا يستطيع الحارس أن يتّبعهما إلى الدالة التي تشغّلهما، فيعرضهما تحت `held as data` (2).
- **موقع `unanalysed`** — `server/policy/retention.ts:1330`: النداء `executeRetentionExpiry` يكتب جملتي حذف محفوظتين كبيانات، فلا يرى الحارس الكتابة التي يوثّقها الحدث ⇒ يعرض الموقع كـ `unanalysed` ولا يعدّه نظيفًا.

## ④ حدود الحارس (مكتوبة في الأداة نفسها)

- الاقتران بين الحدث وكتابته هو **الدالة الحاوية**، والحارس لا يتبع تدفّق التحكم بين الفروع.
- نداءُ دالةٍ لا يعرّفها الشجرة لا يُتّبع.
- نطاق `tools/atomicity-guard.ts` لا يتغيّر ولا يُستورد منه شيء: الحارس الجديد مستقلّ تمامًا (المُقوِّن والمُقطِّع فيه نسخةٌ محلية).
- الحارس لا يكتب أي ملف، ولا يفتح شبكة، ولا يفتح قاعدة بيانات.

## ⑤ أثر الرقعة المقترحة

مولّد الرقعة `proposed/make-audit-patch.py` يقرأ `server/api/server.ts` (قراءة فقط) وينتج `proposed/audit-in-the-same-transaction.patch`.

الأمر `د` على نسخة مُرقَّعة أعطى:

```
audit-transaction-check · 59 files · 2 tables of the trail · 5 writers
same-transaction 23 · split-transaction 0 · no-write 44 · unanalysed 1 · held as data 2
```

يعني: بعد الرقعة لا يبقى موضعٌ واحدٌ يكتب حدث التدقيق في معاملةٍ أخرى، وكود الخروج يصبح `0`.
الرقعة لا تمسّ `server/api/server.ts` في المستودع — هي رقعة مقترحة للمشرف.

## ما يحتاج قرار المالك

1. **تطبيق الرقعة** على `server/api/server.ts` — الملف ملك المشرف، والحارس يبقى أحمر (كود خروج 1) حتى تُطبَّق.
2. **تسجيل الاختبار الجديد** في `package.json` (الأمر `test` والأربعة مجموعات) — القاعدة 12 تمنعني من لمس `package.json`، و`tools/test_count_audit.py` يقيس تسجيل الاختبارات من `package.json`.
3. **حارس جديد في السجلّ** — `tools/guard-registry.ts` يكتشف تلقائيًا الملفات التي اسمها فعلُ فحص ⇒ الملف الجديد سيظهر في السجلّ حالًا، لكن سكربت `package.json` الذي يشغّله يحتاج قرار المالك.
