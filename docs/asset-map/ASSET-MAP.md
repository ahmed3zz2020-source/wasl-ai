# ============================================================
# WASL AI — خريطة الأصول (المسارات والجداول والاختبارات)
# ------------------------------------------------------------
# ⭐⭐⭐ هذه الوثيقة هي الخريطة التي لم تكن في المستودع.
# ⭐⭐⭐ كل عيب سابق جاء من فجوة في هذه الخريطة بالذات:
#   ⭐ مسار بلا جدول معروف، أو جدول بلا اختبار، أو ملف اختبار
#   ⭐ مكتوب على القرص وغير مذكور في الحزمة فلا يعمل أبدا.
#
# ⭐⭐⭐ المصدر هو الكود لا يد أحد:
#   ⭐ تسجيلات المسارات في `server/api/server.ts`
#   ⭐ عبارات الاستعلام في `server/`
#   ⭐ الترحيلات في `server/db/migrations/`
#   ⭐ السكربتات في `package.json`
#   ⭐ ملفات الاختبار في `tests/`
#
# ⭐⭐⭐ الخريطة تبنيها الأداة `tools/asset-map.ts`:
#   ⭐ الأداة تقرأ الملفات فقط، ولا تفتح قاعدة بيانات، ولا تتصل بالشبكة.
#   ⭐ الأداة تخرج بالرمز 1 إذا وجدت فجوة، وبالرمز 0 إذا لم تجد.
#   ⭐ النسخة الآلية من هذه الوثيقة هي `docs/asset-map/asset-map.json`.
# ============================================================

## 1. الأرقام

- لقطة الخريطة: `e9af3dba5d3d5791e094c9650b930962da8497a3` (الموجة ١٥ · ٧ ديسمبر ٢٠٢٦).
- جذر المشروع المقروء: `.` (نسبي · لا يُنشر مسار الجهاز).
- عدد المسارات: 52 مسار.
- عدد مسارات الواجهة البرمجية: 36 مسار.
- عدد الجداول: 20 جدول.
- عدد الجداول داخل مسار الطلب: 17 جدول.
- عدد ملفات الاختبار على القرص: 174 ملف.
- عدد ملفات الاختبار المذكورة في `npm test`: 174 ملف.
- عدد الفجوات: صفر فجوة.

## 2. قواعد الاستخراج

- المسار يقرأ من شرط المسار والطريقة داخل دالة التوزيع في `server/api/server.ts`.
- المقطع الديناميكي في المسار يكتب `:param`.
- جداول المسار هي جداول الاستعلام التي يبلغها معالج المسار عبر نداءات الدوال.
- الجدول يقرأ من الترحيلة: أعمدته وسياسته في عزل الصفوف.
- الملف الاختباري ينتمي إلى مجموعة عندما تذكره الحزمة في `test:unit` أو `test:integration` أو `test:security` أو `test:recovery`.
- الاختبار يمس المسار عندما يطابق مساره مسار المسار: المقاطع الثابتة متساوية والمقاطع الديناميكية تقبل أي قيمة.
- حين يطابق مسار الاختبار أكثر من مسار، يعطى الاختبار للمسار الاكثر تحديدا، أي صاحب أكبر عدد من المقاطع الثابتة.
- دوال قاعدة البيانات التي يناديها المسار تذكر في سطر المسار وفي قائمة الدوال.
- نطاق المستأجر يقرأ من الكود: المستأجر هو مستأجر الجلسة، والجلسة من قاعدة البيانات، والعزل من سياسة عزل الصفوف.
- الاختبار يثبت الطريقة لا غير: اختبار بمفتاح طريقة لا يثبت طرقا أخرى على المسار نفسه.

## 3. المسارات

### 3.1 الفحص والجاهزية

- `GET /` · الموقع: `server/api/server.ts:662` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `wasl_schema_migrations` · الاختبارات: 0.
- `GET /health` · الموقع: `server/api/server.ts:662` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `wasl_schema_migrations` · الاختبارات: 12.
- `GET /api/health` · الموقع: `server/api/server.ts:662` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `wasl_schema_migrations` · الاختبارات: 25.
- `GET /ready` · الموقع: `server/api/server.ts:671` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `wasl_schema_migrations` · الاختبارات: 3.
- `GET /api/ready` · الموقع: `server/api/server.ts:671` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `wasl_schema_migrations` · الاختبارات: 0.

### 3.2 الجلسة

- `POST /api/session` · الموقع: `server/api/server.ts:686` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `login_attempts`، `memberships`، `sessions`، `users` · الدوال: `wasl_login_admission_take`، `wasl_record_global_login_attempt`، `wasl_global_login_failures`، `wasl_peer_login_failures` · الاختبارات: 26.
- `GET /api/session` · الموقع: `server/api/server.ts:737` · نطاق المستأجر: جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `memberships`، `sessions`، `users` · الاختبارات: 5.
- `DELETE /api/session` · الموقع: `server/api/server.ts:758` · نطاق المستأجر: جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: `memberships`، `sessions`، `users` · الاختبارات: 8.

### 3.3 المحادثات

- `GET /api/conversations` · الموقع: `server/api/server.ts:761` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `memberships`، `sessions`، `users` · الاختبارات: 31.
- `POST /api/conversations` · الموقع: `server/api/server.ts:764` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 48.
- `GET /api/conversations/:param` · الموقع: `server/api/server.ts:869` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `memberships`، `sessions`، `users` · الاختبارات: 60.
- `GET /api/conversations/:param/messages` · الموقع: `server/api/server.ts:872` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `memberships`، `messages`، `sessions`، `users` · الاختبارات: 5.
- `POST /api/conversations/:param/messages` · الموقع: `server/api/server.ts:875` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 16.
- `GET /api/conversations/:param/changes` · الموقع: `server/api/server.ts:878` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversation_changes`، `memberships`، `sessions`، `users` · الاختبارات: 4.
- `POST /api/conversations/:param/state` · الموقع: `server/api/server.ts:881` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 25.
- `POST /api/conversations/:param/assign` · الموقع: `server/api/server.ts:884` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 5.

### 3.4 صندوق الوارد

- `GET /api/inbox/conversations` · الموقع: `server/api/server.ts:793` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `customers`، `memberships`، `messages`، `sessions`، `users` · الاختبارات: 54.
- `GET /api/inbox/agents` · الموقع: `server/api/server.ts:796` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `memberships`، `sessions`، `users` · الاختبارات: 1.
- `GET /api/inbox/conversations/:param` · الموقع: `server/api/server.ts:801` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `customers`، `memberships`، `messages`، `sessions`، `users` · الاختبارات: 66.
- `POST /api/inbox/conversations/:param/replies` · الموقع: `server/api/server.ts:804` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 16.
- `POST /api/inbox/conversations/:param/assign` · الموقع: `server/api/server.ts:809` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 8.
- `POST /api/inbox/conversations/:param/state` · الموقع: `server/api/server.ts:812` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `memberships`، `messages`، `read_audit_events`، `sessions`، `users` · الاختبارات: 7.

### 3.5 عملاء الشركة

- `GET /api/customers` · الموقع: `server/api/server.ts:767` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `customers`، `memberships`، `sessions`، `users` · الاختبارات: 1.
- `POST /api/customers` · الموقع: `server/api/server.ts:770` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `users` · الاختبارات: 2.
- `GET /api/crm/customers` · الموقع: `server/api/server.ts:823` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `customers`، `memberships`، `messages`، `sessions`، `users` · الاختبارات: 28.
- `GET /api/crm/customers/:param` · الموقع: `server/api/server.ts:828` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversations`، `customers`، `memberships`، `messages`، `sessions`، `support_tickets`، `users` · الاختبارات: 29.
- `PATCH /api/crm/customers/:param` · الموقع: `server/api/server.ts:831` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `users` · الاختبارات: 16.

### 3.6 تذاكر الدعم

- `GET /api/tickets` · الموقع: `server/api/server.ts:843` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `support_tickets`، `users` · الاختبارات: 73.
- `GET /api/tickets/export` · الموقع: `server/api/server.ts:850` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `support_tickets`، `users` · الاختبارات: 3.
- `POST /api/tickets` · الموقع: `server/api/server.ts:853` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversations`، `customers`، `memberships`، `sessions`، `support_ticket_changes`، `support_tickets`، `users` · الاختبارات: 40.
- `GET /api/tickets/:param` · الموقع: `server/api/server.ts:858` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `support_ticket_changes`، `support_tickets`، `users` · الاختبارات: 15.
- `PATCH /api/tickets/:param` · الموقع: `server/api/server.ts:861` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `customers`، `memberships`، `sessions`، `support_ticket_changes`، `support_tickets`، `users` · الاختبارات: 30.

### 3.7 الخصوصية

- `POST /api/privacy/deletion/status` · الموقع: `server/api/server.ts:697` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الدوال: `wasl_deletion_receipt_v1` · الاختبارات: 3.
- `POST /api/privacy/deletion/execute` · الموقع: `server/api/server.ts:716` · نطاق المستأجر: جلسة أو إيصال · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `customers`، `deletion_requests`، `memberships`، `messages`، `read_audit_events`، `retention_policies`، `sessions`، `tenant_deletion_evidence`، `tenants`، `users` · الدوال: `wasl_deletion_receipt_v1` · الاختبارات: 26.
- `GET /api/audit` · الموقع: `server/api/server.ts:773` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `memberships`، `sessions`، `users` · الاختبارات: 4.
- `GET /api/retention` · الموقع: `server/api/server.ts:776` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `memberships`، `retention_policies`، `sessions`، `users` · الاختبارات: 1.
- `POST /api/retention` · الموقع: `server/api/server.ts:779` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `memberships`، `retention_policies`، `sessions`، `users` · الاختبارات: 7.
- `POST /api/privacy/export` · الموقع: `server/api/server.ts:782` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: لا · الجداول: `audit_events`، `conversation_changes`، `conversations`، `customers`، `memberships`، `messages`، `retention_policies`، `sessions`، `users` · الاختبارات: 17.
- `POST /api/privacy/deletion/preview` · الموقع: `server/api/server.ts:785` · نطاق المستأجر: جلسة · القرار في النواة: نعم · قفل الشركة: نعم · الجداول: `audit_events`، `conversation_changes`، `conversations`، `customers`، `deletion_requests`، `memberships`، `messages`، `read_audit_events`، `retention_policies`، `sessions`، `users` · الاختبارات: 26.

### 3.8 واجهة الاستخدام

- `GET /ui/index.html` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 4.
- `GET /ui/app.js` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 1.
- `GET /ui/style.css` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/inbox.html` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 17.
- `GET /ui/inbox.js` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/inbox.css` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/crm.html` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 14.
- `GET /ui/crm.js` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/crm.css` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/tickets.html` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 22.
- `GET /ui/tickets.js` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.
- `GET /ui/tickets.css` · الموقع: `server/api/server.ts:679` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 0.

### 3.9 بقية المسارات

- `GET /ui` · الموقع: `server/api/server.ts:674` · نطاق المستأجر: بلا جلسة · القرار في النواة: لا · قفل الشركة: لا · الجداول: لا شيء · الاختبارات: 1.

## 4. الجداول

- الجداول مرتبة حسب اسمها.
- عمود العزل يذكر إن كانت سياسة عزل الصفوف مفعّلة ومجبرة.
- عمود الاستخدام يذكر أول موضع في الكود يقرأ الجدول أو يكتبه.

- `audit_events` · الإنشاء: `server/db/migrations/001_foundation.sql:140` · الأعمدة: 9 · العزل: مفعّل ومجبور · السياسة: `audit_events_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:1254` · الاختبارات: 5.
- `conversation_changes` · الإنشاء: `server/db/migrations/001_foundation.sql:113` · الأعمدة: 11 · العزل: مفعّل ومجبور · السياسة: `conversation_changes_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:1236` · الاختبارات: 5.
- `conversations` · الإنشاء: `server/db/migrations/001_foundation.sql:86` · الأعمدة: 7 · العزل: مفعّل ومجبور · السياسة: `conversations_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:1182` · الاختبارات: 29.
- `customers` · الإنشاء: `server/db/migrations/001_foundation.sql:78` · الأعمدة: 9 · العزل: مفعّل ومجبور · السياسة: `customers_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:1268` · الاختبارات: 22.
- `deletion_requests` · الإنشاء: `server/db/migrations/001_foundation.sql:160` · الأعمدة: 8 · العزل: مفعّل ومجبور · السياسة: `deletion_requests_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/policy/retention.ts:293` · الاختبارات: 6.
- `login_admission_global` · الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:48` · الأعمدة: 4 · العزل: مفعّل بدون إجبار · السياسة: `login_admission_global_deny` · داخل مسار الطلب: لا · أول استخدام: لا يوجد · الاختبارات: 2.
- `login_admission_tenant` · الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:66` · الأعمدة: 4 · العزل: مفعّل بدون إجبار · السياسة: `login_admission_tenant_deny` · داخل مسار الطلب: لا · أول استخدام: لا يوجد · الاختبارات: 2.
- `login_attempts` · الإنشاء: `server/db/migrations/003_phase01_security.sql:40` · الأعمدة: 5 · العزل: مفعّل ومجبور · السياسة: `login_attempts_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/auth/rate-limit.ts:167` · الاختبارات: 4.
- `login_attempts_global` · الإنشاء: `server/db/migrations/004_phase02_auth_hardening.sql:37` · الأعمدة: 6 · العزل: مفعّل بدون إجبار · السياسة: `login_attempts_global_deny` · داخل مسار الطلب: لا · أول استخدام: لا يوجد · الاختبارات: 3.
- `memberships` · الإنشاء: `server/db/migrations/001_foundation.sql:55` · الأعمدة: 6 · العزل: مفعّل ومجبور · السياسة: `memberships_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:490` · الاختبارات: 20.
- `messages` · الإنشاء: `server/db/migrations/001_foundation.sql:97` · الأعمدة: 12 · العزل: مفعّل ومجبور · السياسة: `messages_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:1218` · الاختبارات: 34.
- `read_audit_events` · الإنشاء: `server/db/migrations/001_foundation.sql:127` · الأعمدة: 9 · العزل: مفعّل ومجبور · السياسة: `read_audit_events_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/policy/retention.ts:118` · الاختبارات: 1.
- `retention_policies` · الإنشاء: `server/db/migrations/001_foundation.sql:152` · الأعمدة: 4 · العزل: مفعّل ومجبور · السياسة: `retention_policies_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/policy/retention.ts:74` · الاختبارات: 1.
- `sessions` · الإنشاء: `server/db/migrations/001_foundation.sql:65` · الأعمدة: 10 · العزل: مفعّل ومجبور · السياسة: `sessions_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/auth/sessions.ts:206` · الاختبارات: 19.
- `support_ticket_changes` · الإنشاء: `server/db/migrations/008_phase04_tickets.sql:99` · الأعمدة: 10 · العزل: مفعّل ومجبور · السياسة: `support_ticket_changes_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/tickets/queries.ts:361` · الاختبارات: 2.
- `support_tickets` · الإنشاء: `server/db/migrations/008_phase04_tickets.sql:49` · الأعمدة: 13 · العزل: مفعّل ومجبور · السياسة: `support_tickets_isolation` · داخل مسار الطلب: نعم · أول استخدام: `server/tickets/queries.ts:225` · الاختبارات: 9.
- `tenant_deletion_evidence` · الإنشاء: `server/db/migrations/002_deletion_evidence.sql:32` · الأعمدة: 10 · العزل: مفعّل بدون إجبار · السياسة: `tenant_deletion_evidence_insert` · داخل مسار الطلب: نعم · أول استخدام: `server/policy/retention.ts:248` · الاختبارات: 8.
- `tenants` · الإنشاء: `server/db/migrations/001_foundation.sql:38` · الأعمدة: 5 · العزل: مفعّل ومجبور · السياسة: `tenants_isolation` · داخل مسار الطلب: نعم · أول استخدام: `tools/wasl-metrics.ts:75` · الاختبارات: 20.
- `users` · الإنشاء: `server/db/migrations/001_foundation.sql:46` · الأعمدة: 6 · العزل: بلا عزل · السياسة: `None` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:2025` · الاختبارات: 20.
- `wasl_schema_migrations` · الإنشاء: `server/db/migrations/001_foundation.sql:30` · الأعمدة: 2 · العزل: بلا عزل · السياسة: `None` · داخل مسار الطلب: نعم · أول استخدام: `server/api/server.ts:902` · الاختبارات: 1.

### 4.1 أعمدة كل جدول

#### `audit_events`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:140`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/001_foundation.sql:141`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:142`.
- العمود `actor_id` من نوع `text` في `server/db/migrations/001_foundation.sql:143`.
- العمود `session_id` من نوع `text` في `server/db/migrations/001_foundation.sql:144`.
- العمود `operation` من نوع `text` في `server/db/migrations/001_foundation.sql:145`.
- العمود `result` من نوع `text` في `server/db/migrations/001_foundation.sql:146`.
- العمود `code` من نوع `text` في `server/db/migrations/001_foundation.sql:147`.
- العمود `detail` من نوع `jsonb` في `server/db/migrations/001_foundation.sql:148`.
- العمود `occurred_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:149`.

#### `conversation_changes`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:113`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/001_foundation.sql:114`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:115`.
- العمود `conversation_ref` من نوع `text` في `server/db/migrations/001_foundation.sql:116`.
- العمود `operation` من نوع `text` في `server/db/migrations/001_foundation.sql:117`.
- العمود `from_state` من نوع `text` في `server/db/migrations/001_foundation.sql:118`.
- العمود `to_state` من نوع `text` في `server/db/migrations/001_foundation.sql:119`.
- العمود `actor_id` من نوع `text` في `server/db/migrations/001_foundation.sql:120`.
- العمود `reason` من نوع `text` في `server/db/migrations/001_foundation.sql:121`.
- العمود `assignee_from` من نوع `text` في `server/db/migrations/001_foundation.sql:122`.
- العمود `assignee_to` من نوع `text` في `server/db/migrations/001_foundation.sql:123`.
- العمود `occurred_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:124`.

#### `conversations`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:86`.
- العمود `ref` من نوع `text` في `server/db/migrations/001_foundation.sql:87`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:88`.
- العمود `customer_id` من نوع `text` في `server/db/migrations/001_foundation.sql:89`.
- العمود `state` من نوع `text` في `server/db/migrations/001_foundation.sql:90`.
- العمود `assignee_actor_id` من نوع `text` في `server/db/migrations/001_foundation.sql:91`.
- العمود `version` من نوع `integer` في `server/db/migrations/001_foundation.sql:92`.
- العمود `updated_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:93`.

#### `customers`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:78`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:79`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:80`.
- العمود `display_name` من نوع `text` في `server/db/migrations/001_foundation.sql:81`.
- العمود `data_class` من نوع `text` في `server/db/migrations/001_foundation.sql:82`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:83`.
- العمود `email` من نوع `text` في `server/db/migrations/001_foundation.sql:40`.
- العمود `phone` من نوع `text` في `server/db/migrations/001_foundation.sql:43`.
- العمود `version` من نوع `integer` في `server/db/migrations/001_foundation.sql:46`.
- العمود `updated_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:49`.

#### `deletion_requests`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:160`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:161`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:162`.
- العمود `requested_by` من نوع `text` في `server/db/migrations/001_foundation.sql:163`.
- العمود `scope` من نوع `text` في `server/db/migrations/001_foundation.sql:164`.
- العمود `status` من نوع `text` في `server/db/migrations/001_foundation.sql:165`.
- العمود `preview` من نوع `jsonb` في `server/db/migrations/001_foundation.sql:166`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:167`.
- العمود `executed_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:168`.

#### `login_admission_global`

- الترحيلة: `server/db/migrations/006_phase03_login_admission.sql`.
- الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:48`.
- العمود `id` من نوع `integer` في `server/db/migrations/006_phase03_login_admission.sql:49`.
- العمود `tokens` من نوع `double` في `server/db/migrations/006_phase03_login_admission.sql:50`.
- العمود `updated_at` من نوع `timestamptz` في `server/db/migrations/006_phase03_login_admission.sql:51`.
- العمود `initialized` من نوع `boolean` في `server/db/migrations/006_phase03_login_admission.sql:55`.

#### `login_admission_tenant`

- الترحيلة: `server/db/migrations/006_phase03_login_admission.sql`.
- الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:66`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/006_phase03_login_admission.sql:67`.
- العمود `tokens` من نوع `double` في `server/db/migrations/006_phase03_login_admission.sql:68`.
- العمود `updated_at` من نوع `timestamptz` في `server/db/migrations/006_phase03_login_admission.sql:69`.
- العمود `initialized` من نوع `boolean` في `server/db/migrations/006_phase03_login_admission.sql:70`.

#### `login_attempts`

- الترحيلة: `server/db/migrations/003_phase01_security.sql`.
- الإنشاء: `server/db/migrations/003_phase01_security.sql:40`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/003_phase01_security.sql:41`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/003_phase01_security.sql:42`.
- العمود `user_id` من نوع `text` في `server/db/migrations/003_phase01_security.sql:43`.
- العمود `succeeded` من نوع `boolean` في `server/db/migrations/003_phase01_security.sql:44`.
- العمود `attempted_at` من نوع `timestamptz` في `server/db/migrations/003_phase01_security.sql:45`.

#### `login_attempts_global`

- الترحيلة: `server/db/migrations/004_phase02_auth_hardening.sql`.
- الإنشاء: `server/db/migrations/004_phase02_auth_hardening.sql:37`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/004_phase02_auth_hardening.sql:38`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/004_phase02_auth_hardening.sql:39`.
- العمود `user_id` من نوع `text` في `server/db/migrations/004_phase02_auth_hardening.sql:40`.
- العمود `peer_address` من نوع `text` في `server/db/migrations/004_phase02_auth_hardening.sql:41`.
- العمود `succeeded` من نوع `boolean` في `server/db/migrations/004_phase02_auth_hardening.sql:42`.
- العمود `attempted_at` من نوع `timestamptz` في `server/db/migrations/004_phase02_auth_hardening.sql:43`.

#### `memberships`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:55`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:56`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:57`.
- العمود `user_id` من نوع `text` في `server/db/migrations/001_foundation.sql:58`.
- العمود `role` من نوع `text` في `server/db/migrations/001_foundation.sql:59`.
- العمود `status` من نوع `text` في `server/db/migrations/001_foundation.sql:60`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:61`.

#### `messages`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:97`.
- العمود `message_ref` من نوع `text` في `server/db/migrations/001_foundation.sql:98`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:99`.
- العمود `conversation_ref` من نوع `text` في `server/db/migrations/001_foundation.sql:100`.
- العمود `channel` من نوع `text` في `server/db/migrations/001_foundation.sql:101`.
- العمود `direction` من نوع `text` في `server/db/migrations/001_foundation.sql:102`.
- العمود `sender` من نوع `text` في `server/db/migrations/001_foundation.sql:103`.
- العمود `recipient` من نوع `text` في `server/db/migrations/001_foundation.sql:104`.
- العمود `body` من نوع `text` في `server/db/migrations/001_foundation.sql:105`.
- العمود `occurred_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:106`.
- العمود `locale` من نوع `text` في `server/db/migrations/001_foundation.sql:107`.
- العمود `attributes` من نوع `jsonb` في `server/db/migrations/001_foundation.sql:108`.
- العمود `stored_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:109`.

#### `read_audit_events`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:127`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/001_foundation.sql:128`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:129`.
- العمود `actor_id` من نوع `text` في `server/db/migrations/001_foundation.sql:130`.
- العمود `operation` من نوع `text` في `server/db/migrations/001_foundation.sql:131`.
- العمود `capability` من نوع `text` في `server/db/migrations/001_foundation.sql:132`.
- العمود `result` من نوع `text` في `server/db/migrations/001_foundation.sql:133`.
- العمود `target` من نوع `text` في `server/db/migrations/001_foundation.sql:134`.
- العمود `row_count` من نوع `integer` في `server/db/migrations/001_foundation.sql:135`.
- العمود `occurred_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:136`.

#### `retention_policies`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:152`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:153`.
- العمود `data_class` من نوع `text` في `server/db/migrations/001_foundation.sql:154`.
- العمود `retention_days` من نوع `integer` في `server/db/migrations/001_foundation.sql:155`.
- العمود `on_cancel` من نوع `text` في `server/db/migrations/001_foundation.sql:156`.

#### `sessions`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:65`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:66`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/001_foundation.sql:67`.
- العمود `user_id` من نوع `text` في `server/db/migrations/001_foundation.sql:68`.
- العمود `membership_id` من نوع `text` في `server/db/migrations/001_foundation.sql:69`.
- العمود `role` من نوع `text` في `server/db/migrations/001_foundation.sql:70`.
- العمود `token_hash` من نوع `text` في `server/db/migrations/001_foundation.sql:71`.
- العمود `issued_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:72`.
- العمود `expires_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:73`.
- العمود `revoked_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:74`.
- العمود `revoked_reason` من نوع `text` في `server/db/migrations/001_foundation.sql:75`.

#### `support_ticket_changes`

- الترحيلة: `server/db/migrations/008_phase04_tickets.sql`.
- الإنشاء: `server/db/migrations/008_phase04_tickets.sql:99`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/008_phase04_tickets.sql:100`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:101`.
- العمود `ticket_ref` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:102`.
- العمود `version` من نوع `integer` في `server/db/migrations/008_phase04_tickets.sql:103`.
- العمود `actor_id` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:104`.
- العمود `operation` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:105`.
- العمود `before_state` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:106`.
- العمود `after_state` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:107`.
- العمود `reason` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:108`.
- العمود `changed_at` من نوع `timestamptz` في `server/db/migrations/008_phase04_tickets.sql:109`.

#### `support_tickets`

- الترحيلة: `server/db/migrations/008_phase04_tickets.sql`.
- الإنشاء: `server/db/migrations/008_phase04_tickets.sql:49`.
- العمود `id` من نوع `bigserial` في `server/db/migrations/008_phase04_tickets.sql:50`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:51`.
- العمود `ref` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:53`.
- العمود `customer_id` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:55`.
- العمود `conversation_ref` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:57`.
- العمود `subject` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:59`.
- العمود `description` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:60`.
- العمود `state` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:61`.
- العمود `priority` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:62`.
- العمود `assignee_actor_id` من نوع `text` في `server/db/migrations/008_phase04_tickets.sql:64`.
- العمود `version` من نوع `integer` في `server/db/migrations/008_phase04_tickets.sql:66`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/008_phase04_tickets.sql:67`.
- العمود `updated_at` من نوع `timestamptz` في `server/db/migrations/008_phase04_tickets.sql:68`.

#### `tenant_deletion_evidence`

- الترحيلة: `server/db/migrations/002_deletion_evidence.sql`.
- الإنشاء: `server/db/migrations/002_deletion_evidence.sql:32`.
- العمود `id` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:33`.
- العمود `tenant_id` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:34`.
- العمود `request_id` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:35`.
- العمود `scope` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:36`.
- العمود `requested_by` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:37`.
- العمود `executed_by` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:38`.
- العمود `removed` من نوع `jsonb` في `server/db/migrations/002_deletion_evidence.sql:39`.
- العمود `occurred_at` من نوع `timestamptz` في `server/db/migrations/002_deletion_evidence.sql:40`.
- العمود `content_hash` من نوع `text` في `server/db/migrations/002_deletion_evidence.sql:36`.
- العمود `evidence_version` من نوع `integer` في `server/db/migrations/002_deletion_evidence.sql:38`.

#### `tenants`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:38`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:39`.
- العمود `name` من نوع `text` في `server/db/migrations/001_foundation.sql:40`.
- العمود `status` من نوع `text` في `server/db/migrations/001_foundation.sql:41`.
- العمود `retention_profile` من نوع `text` في `server/db/migrations/001_foundation.sql:42`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:43`.

#### `users`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:46`.
- العمود `id` من نوع `text` في `server/db/migrations/001_foundation.sql:47`.
- العمود `display_name` من نوع `text` في `server/db/migrations/001_foundation.sql:48`.
- العمود `email` من نوع `text` في `server/db/migrations/001_foundation.sql:49`.
- العمود `status` من نوع `text` في `server/db/migrations/001_foundation.sql:50`.
- العمود `passcode_hash` من نوع `text` في `server/db/migrations/001_foundation.sql:51`.
- العمود `created_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:52`.

#### `wasl_schema_migrations`

- الترحيلة: `server/db/migrations/001_foundation.sql`.
- الإنشاء: `server/db/migrations/001_foundation.sql:30`.
- العمود `version` من نوع `text` في `server/db/migrations/001_foundation.sql:31`.
- العمود `applied_at` من نوع `timestamptz` في `server/db/migrations/001_foundation.sql:32`.

## 5. دوال قاعدة البيانات

- `wasl_guard_deletion_evidence` · الإنشاء: `server/db/migrations/003_phase01_security.sql:67` · الاستعمال في مسار الطلب: لا يوجد في مسار الطلب.
- `wasl_record_global_login_attempt` · الإنشاء: `server/db/migrations/004_phase02_auth_hardening.sql:63` · الاستعمال في مسار الطلب: `server/auth/rate-limit.ts:344`.
- `wasl_global_login_failures` · الإنشاء: `server/db/migrations/004_phase02_auth_hardening.sql:94` · الاستعمال في مسار الطلب: `server/auth/rate-limit.ts:206`.
- `wasl_peer_login_failures` · الإنشاء: `server/db/migrations/004_phase02_auth_hardening.sql:108` · الاستعمال في مسار الطلب: `server/auth/rate-limit.ts:224`.
- `wasl_deletion_evidence_hash` · الإنشاء: `server/db/migrations/005_phase02_evidence_integrity.sql:46` · الاستعمال في مسار الطلب: لا يوجد في مسار الطلب.
- `wasl_guard_deletion_evidence` · الإنشاء: `server/db/migrations/005_phase02_evidence_integrity.sql:82` · الاستعمال في مسار الطلب: لا يوجد في مسار الطلب.
- `wasl_refuse_evidence_change` · الإنشاء: `server/db/migrations/005_phase02_evidence_integrity.sql:152` · الاستعمال في مسار الطلب: لا يوجد في مسار الطلب.
- `wasl_deletion_receipt_v1` · الإنشاء: `server/db/migrations/005_phase02_evidence_integrity.sql:184` · الاستعمال في مسار الطلب: `server/policy/retention.ts:205`.
- `wasl_login_admission_take` · الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:114` · الاستعمال في مسار الطلب: `server/auth/rate-limit.ts:289`.
- `wasl_login_admission_state` · الإنشاء: `server/db/migrations/006_phase03_login_admission.sql:212` · الاستعمال في مسار الطلب: `server/auth/rate-limit.ts:316`.

## 6. الاختبارات حسب المجموعة

### 6.1 المجموعة `unit` — 45 ملف

- `tests/acceptance-journey.test.ts` · مذكور في `npm test` · المسارات: `/src/core/identity-source-contract.ts`، `/src/core/identity.ts`، `/src/core/index.ts`، `/src/local/journey/index.ts` (و1 غيرها).
- `tests/contract-freeze.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/index.ts`، `/strict`، `/support/index.ts`.
- `tests/conversation-atomicity.test.ts` · مذكور في `npm test` · المسارات: `/core/conversation-change-log.ts`، `/core/conversation-state.ts`، `/guard-setup.ts`، `/src/core/index.ts` (و2 غيرها).
- `tests/core-integrity.test.ts` · مذكور في `npm test` · المسارات: `/core`، `/strict`، `/support/core-baseline.ts`.
- `tests/first-response.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/index.ts`، `/strict`، `/support/index.ts`.
- `tests/knowledge/kno-determinism.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/answer.ts`، `/../server/knowledge/index.ts`، `/../server/knowledge/retriever.ts`، `/strict`.
- `tests/knowledge/kno-index.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/index.ts`، `/strict`.
- `tests/knowledge/kno-normalization.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/arabic.ts`، `/../server/knowledge/index.ts`، `/../server/knowledge/retriever.ts`، `/strict`.
- `tests/knowledge/kno-refusal.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/answer.ts`، `/../server/knowledge/index.ts`، `/../server/knowledge/retriever.ts`، `/strict`.
- `tests/knowledge/kno-retrieve.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/arabic.ts`، `/../server/knowledge/index.ts`، `/../server/knowledge/retriever.ts`، `/strict`.
- `tests/knowledge/kno-source.test.ts` · مذكور في `npm test` · المسارات: `/../server/knowledge/answer.ts`، `/../server/knowledge/index.ts`، `/../server/knowledge/retriever.ts`، `/strict`.
- `tests/production/production-check.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-production-check.ts`، `/strict`.
- `tests/security-hardening.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/audit-log.ts`، `/src/core/index.ts`، `/strict` (و1 غيرها).
- `tests/slice-01.offline.test.ts` · مذكور في `npm test` · المسارات: `/example.invalid/ping`، `/guard-setup.ts`، `/network-guard.ts`، `/src/core/audit-log.ts` (و3 غيرها).
- `tests/slice-01.separation.test.ts` · مذكور في `npm test` · المسارات: `/src/core/index.ts`، `/strict`، `/support/index.ts`.
- `tests/slice-01.test.ts` · مذكور في `npm test` · المسارات: `/src/core/audit-log.ts`، `/src/core/index.ts`، `/src/core/tenant.ts`، `/strict` (و1 غيرها).
- `tests/slice-02.test.ts` · مذكور في `npm test` · المسارات: `/core`، `/core/processing.ts`، `/guard-setup.ts`، `/src/core/audit-log.ts` (و4 غيرها).
- `tests/slice-03.test.ts` · مذكور في `npm test` · المسارات: `/core/capability.ts`، `/core/conversation-query.ts`، `/core/read-audit.ts`، `/guard-setup.ts` (و4 غيرها).
- `tests/slice-04-closing.test.ts` · مذكور في `npm test` · المسارات: `/core/conversation-state.ts`، `/guard-setup.ts`، `/src/core/index.ts`، `/strict` (و1 غيرها).
- `tests/slice-04.test.ts` · مذكور في `npm test` · المسارات: `/../etc/passwd`، `/core/conversation-change-log.ts`، `/core/conversation-state.ts`، `/guard-setup.ts` (و4 غيرها).
- `tests/slice-05.test.ts` · مذكور في `npm test` · المسارات: `/core/agent-queue.ts`، `/core/service-metrics.ts`، `/guard-setup.ts`، `/src/core/index.ts` (و3 غيرها).
- `tests/slice-07.test.ts` · مذكور في `npm test` · المسارات: `/core`، `/core/capability.ts`، `/core/conversation-state.ts`، `/src/core/audit-log.ts` (و6 غيرها).
- `tests/slice-08.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/identity.ts`، `/src/core/index.ts`، `/strict` (و1 غيرها).
- `tests/slice-09-0-eviction.test.ts` · مذكور في `npm test` · المسارات: `// ⭐ كسر متعمّد (اختبار الطرد فقط): فحص «المالك» محذوف.`، `// ⭐ كسر متعمّد (اختبار الطرد فقط): فحص «مطابقة الدور» محذوف.`، `// ⭐ كسر متعمّد (اختبار الطرد فقط): فحص النطاق الإنتاجي محذوف.`، `// ⭐ كسر متعمّد (اختبار الطرد فقط): مطابقة المستأجر محذوفة.` (و9 غيرها).
- `tests/slice-09-0.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/identity-source-contract.ts`، `/src/core/identity.ts`، `/src/core/index.ts` (و2 غيرها).
- `tests/tenant-isolation.test.ts` · مذكور في `npm test` · المسارات: `/guard-setup.ts`، `/src/core/index.ts`، `/strict`، `/support/index.ts` (و1 غيرها).
- `tests/tools/a11y-audit-v2.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-a11y-audit-v2.ts`، `/app.js`، `/bad-elements.html`، `/bad-landmarks.html` (و32 غيرها).
- `tests/tools/a11y-audit.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-a11y-audit.ts`، `/strict`.
- `tests/tools/api-spec-drift.test.ts` · مذكور في `npm test` · المسارات: `/../tools/api-spec-drift.ts`، `/api/conversations`، `/api/crm/customers`، `/api/privacy/deletion/execute` (و9 غيرها).
- `tests/tools/asset-map.test.ts` · مذكور في `npm test` · المسارات: `// the fixture of the asset map
import { listThings } from '../db/queries.ts';

export class FixtureApi {
  async #route(method: string, url: URL): Promise<string> {
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (method === 'GET' && path === '/api/health') {
      return this.#health();
    }

    const segments = path.split('/').filter((part) => part.length > 0);
    if (segments[0] !== 'api') {
      return 'route_not_found';
    }

    const context = await this.#requestContext();

    if (method === 'GET' && path === '/api/things') {
      return this.#listThings(context);
    }

    if (segments[1] === 'things' && segments[2]) {
      if (method === 'GET' && segments.length === 3) {
        return this.#readThing(context, segments[2]);
      }
    }

    return 'route_not_found';
  }

  async #requestContext(): Promise<string> {
    return 'tenant';
  }

  async #health(): Promise<string> {
    return 'ok';
  }

  async #listThings(context: string): Promise<string> {
    return listThings(context);
  }

  async #readThing(context: string, ref: string): Promise<string> {
    return context + ':' + ref;
  }
}`، `// the queries of the fixture
export async function listThings(tenantId: string): Promise<number> {
  const rows = await pool.query(`، `/1`، `/127.0.0.1` (و8 غيرها).
- `tests/tools/completion-board.test.ts` · مذكور في `npm test` · المسارات: `/FOUNDATION-BUILD-03-PHASE-04-BIS3-REPORT.md`، `/does-not-exist.md`، `/strict`.
- `tests/tools/cost-tracker.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-cost-tracker.ts`، `/strict`.
- `tests/tools/dependency-license.test.ts` · مذكور في `npm test` · المسارات: `/../tools/dependency-license-check.ts`، `/strict`.
- `tests/tools/i18n.test.ts` · مذكور في `npm test` · المسارات: `/../src/i18n/index.ts`، `/../src/i18n/strings.ts`، `/../tools/i18n-audit.ts`، `/strict` (و4 غيرها).
- `tests/tools/load-test.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-load-test.ts`، `/127.0.0.1`، `/api`، `/api/health` (و7 غيرها).
- `tests/tools/metrics.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-metrics.ts`، `/metrics`، `/strict`، `/tmp/wasl-metrics-folder` (و5 غيرها).
- `tests/tools/open-decisions-guard.test.ts` · مذكور في `npm test` · المسارات: `/strict`.
- `tests/tools/ops-check.test.ts` · مذكور في `npm test` · المسارات: `/../tools/wasl-ops-check.ts`، `/dB5nLTJRsjl95G4`، `/strict`، `/wtup`.
- `tests/tools/platform-budget-audit.test.ts` · مذكور في `npm test` · المسارات: `// we begin the work here`، `/server/foundation-evidence-guard.test.ts`، `/server/harness.ts`، `/strict` (و2 غيرها).
- `tests/tools/published-numbers.test.ts` · مذكور في `npm test` · المسارات: `/CHATGPT-REVIEW-LOG.md`، `/OPEN-DECISIONS.md`، `/TEST-MATRIX.md`، `/strict`.
- `tests/tools/reply-rights-table.test.ts` · مذكور في `npm test` · المسارات: `/GPT-REVIEW-053-REQUEST.md`، `/GPT-REVIEW-054-REQUEST.md`، `/server/foundation-ticket-rights.matrix.ts`، `/strict`.
- `tests/tools/secrets-scan.test.ts` · مذكور في `npm test` · المسارات: `/../tools/secrets_scan.ts`، `/strict`، `/wasl_local`، `/wasl_owner`.
- `tests/tools/shadow-numbers.test.ts` · مذكور في `npm test` · المسارات: `/2026-11-26-wave1-npm-test-group-`، `/2026-11-26-wave2-npm-test-group-`، `/2026-11-26-wave2-npm-test.log`، `/strict`.
- `tests/tools/test-count-audit.test.ts` · مذكور في `npm test` · المسارات: `/a.test.ts`، `/b.test.ts`، `/c.test.ts`، `/d.test.ts` (و1 غيرها).
- `tests/workbench-snapshot.test.ts` · مذكور في `npm test` · المسارات: `//cdn`، `/cdn`، `/guard-setup.ts`، `/html` (و6 غيرها).

### 6.2 المجموعة `integration` — 32 ملف

- `tests/server/foundation-api.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و10 غيرها).
- `tests/server/foundation-concurrency.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و9 غيرها).
- `tests/server/foundation-consistency.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و9 غيرها).
- `tests/server/foundation-crm-isolation.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/crm/customers`، `/api/crm/customers/cus_d073_share`، `/api/inbox/conversations` (و5 غيرها).
- `tests/server/foundation-crm.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و7 غيرها).
- `tests/server/foundation-deletion.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/privacy/deletion/execute` (و3 غيرها).
- `tests/server/foundation-docker-hosting.test.ts` · مذكور في `npm test` · المسارات: `/127.0.0.1`، `/docker-compose.local.example.yml`، `/env.local`، `/ready` (و1 غيرها).
- `tests/server/foundation-hosting.test.ts` · مذكور في `npm test` · المسارات: `/../server/config.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts`، `/CN` (و10 غيرها).
- `tests/server/foundation-identity.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/auth/sessions.ts`، `/../server/db/pool.ts`، `/../server/db/setup.ts` (و10 غيرها).
- `tests/server/foundation-inbox.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/auth/sessions.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts` (و21 غيرها).
- `tests/server/foundation-isolation.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/audit`، `/api/conversations`، `/api/conversations/REF` (و15 غيرها).
- `tests/server/foundation-multi-instance.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و9 غيرها).
- `tests/server/foundation-privacy.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/privacy/deletion/execute`، `/api/privacy/deletion/preview` (و4 غيرها).
- `tests/server/foundation-sync.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و9 غيرها).
- `tests/server/foundation-tickets-assign.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/tickets`، `/harness.ts` (و1 غيرها).
- `tests/server/foundation-tickets-queue.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/tickets`، `/api/tickets/$`، `/api/tickets/${...}` (و2 غيرها).
- `tests/server/foundation-tickets-snapshot.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/api/tickets`، `/harness.ts` (و1 غيرها).
- `tests/server/foundation-tickets.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/conversations/conv_$` (و13 غيرها).
- `tests/server/foundation-wave2-hardening.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/config.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts` (و14 غيرها).
- `tests/tools/admin-timeout.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/server/harness.ts`، `/strict`.
- `tests/tools/port-reservation-m109.test.ts` · مذكور في `npm test` · المسارات: `/strict`.
- `tests/tools/port-reservation-race.test.ts` · مذكور في `npm test` · المسارات: `/strict`.
- `tests/tools/port-reservation.test.ts` · مذكور في `npm test` · المسارات: `/proc/self/stat`، `/strict`.
- `tests/ui/crm-ui.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/crm/customers` (و9 غيرها).
- `tests/ui/inbox-draft-offline.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/inbox/conversations` (و7 غيرها).
- `tests/ui/inbox-draft-safety.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/inbox/conversations` (و7 غيرها).
- `tests/ui/inbox-mobile-ux.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/inbox/conversations` (و7 غيرها).
- `tests/ui/inbox-quick-replies.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/root/.cache/ms-playwright` (و5 غيرها).
- `tests/ui/inbox-session-isolation.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/inbox/conversations` (و9 غيرها).
- `tests/ui/inbox-ui.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/inbox/conversations` (و10 غيرها).
- `tests/ui/tickets-capabilities.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1`، `/api/tickets/export` (و7 غيرها).
- `tests/ui/tickets-ui.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/127.0.0.1` (و14 غيرها).

### 6.3 المجموعة `security` — 13 ملف

- `tests/security-trust-boundary.test.ts` · مذكور في `npm test` · المسارات: `/core/capability.ts`، `/core/conversation-query.ts`، `/core/session.ts`، `/core/tenant.ts` (و5 غيرها).
- `tests/server/foundation-access-scope.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/inbox/conversations`، `/api/inbox/conversations/$`، `/api/inbox/conversations/${...}` (و6 غيرها).
- `tests/server/foundation-auth-grading.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و3 غيرها).
- `tests/server/foundation-auth-protection.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/auth/password.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts` (و6 غيرها).
- `tests/server/foundation-boundaries.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/../server/e2e/journey.ts`، `/../src/core/index.ts`، `/../tools/wasl-ui-browser-check.ts` (و18 غيرها).
- `tests/server/foundation-deletion-evidence-limits.test.ts` · مذكور في `npm test` · المسارات: `/$`، `/${...}`، `/../server/auth/sessions.ts`، `/../server/db/pool.ts` (و7 غيرها).
- `tests/server/foundation-deletion-evidence.test.ts` · مذكور في `npm test` · المسارات: `/../server/auth/sessions.ts`، `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/privacy/deletion/execute` (و4 غيرها).
- `tests/server/foundation-deletion-receipt.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts`، `/api/privacy/deletion/execute`، `/api/privacy/deletion/preview` (و3 غيرها).
- `tests/server/foundation-evidence-guard.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/server/harness.ts`، `/strict`.
- `tests/server/foundation-permission-matrix.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/../src/core/capability.ts`، `/api/crm/customers`، `/api/crm/customers/$` (و12 غيرها).
- `tests/server/foundation-security-independent.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/conversations`، `/api/conversations/$`، `/api/conversations/${...}/assign` (و19 غيرها).
- `tests/server/foundation-security.test.ts` · مذكور في `npm test` · المسارات: `/../server/api/server.ts`، `/../server/db/pool.ts`، `/../server/db/unit-of-work.ts`، `/../server/e2e/http-client.ts` (و9 غيرها).
- `tests/server/foundation-ticket-rights.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/unit-of-work.ts`، `/api/tickets`، `/api/tickets/$`، `/api/tickets/${...}` (و3 غيرها).

### 6.4 المجموعة `recovery` — 3 ملف

- `tests/server/foundation-backup-streaming.test.ts` · مذكور في `npm test` · المسارات: `/$`، `/${...}`، `/../server/db/pool.ts`، `/../tools/wasl-db-backup.ts` (و2 غيرها).
- `tests/server/foundation-backup.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/../tools/wasl-db-backup.ts`، `/../tools/wasl-db-restore.ts`، `/postgres` (و1 غيرها).
- `tests/server/foundation-recovery.test.ts` · مذكور في `npm test` · المسارات: `/../server/db/pool.ts`، `/../tools/wasl-db-backup.ts`، `/../tools/wasl-db-restore.ts`، `/../tools/wasl-db-verify.ts` (و3 غيرها).

## 7. الفجوات

### 7.1 مسار بلا اختبار

- لا يوجد. (الإنذار كان كاذباً: `GET /api/ready` اسم مستعار لـ `/ready` — وأصلحته الموجة ١٤.)

### 7.2 جدول بلا اختبار

- لا يوجد.

### 7.3 ملف اختبار على القرص وليس في `npm test`

- لا يوجد.

### 7.4 ملف اختبار في الحزمة وليس على القرص

- لا يوجد.

### 7.5 ملاحظة الفجوات

- فجوة `GET /api/ready` سببه أن الاختبار يطلب المسار `GET /ready` وحده في `tests/server/foundation-hosting.test.ts:153`.
- المساران `GET /ready` و `GET /api/ready` مساران مختلفان في السطر `server/api/server.ts:671`.
- الجدول `wasl_schema_migrations` ظهر كفجوة في لقطة قبل أن يندمج ملف الاختبار `tests/tools/asset-map.test.ts` في المستودع.
- النسخة المدمجة من ملف الاختبار تذكر اسم هذا الجدول فيMigration تركيبية، فالفجوة محجوبة في هذه اللقطة.
- الكود الذي يستخدم الجدول هو `server/api/server.ts:902` و `server/api/server.ts:956` و `server/api/server.ts:960`.
- لا توجد فجوة من نوع ملف على القرص غير مذكور: كل ملفات الاختبار مذكورة في `npm test`.
- لا توجد فجوة من نوع ملف مذكور وغير موجود: كل ملف مذكور في `npm test` موجود على القرص.
- فخ العيب M-81 مغلق في هذه اللحظة: لا يوجد ملف اختبار مكتوب لا يعمل.
- المستودع يتحرك في نفس الوقت مع أعمال الموجة الأخرى، فالأرقام في هذه الوثيقة تخص اللقطة المذكورة في السطر الأول من قسم الأرقام.

## 8. القاعدة التي تحمي الخريطة

- أي مسار جديد يضيف صفا في خريطة المسارات.
- أي جدول جديد يضيف صفا في خريطة الجداول.
- أي ملف اختبار جديد يذكر في `npm test` وفي إحدى المجموعات الأربع.
- الأداة تفشل عند الفجوة، والفشل يعني أن الخريطة لم تعد صادقة.
- الأداة لا تحتاج قاعدة بيانات ولا شبكة، فتعمل في أي جهاز وفي أي وقت.
