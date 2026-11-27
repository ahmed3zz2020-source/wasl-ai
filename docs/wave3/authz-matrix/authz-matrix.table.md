| # | الطريقة | المسار | الدالة | سطر التوجيه | سطر التفويض | القدرة | الأدوار المسموحة | النطاق مطبَّق؟ · موضعه | الحكم |
|---|---|---|---|---|---|---|---|---|---|
| 1 | GET | / | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 2 | GET | /health | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 3 | GET | /ready | #ready | 670 | — | بلا قدرة | — | بلا جلسة | سليم |
| 4 | GET | /ui | inline | 673 | — | بلا قدرة | — | بلا جلسة | سليم |
| 5 | GET | /ui/:file | UI_FILES | 676 | — | بلا قدرة | — | بلا جلسة | سليم |
| 6 | POST | /api/session | #login | 685 | — | بلا قدرة | — | بلا جلسة | سليم |
| 7 | GET | /api/session | inline | 736 | — | بلا قدرة | — | ذاتي | سليم |
| 8 | DELETE | /api/session | inline | 751 | — | بلا قدرة | — | ذاتي | مشكوك |
| 9 | GET | /api/health | #health | 661 | — | بلا قدرة | — | بلا جلسة | سليم |
| 10 | GET | /api/ready | #ready | 670 | — | بلا قدرة | — | بلا جلسة | سليم |
| 11 | GET | /api/conversations | #listConversations | 760 | 1175 | conversation.list | owner · supervisor · agent · viewer | لا | ناقص |
| 12 | POST | /api/conversations | #createConversation | 763 | 1301 | conversation.create | owner · supervisor | لا يسري | سليم |
| 13 | GET | /api/conversations/:ref | #readConversation | 868 | 1191 | conversation.read | owner · supervisor · agent · viewer | لا | ناقص |
| 14 | GET | /api/conversations/:ref/messages | #readMessages | 871 | 1211 | conversation.read | owner · supervisor · agent · viewer | لا | ناقص |
| 15 | POST | /api/conversations/:ref/messages | #appendMessage | 874 | 1370 | conversation.write | owner · supervisor · agent | نعم (بعد الاستعلام) · server/api/server.ts:1402 | سليم |
| 16 | GET | /api/conversations/:ref/changes | #readChanges | 877 | 1229 | conversation.state.read | owner · supervisor · agent | لا | ناقص |
| 17 | POST | /api/conversations/:ref/state | #updateState | 880 | 1487 | conversation.state.update | owner · supervisor | نعم (بعد الاستعلام) · server/api/server.ts:1518 | سليم |
| 18 | POST | /api/conversations/:ref/assign | #assign | 883 | 1577 | conversation.assign | owner | نعم (بعد الاستعلام) · server/api/server.ts:1603 | سليم |
| 19 | GET | /api/customers | #listCustomers | 766 | 1263 | conversation.list | owner · supervisor · agent · viewer | لا | ناقص |
| 20 | POST | /api/customers | #createCustomer | 769 | 1275 | customer.manage | owner · supervisor | لا يسري | سليم |
| 21 | GET | /api/audit | #readAudit | 772 | 1247 | conversation.audit | owner · supervisor · agent · viewer | لا | مشكوك |
| 22 | GET | /api/retention | #readRetention | 775 | 2894 | retention.read | owner · supervisor | لا يسري | سليم |
| 23 | POST | /api/retention | #writeRetention | 778 | 2906 | privacy.delete | owner | لا يسري | مشكوك |
| 24 | POST | /api/privacy/export | #exportData | 781 | 2924 | privacy.export | owner · supervisor | لا يسري | سليم |
| 25 | POST | /api/privacy/deletion/preview | #previewDeletion | 784 | 2935 | privacy.delete | owner | لا يسري | سليم |
| 26 | POST | /api/privacy/deletion/status | #deletionStatus | 696 | — | بلا قدرة | — | بلا جلسة | مشكوك |
| 27 | POST | /api/privacy/deletion/execute | #executeDeletion | 713 | 2950 | privacy.delete | owner | لا يسري | سليم |
| 28 | GET | /api/inbox/conversations | #listInbox | 792 | 2640 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/inbox/queries.ts:117 | سليم |
| 29 | GET | /api/inbox/agents | #listInboxAgents | 795 | 2883 | conversation.assign | owner | لا يسري | سليم |
| 30 | GET | /api/inbox/conversations/:ref | #readInboxConversation | 800 | 2700 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/inbox/queries.ts:224 | سليم |
| 31 | POST | /api/inbox/conversations/:ref/replies | #sendReply | 803 | 2783 | conversation.write | owner · supervisor · agent | نعم (بعد الاستعلام) · server/api/server.ts:2822 | سليم |
| 32 | POST | /api/inbox/conversations/:ref/assign | #assign | 808 | 1577 | conversation.assign | owner | نعم (بعد الاستعلام) · server/api/server.ts:1603 | سليم |
| 33 | POST | /api/inbox/conversations/:ref/state | #updateState | 811 | 1487 | conversation.state.update | owner · supervisor | نعم (بعد الاستعلام) · server/api/server.ts:1518 | سليم |
| 34 | GET | /api/crm/customers | #listCrmCustomers | 822 | 2381 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/crm/queries.ts:119 | سليم |
| 35 | GET | /api/crm/customers/:id | #readCrmCustomer | 827 | 2439 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/crm/queries.ts:217 | سليم |
| 36 | PATCH | /api/crm/customers/:id | #updateCrmCustomer | 830 | 2515 | customer.manage | owner · supervisor | لا يسري | سليم |
| 37 | GET | /api/tickets | #listTickets | 842 | 1705 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:158 | سليم |
| 38 | GET | /api/tickets/export | #exportTickets | 849 | 1794 | conversation.list | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:158 | سليم |
| 39 | POST | /api/tickets | #createTicket | 852 | 1921 | customer.manage | owner · supervisor | لا يسري | سليم |
| 40 | GET | /api/tickets/:ref | #readTicketHandler | 857 | 1867 | conversation.read | owner · supervisor · agent · viewer | نعم (داخل الاستعلام) · server/tickets/queries.ts:326 | سليم |
| 41 | PATCH | /api/tickets/:ref | #updateTicket | 860 | 2149 | customer.manage | owner · supervisor | لا يسري | سليم |
