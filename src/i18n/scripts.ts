// ============================================================
// WASL — wave 6 (w6-4) — the string table of the JavaScript
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS TABLE IS NOT THE TABLE OF THE PAGES
//   The table of the pages (`src/i18n/strings.ts`) has a contract that
//   the wave four proved with a test: EVERY key of that table is
//   written, byte for byte, in a PAGE of its group ⇒ ⇒ ⇒ ⇒ and the
//   text of the JavaScript is not written in a page ⇒ ⇒ ⇒ ⇒ so the
//   keys of the scripts live HERE, in their own table ⇒ ⇒ ⇒ ⇒ and the
//   contract of the wave four stays whole.
// ⭐⭐⭐ THE DEFINITION OF THIS TABLE
//   ⭐⭐⭐ EVERY KEY THAT THE SCRIPTS USE (the guard
//   ⭐⭐⭐ `tools/i18n-js-guard.ts` reads them out of the three files)
//   ⭐⭐⭐ ⇒ ⇒ ⇒ and the keys that the pages use as well hold the SAME
//   ⭐⭐⭐ text in the two tables (checked ⇒ zero difference) ⇒ ⇒ ⇒ ⇒
//   ⭐⭐⭐ so the two tables can be published together, and the runtime
//   ⭐⭐⭐ `server/ui/i18n-runtime.js` finds every key.
// ⭐⭐⭐ THE CONTRACT OF THIS TABLE
//   ① every key has an `ar` (the text of today, byte for byte) and an
//      `en` (the English translation),
//   ② every key of this table is used by a call `t(key, 'the Arabic
//      of today')` in the JavaScript of its screen,
//   ③ the default of every call IS the text of today ⇒ ⇒ ⇒ the output
//      of the pages does NOT change while the table is not loaded.
// ⭐ The server does not publish this table yet (the pages are served
//   as static files) ⇒ ⇒ ⇒ the day the owner signs the wiring, the
//   runtime reads it and the English becomes one key away.
// ⛔ No dependency, no framework, no side effect: this file is data.
// ============================================================

import type { Message } from './strings.ts';

/** ⭐⭐ One group of the scripts (the messages of one screen). */
export type ScriptMessageGroup = Readonly<Record<string, Message>>;

/** ⭐⭐⭐ THE TABLE OF THE SCRIPTS (the groups are the screens). */
export const SCRIPT_STRINGS: Readonly<Record<string, ScriptMessageGroup>> = {
  // ⭐⭐⭐ the scripts of shared
  shared: {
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
  // ⭐⭐⭐ the scripts of inbox
  inbox: {
    'assignee.none': { ar: "بلا إسناد", en: "Not assigned" },
    'composer.send': { ar: "إرسال", en: "Send" },
    'composer.sending': { ar: "جارٍ الإرسال…", en: "Sending…" },
    'draft.retryText': { ar: "الرد اتحفظ عندك وما اتبعتش — الشبكة كانت مقفولة.", en: "Your reply was saved on your side and was not sent — the network was down." },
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
  // ⭐⭐⭐ the scripts of tickets
  tickets: {
    'action.assign': { ar: "إسناد…", en: "Assign…" },
    'activity.assignTicket': { ar: "إسناد التذكرة", en: "Assign the ticket" },
    'create.customer': { ar: "العميل", en: "Customer" },
    'create.submit': { ar: "إنشاء التذكرة", en: "Create the ticket" },
    'description': { ar: "الوصف", en: "Description" },
    'detail.conversation': { ar: "المحادثة المرتبطة", en: "Linked conversation" },
    'detail.created': { ar: "أُنشئت", en: "Created" },
    'detail.openFailed': { ar: "تعذّر فتح التذكرة.", en: "Could not open the ticket." },
    'detail.updated': { ar: "آخر تعديل", en: "Last change" },
    'edit.assignee': { ar: "المُسنَد إليه", en: "Assignee" },
    'edit.heading': { ar: "تعديل التذكرة", en: "Edit the ticket" },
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
    'filter.priority': { ar: "الأولوية", en: "Priority" },
    'filter.state': { ar: "الحالة", en: "Status" },
    'list.counter': { ar: "{total} تذكرة", en: "{total} tickets" },
    'list.emptyFilteredText': { ar: "جرّب كلمة تانية أو امسح الفلتر.", en: "Try another word or clear the filter." },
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
    'toolbar.unassigned': { ar: "غير مُسندة", en: "Unassigned" },
  },
  // ⭐⭐⭐ the scripts of crm
  crm: {
    'conversation.lastActivity': { ar: "آخر نشاط: {time}", en: "Last activity: {time}" },
    'edit.confirm': { ar: "هل تريد حفظ التعديل على بيانات العميل؟", en: "Do you want to save the change to the customer data?" },
    'edit.email': { ar: "البريد الإلكتروني", en: "Email address" },
    'edit.phone': { ar: "رقم الهاتف", en: "Phone number" },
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
};

/** ⭐⭐ The number of the keys of the table of the scripts. */
export const SCRIPT_KEY_COUNT = Object.values(SCRIPT_STRINGS).reduce(
  (total, group) => total + Object.keys(group).length,
  0,
);
