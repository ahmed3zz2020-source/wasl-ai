# w6-2 — نطاق الدور في وحدات الاستعلام: التقرير

## 1 · المهمة وما أنجز

المهمة: أن يُقفل اسم عمود نطاق الدور، فلا يمرّ نصٌّ حرٌّ إلى جملة SQL.
المؤجَّل في الموجة الخامسة كان واحداً: `roleScopeClause` في `server/inbox/queries.ts` كانت تقبل `column: string`.
أغلقتُ السطح بتغيير واحد: النوع مقفل، والفحص وقت التشغيل يرمي خطأً مُصنَّفاً، وحارس ثابت يفحص الشجرة كلها.

سلّمتُ سبعة ملفات: `server/role-scope.ts` (جديد) · `server/inbox/queries.ts` (مُعدَّل) · `server/tickets/queries.ts` (مُعدَّل) · `server/crm/queries.ts` (مُعدَّل) · `tools/role-scope-guard.ts` (جديد) · `tests/tools/role-scope-guard.test.ts` (جديد) · `docs/wave6/role-scope/REPORT.md` (هذا الملف).

⛔ لم أكتب في المستودع حرفاً واحداً.
⛔ لم أعمل commit ولا push ولا `git add`.
⛔ لم أشغّل `npm test` ولا أي اختبار يلمس PostgreSQL، ولم أفتح اتصالاً بقاعدة بيانات.
⛔ لم أعدّل `server/api/server.ts` ولا `src/core/` ولا `ROLE_CAPABILITIES` ولا مخطط القاعدة.

## 2 · القائمة المقفلة: ملف واحد

`server/role-scope.ts` هو الملف الوحيد الذي يحمل أسماء الأعمدة، وتصدّر ثلاثة أشياء:

- `ROLE_SCOPE_COLUMNS`: ثلاثة أسماء (`assignee_actor_id` · `c.assignee_actor_id` · `t.assignee_actor_id`).
- `RoleScopeColumn`: نوع مقفل مبني على المصفوفة (`(typeof ROLE_SCOPE_COLUMNS)[number]`).
- `assertRoleScopeColumn`: فحص وقت التشغيل، يرمي `RoleScopeColumnNotAllowedError` وبه الرمز `role_scope_column_not_allowed`.

وحدات الاستعلام الثلاثة تستورد النوع والفحص من هذا الملف ⇒ ⇒ لا تكرار للقائمة ⇒ ⇒ لا انحراف.
السبب مكتوب في رأس الملف: قائمة مكتوبة مرتين هي قائمة تنحرف.

## 3 · شكل الحارس

الحارس `tools/role-scope-guard.ts` يقرأ النص، ولا يصل إلى قاعدة بيانات، ولا يفتح شبكة، ولا يكتب ملفاً.
يقرأ كل ملف `.ts` في `server/` و`tools/` و`src/` (قيمة `--folders` تغيّرها)، ويقرأ القائمة المقفلة من الشجرة نفسها.
لكل استدعاء دالة نطاق دور حكمان:

| الحكم | المعنى |
|---|---|
| `locked-literal` | اسم العمود نصٌّ حرفي من القائمة المقفلة. |
| `literal-outside-list` | اسم العمود نصٌّ حرفي من خارج القائمة. |
| `variable` | اسم العمود متغيّر. |
| `interpolated` | اسم العمود قالب فيه hole. |
| `unknown` | أي شكل آخر. |
| `locked-type` / `open-type` | نوع المعامل الذي يحمل العمود: القائمة المقفلة أم غيرها. |

الموقع عيبٌ حين لا يستطيع الحارس إثبات القفل: النص خارج القائمة عيب، والمتغيّر عيب، والقالب المدمج عيب، والنوع غير المقفل عيب.
ⓘ Casting من نوع (`as RoleScopeColumn`) لا يُقفل شيئاً وقت التشغيل ⇒ ⇒ الحكم يقع على النص الذي casting، لا على نوعه.
ⓘ لو تعارضت إشارتان لنفس الاسم ⇒ كل مواضع ذلك الاسم عيب (الحارس لا يخمّن).

رمز الخروج: **0** بلا عيب · **1** مع عيب · **2** على مسار غير موجود أو قائمة مقفلة غير موجودة.
المخرجات: نص للعين، و`--json` للآلة (نفس الأرقام).

## 4 · الجرد بالأرقام

كل رقم تحته مخرج أمر، والأمر مكتوب بجواره.

### 4.1 · شجرة المستودع بعد الدمج (المستودع + ملفي)

الأمر: `node --experimental-strip-types tools/role-scope-guard.ts --root <الشجرة>`

- الملفات الممسوحة: **96** (ملفات المستودع **94** + القائمة المقفلة + الحارس).
- المواقع المفحوصة: **7**.
- العيوب: **0**.
- بالحكم: `locked-literal` **7** · `literal-outside-list` **0** · `variable` **0** · `interpolated` **0** · `unknown` **0**.
- رمز الخروج: **0**.

ⓘ الحارس يقرأ نفسه بعد الدمج (هو في `tools/`) ⇒ ⇒ ما زال بلا عيب: نفس الـ**7** مواقع و**0** عيوب.

المواقع السبعة بالملف والسطر (من `--json`):

| الملف | السطر | الدالة | الحكم |
|---|---|---|---|
| `server/api/server.ts` | 1240 | `#roleScopeClause` | `locked-literal` · `locked-type` |
| `server/api/server.ts` | 1274 | `#roleScopeClause` | `locked-literal` · `locked-type` |
| `server/crm/queries.ts` | 119 | `scopeClause` | `locked-literal` · `locked-type` |
| `server/crm/queries.ts` | 217 | `scopeClause` | `locked-literal` · `locked-type` |
| `server/inbox/queries.ts` | 117 | `roleScopeClause` | `locked-literal` · `locked-type` |
| `server/inbox/queries.ts` | 224 | `roleScopeClause` | `locked-literal` · `locked-type` |
| `server/tickets/queries.ts` | 159 | `scopeClause` | `locked-literal` · `locked-type` |

### 4.2 · مجلد المهمة وحده (نسخة المرآة، بلا `server/api/`)

الأمر: `node --experimental-strip-types tools/role-scope-guard.ts --root .` (من `w6-2-role-scope/`)

- الملفات الممسوحة: **5**.
- المواقع المفحوصة: **5**.
- العيوب: **0**.
- رمز الخروج: **0**.

## 5 · ما كان مفتوحاً قبل تغييري

الأمر (على نسخة من ملفات المستودع عند `HEAD` مع إضافة القائمة المقفلة وحدها):

```bash
cp -r server tools src <الشجرة>/
cp <w6-2>/server/role-scope.ts <الشجرة>/server/role-scope.ts
node --experimental-strip-types tools/role-scope-guard.ts --root <الشجرة>
```

- الملفات الممسوحة: **95** (ملفات المستودع **94** + القائمة المقفلة وحدها).
- المواقع المفحوصة: **4**.
- العيوب: **2**.
- رمز الخروج: **1**.

العيبان كانا في `server/inbox/queries.ts`، عند السطر **117** وعند السطر **224**، والسبب في الحكم: نوع المعامل كان `string`.

الموقع المفتوح بعينه، بالبايت في النسخة الأصلية:

```bash
git show HEAD:server/inbox/queries.ts | grep -n "column: string"
```

⇒ السطر **92**: `column: string,` ⇒ ⇒ موضع واحد مفتوح ⇒ ⇒ وفيه استدعاءان.

عدد الاستدعاءات في ملفات HEAD (الأمر: `git show HEAD:<الملف> | grep -cE "= (roleScopeClause|scopeClause)\("`):

- `server/inbox/queries.ts`: **2** استدعاء (كلاهما في موضع مفتوح).
- `server/tickets/queries.ts`: **1** استدعاء (العمود كان مكتوباً داخل الدالة ⇒ مغلق بالبناء).
- `server/crm/queries.ts`: **2** استدعاء (العمود كان مكتوباً داخل الدالة ⇒ مغلق بالبناء).

حجم الملفات بالبايت (الأمر: `git show HEAD:<الملف> | wc -c` و`wc -c <الملف>`):

| الملف | عند HEAD | المُسلَّم | الفرق |
|---|---|---|---|
| `server/inbox/queries.ts` | 10541 | 10584 | +43 |
| `server/tickets/queries.ts` | 17193 | 17394 | +201 |
| `server/crm/queries.ts` | 12606 | 12827 | +221 |

## 6 · ما تغيّر في ملفي

### 6.1 · `server/inbox/queries.ts`

- `roleScopeClause` صارت تقبل `column: RoleScopeColumn` بدل `column: string`.
- تضيف `assertRoleScopeColumn(column)` قبل بناء النص ⇒ ⇒ العمود لا يصل إلى الجملة إلا بعد الفحص.
- الاستدعاءان (117 و224) لم يتغيّرا: `'c.assignee_actor_id'` حرفي من القائمة ⇒ ⇒ سلوك الاستعلام لم يتغيّر.

### 6.2 · `server/tickets/queries.ts`

- `scopeClause` صارت تأخذ العمود معاملاً (`column: RoleScopeColumn`).
- العمود كان مكتوباً داخل الدالة ⇒ ⇒ المعامل الجديد حرفي من القائمة ⇒ ⇒ سلوك الاستعلام لم يتغيّر.
- `assertRoleScopeColumn` في أول الدالة، قبل خروج الموظف غير المقيَّد ⇒ ⇒ الفحص يفشل مغلقاً في كل المسارات.

### 6.3 · `server/crm/queries.ts`

- `scopeClause` صارت تأخذ العمود معاملاً (`column: RoleScopeColumn`).
- الاستدعاءان (119 و217) يمرّران `'c.assignee_actor_id'` ⇒ ⇒ سلوك الاستعلام لم يتغيّر.
- ⓘ الملاحظة: `readCustomer` يكتب شرط النطاق في `conversationConditions` نصًّا ثابتاً (`c.assignee_actor_id = $n`) ⇒ ⇒ هو مغلق بالبناء ولا يحتاج معاملاً.

### 6.4 · `server/role-scope.ts` (جديد)

- القائمة المقفلة في ملف واحد، والنوع المقفل، والفحص وقت التشغيل، والخطأ المُصنَّف برمزه.

## 7 · ملفٌ ليس لي (ذكره فقط، بلا تعديل)

`server/api/server.ts` يحمل نفس المنطق منذ الموجة الخامسة: نوع محلي `type RoleScopeColumn = 'assignee_actor_id'` (السطر 126) ودالة `#roleScopeClause` (السطر 607) تُمرَّر عموداً حرفياً.
موقعاه (1240 و1274) يقرؤهما الحارس ⇒ `locked-literal` · `locked-type` ⇒ ⇒ السطح هناك مغلق من قبل.
⛔ لم أعدّله: `server/api/server.ts` ملف معلَّم تحذيري في الموجة، والتعديل عليه يبقى اقتراحاً للمشرف.
ⓘ ملاحظة للمشرف: قائمة `server/api/server.ts` المحلية أضيق من القائمة الجديدة (اسم واحد بدل ثلاثة) ⇒ ⇒ القائمتان تختلفان ⇒ ⇒ هذا فرق مقصود (كلٍّ مقفل) وليس انحرافاً، لكنه يستحق قرار المالك: توحيد القائمتين أم إبقاء كلٍّ منها.

## 8 · الاختبار

`tests/tools/role-scope-guard.test.ts` — **9** اختبارات، **9** ناجحة، **0** فاشلة.
الأمر: `node --experimental-strip-types --test tests/tools/role-scope-guard.test.ts`.
بلا قاعدة بيانات، بلا خادم، بلا شبكة: الملفات والـ`node:assert` فقط.

يثبت:

1. الحارس يخرج **0** على شجرة المستودع ويطبع عدد المواقع المفحوصة.
2. عدد المواقع في النص هو نفسه في `--json`.
3. الحارس يخرج **1** على خردة فيها عمود غير مقفل، ويطبع `file:line`.
4. الخردة: عمود حرفي خارج القائمة ⇒ `literal-outside-list` · متغيّر ⇒ `variable` · قالب مدمج ⇒ `interpolated` · والعمود المقفل ليس عيباً.
5. الحارس يخرج **2** when القائمة المقفلة غير موجودة في الشجرة، ويخرج **2** على مسار غير موجود.
6. فحص وقت التشغيل يرمي `RoleScopeColumnNotAllowedError` بالرمز `role_scope_column_not_allowed` على عمود خارج القائمة.
7. فحص وقت التشغيل لا يرمي على العمود المسموح (الأسماء الثلاثة).
8. `roleScopeClause` تبني الجملة على العمود المسموح، وتُسقط عموداً خارج القائمة قبل بناء أي نص.

ⓘ حين يُفحص `tests/` مع `--folders server,tools,src,tests` على الشجرة المدموجة: **97** ملفاً · **10** مواقع · **1** عيب.
العيب الوحيد هو الاستدعاء المتعمّد في الاختبار نفسه (`tests/tools/role-scope-guard.test.ts:256`، العمود `'c.secret_column'`) ⇒ ⇒ وهو عيب حقيقي في خردة الاختبار، لا في كود الإنتاج.

## 9 · ما لم أفعله ولماذا

- **لم أعدّل `server/api/server.ts`**: ملف معلَّم تحذيري، وهو مغلق من قبل ⇒ تعديله اقتراح لا تسلّم.
- **لم أضِف `tools/role-scope-guard.ts` إلى `package.json`**: `package.json` ليس من ملفاتي، والمشرف وحده يضيف المسار.
- **لم أضِف الاختبار إلى `package.json`**: نفس السبب.
- **لم أشغّل `npm test` ولا أي اتصال بقاعدة بيانات**: القياس الرسمي جارٍ على القاعدة الحية.
- **لم أنشر أي رقم** في `CURRENT-STATE.md` أو `DECISIONS.md` أو `docs/TEST-MATRIX.md` أو `docs/CHATGPT-REVIEW-LOG.md` أو لوحة الإنجاز.
- **لم أفحص `tests/`**: مجلد الفحص هو `server/` و`tools/` و`src/` ⇒ ⇒ لأن خردة الاختبار تحمل عيوباً متعمّدة بحكم الفحص.
- **لم أغيّر اسم العمود ولا سلوك النطاق**: هذا إغلاق سطح لا تغيير سياسة.

## 10 · القيود الباقية على المالك

- الحارس يقرأ النص، لا يفهم TypeScript كاملاً: دالة نطاق دور تُكتب بصيغة لم يغطِّها (مثلاً تعريف بصيغة `export default` أو اسم محسوب `obj[method](...)`) قد لا تُكتشف ⇒ ⇒ يُنصح أن يبقى اسم دالة النطاق يحمل `scope` و`clause` كما هو الآن.
- الحارس لا يفحص ما ليس في `server/` و`tools/` و`src/` ⇒ ⇒ أي مسار جديد في مجلد آخر يحتاج `--folders`.
- الحارس لا يفحص جسم دالة النطاق ⇒ ⇒ عمود مكتوب داخل الدالة (كما كان في التذاكر وCRM) لا يقرؤه الحارس، لكنه مقفل بالبناء.
- أسماء الأعمدة في القائمة المقفلة ثلاثة فقط ⇒ ⇒ أي عمود جديد يحتاج قرار المالك ثم سطراً في `server/role-scope.ts`.
- `server/api/server.ts` يحمل قائمته الخاصة ⇒ ⇒ توحيد القائمتين قرار للمالك.
