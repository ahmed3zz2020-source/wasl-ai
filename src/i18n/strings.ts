// ============================================================
// WASL — pf-28 — the string table of the interface
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE IS
//   The text of the interface, written ONCE, in a typed table.
//   Every key has two values:
//     ar ⇒ the text that the interface shows TODAY, byte for byte
//           (it was copied out of the real interface files, so the
//           default output of the product does NOT change),
//     en ⇒ the English translation of that text.
// ⭐ THE GROUPS ARE THE SCREENS:
//   shared   ⇒ the chrome that every page repeats (the login,
//             the offline banner, the toolbar, the pages, the footer),
//   inbox    ⇒ server/ui/inbox.html,
//   tickets  ⇒ server/ui/tickets.html,
//   crm      ⇒ server/ui/crm.html,
//   dashboard ⇒ server/ui/index.html (the local console).
// ⭐ THE STATE OF THE MIGRATION (after the second round, W4-8):
//   The table holds EVERY Arabic string of the three Arabic pages
//   (the frame AND the panels: the quick replies, the draft, the
//   templates, the measurements, the reminders, the activity log and
//   the forms) ⇒ the audit finds no string that is written in a page
//   and is not in the table ⇒ the migration is measured, not guessed.
// ⭐ WHAT IS NOT DONE YET:
//   the frame of the pages still carries its own Arabic (it is wired
//   in the coming rounds) and the files of the JavaScript still hold
//   their own text (the tool of the audit reads the HTML only).
//   See docs/i18n/LOCALISATION-PLAN.md and docs/i18n/LOCALISATION-PASS-2.md.
// ⭐ THE CONSOLE PAGE IS ENGLISH TODAY:
//   The local console (server/ui/index.html) was never Arabic, so
//   its `ar` slot holds the text that the page shows NOW (the same
//   English text) and its `en` slot holds the same text. When the
//   owner decides to Arabicise the console, the `ar` slot is the
//   only thing that changes.
// ⛔ No dependency, no framework, no side effect: this file is data.
// ============================================================

/** ⭐ The screens of the interface (the groups of the table). */
export const SCREEN_ORDER = [
  'shared',
  'inbox',
  'tickets',
  'crm',
  'dashboard',
] as const;

export type Screen = (typeof SCREEN_ORDER)[number];

/** ⭐ One message: the text of today and its English translation. */
export interface Message {
  /** ⭐ The text that the interface shows today (byte for byte). */
  readonly ar: string;
  /** ⭐ The English translation of that text. */
  readonly en: string;
}

/** ⭐ One group of the table (the messages of one screen). */
export type MessageGroup = Readonly<Record<string, Message>>;

/** ⭐ The table itself. */
export const STRINGS = {
  // ⭐ the chrome that every page repeats
  shared: {
    'logo': { ar: "و", en: "W" },
    'login.company': { ar: "الشركة", en: "Company" },
    'login.companyAlpha': { ar: "شركة ألفا", en: "Company Alpha" },
    'login.companyBeta': { ar: "شركة بيتا", en: "Company Beta" },
    'login.companyGamma': { ar: "شركة جاما", en: "Company Gamma" },
    'login.employee': { ar: "الموظف", en: "Employee" },
    'login.ownerAlpha': { ar: "مالك ألفا", en: "Alpha Owner" },
    'login.supervisorAlpha': { ar: "مشرف ألفا", en: "Alpha Supervisor" },
    'login.agentAlpha': { ar: "موظف ألفا", en: "Alpha Agent" },
    'login.viewerAlpha': { ar: "قارئ ألفا", en: "Alpha Viewer" },
    'login.ownerBeta': { ar: "مالك بيتا", en: "Beta Owner" },
    'login.ownerGamma': { ar: "مالك جاما", en: "Gamma Owner" },
    'login.passcode': { ar: "كلمة المرور", en: "Passcode" },
    'login.submit': { ar: "دخول", en: "Log in" },
    'session.logout': { ar: "خروج", en: "Log out" },
    'offline.title': { ar: "لا يوجد اتصال بالخادم.", en: "There is no connection to the server." },
    'offline.body': { ar: "الاتصال بالخادم مقطوع دلوقتي — البيانات المحفوظة زي ما هي، وأول ما الاتصال يرجع دوس «أعد المحاولة».", en: "The connection to the server is cut right now. The saved data stays as it is, and as soon as the connection is back, press Retry." },
    'offline.retry': { ar: "أعد المحاولة", en: "Retry" },
    'toolbar.label': { ar: "أدوات البحث والتصفية", en: "Search and filter tools" },
    'toolbar.search': { ar: "بحث", en: "Search" },
    'toolbar.refresh': { ar: "تحديث", en: "Refresh" },
    'pagination.previous': { ar: "السابق", en: "Previous" },
    'pagination.next': { ar: "التالي", en: "Next" },
    'navigation.back': { ar: "رجوع", en: "Back" },
    'navigation.backToList': { ar: "رجوع إلى القائمة", en: "Back to the list" },
    'footer.localOnly': { ar: "هذا البناء محلي بالكامل: المتصفح يتحدث مع الخادم على 127.0.0.1، ولا يوجد أي إرسال خارجي.", en: "This build is fully local: the browser talks to the server on 127.0.0.1, and nothing is sent anywhere." },
  },
  // ⭐ the customer inbox — server/ui/inbox.html
  inbox: {
    'pageTitle': { ar: "صندوق الوارد — WASL", en: "Inbox — WASL" },
    'heading': { ar: "صندوق وارد العملاء", en: "Customer Inbox" },
    'tagline': { ar: "محادثات الخدمة · بيانات تجريبية محلية فقط", en: "Service conversations · local test data only" },
    'navigation.customers': { ar: "العملاء", en: "Customers" },
    'toolbar.searchPlaceholder': { ar: "اسم العميل أو رقم المحادثة أو نص الرسالة", en: "Customer name, conversation number, or message text" },
    'filter.state': { ar: "الحالة", en: "Status" },
    'filter.stateAll': { ar: "كل الحالات", en: "All statuses" },
    'filter.stateNew': { ar: "جديدة", en: "New" },
    'filter.stateOpen': { ar: "مفتوحة", en: "Open" },
    'filter.stateAssigned': { ar: "مُسندة", en: "Assigned" },
    'filter.statePending': { ar: "معلّقة", en: "Pending" },
    'filter.stateResolved': { ar: "تم الحل", en: "Resolved" },
    'filter.stateClosed': { ar: "مغلقة", en: "Closed" },
    'filter.assignee': { ar: "الإسناد", en: "Assignment" },
    'filter.assigneeAll': { ar: "الكل", en: "All" },
    'filter.assigneeMine': { ar: "المحفوظة لي", en: "Saved for me" },
    'filter.assigneeUnassigned': { ar: "غير مُسندة", en: "Unassigned" },
    'list.label': { ar: "قائمة المحادثات", en: "List of conversations" },
    'list.heading': { ar: "المحادثات", en: "Conversations" },
    'list.loading': { ar: "جارٍ تحميل المحادثات…", en: "Loading the conversations…" },
    'list.emptyTitle': { ar: "لا توجد محادثات.", en: "There are no conversations." },
    'list.emptyText': { ar: "غيّر البحث أو التصفية لترى المزيد.", en: "Change the search or the filters to see more." },
    'pagination.label': { ar: "صفحات المحادثات", en: "Pages of conversations" },
    'thread.label': { ar: "المحادثة", en: "The conversation" },
    'thread.placeholderTitle': { ar: "اختر محادثة", en: "Choose a conversation" },
    'thread.placeholderText': { ar: "اختر محادثة من القائمة لتقرأها وترد عليها.", en: "Choose a conversation from the list to read it and reply to it." },
    'thread.customerLink': { ar: "ملف العميل", en: "Customer file" },
    'thread.createTicket': { ar: "أنشئ تذكرة", en: "Create a ticket" },
    'thread.assigneeLabel': { ar: "الموظف المسؤول", en: "The responsible employee" },
    'composer.label': { ar: "نص الرد", en: "Reply text" },
    'composer.placeholder': { ar: "اكتب ردك هنا…", en: "Write your reply here…" },
    'composer.send': { ar: "إرسال", en: "Send" },
    // ⭐⭐⭐ the second round (W4-8) — the panels of the conversation.
    'readonly.note': { ar: "⭐⭐⭐ انت تشوف المحادثة فقط — الكتابة مش متاحة لدورك.", en: "⭐⭐⭐ You can only see the conversation — writing is not available for your role." },
    'quickReplies.title': { ar: "ردود سريعة", en: "Quick replies" },
    'quickReplies.hint': { ar: "القالب بيتكتب في المربع — ومبترسلش لوحده", en: "The template is written into the box — it is not sent on its own" },
    'quickReplies.question': { ar: "فيه نص مكتوب في مربع الرد — تستبدله بالقالب؟", en: "There is text in the reply box — replace it with the template?" },
    'quickReplies.replace': { ar: "استبدل بالقالب", en: "Replace with the template" },
    'quickReplies.keep': { ar: "أبقِ نصي", en: "Keep my text" },
    'draft.retryText': { ar: "الرد اتحفظ عندك وما اتبعتش — الشبكة كانت مقفولة.", en: "Your reply was saved on your side and was not sent — the network was down." },
    'draft.retry': { ar: "إعادة المحاولة", en: "Try again" },
    'draft.discard': { ar: "امسح المسودة", en: "Discard the draft" },
  },
  // ⭐ the support tickets — server/ui/tickets.html
  tickets: {
    'pageTitle': { ar: "تذاكر الدعم — WASL", en: "Support Tickets — WASL" },
    'heading': { ar: "تذاكر الدعم", en: "Support Tickets" },
    'tagline': { ar: "تذاكر الدعم العملاء · بيانات تجريبية محلية فقط", en: "Customer support tickets · local test data only" },
    'navigation.inbox': { ar: "صندوق الوارد", en: "Inbox" },
    'navigation.customers': { ar: "ملفات العملاء", en: "Customer files" },
    'toolbar.searchPlaceholder': { ar: "عنوان التذكرة أو رقمها أو اسم العميل", en: "Ticket subject, number, or customer name" },
    'filter.state': { ar: "الحالة", en: "Status" },
    'filter.stateAll': { ar: "الكل", en: "All" },
    'filter.stateOpen': { ar: "مفتوحة", en: "Open" },
    'filter.stateInProgress': { ar: "قيد التنفيذ", en: "In progress" },
    'filter.stateResolved': { ar: "تم الحل", en: "Resolved" },
    'filter.stateClosed': { ar: "مغلقة", en: "Closed" },
    'filter.priority': { ar: "الأولوية", en: "Priority" },
    'filter.priorityLow': { ar: "منخفضة", en: "Low" },
    'filter.priorityNormal': { ar: "عادية", en: "Normal" },
    'filter.priorityHigh': { ar: "عالية", en: "High" },
    'filter.priorityUrgent': { ar: "عاجلة", en: "Urgent" },
    'filter.sort': { ar: "ترتيب", en: "Sort" },
    'filter.sortRecent': { ar: "الأحدث", en: "Most recent" },
    'filter.sortPriority': { ar: "الأولوية", en: "Priority" },
    'filter.sortState': { ar: "الحالة", en: "Status" },
    'toolbar.unassigned': { ar: "غير مُسندة", en: "Unassigned" },
    'toolbar.export': { ar: "تصدير CSV", en: "Export CSV" },
    'toolbar.newTicket': { ar: "تذكرة جديدة", en: "New ticket" },
    'list.label': { ar: "قائمة التذاكر", en: "List of tickets" },
    'list.heading': { ar: "التذاكر", en: "Tickets" },
    'list.refreshing': { ar: "جارٍ التحديث…", en: "Refreshing…" },
    'list.loading': { ar: "جارٍ تحميل التذاكر…", en: "Loading the tickets…" },
    'list.emptyTitle': { ar: "لا توجد تذاكر.", en: "There are no tickets." },
    'list.emptyText': { ar: "غيّر البحث أو الفلتر لترى المزيد.", en: "Change the search or the filter to see more." },
    'list.clearFilters': { ar: "امسح البحث والفلتر", en: "Clear the search and the filter" },
    'pagination.label': { ar: "صفحات التذاكر", en: "Pages of tickets" },
    'detail.label': { ar: "تفاصيل التذكرة", en: "Ticket details" },
    'detail.placeholderTitle': { ar: "اختر تذكرة", en: "Choose a ticket" },
    'detail.placeholderText': { ar: "اختر تذكرة من القائمة لترى تفاصيلها وسجل نشاطها.", en: "Choose a ticket from the list to see its details and its activity log." },
    // ⭐⭐⭐ the second round (W4-8) — the panels of the ticket.
    'edit.heading': { ar: "تعديل التذكرة", en: "Edit the ticket" },
    'edit.assignee': { ar: "المُسنَد إليه", en: "Assignee" },
    'edit.save': { ar: "حفظ التعديل", en: "Save the change" },
    'subject': { ar: "العنوان", en: "Subject" },
    'description': { ar: "الوصف", en: "Description" },
    'cancel': { ar: "إلغاء", en: "Cancel" },
    'templates.title': { ar: "عبارات جاهزة", en: "Ready phrases" },
    'templates.hint': { ar: "بتكتب في الوصف — ولسه لازم تحفظه بإيدك", en: "They write in the description — and you still have to save it by hand" },
    'templates.question': { ar: "فيه نص في الوصف — تستبدله بالعبارة الجاهزة؟", en: "There is text in the description — replace it with the ready phrase?" },
    'templates.replace': { ar: "استبدل", en: "Replace" },
    'templates.keep': { ar: "أبقِ نصي", en: "Keep my text" },
    'measurements.heading': { ar: "القياسات", en: "Measurements" },
    'reminders.heading': { ar: "تذكيرات المتابعة", en: "Follow-up reminders" },
    'reminders.localOnly': { ar: "التذكيرات على جهازك فقط — مفيش أي إشعار برّه.", en: "The reminders live on your device only — no notification goes out." },
    'reminders.due': { ar: "متى تتابع", en: "When to follow up" },
    'reminders.note': { ar: "ملاحظة (اختياري)", en: "Note (optional)" },
    'reminders.save': { ar: "احفظ التذكير", en: "Save the reminder" },
    'reminders.new': { ar: "تذكير متابعة لهذه التذكرة", en: "A follow-up reminder for this ticket" },
    'reminders.empty': { ar: "مفيش تذكيرات محفوظة.", en: "There are no saved reminders." },
    'activity.heading': { ar: "سجل النشاط", en: "Activity log" },
    'activity.empty': { ar: "لا يوجد نشاط بعد.", en: "There is no activity yet." },
    'create.customer': { ar: "العميل", en: "Customer" },
    'create.subjectPlaceholder': { ar: "ملخّص المشكلة", en: "A summary of the problem" },
    'create.conversation': { ar: "محادثة مرتبطة (اختياري)", en: "Linked conversation (optional)" },
    'create.submit': { ar: "إنشاء التذكرة", en: "Create the ticket" },
  },
  // ⭐ the customer files — server/ui/crm.html
  crm: {
    'pageTitle': { ar: "ملفات العملاء — WASL", en: "Customer Files — WASL" },
    'heading': { ar: "ملفات العملاء", en: "Customer Files" },
    'tagline': { ar: "سجل العملاء ومحادثاتهم · بيانات تجريبية محلية فقط", en: "The customers record and their conversations · local test data only" },
    'navigation.inbox': { ar: "صندوق الوارد", en: "Inbox" },
    'toolbar.searchPlaceholder': { ar: "اسم العميل أو بريده أو رقمه", en: "Customer name, email, or number" },
    'filter.sort': { ar: "ترتيب", en: "Sort" },
    'filter.sortName': { ar: "الاسم", en: "Name" },
    'filter.sortRecent': { ar: "آخر تفاعل", en: "Last activity" },
    'filter.sortConversations': { ar: "عدد المحادثات", en: "Number of conversations" },
    'list.label': { ar: "قائمة العملاء", en: "List of customers" },
    'list.heading': { ar: "العملاء", en: "Customers" },
    'list.loading': { ar: "جارٍ تحميل العملاء…", en: "Loading the customers…" },
    'list.emptyTitle': { ar: "لا يوجد عملاء.", en: "There are no customers." },
    'list.emptyText': { ar: "غيّر البحث لترى المزيد.", en: "Change the search to see more." },
    'list.clearSearch': { ar: "امسح البحث", en: "Clear the search" },
    'pagination.label': { ar: "صفحات العملاء", en: "Pages of customers" },
    'profile.label': { ar: "ملف العميل", en: "Customer file" },
    'profile.placeholderTitle': { ar: "اختر عميلاً", en: "Choose a customer" },
    'profile.placeholderText': { ar: "اختر عميلاً من القائمة لترى ملفه ومحادثاته.", en: "Choose a customer from the list to see their file and conversations." },
    // ⭐⭐⭐ the second round (W4-8) — the panels of the customer.
    'edit.heading': { ar: "تعديل البيانات", en: "Edit the details" },
    'edit.email': { ar: "البريد الإلكتروني", en: "Email address" },
    'edit.phone': { ar: "رقم الهاتف", en: "Phone number" },
    'edit.save': { ar: "حفظ التعديل", en: "Save the change" },
    'profile.conversationsEmpty': { ar: "لا توجد محادثات لهذا العميل.", en: "There are no conversations for this customer." },
    'profile.ticketsEmpty': { ar: "لا توجد تذاكر لهذا العميل.", en: "There are no tickets for this customer." },
    'profile.newTicket': { ar: "أنشئ تذكرة لهذا العميل", en: "Create a ticket for this customer" },
  },
  // ⭐ the local console — server/ui/index.html (English today)
  dashboard: {
    'pageTitle': { ar: "WASL — Foundation Build 01 · Local Journey Console", en: "WASL — Foundation Build 01 · Local Journey Console" },
    'heading': { ar: "WASL — Foundation Build 01", en: "WASL — Foundation Build 01" },
    'section.session': { ar: "1 · Session (local test login)", en: "1 · Session (local test login)" },
    'section.journey': { ar: "2 · Conversation journey", en: "2 · Conversation journey" },
    'section.evidence': { ar: "3 · Evidence and privacy", en: "3 · Evidence and privacy" },
    'field.company': { ar: "Company", en: "Company" },
    'field.user': { ar: "User", en: "User" },
    'field.passcode': { ar: "Passcode", en: "Passcode" },
    'action.login': { ar: "Login", en: "Login" },
    'action.logout': { ar: "Logout", en: "Logout" },
    'action.createCustomer': { ar: "Create customer", en: "Create customer" },
    'action.createConversation': { ar: "Create conversation + message", en: "Create conversation + message" },
    'action.sendMessage': { ar: "Send message (local rules)", en: "Send message (local rules)" },
    'action.stateOpen': { ar: "State → open", en: "State → open" },
    'action.assign': { ar: "Assign to agent", en: "Assign to agent" },
    'action.stateResolved': { ar: "State → resolved", en: "State → resolved" },
    'action.stateClosed': { ar: "State → closed", en: "State → closed" },
    'action.illegalTransition': { ar: "Try an illegal transition", en: "Try an illegal transition" },
    'action.changeLog': { ar: "Change log", en: "Change log" },
    'action.auditTrail': { ar: "Audit trail", en: "Audit trail" },
    'action.export': { ar: "Export", en: "Export" },
    'action.retention': { ar: "Retention policies", en: "Retention policies" },
    'action.deletionPreview': { ar: "Deletion preview", en: "Deletion preview" },
    'action.crossCompany': { ar: "Cross company attempt", en: "Cross company attempt" },
  },
} as const satisfies Readonly<Record<Screen, MessageGroup>>;

/** ⭐ The key of one message: the group and the name, with a dot. */
export type StringKey = {
  [S in Screen]: keyof (typeof STRINGS)[S] & string;
}[Screen];

/** ⭐ The number of the keys of the table. */
export const KEY_COUNT = SCREEN_ORDER.reduce(
  (total, screen) => total + Object.keys(STRINGS[screen]).length,
  0,
);
