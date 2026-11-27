# w5-1 · عزل المستأجرين — تقرير التدقيق والإصلاح

> **المستودع:** `wasl-ai` (قراءة فقط) · **المهمة:** `wave5/w5-1-tenant-scope/TASKS.md`
> **جدول الجمل كاملاً:** `docs/wave5/tenant-scope/queries.tsv` (48 سطراً).
> **كل رقم في هذا التقرير مخرَج من أداة، والأمر مكتوب بجانبه.**

## ١ · الطريقة

الـSQL الذي يصل إلى قاعدة البيانات يُبنى بسلسلة نصّية، فمسح المصدر وحده لا يرى القيد الحقيقي.
لذلك بُني مِلتقط في `tools/capture_sql.ts` و`tools/capture_repositories.ts`: وحدة عمل **وهمية** تسجّل نصّ الجملة وقيمها، بلا خادم ولا قاعدة بيانات.
الأمر: `node --experimental-strip-types tools/capture_all.ts` ⇒ `STATEMENTS=48`.
الجدول مبنيّ من هذا الالتقاط لا من الذاكرة: `python3 tools/build_inventory.py scratch build/captured.json docs/wave5/tenant-scope/queries.tsv`.

## ٢ · النتيجة

- عدد نصوص SQL الحرفيّة في الملفات المملوكة: 31 (6 في `crm` · 6 في `inbox` · 9 في `tickets` · 10 في `repositories`) — الأمر: `python3 tools/build_inventory.py` مع عدّ `query_literals`.
- عدد الجمل الملتقطة: 48 — `STATEMENTS=48`.
- `UNRESOLVED=0` و`UNMATCHED=0`: كل جملة رُبطت بسطرها الحقيقي في المصدر.
- `BINDS_OTHER_TENANT=0`: لا جملة واحدة تربط مستأجراً آخر.
- `NO_TENANT_PREDICATE=2`: الجملتان الوحيدتان بلا قيد هما `select now()::text as now` في `server/inbox/queries.ts:258` — لا جدول فيهما، فلا صفّ يمكن أن يتسرب.
- **لا استعلام بلا قيد مستأجر في الملفات المملوكة.**

التصنيف (الأمر: `awk -F'\t' 'NR>1{c[$8]++} END{for(k in c) print k"="c[k]}' docs/wave5/tenant-scope/queries.tsv`): `tenant + role=14` · `tenant=32` · `global on purpose=2` — أي 14 جملة مقيَّدة بالمستأجر والدور معاً، و32 مقيَّدة بالمستأجر، و2 عالميتان عمداً.

## ٣ · من أين تأتي قيمة `tenant_id`

- من **الجلسة** لا من جسم الطلب: `server/auth/sessions.ts:240` يعيد `tenantId: row.tenant_id` من **صفّ قاعدة البيانات**، لا من الرمز.
- الرمز يحمل اسم المستأجر، لكنه يُستعمل **فقط** كسياق RLS لقراءة صفّ الجلسة؛ فإن كان مزيّفاً فالسجلّ غير مرئي والمعاملة تُرفض.
- `server/db/unit-of-work.ts:88` يكتب `set_config('app.tenant_id', $1, true)` داخل المعاملة ⇒ `is_local` فلا يتسرّب إلى الاتصال التالي.
- العميل **لا يسمّي مستأجراً** إلا عند الدخول (`server/api/server.ts:1016`)⇒ والتحقق من كلمة السر والعضوية يمنع العبور.

## ٤ · ما غيّرته (ثلاثة إصلاحات، لا migration ولا عمود)

1. **`server/db/repositories/persistence.ts`** — كان `insert into messages` يربط `message.tenant_id` (قيمة سافرت مع السجلّ)، وبقيّة الإدراج تربط `bundle.tenantId`. صار الربط دائماً لمستأجر المعاملة، وأُضيف `TenantScopeError` يرفض سطراً مستأجره غيرُ مستأجر المعاملة قبل الوصول إلى القاعدة. مواضع الاستدعاء: `server/db/repositories/persistence.ts` 291 (الرسائل) · 353 (سجلّ التغييرات) · 381 (سجلّ القراءة).
2. **`server/db/repositories/core-bundle.ts`** — كان `isEmployee(tenantId, actorId)` يأخذ المستأجر ثم **يهمله** ⇒ صارت تُقارنه بمستأجر الحزمة.
3. **`server/auth/registry.ts`** — كان `buildMirror` يسجّل كل صفّ عضوية يصله ⇒ صار **يرفض** صفّ مستأجر آخر قبل اختيار المالك، ويحصي المرفوض في `refusedRows`.

البرهان (بلا قاعدة بيانات): `node --experimental-strip-types --test tools/verify_fixes.test.ts` ⇒ `# tests 9` · `# pass 9` · `# fail 0`.
حساسية البرهان: `node --experimental-strip-types --test tools/verify_fixes_sensitivity.test.ts` ⇒ `# tests 3` · `# pass 3` · `# fail 0` — أي أن الشيفرة **قبل** الإصلاح كانت تُظهر العيوب الثلاثة.

## ٥ · يحتاج قرار المالك

- `server/api/server.ts` (ملف غيري) فيه 6 جمل مضمّنة **بلا قيد مستأجر صريح** (1231 · 1264 · 1307 · 1334 · 1352 · 1390)⇒ تعتمد على RLS وحده. التصحيح المقترح في `proposed/w5-1-load-memberships-tenant.patch` (لتفعيل حارس المرآة) — لم أعدّله.
- `server/policy/retention.ts` (10 جمل) تعمل داخل معاملة المستأجر لكن بلا قيد صريح ⇒ RLS وحده.
- خلل قائم في `server/api/server.ts:1508`: `renderJourneyReply` تُستدعى بمُعامَل واحد وتُعرَّف بمُعامَلَين (`src/local/journey/classification.ts:102`) ⇒ تُستعمل النسخة بلا بادئة الأولوية. ليس في نطاقي.

## ٦ · القيود الباقية

- `tests/server/wave5-tenant-scope.test.ts` مكتوب ولم **يُشغَّل** (يحتاج القاعدة) — المشرف هو من يشغّله.
- الملفات المملوكة التي لم تتغيّر (`server/crm/queries.ts` · `server/inbox/queries.ts` · `server/tickets/queries.ts` · `server/db/unit-of-work.ts`) دُقِّقت ولم يُعثر فيها على نقص.
- الفحص البصري للنوع: `tsc` (لا `tsconfig` في المستودع) ⇒ صفر خطأ جديد في الملفات الثلاثة، و16 خطأ بيئياً سابقاً في `server/api/server.ts` قبل وبعد.
