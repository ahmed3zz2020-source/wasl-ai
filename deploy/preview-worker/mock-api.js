// ============================================================
// WASl AI — واجهة المعاينة (/api) ببيانات اصطناعية
// ------------------------------------------------------------
// ⭐ هذه واجهة وهمية بتخدم شاشات الواجهة الحقيقية في المعاينة:
//   (`server/ui/inbox.html` · `server/ui/crm.html` · `server/ui/tickets.html`)
// ⭐Shapes (شكل الردود) متنسوخة من الخادم الحقيقي في المستودع
//   (`server/api/server.ts` · `server/inbox/queries.ts` ·
//   `server/crm/queries.ts` · `server/tickets/queries.ts`).
// ⭐ القواعد (الأدوار · الصلاحيات · انتقالات الحالة) متنسوخة من النواة
//   ⇒ ⇒ فالواجهة بتعرض نفس السلوك: نفس الأدوار، نفس الصلاحيات،
//   ⇒ ⇒ ونفس رفض التحويلات اللي مش مسموحة.
// ⛔ مفيش كتابة على أي قاعدة بيانات · مفيش شبكة · البيانات كلها وهمية.
// ============================================================

import { ALLOWED_TRANSITIONS, ROLE_CAPABILITIES, TENANTS, USERS, buildStore } from './fixture.js';

/** ⭐ انتقالات حالة التذكرة — من `server/tickets/states.ts`. */
const TICKET_TRANSITIONS = Object.freeze({
  open: Object.freeze(['in_progress', 'resolved', 'closed']),
  in_progress: Object.freeze(['open', 'resolved', 'closed']),
  resolved: Object.freeze(['in_progress', 'closed']),
  closed: Object.freeze([]),
});

/** ⭐ حالة المعاينة الحيّة (في ذاكرة العامل ⇒ بتتشال لما العامل يتبrestart). */
const LIVE = { store: buildStore(), tokens: new Map(), counter: 0 };

/** ⭐ صلاحيات الدور. */
function capabilitiesOf(role) {
  return ROLE_CAPABILITIES[role] ?? [];
}

/** ⭐ هل الدور عنده الصلاحية دي؟ */
function may(role, capability) {
  return capabilitiesOf(role).includes(capability);
}

/** ⭐ الجلسة من التوكن. */
function sessionOf(request) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const entry = LIVE.tokens.get(token);
  if (!entry) return null;
  const user = USERS[entry.user_id];
  if (!user) return null;
  return { token, user_id: user.user_id ?? entry.user_id, ...user };
}

/** ⭐ ردّ خطأ. */
function fail(status, code, message) {
  return { status, body: { ok: false, error: { code, message: message ?? code } } };
}

/** ⭐ اسم العميل. */
function customerName(customerId) {
  const customer = LIVE.store.customers.find((item) => item.id === customerId);
  return customer ? customer.display_name : null;
}

/** ⭐ صف المحادثة في القائمة. */
function conversationRow(conversation) {
  const list = LIVE.store.messages[conversation.ref] ?? [];
  const last = list.length > 0 ? list[list.length - 1] : null;
  return {
    ref: conversation.ref,
    customer_id: conversation.customer_id,
    customer_name: customerName(conversation.customer_id),
    state: conversation.state,
    assignee_actor_id: conversation.assignee_actor_id,
    version: conversation.version,
    updated_at: conversation.updated_at,
    last_message_body: last ? last.body : null,
    last_message_at: last ? last.occurred_at : null,
    last_message_direction: last ? last.direction : null,
    message_count: list.length,
  };
}

/** ⭐ صف العميل في القائمة. */
function customerRow(customer) {
  const conversations = LIVE.store.conversations.filter(
    (item) => item.tenant_id === customer.tenant_id && item.customer_id === customer.id,
  );
  const last = conversations
    .map((conversation) => {
      const list = LIVE.store.messages[conversation.ref] ?? [];
      return list.length > 0 ? list[list.length - 1] : null;
    })
    .filter((item) => item !== null)
    .sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1))[0];
  return {
    id: customer.id,
    display_name: customer.display_name,
    email: customer.email,
    phone: customer.phone,
    data_class: customer.data_class,
    version: customer.version,
    updated_at: customer.updated_at,
    conversation_count: conversations.length,
    last_interaction_at: last ? last.occurred_at : null,
    last_message_body: last ? last.body : null,
  };
}

/** ⭐ صف التذكرة. */
function ticketRow(ticket) {
  return {
    ref: ticket.ref,
    customer_id: ticket.customer_id,
    customer_name: customerName(ticket.customer_id),
    conversation_ref: ticket.conversation_ref,
    subject: ticket.subject,
    description: ticket.description,
    state: ticket.state,
    priority: ticket.priority,
    assignee_actor_id: ticket.assignee_actor_id,
    version: ticket.version,
    created_at: ticket.created_at,
    updated_at: ticket.updated_at,
    first_response_seconds: ticket.first_response_seconds,
    first_response_at: ticket.first_response_at,
  };
}

/** ⭐ المحادثات المسموحة للدور (نطاق الدور من النواة: الموظف يرى المسندة له). */
function visibleConversations(session) {
  const all = LIVE.store.conversations.filter((item) => item.tenant_id === session.tenant_id);
  if (session.role !== 'agent') return all;
  return all.filter((item) => item.assignee_actor_id === session.user_id);
}

/** ⭐ التذاكر المسموحة للدور. */
function visibleTickets(session) {
  const all = LIVE.store.tickets.filter((item) => item.tenant_id === session.tenant_id);
  if (session.role !== 'agent') return all;
  return all.filter((item) => item.assignee_actor_id === session.user_id);
}

/** ⭐ يستقبل الطلبات ويجيب الرد. يرجع null لما المسار مش من الـAPI. */
export async function handleMockApi(request, url) {
  const path = url.pathname;
  const method = request.method;

  // ------------------------------------------------------------ الجلسة
  if (path === '/api/session') {
    if (method === 'POST') {
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      const tenantId = String(payload.tenant_id ?? '');
      const userId = String(payload.user_id ?? '');
      const user = USERS[userId];
      if (!user || user.tenant_id !== tenantId || !TENANTS[tenantId]) {
        return fail(401, 'credentials_invalid', 'بيانات الدخول مش صحيحة');
      }
      LIVE.counter += 1;
      const token = 'preview-' + userId + '-' + LIVE.counter;
      LIVE.tokens.set(token, { user_id: userId });
      return {
        status: 200,
        body: {
          ok: true,
          token,
          session: {
            tenant_id: tenantId,
            user_id: userId,
            membership_id: 'mem_' + userId,
            role: user.role,
            expires_at: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
          },
        },
      };
    }
    if (method === 'DELETE') {
      const session = sessionOf(request);
      if (session) LIVE.tokens.delete(session.token);
      return { status: 200, body: { ok: true } };
    }
    if (method === 'GET') {
      const session = sessionOf(request);
      if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
      return {
        status: 200,
        body: {
          ok: true,
          session: {
            tenant_id: session.tenant_id,
            user_id: session.user_id,
            membership_id: 'mem_' + session.user_id,
            role: session.role,
            expires_at: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
          },
        },
      };
    }
  }

  // ------------------------------------------------------------ الوارد
  if (path === '/api/inbox/agents' && method === 'GET') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    if (!may(session.role, 'conversation.assign')) {
      return fail(403, 'capability_missing', 'الدور ده مش مسموح له الإسناد');
    }
    const agents = Object.entries(USERS)
      .filter(([, user]) => user.tenant_id === session.tenant_id)
      .map(([actor_id, user]) => ({ actor_id, display_name: user.display_name, role: user.role }));
    return { status: 200, body: { ok: true, agents } };
  }

  if (path === '/api/inbox/conversations' && method === 'GET') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    if (!may(session.role, 'conversation.list')) {
      return fail(403, 'capability_missing', 'الدور ده مش مسموح له قراءة المحادثات');
    }
    let rows = visibleConversations(session);
    const state = url.searchParams.get('state');
    if (state) rows = rows.filter((item) => item.state === state);
    const assignee = url.searchParams.get('assignee');
    if (assignee === 'me') rows = rows.filter((item) => item.assignee_actor_id === session.user_id);
    else if (assignee === 'unassigned') rows = rows.filter((item) => !item.assignee_actor_id);
    else if (assignee) rows = rows.filter((item) => item.assignee_actor_id === assignee);
    const query = url.searchParams.get('q');
    if (query && query.trim() !== '') {
      const needle = query.trim().toLowerCase();
      rows = rows.filter((item) => {
        const body = (LIVE.store.messages[item.ref] ?? []).map((m) => m.body).join(' ');
        return (
          item.ref.toLowerCase().includes(needle) ||
          String(customerName(item.customer_id) ?? '').toLowerCase().includes(needle) ||
          body.toLowerCase().includes(needle)
        );
      });
    }
    const total = rows.length;
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') ?? 50) || 50, 200));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0) || 0);
    const page = rows.slice(offset, offset + limit).map(conversationRow);
    return {
      status: 200,
      body: { ok: true, conversations: page, total, scope: session.role === 'agent' ? 'own' : 'company' },
    };
  }

  const inboxMatch = path.match(/^\/api\/inbox\/conversations\/([^/]+)(\/[a-z]+)?$/);
  if (inboxMatch) {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    const ref = decodeURIComponent(inboxMatch[1]);
    const operation = inboxMatch[2] ? inboxMatch[2].slice(1) : '';
    const conversation = LIVE.store.conversations.find(
      (item) => item.ref === ref && item.tenant_id === session.tenant_id,
    );
    if (!conversation) return fail(404, 'conversation_not_found', ref);
    const visible = visibleConversations(session).some((item) => item.ref === ref);
    if (!visible) return fail(404, 'conversation_not_found', ref);

    if (operation === '' && method === 'GET') {
      if (!may(session.role, 'conversation.read')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له قراءة المحادثات');
      }
      const all = LIVE.store.messages[ref] ?? [];
      const since = url.searchParams.get('since');
      const messages = since
        ? all.filter((item) => item.occurred_at > since)
        : all.slice(0, 200);
      const allowed = ALLOWED_TRANSITIONS[conversation.state] ?? [];
      return {
        status: 200,
        body: {
          ok: true,
          conversation: {
            ref: conversation.ref,
            customer_id: conversation.customer_id,
            customer_name: customerName(conversation.customer_id),
            state: conversation.state,
            assignee_actor_id: conversation.assignee_actor_id,
            version: conversation.version,
            updated_at: conversation.updated_at,
          },
          messages,
          allowed_states: allowed,
          may_reply: may(session.role, 'conversation.write'),
          may_change_state: may(session.role, 'conversation.state.update'),
          may_assign: may(session.role, 'conversation.assign'),
          server_time: new Date().toISOString(),
        },
      };
    }

    if (operation === 'replies' && method === 'POST') {
      if (!may(session.role, 'conversation.write')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له الرد');
      }
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      const body = String(payload.body ?? '').trim();
      if (body === '') return fail(400, 'body_required', 'نص الرسالة مطلوب');
      const messageRef = String(payload.client_message_ref ?? 'm_' + Date.now());
      const list = LIVE.store.messages[ref] ?? [];
      if (list.some((item) => item.message_ref === messageRef)) {
        return fail(409, 'message_duplicate', 'الرسالة دي اتبعتت قبل كده');
      }
      const message = {
        message_ref: messageRef,
        channel: 'web',
        direction: 'outbound',
        sender: session.user_id,
        recipient: conversation.customer_id,
        body,
        occurred_at: new Date().toISOString(),
        locale: 'ar',
      };
      LIVE.store.messages[ref] = [...list, message];
      conversation.version += 1;
      conversation.updated_at = message.occurred_at;
      return { status: 201, body: { ok: true, message, sent: false } };
    }

    if (operation === 'state' && method === 'POST') {
      if (!may(session.role, 'conversation.state.update')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له تغيير الحالة');
      }
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      const to = String(payload.to ?? '');
      const allowed = ALLOWED_TRANSITIONS[conversation.state] ?? [];
      if (!allowed.includes(to)) {
        return fail(409, 'transition_not_allowed', 'الانتقال ده مش مسموح');
      }
      conversation.state = to;
      conversation.version += 1;
      conversation.updated_at = new Date().toISOString();
      return { status: 200, body: { ok: true, conversation: conversationRow(conversation) } };
    }

    if (operation === 'assign' && method === 'POST') {
      if (!may(session.role, 'conversation.assign')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له الإسناد');
      }
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      const actorId = payload.actor_id ? String(payload.actor_id) : null;
      if (actorId !== null) {
        const target = USERS[actorId];
        if (!target || target.tenant_id !== session.tenant_id) {
          return fail(409, 'assignee_not_in_tenant', 'الموظف المختار مش من الشركة دي');
        }
      }
      conversation.assignee_actor_id = actorId;
      conversation.version += 1;
      conversation.updated_at = new Date().toISOString();
      return { status: 200, body: { ok: true, conversation: conversationRow(conversation) } };
    }
  }

  // ------------------------------------------------------------ العملاء
  if (path === '/api/crm/customers' && method === 'GET') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    if (!may(session.role, 'conversation.list')) {
      return fail(403, 'capability_missing', 'الدور ده مش مسموح له قراءة العملاء');
    }
    let rows = LIVE.store.customers.filter((item) => item.tenant_id === session.tenant_id);
    const query = url.searchParams.get('q');
    if (query && query.trim() !== '') {
      const needle = query.trim().toLowerCase();
      rows = rows.filter((item) => item.display_name.toLowerCase().includes(needle));
    }
    const sort = url.searchParams.get('sort');
    if (sort === 'conversations') {
      rows = rows.slice().sort((a, b) => customerRow(b).conversation_count - customerRow(a).conversation_count);
    } else {
      rows = rows.slice().sort((a, b) => (a.display_name < b.display_name ? -1 : 1));
    }
    const total = rows.length;
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') ?? 50) || 50, 200));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0) || 0);
    return {
      status: 200,
      body: { ok: true, customers: rows.slice(offset, offset + limit).map(customerRow), total },
    };
  }

  const crmMatch = path.match(/^\/api\/crm\/customers\/([^/]+)$/);
  if (crmMatch) {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    const customerId = decodeURIComponent(crmMatch[1]);
    const customer = LIVE.store.customers.find(
      (item) => item.id === customerId && item.tenant_id === session.tenant_id,
    );
    if (!customer) return fail(404, 'customer_not_found', customerId);
    if (method === 'GET') {
      const conversations = LIVE.store.conversations
        .filter((item) => item.tenant_id === session.tenant_id && item.customer_id === customerId)
        .map((item) => ({
          ref: item.ref,
          state: item.state,
          assignee_actor_id: item.assignee_actor_id,
          version: item.version,
          updated_at: item.updated_at,
          message_count: (LIVE.store.messages[item.ref] ?? []).length,
        }));
      const openTickets = LIVE.store.tickets.filter(
        (item) =>
          item.tenant_id === session.tenant_id &&
          item.customer_id === customerId &&
          item.state !== 'closed' &&
          item.state !== 'resolved',
      ).length;
      return {
        status: 200,
        body: {
          ok: true,
          customer: customerRow(customer),
          conversations,
          open_ticket_count: openTickets,
          may_manage: may(session.role, 'customer.manage'),
        },
      };
    }
    if (method === 'PATCH') {
      if (!may(session.role, 'customer.manage')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له تعديل العميل');
      }
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      if (typeof payload.display_name === 'string' && payload.display_name.trim() !== '') {
        customer.display_name = payload.display_name.trim();
      }
      if (typeof payload.email === 'string' && payload.email.trim() !== '') {
        customer.email = payload.email.trim();
      }
      if (typeof payload.phone === 'string' && payload.phone.trim() !== '') {
        customer.phone = payload.phone.trim();
      }
      customer.version += 1;
      customer.updated_at = new Date().toISOString();
      return { status: 200, body: { ok: true, customer: customerRow(customer) } };
    }
  }

  // ------------------------------------------------------------ التذاكر
  if (path === '/api/tickets' && method === 'GET') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    if (!may(session.role, 'conversation.list')) {
      return fail(403, 'capability_missing', 'الدور ده مش مسموح له قراءة التذاكر');
    }
    let rows = visibleTickets(session);
    const state = url.searchParams.get('state');
    if (state) rows = rows.filter((item) => item.state === state);
    const priority = url.searchParams.get('priority');
    if (priority) rows = rows.filter((item) => item.priority === priority);
    const unassigned = url.searchParams.get('unassigned') === '1';
    if (unassigned) rows = rows.filter((item) => !item.assignee_actor_id);
    const query = url.searchParams.get('q');
    if (query && query.trim() !== '') {
      const needle = query.trim().toLowerCase();
      rows = rows.filter(
        (item) =>
          item.ref.toLowerCase().includes(needle) ||
          item.subject.toLowerCase().includes(needle) ||
          String(customerName(item.customer_id) ?? '').toLowerCase().includes(needle),
      );
    }
    const total = rows.length;
    const unassignedCount = visibleTickets(session).filter((item) => !item.assignee_actor_id).length;
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') ?? 50) || 50, 200));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0) || 0);
    return {
      status: 200,
      body: {
        ok: true,
        tickets: rows.slice(offset, offset + limit).map(ticketRow),
        total,
        unassigned_count: unassignedCount,
        may_write: may(session.role, 'customer.manage'),
        may_assign: may(session.role, 'conversation.assign'),
      },
    };
  }

  if (path === '/api/tickets/export' && method === 'GET') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    const rows = visibleTickets(session).map(ticketRow);
    const header = 'ref,customer,subject,state,priority,assignee,created_at';
    const lines = rows.map((item) =>
      [
        item.ref,
        item.customer_name ?? '',
        '"' + String(item.subject).replace(/"/g, '""') + '"',
        item.state,
        item.priority,
        item.assignee_actor_id ?? '',
        item.created_at,
      ].join(','),
    );
    return {
      status: 200,
      text: [header, ...lines].join('\n'),
    };
  }

  const ticketMatch = path.match(/^\/api\/tickets\/([^/]+)$/);
  if (ticketMatch) {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    const ref = decodeURIComponent(ticketMatch[1]);
    const ticket = LIVE.store.tickets.find(
      (item) => item.ref === ref && item.tenant_id === session.tenant_id,
    );
    if (!ticket) return fail(404, 'ticket_not_found', ref);
    if (method === 'GET') {
      if (!may(session.role, 'conversation.read')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له قراءة التذاكر');
      }
      return { status: 200, body: { ok: true, ticket: ticketRow(ticket), changes: [] } };
    }
    if (method === 'PATCH') {
      if (!may(session.role, 'customer.manage')) {
        return fail(403, 'capability_missing', 'الدور ده مش مسموح له تعديل التذكرة');
      }
      let payload = {};
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
      if (payload.version !== undefined && Number(payload.version) !== Number(ticket.version)) {
        return fail(409, 'ticket_conflict', 'التذكرة اتعدّلت من موظف تاني');
      }
      if (typeof payload.state === 'string' && payload.state !== ticket.state) {
        const allowed = TICKET_TRANSITIONS[ticket.state] ?? [];
        if (!allowed.includes(payload.state)) {
          return fail(409, 'transition_not_allowed', 'الانتقال ده مش مسموح في حالة التذكرة');
        }
        ticket.state = payload.state;
      }
      if (typeof payload.subject === 'string' && payload.subject.trim() !== '') {
        ticket.subject = payload.subject.trim();
      }
      if (typeof payload.description === 'string') ticket.description = payload.description;
      if (typeof payload.priority === 'string' && payload.priority !== '') {
        ticket.priority = payload.priority;
      }
      if (payload.assignee_actor_id !== undefined) {
        if (!may(session.role, 'conversation.assign')) {
          return fail(403, 'capability_missing', 'الدور ده مش مسموح له الإسناد');
        }
        const actorId = payload.assignee_actor_id ? String(payload.assignee_actor_id) : null;
        if (actorId !== null) {
          const target = USERS[actorId];
          if (!target || target.tenant_id !== session.tenant_id) {
            return fail(409, 'assignee_not_in_tenant', 'الموظف المختار مش من الشركة دي');
          }
        }
        ticket.assignee_actor_id = actorId;
      }
      ticket.version += 1;
      ticket.updated_at = new Date().toISOString();
      return { status: 200, body: { ok: true, ticket: ticketRow(ticket) } };
    }
  }

  if (path === '/api/tickets' && method === 'POST') {
    const session = sessionOf(request);
    if (!session) return fail(401, 'session_missing', 'الجلسة مش موجودة');
    if (!may(session.role, 'customer.manage')) {
      return fail(403, 'capability_missing', 'الدور ده مش مسموح له إنشاء التذكرة');
    }
    let payload = {};
    try {
      payload = await request.json();
    } catch {
      payload = {};
    }
    const subject = String(payload.subject ?? '').trim();
    if (subject === '') return fail(400, 'subject_invalid', 'العنوان مطلوب');
    const customerId = String(payload.customer_id ?? '');
    const customer = LIVE.store.customers.find(
      (item) => item.id === customerId && item.tenant_id === session.tenant_id,
    );
    if (!customer) return fail(404, 'customer_not_found', customerId);
    const ref = 'tk_' + session.tenant_id.slice(4) + '_' + (5000 + LIVE.store.tickets.length + 1);
    const now = new Date().toISOString();
    const ticket = {
      ref,
      tenant_id: session.tenant_id,
      customer_id: customerId,
      conversation_ref: payload.conversation_ref ? String(payload.conversation_ref) : null,
      subject,
      description: String(payload.description ?? ''),
      state: 'open',
      priority: String(payload.priority ?? 'normal'),
      assignee_actor_id: null,
      version: 1,
      created_at: now,
      updated_at: now,
      first_response_seconds: null,
      first_response_at: null,
    };
    LIVE.store.tickets.push(ticket);
    return { status: 201, body: { ok: true, ticket: ticketRow(ticket) } };
  }

  return null;
}
