// ============================================================
// WASl AI — بيانات المعاينة الاصطناعية (لواجهة صندوق الوارد)
// ------------------------------------------------------------
// ⭐ البيانات دي كلها مصنوعة بالكامل: مفيش عميل حقيقي ولا رقم حقيقي.
// ⭐ مصدر الحقيقة للشاشات = كود الواجهة الحقيقي في المستودع
//   (`server/ui/inbox.html` · `server/ui/crm.html` · `server/ui/tickets.html`)
//   وهو اللي بيتخدم من الريبو عند commit معيّن.
// ⭐ القواعد (الأدوار · انتقالات الحالة) متنسوخة من النواة:
//   `src/core/capability.ts` · `src/core/conversation-state.ts`
//   ⇒ والنسخة دي مربوطة بـcommit ⇒ أي تغيير في النواة يبقى ظاهر.
// ============================================================

/** ⭐ الأدوار وصلاحياتها — نسخة من `src/core/capability.ts`. */
export const ROLE_CAPABILITIES = Object.freeze({
  owner: Object.freeze([
    'conversation.list',
    'conversation.read',
    'conversation.audit',
    'conversation.state.read',
    'conversation.state.update',
    'conversation.assign',
    'conversation.queue.read',
    'conversation.metrics.read',
    'conversation.create',
    'conversation.write',
    'customer.manage',
    'privacy.export',
    'privacy.delete',
    'retention.read',
    'session.manage',
  ]),
  supervisor: Object.freeze([
    'conversation.list',
    'conversation.read',
    'conversation.audit',
    'conversation.state.read',
    'conversation.state.update',
    'conversation.queue.read',
    'conversation.metrics.read',
    'conversation.create',
    'conversation.write',
    'customer.manage',
    'privacy.export',
    'retention.read',
  ]),
  agent: Object.freeze([
    'conversation.list',
    'conversation.read',
    'conversation.audit',
    'conversation.state.read',
    'conversation.queue.read',
    'conversation.write',
  ]),
  viewer: Object.freeze(['conversation.list', 'conversation.read', 'conversation.audit']),
  none: Object.freeze([]),
});

/** ⭐ انتقالات الحالة المسموحة — نسخة من `src/core/conversation-state.ts`. */
export const ALLOWED_TRANSITIONS = Object.freeze({
  new: Object.freeze(['open']),
  open: Object.freeze(['assigned', 'pending', 'resolved']),
  assigned: Object.freeze(['open', 'pending', 'resolved', 'assigned']),
  pending: Object.freeze(['assigned', 'resolved']),
  resolved: Object.freeze(['open', 'closed']),
  closed: Object.freeze([]),
});

/** ⭐ اسم الشركة. */
export const TENANTS = Object.freeze({
  tnt_alpha: 'شركة ألفا',
  tnt_beta: 'شركة بيتا',
  tnt_gamma: 'شركة جاما',
});

/** ⭐ موظفو الشركة والدور بتاع كل واحد. */
export const USERS = Object.freeze({
  usr_alpha_owner: { tenant_id: 'tnt_alpha', role: 'owner', display_name: 'مالك ألفا' },
  usr_alpha_super: { tenant_id: 'tnt_alpha', role: 'supervisor', display_name: 'مشرف ألفا' },
  usr_alpha_agent: { tenant_id: 'tnt_alpha', role: 'agent', display_name: 'موظف ألفا' },
  usr_alpha_viewer: { tenant_id: 'tnt_alpha', role: 'viewer', display_name: 'قارئ ألفا' },
  usr_beta_owner: { tenant_id: 'tnt_beta', role: 'owner', display_name: 'مالك بيتا' },
  usr_gamma_owner: { tenant_id: 'tnt_gamma', role: 'owner', display_name: 'مالك جاما' },
});

/** ⭐ يبني بيانات المعاينة من جديد (كل نسخة新的 من الذاكرة). */
export function buildStore() {
  const customers = [
    { id: 'cus_alpha_01', tenant_id: 'tnt_alpha', display_name: 'أحمد السالم', email: 'ahmad@example.invalid', phone: '+20 10 000 0001', data_class: 'basic', version: 1, updated_at: '2026-12-07T09:10:00.000Z' },
    { id: 'cus_alpha_02', tenant_id: 'tnt_alpha', display_name: 'نورة عبد الله', email: 'noura@example.invalid', phone: '+20 10 000 0002', data_class: 'basic', version: 1, updated_at: '2026-12-06T16:20:00.000Z' },
    { id: 'cus_alpha_03', tenant_id: 'tnt_alpha', display_name: 'محل الفجر', email: 'fajr@example.invalid', phone: '+20 10 000 0003', data_class: 'basic', version: 1, updated_at: '2026-12-07T08:05:00.000Z' },
    { id: 'cus_alpha_04', tenant_id: 'tnt_alpha', display_name: 'سلمى حسن', email: 'salma@example.invalid', phone: '+20 10 000 0004', data_class: 'basic', version: 1, updated_at: '2026-12-05T13:40:00.000Z' },
    { id: 'cus_alpha_05', tenant_id: 'tnt_alpha', display_name: 'عميل الجملة', email: 'jumla@example.invalid', phone: '+20 10 000 0005', data_class: 'basic', version: 1, updated_at: '2026-12-04T11:00:00.000Z' },
    { id: 'cus_alpha_06', tenant_id: 'tnt_alpha', display_name: 'هدى مالك', email: 'hoda@example.invalid', phone: '+20 10 000 0006', data_class: 'basic', version: 1, updated_at: '2026-12-03T10:15:00.000Z' },
    { id: 'cus_beta_01', tenant_id: 'tnt_beta', display_name: 'مؤسسة النور', email: 'nour@example.invalid', phone: '+20 10 000 0007', data_class: 'basic', version: 1, updated_at: '2026-12-06T12:00:00.000Z' },
    { id: 'cus_beta_02', tenant_id: 'tnt_beta', display_name: 'وائل شريف', email: 'wael@example.invalid', phone: '+20 10 000 0008', data_class: 'basic', version: 1, updated_at: '2026-12-05T15:30:00.000Z' },
    { id: 'cus_gamma_01', tenant_id: 'tnt_gamma', display_name: 'عهد السالم', email: 'ahd@example.invalid', phone: '+20 10 000 0009', data_class: 'basic', version: 1, updated_at: '2026-12-07T07:45:00.000Z' },
  ];

  const messages = {
    conv_alpha_1001: [
      { message_ref: 'm_1001_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_01', recipient: 'company', body: 'السلام عليكم، الفاتورة بتاعت الشهر ده لسه موصلتش.', occurred_at: '2026-12-06T10:02:00.000Z', locale: 'ar' },
      { message_ref: 'm_1001_2', channel: 'web', direction: 'outbound', sender: 'usr_alpha_agent', recipient: 'cus_alpha_01', body: 'أهلاً بيك، أنا بشوف الفاتورة وأرد عليك خلال ساعة.', occurred_at: '2026-12-06T10:20:00.000Z', locale: 'ar' },
      { message_ref: 'm_1001_3', channel: 'web', direction: 'inbound', sender: 'cus_alpha_01', recipient: 'company', body: 'تمام، بس أنا محتاجها قبل آخر اليوم عشان أقفل الحساب.', occurred_at: '2026-12-06T11:05:00.000Z', locale: 'ar' },
      { message_ref: 'm_1001_4', channel: 'web', direction: 'outbound', sender: 'usr_alpha_agent', recipient: 'cus_alpha_01', body: 'وصلتني الفاتورة من الحساب وأنا ببعتها لك دلوقتي.', occurred_at: '2026-12-06T11:40:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1002: [
      { message_ref: 'm_1002_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_02', recipient: 'company', body: 'المنتج اللي طلبته من يومين مش وصل لحد.', occurred_at: '2026-12-06T16:20:00.000Z', locale: 'ar' },
      { message_ref: 'm_1002_2', channel: 'web', direction: 'outbound', sender: 'usr_alpha_super', recipient: 'cus_alpha_02', body: 'أنا بتابع الشحنة مع شركة الشحن وهقولك أول ما تتأكد.', occurred_at: '2026-12-06T17:00:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1003: [
      { message_ref: 'm_1003_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_03', recipient: 'company', body: 'عايز أعرف سعر الشحن لمصر والتكلفة على الطلب.', occurred_at: '2026-12-07T08:05:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1004: [
      { message_ref: 'm_1004_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_04', recipient: 'company', body: 'ممكن أراجع الطلب بدل ما يتشال؟', occurred_at: '2026-12-05T12:10:00.000Z', locale: 'ar' },
      { message_ref: 'm_1004_2', channel: 'web', direction: 'outbound', sender: 'usr_alpha_super', recipient: 'cus_alpha_04', body: 'أيوه، الطلب محتاج مراجعة من الإدارة، هندةلك التأجيل.', occurred_at: '2026-12-05T13:00:00.000Z', locale: 'ar' },
      { message_ref: 'm_1004_3', channel: 'web', direction: 'inbound', sender: 'cus_alpha_04', recipient: 'company', body: 'تمام، شكراً لحد ما نعرف.', occurred_at: '2026-12-05T13:40:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1005: [
      { message_ref: 'm_1005_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_05', recipient: 'company', body: 'الطلبية اتأخرت أسبوعين وده تعب.', occurred_at: '2026-12-02T09:00:00.000Z', locale: 'ar' },
      { message_ref: 'm_1005_2', channel: 'web', direction: 'outbound', sender: 'usr_alpha_agent', recipient: 'cus_alpha_05', body: 'أنا آسف على التأخير، وبعتلك طلبية بديلة.', occurred_at: '2026-12-02T09:30:00.000Z', locale: 'ar' },
      { message_ref: 'm_1005_3', channel: 'web', direction: 'inbound', sender: 'cus_alpha_05', recipient: 'company', body: 'البديلة وصلت، شكراً.', occurred_at: '2026-12-03T08:10:00.000Z', locale: 'ar' },
      { message_ref: 'm_1005_4', channel: 'web', direction: 'outbound', sender: 'usr_alpha_agent', recipient: 'cus_alpha_05', body: 'العفو، لو فيه أي حاجة تانية أنا موجود.', occurred_at: '2026-12-03T08:20:00.000Z', locale: 'ar' },
      { message_ref: 'm_1005_5', channel: 'web', direction: 'inbound', sender: 'cus_alpha_05', recipient: 'company', body: 'مفيش، شكراً.', occurred_at: '2026-12-03T08:25:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1006: [
      { message_ref: 'm_1006_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_06', recipient: 'company', body: 'إيه مواعيد التوصيل في الجمعة؟', occurred_at: '2026-12-03T09:50:00.000Z', locale: 'ar' },
      { message_ref: 'm_1006_2', channel: 'web', direction: 'outbound', sender: 'usr_alpha_super', recipient: 'cus_alpha_06', body: 'التوصيل بيتم كل يوم من 10 لـ 6.', occurred_at: '2026-12-03T10:15:00.000Z', locale: 'ar' },
    ],
    conv_alpha_1007: [
      { message_ref: 'm_1007_1', channel: 'web', direction: 'inbound', sender: 'cus_alpha_01', recipient: 'company', body: 'عايز أرجّع الطلب التاني.', occurred_at: '2026-12-07T09:10:00.000Z', locale: 'ar' },
    ],
    conv_beta_2001: [
      { message_ref: 'm_2001_1', channel: 'web', direction: 'inbound', sender: 'cus_beta_01', recipient: 'company', body: 'عايز عرض أسعار للخدمات.', occurred_at: '2026-12-06T12:00:00.000Z', locale: 'ar' },
      { message_ref: 'm_2001_2', channel: 'web', direction: 'outbound', sender: 'usr_beta_owner', recipient: 'cus_beta_01', body: 'أهلاً بيك، هبعتلك العرض.', occurred_at: '2026-12-06T12:30:00.000Z', locale: 'ar' },
    ],
    conv_beta_2002: [
      { message_ref: 'm_2002_1', channel: 'web', direction: 'inbound', sender: 'cus_beta_02', recipient: 'company', body: 'الفاتورة فيها خطأ في الرقم.', occurred_at: '2026-12-05T15:30:00.000Z', locale: 'ar' },
    ],
    conv_gamma_3001: [
      { message_ref: 'm_3001_1', channel: 'web', direction: 'inbound', sender: 'cus_gamma_01', recipient: 'company', body: 'محتاج مساعدة في تفعيل الاشتراك.', occurred_at: '2026-12-07T07:45:00.000Z', locale: 'ar' },
    ],
  };

  const conversations = [
    { ref: 'conv_alpha_1001', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_01', state: 'assigned', assignee_actor_id: 'usr_alpha_agent', version: 3, updated_at: '2026-12-06T11:40:00.000Z' },
    { ref: 'conv_alpha_1002', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_02', state: 'open', assignee_actor_id: null, version: 2, updated_at: '2026-12-06T17:00:00.000Z' },
    { ref: 'conv_alpha_1003', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_03', state: 'new', assignee_actor_id: null, version: 1, updated_at: '2026-12-07T08:05:00.000Z' },
    { ref: 'conv_alpha_1004', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_04', state: 'pending', assignee_actor_id: 'usr_alpha_super', version: 3, updated_at: '2026-12-05T13:40:00.000Z' },
    { ref: 'conv_alpha_1005', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_05', state: 'resolved', assignee_actor_id: 'usr_alpha_agent', version: 5, updated_at: '2026-12-03T08:25:00.000Z' },
    { ref: 'conv_alpha_1006', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_06', state: 'closed', assignee_actor_id: null, version: 2, updated_at: '2026-12-03T10:15:00.000Z' },
    { ref: 'conv_alpha_1007', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_01', state: 'open', assignee_actor_id: null, version: 1, updated_at: '2026-12-07T09:10:00.000Z' },
    { ref: 'conv_beta_2001', tenant_id: 'tnt_beta', customer_id: 'cus_beta_01', state: 'open', assignee_actor_id: null, version: 2, updated_at: '2026-12-06T12:30:00.000Z' },
    { ref: 'conv_beta_2002', tenant_id: 'tnt_beta', customer_id: 'cus_beta_02', state: 'new', assignee_actor_id: null, version: 1, updated_at: '2026-12-05T15:30:00.000Z' },
    { ref: 'conv_gamma_3001', tenant_id: 'tnt_gamma', customer_id: 'cus_gamma_01', state: 'new', assignee_actor_id: null, version: 1, updated_at: '2026-12-07T07:45:00.000Z' },
  ];

  const tickets = [
    { ref: 'tk_alpha_5001', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_01', conversation_ref: 'conv_alpha_1001', subject: 'تأخر الفاتورة', description: 'العميل مستني الفاتورة قبل آخر اليوم.', state: 'open', priority: 'high', assignee_actor_id: null, version: 1, created_at: '2026-12-06T11:45:00.000Z', updated_at: '2026-12-06T11:45:00.000Z', first_response_seconds: 300, first_response_at: '2026-12-06T11:50:00.000Z' },
    { ref: 'tk_alpha_5002', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_02', conversation_ref: 'conv_alpha_1002', subject: 'الشحن ما وصلش', description: 'العميل بيقول إن الطلب متأخر.', state: 'in_progress', priority: 'urgent', assignee_actor_id: 'usr_alpha_super', version: 2, created_at: '2026-12-06T17:05:00.000Z', updated_at: '2026-12-07T09:00:00.000Z', first_response_seconds: 240, first_response_at: '2026-12-06T17:09:00.000Z' },
    { ref: 'tk_alpha_5003', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_04', conversation_ref: 'conv_alpha_1004', subject: 'طلب مراجعة', description: 'الطلب محتاج مراجعة قبل ما يتشال.', state: 'open', priority: 'normal', assignee_actor_id: null, version: 1, created_at: '2026-12-05T13:45:00.000Z', updated_at: '2026-12-05T13:45:00.000Z', first_response_seconds: null, first_response_at: null },
    { ref: 'tk_alpha_5004', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_05', conversation_ref: 'conv_alpha_1005', subject: 'شكوى تأخير', description: 'شكوى من تأخير أسبوعين.', state: 'resolved', priority: 'high', assignee_actor_id: 'usr_alpha_agent', version: 3, created_at: '2026-12-02T09:05:00.000Z', updated_at: '2026-12-03T08:30:00.000Z', first_response_seconds: 420, first_response_at: '2026-12-02T09:12:00.000Z' },
    { ref: 'tk_alpha_5005', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_01', conversation_ref: 'conv_alpha_1007', subject: 'طلب استرجاع', description: 'العميل عايز يرجّع الطلب التاني.', state: 'open', priority: 'normal', assignee_actor_id: null, version: 1, created_at: '2026-12-07T09:15:00.000Z', updated_at: '2026-12-07T09:15:00.000Z', first_response_seconds: null, first_response_at: null },
    { ref: 'tk_alpha_5006', tenant_id: 'tnt_alpha', customer_id: 'cus_alpha_06', conversation_ref: 'conv_alpha_1006', subject: 'سؤال عن مواعيد التوصيل', description: 'سؤال عام عن مواعيد التوصيل.', state: 'closed', priority: 'low', assignee_actor_id: null, version: 2, created_at: '2026-12-03T09:55:00.000Z', updated_at: '2026-12-03T10:20:00.000Z', first_response_seconds: 600, first_response_at: '2026-12-03T10:05:00.000Z' },
  ];

  return { customers, conversations, messages, tickets };
}
