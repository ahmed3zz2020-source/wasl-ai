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
// ⭐ THE STATE OF THE MIGRATION (after the third round, W6-4):
//   The table holds EVERY Arabic string of the three Arabic pages (the
//   frame AND the panels: the quick replies, the draft, the templates,
//   the measurements, the reminders, the activity log and the forms)
//   ⇒ the audit finds no string that is written in a page and is not in
//   the table ⇒ the migration is measured, not guessed.
//   ⭐⭐⭐ W6-4 (the JavaScript): the table now holds the text of the
//   JavaScript of the three pages as well (the states, the priorities,
//     the roles, the messages of the errors, the toasts, the quick
//   replies, the templates, the measurements and the counters)
//   ⇒ 159 new keys ⇒ 336 keys in the table.
//   ⭐⭐⭐ EVERY Arabic string of server/ui/*.js is now written as
//   `t(key, 'the Arabic of today')` ⇒ the default of the call IS the
//   text of today (byte for byte) ⇒ the output of the pages does NOT
//   change ⇒ and the day the table is loaded, one key is enough.
// ⭐ WHAT IS NOT DONE YET:
//   the frame of the pages still carries its own Arabic (it is wired
//   in the coming rounds) and the server still serves the pages as
//   static files (the table is data today, the pages are not rendered
//   through it yet).
//   See docs/i18n/LOCALISATION-PLAN.md, docs/i18n/LOCALISATION-PASS-2.md
//   and docs/wave6/i18n-js/REPORT.md.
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
// ⭐⭐⭐ wave 6 (w6-4): the text of the JavaScript of the page.
    'assignee.assignedTo': { ar: "مُسنَد إلى {assignee}", en: "Assigned to {assignee}" },
    'conversation.openLink': { ar: "افتح المحادثة", en: "Open the conversation" },
    'count.messages': { ar: "{count} رسالة", en: "{count} messages" },
    'error.assigneeNotInTenant': { ar: "الموظف المختار ليس من هذه الشركة.", en: "The chosen employee is not from this company." },
    'error.capabilityMissing': { ar: "لا تملك صلاحية تنفيذ هذا الإجراء.", en: "You do not have the right to run this action." },
    'error.loginFailed': { ar: "تعذّر تسجيل الدخول.", en: "Could not sign in." },
    'error.network': { ar: "تعذّر الاتصال بالخادم. تحقق من الاتصال ثم أعد المحاولة.", en: "Could not reach the server. Check the connection and try again." },
    'error.saveFailed': { ar: "تعذّر حفظ التعديل.", en: "Could not save the change." },
    'error.sessionExpired': { ar: "انتهت الجلسة. سجّل الدخول من جديد.", en: "The session has ended. Sign in again." },
    'login.fromInboxOrHere': { ar: "سجّل الدخول من صندوق الوارد أو من هنا.", en: "Sign in from the inbox or from here." },
    'pagination.pageOf': { ar: "صفحة {page} من {pages}", en: "Page {page} of {pages}" },
    'priority.high': { ar: "عالية", en: "High" },
    'priority.low': { ar: "منخفضة", en: "Low" },
    'priority.normal': { ar: "عادية", en: "Normal" },
    'priority.urgent': { ar: "عاجلة", en: "Urgent" },
    'role.agent': { ar: "موظف", en: "Employee" },
    'role.owner': { ar: "مالك", en: "Owner" },
    'role.supervisor': { ar: "مشرف", en: "Supervisor" },
    'role.viewer': { ar: "قارئ", en: "Viewer" },
    'state.assigned': { ar: "مُسندة", en: "Assigned" },
    'state.closed': { ar: "مغلقة", en: "Closed" },
    'state.inProgress': { ar: "قيد التنفيذ", en: "In progress" },
    'state.new': { ar: "جديدة", en: "New" },
    'state.open': { ar: "مفتوحة", en: "Open" },
    'state.pending': { ar: "معلّقة", en: "Pending" },
    'state.resolved': { ar: "تم الحل", en: "Resolved" },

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
// ⭐⭐⭐ wave 6 (w6-4): the text of the JavaScript of the page.
    'assignee.none': { ar: "بلا إسناد", en: "Not assigned" },
    'composer.sending': { ar: "جارٍ الإرسال…", en: "Sending…" },
    'error.assign': { ar: "تعذّر إسناد المحادثة.", en: "Could not assign the conversation." },
    'error.bodyRequired': { ar: "اكتب نص الرد أولًا.", en: "Write the reply text first." },
    'error.conversationNotFound': { ar: "المحادثة غير موجودة.", en: "The conversation does not exist." },
    'error.listLoad': { ar: "تعذّر تحميل المحادثات.", en: "Could not load the conversations." },
    'error.loginPlatformSaturated': { ar: "خدمة الدخول مشغولة حاليًا. حاول بعد قليل.", en: "The sign-in service is busy right now. Try again shortly." },
    'error.loginRateLimited': { ar: "محاولات كثيرة فاشلة. انتظر قليلًا ثم حاول مجددًا.", en: "Too many failed attempts. Wait a moment and try again." },
    'error.messageConflict': { ar: "تم إرسال رد مشابه للتو. حدّث المحادثة قبل الإرسال.", en: "A similar reply was just sent. Refresh the conversation before sending." },
    'error.messageDuplicate': { ar: "تم إرسال هذه الرسالة من قبل.", en: "This message was sent before." },
    'error.replySend': { ar: "تعذّر إرسال الرد.", en: "Could not send the reply." },
    'error.stateChange': { ar: "تعذّر تغيير الحالة.", en: "Could not change the state." },
    'error.stateTerminal': { ar: "المحادثة مغلقة ولا تقبل أي تغيير.", en: "The conversation is closed and does not accept any change." },
    'error.transitionNotAllowed': { ar: "هذه الحالة غير مسموحة من الحالة الحالية.", en: "This state is not allowed from the current state." },
    'error.transitionRequiresAssignee': { ar: "يجب إسناد المحادثة إلى موظف أولًا.", en: "Assign the conversation to an employee first." },
    'list.anonymousConversation': { ar: "محادثة بلا اسم عميل", en: "A conversation without a customer name" },
    'list.counter': { ar: "{total} محادثة", en: "{total} conversations" },
    'list.noMessagesYet': { ar: "لا توجد رسائل بعد.", en: "There are no messages yet." },
    'quickReplies.appliedToast': { ar: "القالب اتكتب في المربع — عدّل اللي عايزه وابعت.", en: "The template was written into the box — edit it as you like and send." },
    'quickReplies.closing.label': { ar: "إغلاق الطلب", en: "Close the request" },
    'quickReplies.closing.text': { ar: "تمام، طلبك اتقفل وجاهز من عندنا. لو فيه أي حاجة تانية أنا موجود في أي وقت.", en: "All right, your request is closed and ready on our side. If there is anything else, I am here at any time." },
    'quickReplies.followingUp.label': { ar: "متابعة الطلب", en: "Follow up on the request" },
    'quickReplies.followingUp.text': { ar: "طلبك اتسجّل عندنا وأنا بتابعه مع الفريق المسؤول — هرجعلك أول ما يتحدّث معاك.", en: "Your request is registered with us and I am following it with the responsible team — I will come back to you as soon as they speak to you." },
    'quickReplies.moreDetails.label': { ar: "طلب تفاصيل إضافية", en: "Ask for more details" },
    'quickReplies.moreDetails.text': { ar: "عشان أقدر أساعدك صح، محتاج منك تفاصيل أكتر: رقم الطلب (لو موجود) · وقت الطلب · المشكلة اللي ظهرتلك بالظبط.", en: "To help you properly I need more details from you: the order number (if there is one) · the time of the order · the exact problem you saw." },
    'quickReplies.savedToast': { ar: "القالب اتحفظ في مسودة محادثته هو — رجع ليها تشوفه.", en: "The template was saved in the draft of its own conversation — go back to it to see it." },
    'quickReplies.welcome.label': { ar: "ترحيب", en: "Welcome" },
    'quickReplies.welcome.text': { ar: "أهلاً بيك! أنا هنا عشان أساعدك في طلبك — قولي بالظبط إيه اللي محتاجه.", en: "Welcome! I am here to help you with your request — tell me exactly what you need." },
    'thread.autoRefresh': { ar: "التحديث التلقائي يعمل", en: "The automatic refresh is running" },
    'thread.customer': { ar: "العميل", en: "Customer" },
    'thread.employeeReply': { ar: "رد الموظف", en: "The reply of the employee" },
    'thread.lastUpdateNow': { ar: "آخر تحديث: الآن", en: "Last update: now" },
    'thread.newMessages': { ar: "وصلت {count} رسالة جديدة", en: "{count} new messages arrived" },
    'thread.noMessagesYet': { ar: "لا توجد رسائل في هذه المحادثة بعد.", en: "There are no messages in this conversation yet." },
    'thread.openFailed': { ar: "تعذّر فتح المحادثة.", en: "Could not open the conversation." },
    'thread.refreshFailed': { ar: "تعذّر التحديث — سنحاول مرة أخرى.", en: "Could not refresh — we will try again." },
    'toast.assigned': { ar: "تم إسناد المحادثة.", en: "The conversation was assigned." },
    'toast.draftDiscarded': { ar: "المسودة اتمسحت.", en: "The draft was discarded." },
    'toast.replyDuplicate': { ar: "الرد كان متحفظ من قبل — مش تكرار.", en: "The reply was already saved — it is not a repeat." },
    'toast.replySaved': { ar: "الرد اتحفظ — الشبكة وقعت قبل ما يوصل التأكيد. مش محتاج تبعت تاني.", en: "The reply was saved — the network went down before the confirmation arrived. You do not need to send it again." },
    'toast.replySent': { ar: "تم إرسال الرد وحفظه.", en: "The reply was sent and saved." },
    'toast.replyUnconfirmed': { ar: "مقدرناش نتأكد إن الرد اتحفظ — اتحفظ عندك. جرّب تاني، التكرار ممنوع.", en: "We could not confirm that the reply was saved — it is saved on your side. Try again, a repeat is refused." },
    'toast.stateChanged': { ar: "تم تغيير حالة المحادثة.", en: "The state of the conversation was changed." },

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
// ⭐⭐⭐ wave 6 (w6-4): the text of the JavaScript of the page.
    'action.assign': { ar: "إسناد…", en: "Assign…" },
    'activity.assignTicket': { ar: "إسناد التذكرة", en: "Assign the ticket" },
    'detail.conversation': { ar: "المحادثة المرتبطة", en: "Linked conversation" },
    'detail.created': { ar: "أُنشئت", en: "Created" },
    'detail.openFailed': { ar: "تعذّر فتح التذكرة.", en: "Could not open the ticket." },
    'detail.updated': { ar: "آخر تعديل", en: "Last change" },
    'edit.stillLoading': { ar: "التذكرة لسه بتتحمّل — استنى ثانية وحاول تاني.", en: "The ticket is still loading — wait a second and try again." },
    'error.conversationNotFound': { ar: "المحادثة غير موجودة في هذه الشركة.", en: "The conversation does not exist in this company." },
    'error.createFailed': { ar: "تعذّر إنشاء التذكرة.", en: "Could not create the ticket." },
    'error.customerNotFound': { ar: "العميل غير موجود في هذه الشركة.", en: "The customer does not exist in this company." },
    'error.customerRequired': { ar: "اختر العميل اللي التذكرة دي ليه.", en: "Choose the customer that this ticket belongs to." },
    'error.exportFailed': { ar: "تعذّر تصدير التذاكر.", en: "Could not export the tickets." },
    'error.listLoad': { ar: "تعذّر تحميل التذاكر.", en: "Could not load the tickets." },
    'error.operationUnknown': { ar: "العملية دي غير معرّفة في سياسات التذاكر.", en: "This operation is not defined in the policies of the tickets." },
    'error.priorityInvalid': { ar: "الأولوية المطلوبة مش من الأولويات المسموحة.", en: "The requested priority is not one of the allowed priorities." },
    'error.stateInvalid': { ar: "الحالة المطلوبة مش من الحالات المسموحة.", en: "The requested state is not one of the allowed states." },
    'error.subjectInvalid': { ar: "العنوان مطلوب (٢٠٠ حرف على الأكثر).", en: "The subject is required (200 characters at most)." },
    'error.ticketConflict': { ar: "التذكرة اتعدّلت من موظف تاني. افتحها تاني قبل ما تحفظ.", en: "The ticket was changed by another employee. Open it again before you save." },
    'error.ticketNotFound': { ar: "التذكرة غير موجودة أو خارج نطاق صلاحياتك.", en: "The ticket does not exist or is outside your rights." },
    'error.transitionNotAllowed': { ar: "الانتقال ده مش مسموح في حالة التذكرة.", en: "This transition is not allowed in the state of the ticket." },
    'error.versionRequired': { ar: "افتح التذكرة تاني قبل الحفظ.", en: "Open the ticket again before you save." },
    'list.counter': { ar: "{total} تذكرة", en: "{total} tickets" },
    'list.emptyFilteredText': { ar: "جرّب كلمة تانية أو امسح الفلتر.", en: "Try another word or clear the filter." },
    'list.emptyFilteredTitle': { ar: "لا توجد نتائج للبحث ده.", en: "There are no results for this search." },
    'list.emptyTextFirstTicket': { ar: "أول ما حد يبعت تذكرة هتظهر هنا.", en: "As soon as somebody sends a ticket it will appear here." },
    'list.emptyTitleYet': { ar: "لا توجد تذاكر بعد.", en: "There are no tickets yet." },
    'list.emptyUnassignedText': { ar: "كل التذاكر في نطاقك اتأسندت. دوس «غير مُسندة» تاني عشان تشوف كل التذاكر.", en: "Every ticket in your scope is assigned. Press «Unassigned» again to see every ticket." },
    'list.emptyUnassignedTitle': { ar: "مفيش تذاكر غير مُسندة.", en: "There are no unassigned tickets." },
    'list.updatedAt': { ar: "آخر تحديث: {time}", en: "Last update: {time}" },
    'measure.days': { ar: "{days} يوم", en: "{days} days" },
    'measure.firstReplyHint': { ar: "الزمن بين إنشاء التذكرة وأول رد على محادثتها", en: "The time between the creation of the ticket and the first reply on its conversation" },
    'measure.firstReplyValue': { ar: "أول رد: {value}", en: "First reply: {value}" },
    'measure.firstResponse': { ar: "زمن أول رد", en: "The time of the first reply" },
    'measure.hours': { ar: "{hours} ساعة", en: "{hours} hours" },
    'measure.hoursAndMinutes': { ar: "{hours} ساعة و{minutes} دقيقة", en: "{hours} hours and {minutes} minutes" },
    'measure.lastActivity': { ar: "آخر نشاط", en: "Last activity" },
    'measure.minutes': { ar: "{minutes} دقيقة", en: "{minutes} minutes" },
    'measure.noConversation': { ar: "بلا محادثة", en: "Without a conversation" },
    'measure.notAvailable': { ar: "غير متاح", en: "Not available" },
    'measure.note': { ar: "القياسات مقيسة من البيانات الموجودة — مفيش هدف متفق عليه في المشروع، والهدف قرار تجاري.", en: "The measurements are taken from the data that exists — there is no agreed target in the project, and the target is a commercial decision." },
    'measure.ticketAge': { ar: "عمر التذكرة", en: "The age of the ticket" },
    'measure.waitingFirstReply': { ar: "بانتظار أول رد", en: "Waiting for the first reply" },
    'measure.waitingHint': { ar: "مفيش رد أول بعد — أو مفيش محادثة مرتبطة بالتذكرة", en: "There is no first reply yet — or no conversation linked to the ticket" },
    'queue.openHint': { ar: "اعرض التذاكر اللي لسه ما اتأسندتش.", en: "Show the tickets that are not assigned yet." },
    'queue.openTitle': { ar: "الطابور مفتوح — دوس تاني عشان تشوف كل التذاكر.", en: "The queue is open — press again to see every ticket." },
    'reminders.dueRequired': { ar: "اختار وقت المتابعة.", en: "Choose the time of the follow-up." },
    'reminders.remove': { ar: "امسح", en: "Remove" },
    'reminders.savedToast': { ar: "التذكير اتحفظ على جهازك — مفيش أي إشعار برّه.", en: "The reminder was saved on your device — no notification goes out." },
    'rights.cannotCreate': { ar: "⛔ ما عندك صلاحية إنشاء تذاكر — زر «تذكرة جديدة» مخفي لأن الخادم مش هيسمح.", en: "⛔ You do not have the right to create tickets — the «New ticket» button is hidden because the server will not allow it." },
    'rights.cannotEdit': { ar: "⛔ ما عندك صلاحية تعديل التذاكر — نموذج التعديل مخفي لأن الخادم مش هيسمح.", en: "⛔ You do not have the right to edit tickets — the edit form is hidden because the server will not allow it." },
    'templates.contacted.label': { ar: "تم التواصل", en: "Contacted" },
    'templates.contacted.text': { ar: "تم التواصل مع العميل وتم الاتفاق على خطوة تالية للمتابعة.", en: "The customer was contacted and a next step was agreed for the follow-up." },
    'templates.needInfo.label': { ar: "مطلوب تفاصيل", en: "Details needed" },
    'templates.needInfo.text': { ar: "تم طلب تفاصيل إضافية من العميل (رقم الطلب ووقت حدوث المشكلة).", en: "More details were asked from the customer (the order number and the time of the problem)." },
    'templates.resolved.text': { ar: "تم حل الطلب بالكامل ولا يحتاج متابعة إضافية.", en: "The request was solved completely and it needs no further follow-up." },
    'templates.waitingCustomer.label': { ar: "بانتظار العميل", en: "Waiting for the customer" },
    'templates.waitingCustomer.text': { ar: "بانتظار رد العميل — المتابعة بعد وصول رده.", en: "Waiting for the reply of the customer — the follow-up comes after it arrives." },
    'templates.writtenNote': { ar: "العبارة اتكتبت في الوصف — دوس «حفظ التعديل» لتثبيتها.", en: "The phrase was written in the description — press «Save the change» to keep it." },
    'templates.writtenToast': { ar: "العبارة الجاهزة اتكتبت في الوصف — لسه لازم تحفظ.", en: "The ready phrase was written in the description — you still have to save it." },
    'toast.created': { ar: "تم إنشاء التذكرة.", en: "The ticket was created." },
    'toast.fileDownloaded': { ar: "الملف اتحمّل.", en: "The file was downloaded." },
    'toast.saved': { ar: "تم حفظ تعديلات التذكرة.", en: "The changes of the ticket were saved." },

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
// ⭐⭐⭐ wave 6 (w6-4): the text of the JavaScript of the page.
    'conversation.lastActivity': { ar: "آخر نشاط: {time}", en: "Last activity: {time}" },
    'edit.confirm': { ar: "هل تريد حفظ التعديل على بيانات العميل؟", en: "Do you want to save the change to the customer data?" },
    'edit.stillLoading': { ar: "ملف العميل لسه بيتحمّل — استنى ثانية وحاول تاني.", en: "The customer file is still loading — wait a second and try again." },
    'error.customerConflict': { ar: "العميل اتعدّل من موظف تاني. افتح الملف تاني قبل ما تحفظ.", en: "The customer was changed by another employee. Open the file again before you save." },
    'error.customerNotFound': { ar: "العميل غير موجود أو خارج نطاق صلاحياتك.", en: "The customer does not exist or is outside your rights." },
    'error.emailInvalid': { ar: "البريد الإلكتروني غير صالح.", en: "The email address is not valid." },
    'error.listLoad': { ar: "تعذّر تحميل العملاء.", en: "Could not load the customers." },
    'error.nameInvalid': { ar: "الاسم غير صالح.", en: "The name is not valid." },
    'error.nothingToChange': { ar: "مفيش حاجة تتغيّر.", en: "There is nothing to change." },
    'error.phoneInvalid': { ar: "رقم الهاتف غير صالح.", en: "The phone number is not valid." },
    'error.versionRequired': { ar: "الملف لازم يتفتح تاني قبل الحفظ.", en: "The file has to be opened again before the save." },
    'fact.classification': { ar: "التصنيف", en: "Classification" },
    'fact.lastInteraction': { ar: "آخر تفاعل", en: "Last activity" },
    'fact.name': { ar: "الاسم", en: "Name" },
    'list.anonymousCustomer': { ar: "عميل بلا اسم", en: "A customer without a name" },
    'list.conversationCount': { ar: "{count} محادثة", en: "{count} conversations" },
    'list.counter': { ar: "{total} عميل", en: "{total} customers" },
    'list.emptyFilteredText': { ar: "جرّب كلمة تانية أو امسح البحث.", en: "Try another word or clear the search." },
    'list.emptyFilteredTitle': { ar: "لا توجد نتائج للبحث ده.", en: "There are no results for this search." },
    'list.emptyTextFirstCustomer': { ar: "أول ما يتسجل عميل هيظهر هنا.", en: "As soon as a customer is registered they will appear here." },
    'list.emptyTitleYet': { ar: "لا يوجد عملاء بعد.", en: "There are no customers yet." },
    'list.lastInteraction': { ar: "آخر تفاعل: {time}", en: "Last activity: {time}" },
    'profile.openFailed': { ar: "تعذّر فتح ملف العميل.", en: "Could not open the customer file." },
    'ticket.openLink': { ar: "افتح التذكرة", en: "Open the ticket" },
    'ticket.priorityLine': { ar: "الأولوية: {priority}", en: "Priority: {priority}" },
    'tickets.counter': { ar: "{open} مفتوحة من {total}", en: "{open} open of {total}" },
    'toast.nothingChanged': { ar: "مفيش تغيير.", en: "Nothing changed." },
    'toast.saved': { ar: "تم حفظ بيانات العميل.", en: "The customer data was saved." },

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
